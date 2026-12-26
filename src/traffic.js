import * as THREE from 'three';

// Each model shares its indexed geometry across the entire traffic pool. The
// paint is the only finish that changes from one instance to the next.
const shapes = new Map();
const carStyles = ['car', 'wagon', 'suv', 'van'];
const paints = new Map();
const distanceModels = new Map();
const distanceFinish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.22 });
const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.14 });
const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.11, metalness: 0.32, envMapIntensity: 1.52 });
// The glass and chrome share a batch. Only cool tinted panes reflect the
// moving tree line. Model translation keeps it aligned as cars pass us.
export function trafficReflections(trees, valley) {
  const phase = { value: 0 };
  glass.onBeforeCompile = shader => {
    shader.uniforms.treeRow = { value: trees };
    shader.uniforms.horizon = { value: valley };
    shader.uniforms.roadPhase = phase;
    shader.vertexShader = 'varying vec4 pane;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npane = vec4(position, modelMatrix[3].z);');
    shader.fragmentShader = `
      varying vec4 pane;
      uniform sampler2D treeRow, horizon;
      uniform float roadPhase;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (pane.y > .77 && vColor.b > vColor.r * 1.6 && vColor.b < .115) {
        vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float side = smoothstep(.47, .77, abs(pane.x));
        float angle = dot(ray.xz, vec2(.11, .13));
        float u = fract(roadPhase - pane.w / 116. + angle + pane.x * .27 - pane.z * .177);
        float h = clamp((pane.y - .87) * .9 + .18 * ray.y + .22, .04, .98);
        vec3 trees = texture2D(treeRow, vec2(u, h), .72).rgb;
        vec3 sky = texture2D(horizon, vec2(.48 + .39 * ray.x, .44 + .34 * ray.y), 1.).rgb;
        float sun = 1.;
        #if NUM_DIR_LIGHTS > 0
          sun = clamp(.28 * directionalLights[0].color.r, .11, 1.);
        #endif
        vec3 reflection = mix(sky, .35 * trees + vec3(.014,.019,.02),
          (1. - smoothstep(.13, .59, trees.b)) * (.56 + .4 * side));
        outgoingLight = outgoingLight * .79 + reflection * vec3(.105,.142,.176) * (.21 + .79 * sun);
      }
    ` + '\n#include <opaque_fragment>');
  };
  return distance => { phase.value = distance % 116 / 116; };
}

const lamps = new THREE.MeshBasicMaterial({
  vertexColors: true, toneMapped: false, transparent: true, depthWrite: false,
});
const flash = new THREE.MeshBasicMaterial({
  vertexColors: true, toneMapped: false, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const silver = 0xc3c8ce;
const charcoal = 0x191c20;
const black = 0x090b0e;
const windowTint = 0x142533;
const white = 0xffffff;
const red = 0xff293a;
const sides = [-1, 1];
const up = new THREE.Vector3(0, 1, 0);

class Batch {
  positions = [];
  colors = [];
  indices = [];

  add(geometry, color) {
    const offset = this.positions.length / 3;
    this.positions.push(...geometry.attributes.position.array);
    const tint = new THREE.Color(color);
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      this.colors.push(tint.r, tint.g, tint.b);
    }
    for (const index of geometry.index.array) this.indices.push(offset + index);
  }

  box(color, x, y, z, width, height, depth, pitch = 0) {
    this.add(new THREE.BoxGeometry(width, height, depth).rotateX(pitch).translate(x, y, z), color);
  }

  quad(color, a, b, c, d, reverse = false) {
    const offset = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    const tint = new THREE.Color(color);
    for (let i = 0; i < 4; i++) this.colors.push(tint.r, tint.g, tint.b);
    const indices = reverse ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const index of indices) this.indices.push(offset + index);
  }

  oval(color, x, y, z, rx, ry, rz) {
    this.add(new THREE.SphereGeometry(1, 10, 5).scale(rx, ry, rz).translate(x, y, z), color);
  }

  rod(color, from, to, radius, segments = 5) {
    const start = new THREE.Vector3(...from);
    const delta = new THREE.Vector3(...to).sub(start);
    const center = start.addScaledVector(delta, 0.5);
    const geo = new THREE.CylinderGeometry(radius, radius, delta.length(), segments);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
    this.add(geo.translate(...center), color);
  }

  // Longitudinal stations are [z, half width, sill, crown, roof half width].
  // Extra vertices along shoulders keep clearcoat highlights smooth, while
  // separate caps keep the front and back faces flat.
  hull(color, stations, reduced = false) {
    const rings = stations.map(([z, w, low, high, top = w * 0.89, arch = 0]) => {
      const height = high - low;
      const shoulder = Math.min(w * 0.992, top + 0.048);
      const right = [
        [w * 0.895, low, z], [w * 0.965, low + height * 0.107, z],
        [w * 0.99, low + height * 0.205, z], [w * 0.984, low + height * 0.329, z],
        [w, low + height * 0.722, z], [w * 0.994, low + height * 0.762, z],
        [shoulder, high - height * 0.095, z], [top, high - height * 0.025, z],
        [top * 0.6, high - height * 0.004, z],
      ];
      // Pull only the lower panels up around the tyre, leaving the shoulder
      // and the upper reflection line continuous through the wheel opening.
      if (arch) {
        const rise = Math.min(arch, high - 0.042);
        const outer = w + 0.012;
        for (let k = 0; k < 6; k++) {
          const y = Math.max(right[k][1], rise + (high - rise) * [0, .05, .14, .26, .49, .63][k]);
          right[k] = [outer - [0.09, 0.008, 0, 0.006, 0.011, 0.016][k], y, z];
        }
        right[6][1] = Math.max(right[6][1], rise + (high - rise) * 0.75);
        right[7][1] = Math.max(right[7][1], rise + (high - rise) * 0.87);
      }
      const profile = reduced ? [right[0], right[4], right[7]] : right;
      return [...profile.map(([x, y]) => [-x, y, z]), ...profile.reverse()];
    });
    const n = rings[0].length;
    const points = rings.flat();
    const indices = [];
    for (let i = 0; i < points.length - n; i++) {
      const j = (i + 1) % n === 0 ? i + 1 - n : i + 1;
      indices.push(i, i + n, j + n, i, j + n, j);
    }
    for (const [end, ring] of [rings[0], rings.at(-1)].entries()) {
      const first = points.length;
      points.push(...(end ? [...ring].reverse() : ring));
      for (let i = 1; i < n - 1; i++) indices.push(first, first + i, first + i + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geo.setIndex(indices);
    this.add(geo, color);
    // Ambient occlusion below the belt line and a soft shoulder highlight.
    if (!reduced) {
      const shading = [0.23, 0.42, 0.68, 0.59, 0.93, 1.12, 0.96, 1, 1];
      const start = this.colors.length - points.length * 3;
      for (let i = 0; i < points.length; i++) {
        const index = i % n;
        const multiplier = shading[Math.min(index, n - 1 - index)];
        for (let channel = 0; channel < 3; channel++) this.colors[start + 3 * i + channel] *= multiplier;
      }
    }
  }

  finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    if (this.alpha) {
      const rgba = [];
      for (let i = 0; i < this.colors.length; i += 3) {
        rgba.push(this.colors[i], this.colors[i + 1], this.colors[i + 2], this.alpha[i / 3] ?? 1);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    } else {
      geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    }
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}

// Cut both wheel wells directly into the body stations. The thin folded lip
// joins the painted face to a dark inner liner, in the same three batches.
function fenders({ paint, matte }, stations, front, rear, cladding = false) {
  let shell = stations.map(([z, w, y, h, cap = w * 0.89]) => [z, w, y, h, cap]);
  for (const [center, radius] of [[-1.406, front], [1.408, rear]]) {
    const opening = radius + (cladding ? 0.048 : 0.029);
    const section = z => {
      const i = shell.findIndex(s => s[0] >= z);
      const a = shell[i - 1], b = shell[i];
      return b.slice(0, 5).map((value, k) => THREE.MathUtils.lerp(a[k], value, (z - a[0]) / (b[0] - a[0])));
    };
    const contour = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12 - 0.5) * Math.PI;
      const station = section(center + opening * Math.sin(a));
      station.push(radius + opening * Math.cos(a));
      contour.push(station);
    }
    const span = opening + 0.025;
    contour.unshift(section(center - span));
    contour.push(section(center + span));
    shell = shell.filter(s => Math.abs(s[0] - center) > span).concat(contour).sort((a, b) => a[0] - b[0]);
    for (const side of sides) {
      let last;
      for (const [z, w, low, , , cut] of contour) {
        const y = cut ?? low;
        const dz = THREE.MathUtils.clamp((z - center) / opening, -1, 1);
        const lip = cladding ? 0.039 : 0.018;
        const row = [[side * (w - 0.14), y - 0.008, z], [side * (w + 0.014), y - 0.008, z],
          [side * (w + 0.017), y + lip * Math.max(0, (y - radius) / opening), z + dz * lip]];
        if (last) {
          matte.quad(black, last[0], last[1], row[1], row[0], side < 0);
          (cladding ? matte : paint).quad(cladding ? 0x292c30 : 0xd4d8de,
            last[1], last[2], row[2], row[1], side < 0);
        }
        last = row;
      }
    }
  }
  paint.hull(white, shell);

  // Follow the same section contours for the door gaps and sill facets.
  const sport = rear > 0.34 && !cladding && stations[3][1] > 0.96;
  for (const z of sport ? [-0.91, 0.53] : [-0.924, 0.183, 0.932]) {
    const at = shell.findIndex(s => s[0] >= z);
    const a = shell[at - 1], b = shell[at];
    const blend = (z - a[0]) / (b[0] - a[0]);
    const [, w, low, high, top] = b.map((val, k) => THREE.MathUtils.lerp(a[k], val, blend));
    const steps = [[w * 0.99, 0.205], [w * 0.984, 0.329], [w, 0.722], [w * 0.994, 0.762],
      [Math.min(w * 0.992, top + 0.048), 0.905], [top, 0.975]];
    for (const side of sides) {
      const row = steps.map(([x, v]) => [side * (x + 0.003), low + (high - low) * v, z - 0.045 * (1 - v)]);
      const edge = ([x, y, d]) => [x, y, d + 0.007];
      for (let k = 1; k < row.length; k++) {
        matte.quad(0x282c33, row[k - 1], row[k], edge(row[k]), edge(row[k - 1]), side < 0);
      }
    }
  }
}

function wheelPair({ matte, shiny, style }, z, outside, radius, width, open = false) {
  for (const side of sides) {
    // Rounded shoulders and a pair of bright annular highlights suggest wheels
    // spinning at speed without requiring separate wheel transforms.
    const tireProfile = [
      [0, -width], [radius * 0.89, -width], [radius, -width + 0.035],
      [radius, -0.035], [radius * 0.964, -0.007], [radius * 0.83, 0], [radius * 0.6, -0.006],
    ].map(([r, d]) => new THREE.Vector2(r, d));
    matte.add(new THREE.LatheGeometry(tireProfile, 20).rotateZ(-side * Math.PI / 2)
      .translate(side * outside, radius, z), 0x141619);
    function band(inner, outer, depth, tint) {
      shiny.add(new THREE.RingGeometry(radius * inner, radius * outer, 20)
        .rotateY(side * Math.PI / 2).translate(side * (outside + depth), radius, z), tint);
    }
    const truck = radius > 0.45;
    const sport = style === 'sport';
    const steel = style === 'van' || truck;
    const rim = steel ? 0.595 : sport ? 0.77 : style === 'suv' ? 0.7 : open ? 0.75 : 0.665;
    band(0, rim, 0.003, open ? 0x292c33 : 0x23272b);
    band(rim - 0.045, rim, 0.006, open ? 0x65696c : silver);
    band(0, 0.17, 0.016, open ? 0xd8dbe2 : 0x999faa);
    if (open) band(0.794, 0.839, 0.004, 0xffc539);
    else if (steel) {
      band(0.175, rim - 0.065, 0.009, 0x879099);
      band(0, 0.19, 0.017, charcoal);
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        shiny.add(new THREE.CircleGeometry(radius * 0.083, 6)
          .rotateY(side * Math.PI / 2)
          .translate(side * (outside + 0.012), radius + Math.cos(a) * radius * 0.41,
            z + Math.sin(a) * radius * 0.41), black);
      }
    }
    else {
      // Machined split spokes with a darker bevel and a recessed brake rotor.
      band(0.24, rim - 0.15, 0.004, sport ? 0x44484c : 0x64666a);
      if (sport) matte.box(0xd22216, side * (outside + 0.006), radius, z + 0.157, 0.006, 0.149, 0.052);
      const point = (r, a, depth) => [side * (outside + depth),
        radius + radius * r * Math.cos(a), z + radius * r * Math.sin(a)];
      const count = sport ? 7 : style === 'suv' ? 6 : 5;
      const single = style === 'car' || style === 'suv';
      for (let i = 0; i < count; i++) {
        const a = i * Math.PI * 2 / count;
        const root = point(0.13, a - 0.29, 0.015);
        const elbow = point(0.37, a + 0.12, 0.021);
        shiny.quad(0x9ca5af, root, point(0.36, a - 0.13, 0.021), elbow,
          point(0.13, a + 0.29, 0.015), side < 0);
        if (single) {
          const offset = style === 'suv' ? 0.08 : -0.02;
          shiny.quad(0xdde1e7, point(0.33, a - 0.14, 0.02),
            point(rim, a + offset - 0.085, 0.008), point(rim, a + offset + 0.139, 0.008),
            point(0.33, a + 0.124, 0.02), side < 0);
          shiny.quad(0x505357, point(0.33, a + 0.121, 0.02),
            point(rim, a + offset + 0.135, 0.008), point(rim, a + offset + 0.19, 0.006),
            point(0.33, a + 0.23, 0.008), side < 0);
        } else for (const sign of sides) {
          const left = point(0.31, a - 0.11, 0.019);
          const right = point(0.31, a + 0.12, 0.019);
          const b = a + sign * (sport ? 0.155 : 0.23);
          const p = point(rim - 0.02, b - 0.055, 0.008);
          const q = point(rim - 0.02, b + 0.056, 0.008);
          shiny.quad(sport ? 0x7d848d : sign > 0 ? 0xe7ebef : 0xb4bdc7, left, p, q, right, side < 0);
          shiny.quad(0x53585e, right, q, point(rim - 0.025, b + 0.104, 0.005),
            point(0.31, a + 0.19, 0.008), side < 0);
        }
        shiny.quad(0x24282d, point(0.10, a - 0.16, 0.018), point(0.145, a - 0.16, 0.018),
          point(0.145, a + 0.16, 0.018), point(0.10, a + 0.16, 0.018), side < 0);
      }
    }
  }
}

function plate({ matte, style }, y, z) {
  const facing = Math.sign(z);
  matte.box(black, 0, y, z, 0.55, 0.135, 0.025);
  function stamp(color, x, dy, width, height, offset) {
    const left = facing * (x - width / 2);
    const right = facing * (x + width / 2);
    const top = y + dy + height / 2;
    const bottom = top - height;
    const depth = z + facing * offset;
    matte.quad(color, [left, bottom, depth], [right, bottom, depth], [right, top, depth], [left, top, depth]);
  }
  stamp(0xf8f8ef, 0, 0, 0.52, 0.115, 0.016);
  stamp(0x0d489f, -0.237, 0, 0.044, 0.115, 0.02);
  // National seal, registration stamp and per-model raised plate lettering.
  stamp(white, -0.237, -0.022, 0.013, 0.017, 0.021);
  stamp(0xe9c243, -0.237, 0.021, 0.016, 0.011, 0.021);
  stamp(0xd19d3a, -0.064, 0.021, 0.025, 0.024, 0.021);
  stamp(0x515359, -0.064, -0.014, 0.029, 0.028, 0.021);
  stamp(0xdbe1df, -0.064, -0.014, 0.017, 0.017, 0.022);
  const digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
  const serial = { wagon: 728, suv: 346, van: 482, truck: 619, sport: 916 }[style] || 875;
  const code = [0x71, 0x73, 0, 0x76, 0x38, ...String(serial).split('').map(n => digits[n])];
  for (const [i, bars] of code.entries()) {
    const x = (i - 3.5) * 0.054 + 0.018;
    for (let bit = 0; bit < 7; bit++) {
      if (!(bars & (1 << bit))) continue;
      const dx = [0, 1, 1, 0, -1, -1, 0][bit] * 0.016;
      const dy = [2, 1, -1, -2, -1, 1, 0][bit] * 0.018;
      stamp(black, x + dx, dy, dx ? 0.009 : 0.034, dx ? 0.038 : 0.009, 0.02);
    }
  }
}

// Warm perimeter falloff is part of the existing lamp batch. The front-facing
// fans disappear by backface culling when following a car in our own lane.
function headlightGlow(lights, x, y, z, scale = 1) {
  lights.alpha ??= [];
  for (const [radius, height, strength] of [[0.414, 0.226, 0.45], [0.549, 0.054, 0.43]]) {
    const offset = lights.positions.length / 3;
    lights.positions.push(x, y, z);
    lights.colors.push(1, 0.91, 0.72);
    lights.alpha[offset] = strength;
    for (let i = 0; i < 16; i++) {
      const angle = -Math.PI * i / 8;
      lights.positions.push(x + radius * scale * Math.cos(angle), y + height * scale * Math.sin(angle), z);
      lights.colors.push(1, 0.655, 0.285);
      lights.alpha[offset + i + 1] = 0;
      lights.indices.push(offset, offset + i + 1, offset + (i + 1) % 16 + 1);
    }
  }
}

function frontFascia(parts, w, l, sport, wagon) {
  const { shiny, matte, lights } = parts;
  const z = -l - 0.024;
  const top = sport ? 0.512 : 0.708;
  const low = sport ? 0.213 : 0.302;
  const grilleWidth = wagon ? 0.47 : 0.429;
  const baseWidth = wagon ? 0.389 : 0.52;
  matte.quad(black, [-grilleWidth, top, z], [grilleWidth, top, z],
    [baseWidth, low, z], [-baseWidth, low, z]);
  for (let row = 0; row < 5; row++) {
    const f = (row + 0.5) / 5;
    const width = grilleWidth + (baseWidth - grilleWidth) * f;
    shiny.box(row === 0 ? silver : 0x555d64, 0, top + (low - top) * f, z - 0.007,
      width * 1.99, row === 0 ? 0.024 : 0.012, 0.008);
  }
  shiny.oval(silver, 0, top - 0.06, z - 0.019, 0.057, 0.057, 0.012);
  matte.oval(charcoal, 0, top - 0.06, z - 0.029, 0.037, 0.037, 0.008);
  plate(parts, low + (sport ? 0.109 : 0.158), z - 0.022);
  matte.box(black, 0, low - 0.038, -l + 0.052, w * 1.531, 0.068, 0.15);
  shiny.box(0x93989b, 0, low - 0.057, z - 0.006, w * 1.539, 0.013, 0.014);
  for (const side of sides) {
    const inner = side * grilleWidth;
    const outer = side * w * 0.892;
    const tip = top + (sport ? 0.124 : 0.085);
    shiny.quad(0x222a30, [inner, top + 0.021, z], [outer, tip, z + 0.057],
      [outer * 0.955, tip - 0.179, z + 0.023], [inner, top - 0.112, z], side < 0);
    lights.quad(0xfffbe6, [inner, top, z - 0.015], [outer, tip - 0.021, z + 0.032],
      [outer * 0.98, tip - 0.07, z + 0.018], [inner, top - 0.03, z - 0.014], side < 0);
    lights.box(white, side * w * 0.68, top - 0.043, z - 0.012, 0.22, 0.074, 0.017);
    lights.box(0xffe6c6, side * w * 0.789, top - 0.025, z + 0.003, 0.037, 0.096, 0.017);
    headlightGlow(lights, side * w * 0.683, top - 0.036, z - 0.052);
    matte.box(black, side * w * 0.696, low + 0.061, z + 0.024, 0.242, 0.153, 0.072);
    shiny.box(0x778490, side * w * 0.696, low + 0.036, z - 0.015, 0.2, 0.017, 0.007);
    shiny.rod(0x63686d, [side * baseWidth, low, z], [inner, top, z - 0.004], 0.012);
  }
}

function rearSignal({ indicator }, x, y, z) {
  const core = new THREE.BoxGeometry(0.31, 0.079, 0.02).translate(x, y, z);
  indicator.add(core, 0xffb335);
  // Vertex falloff avoids a separate texture and sprite draw call per car.
  for (const [width, height, strength] of [[0.395, 0.217, 0.28], [0.806, 0.043, 0.16]]) {
    const offset = indicator.positions.length / 3;
    indicator.positions.push(x, y, z + 0.014);
    indicator.colors.push(strength, strength * 0.145, 0.002);
    const count = 18;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      indicator.positions.push(x + Math.cos(a) * width, y + Math.sin(a) * height, z + 0.014);
      indicator.colors.push(0, 0, 0);
      indicator.indices.push(offset, offset + i + 1, offset + (i + 1) % count + 1);
    }
  }
}

// Bowed rear glazing, ceramic surround and heating wires. Small accents
// stay in the shared close-range batches and use the exact roof rake.
function rearScreen({ matte, shiny }, roofZ, roofY, baseZ, baseY, wiper) {
  function surface(u, t, offset = 0) {
    const bow = (1 - u * u) * 0.016 + offset;
    return [u * (0.607 + t * 0.078), roofY + (baseY - roofY) * t + bow,
      roofZ + (baseZ - roofZ) * t + bow];
  }
  function strip(batch, color, a, b, offset, width) {
    for (let k = -2; k < 2; k++) {
      const u = k * width / 2, v = (k + 1) * width / 2;
      batch.quad(color, surface(u, b, offset), surface(v, b, offset),
        surface(v, a, offset), surface(u, a, offset));
    }
  }
  strip(matte, black, 0, 1, 0, 1.024);
  strip(shiny, 0x182732, 0.04, 0.961, 0.004, 0.985);
  for (let i = 1; i < 10; i++) strip(matte, 0x5c5350, i / 10, i / 10 + 0.006, 0.006, 0.957);
  if (wiper) {
    matte.rod(black, surface(0, 0.948, 0.017), surface(0.52, 0.829, 0.017), 0.013);
    matte.rod(black, surface(0.145, 0.834, 0.022), surface(0.85, 0.834, 0.022), 0.012);
  }
}

// A stepped press around the registration plate and a narrow liftgate seam.
function hatch({ matte, shiny, paint }, z, center, top, half, sport) {
  const lip = center + 0.084;
  for (const side of sides) {
    const point = (x, y, d) => [side * x, y, z + d];
    if (!sport) {
      paint.quad(0x9ca1aa, point(0.283, center - 0.075, 0.004), point(0.355, center - 0.095, 0.01),
        point(0.393, lip, 0.016), point(0.283, lip, 0.005), side < 0);
      matte.rod(0x292c30, point(half, top, 0.004), point(half - 0.041, center - 0.082, 0.004), 0.005, 4);
      matte.rod(0x292c30, point(half - 0.041, center - 0.082, 0.004), point(0.509, center - 0.107, 0.004), 0.005, 4);
      matte.box(0x292c30, side * 0.255, center - 0.107, z + 0.004, 0.515, 0.008, 0.009);
      shiny.box(0xd5d7d9, side * 0.18, lip, z + 0.022, 0.065, 0.012, 0.021);
    }
    for (const x of [0.273, 0.536]) {
      matte.box(0x33373b, side * x, center - 0.15, z + 0.007, 0.019, 0.019, 0.013);
    }
  }
}

// Taper the rear lens into the quarter panel. Each body shape has a distinct
// light signature visible from a distance, and stepped optics at close range.
function tailGuide({ shiny, lights }, side, width, y, z, wagon, sport) {
  const p = (x, h, d) => [x * width * side, y + h, z + d];
  function band(batch, color, x1, x2, lower, upper, rise, d, wrap = 0) {
    batch.quad(color, p(x1, lower, d), p(x2, lower + rise, d - wrap),
      p(x2, upper + rise, d - wrap), p(x1, upper, d), side < 0);
  }
  const pitch = wagon ? -0.024 : 0.031;
  const tip = sport ? 0.89 : 0.891;
  const inner = wagon ? 0.26 : sport ? 0.4 : 0.335;
  band(shiny, 0x3f0714, inner - 0.035, tip, -0.067, 0.071, pitch, 0.02);
  band(shiny, 0x591021, tip, 0.994, -0.067 + pitch, 0.071 + pitch, 0.017, 0.02, 0.134);
  band(lights, 0xff293a, inner, tip, 0.025, 0.051, pitch, 0.027);
  band(lights, 0xff9b86, inner, tip, 0.036, 0.043, pitch, 0.031);
  band(lights, 0xec1026, tip, 0.999, 0.024 + pitch, 0.052 + pitch, 0.017, 0.027, 0.132);
  for (let j = 0; j < (sport ? 5 : 3); j++) {
    const x = tip - 0.08 - j * (sport ? 0.075 : 0.101);
    const h = pitch * (x - inner) / (tip - inner);
    const skew = wagon ? 0 : 0.024;
    lights.quad(0xf40c20, p(x, h - 0.052, 0.029), p(x + 0.047, h - 0.052, 0.029),
      p(x + 0.047 + skew, h + 0.013, 0.029), p(x + skew, h + 0.013, 0.029), side < 0);
  }
  if (!sport) band(lights, 0xff3445, inner + 0.052, tip, -0.053, -0.038, pitch, 0.028);
}

function roadCar(parts, sport, wagon) {
  const { paint, matte, shiny, lights } = parts;
  const w = sport ? 1 : 0.93;
  const l = sport ? 2.35 : 2.30;
  const sill = sport ? 0.13 : 0.19;
  const belt = sport ? 0.796 : 0.977;
  const roof = sport ? 1.206 : wagon ? 1.513 : 1.435;
  const roofEnd = sport ? 0.457 : wagon ? 1.603 : 0.789;
  const glassEnd = wagon ? 2.09 : sport ? 1.48 : 1.811;
  const roofWidth = sport ? 0.584 : 0.676;

  fenders(parts, [
    [-l, w * 0.79, sill + 0.095, belt - (sport ? 0.295 : 0.23)],
    [-l + 0.12, w * 0.935, sill + 0.03, belt - (sport ? 0.255 : 0.185)],
    [-l + 0.38, w * 0.99, sill, belt - (sport ? 0.183 : 0.114)],
    [-1.47, w, sill, belt - 0.046, w * 0.841],
    [-0.88, w * 0.978, sill, belt],
    [0.50, w * (sport ? 0.924 : 0.97), sill, belt + 0.015],
    [1.43, w, sill, belt + (sport ? 0.127 : 0.055), w * 0.865],
    [l - 0.34, w * 0.995, sill + 0.015, belt + 0.05],
    [l - 0.11, w * 0.95, sill + 0.047, belt + 0.04],
    [l - 0.025, w * 0.902, sill + 0.071, belt + 0.018],
    [l, w * 0.86, sill + 0.095, belt - 0.036],
  ], 0.336, 0.345);
  // Greenhouse and roof lid follow the same shoulder line.
  shiny.hull(windowTint, [
    [sport ? -1.392 : -1.23, w * 0.83, belt - 0.08, belt - 0.005],
    [-1.04, w * 0.9, belt - 0.06, belt + 0.076],
    [-0.32, roofWidth + 0.13, belt - 0.04, roof - 0.053, roofWidth],
    [-0.08, roofWidth + 0.14, belt - 0.04, roof - 0.008, roofWidth],
    [roofEnd, roofWidth + 0.14, belt - 0.025, roof - 0.046, roofWidth - 0.03],
    [glassEnd, w * 0.835, belt - 0.02, belt + (sport ? 0.135 : 0.06)],
  ]);
  paint.hull(white, [
    [-0.37, roofWidth - 0.03, roof - 0.09, roof - 0.044],
    [-0.07, roofWidth + 0.02, roof - 0.052, roof + 0.018],
    [roofEnd - 0.2, roofWidth, roof - 0.047, roof + 0.012],
    [roofEnd + 0.085, roofWidth - 0.02, roof - 0.105, roof - 0.033],
  ]);
  matte.box(charcoal, 0, sill, 0, 1.62, 0.084, 3.59);
  frontFascia(parts, w, l, sport, wagon);
  matte.box(charcoal, 0, sill + 0.115, l, w * 1.63, 0.16, 0.025);
  matte.box(black, 0, belt - 0.167, l + 0.001, sport ? 1.72 : 1.45, sport ? 0.202 : 0.052, 0.022);
  if (sport) {
    matte.box(black, 0, 0.97, 2.18, 1.82, 0.036, 0.22, -0.14);
    shiny.box(0x282e37, 0, 0.889, 1.743, 1.196, 0.031, 0.744, 0.143);
    for (let i = 0; i < 6; i++) {
      matte.box(black, 0, 0.96 - 0.014 * i, 1.47 + i * 0.098, 1.14, 0.034, 0.071, 0.32);
    }
    lights.box(red, 0, belt - 0.108, l + 0.02, 1.68, 0.022, 0.01);
    matte.box(charcoal, 0, 0.423, l, 1.375, 0.166, 0.034);
    for (let i = -3; i <= 3; i++) matte.box(black, i * 0.122, 0.19, 2.25, 0.023, 0.147, 0.22);
  } else {
    shiny.oval(silver, 0, belt - 0.167, l + 0.013, 0.061, 0.053, 0.014);
    shiny.box(silver, 0, sill + 0.235, l, 1.49, 0.017, 0.02);
    matte.box(0x32353a, 0, belt - 0.29, l + 0.003, 0.684, 0.028, 0.046);
    paint.box(white, 0, belt + 0.019, l - 0.059, 1.553, 0.043, 0.137, -0.105);
    if (wagon) {
      matte.box(black, 0, roof - 0.067, roofEnd + 0.111, 1.244, 0.05, 0.164);
      lights.box(red, 0, roof - 0.067, roofEnd + 0.195, 0.416, 0.019, 0.012);
    }
  }
  for (const side of sides) {
    const x = side * w;
    paint.rod(white, [x * 0.896, belt - 0.024, -1.087], [side * roofWidth, roof - 0.063, -0.326], 0.042);
    paint.rod(white, [x * 0.81, belt + (sport ? 0.081 : 0.043), glassEnd], [side * roofWidth, roof - 0.068, roofEnd], 0.061, 8);
    if (!sport) {
      matte.rod(black, [side * 0.815, belt + 0.031, wagon ? 1.15 : 0.994],
        [side * 0.79, roof - 0.11, wagon ? 1.035 : 0.801], wagon ? 0.026 : 0.016);
      shiny.rod(silver, [x * 0.87, belt + 0.022, -1.085], [side * 0.748, roof - 0.051, -0.304], 0.011);
      shiny.rod(silver, [side * 0.748, roof - 0.051, -0.304], [side * 0.739, roof - 0.063, roofEnd], 0.01);
    }
    matte.rod(black, [side * (roofWidth + 0.14), belt, 0.19], [side * (roofWidth + 0.125), roof - 0.1, 0.19], 0.039);
    shiny.rod(silver, [x * 0.905, belt - 0.02, -1.01], [x * 0.89, belt + 0.037, glassEnd - 0.12], 0.011);
    matte.rod(black, [x * 0.87, belt, -0.90], [x * 1.089, belt + 0.087, -0.945], 0.025);
    paint.oval(white, x * 1.065, belt + 0.102, -0.954, 0.12, 0.064, 0.093);
    shiny.oval(0x667488, x * 1.065, belt + 0.102, -0.899, 0.107, 0.047, 0.04);
    if (sport) {
      matte.box(black, side * 0.47, 0.89, 2.18, 0.054, 0.195, 0.088);
      matte.box(black, side * 0.9, 0.969, 2.18, 0.022, 0.14, 0.25);
      matte.box(black, side * 0.956, 0.193, 0, 0.102, 0.073, 2.079);
      matte.quad(black, [side * 0.952, 0.277, 0.695], [side * 0.955, 0.662, 0.048],
        [side * 0.986, 0.736, 1.056], [side * 0.965, 0.316, 0.955], side < 0);
      paint.rod(white, [side * 0.966, 0.267, 0.645], [side * 0.966, 0.652, 0.024], 0.037);
      for (const z of [-1.392, 1.408]) {
        paint.oval(white, side * 0.843, z < 0 ? 0.657 : 0.813, z, 0.144, 0.116, 0.531);
      }
      for (const x of [0.488, 0.694]) {
        shiny.oval(silver, side * x, 0.417, l + 0.022, 0.083, 0.067, 0.021);
        matte.oval(black, side * x, 0.417, l + 0.04, 0.068, 0.052, 0.018);
      }
    } else {
      for (const z of [-0.035, 0.928]) shiny.box(silver, x * 0.973, 0.838, z, 0.022, 0.026, 0.18);
      shiny.box(0x686b70, x * 0.973, 0.304, 0, 0.053, 0.022, 2.152);
      lights.box(0xe82921, x * 0.724, 0.48, l + 0.005, 0.183, 0.019, 0.011);
      if (wagon) shiny.rod(silver, [x * 0.627, roof + 0.022, -0.17], [x * 0.623, roof + 0.016, 1.575], 0.022);
    }
    tailGuide(parts, side, w, belt - 0.158, l, wagon, sport);
    if (!sport) {
      shiny.oval(silver, x * 0.636, sill + 0.12, l + 0.014, 0.119, 0.054, 0.021);
      matte.oval(black, x * 0.636, sill + 0.12, l + 0.028, 0.098, 0.041, 0.017);
    }
  }
  if (!sport) rearScreen(parts, roofEnd + 0.025, roof - 0.045, glassEnd, belt + 0.06, wagon);
  hatch(parts, l, belt - 0.38, belt - 0.035, 0.675, sport);
  plate(parts, belt - 0.38, l + (sport ? 0.027 : 0.011));
  rearSignal(parts, w * 0.695, belt - 0.16, l + 0.052);
  wheelPair(parts, -1.406, w + 0.017, 0.336, 0.232);
  wheelPair(parts, 1.408, w + 0.017, 0.345, sport ? 0.31 : 0.237);
}

function curtainSide({ matte, shiny, paint, lights }, side) {
  const start = -5.38;
  const end = 8.101;
  const straps = 20;
  const pitch = (end - start) / straps;
  const outward = side < 0;
  const depths = [1.223, 1.266, 1.251, 1.272, 1.223];
  const shades = [0xd6d7da, 0xeeede8, 0xf0f0ee, 0xdfded9];
  const heights = [1.179, 1.555, 3.557, 3.903];
  for (let i = 0; i < straps; i++) {
    const z = start + i * pitch;
    for (let j = 0; j < 4; j++) {
      const fold = (column, row) => {
        const offset = column % 4 === 0 ? 0 : 0.081 * Math.sin(i * 1.73 + row + column);
        const x = depths[column] - (row === 0 || row === 3 ? 0.02 : 0);
        return [side * x, heights[row], z + column * pitch / 4 + offset];
      };
      for (let row = 0; row < 3; row++) {
        matte.quad(shades[j], fold(j, row), fold(j, row + 1),
          fold(j + 1, row + 1), fold(j + 1, row), outward);
      }
    }
    const x = side * 1.273;
    matte.quad(charcoal, [x, 1.163, z - 0.032], [x, 1.502, z - 0.032],
      [x, 1.502, z + 0.032], [x, 1.163, z + 0.032], outward);
    shiny.box(0x9ca3aa, side * 1.279, 1.296, z, 0.027, 0.091, 0.081);
    if (i % 2 === 0) lights.box(0xffa628, side * 1.281, 1.101, z + 0.14, 0.019, 0.065, 0.158);
  }
  for (const z of [start, end]) matte.box(0x71777e, side * 1.258, 2.535, z, 0.049, 2.783, 0.086);
  matte.box(0xc3c6c7, side * 1.263, 1.118, 1.367, 0.023, 0.106, 13.54);
  matte.box(0x343b44, side * 1.267, 3.854, 1.367, 0.03, 0.112, 13.54);

  // Two swept livery bands with a slim pinstripe below the curtain rail.
  for (const [material, tint, y, height] of [
    [matte, 0x25445e, 2.066, 0.307], [matte, 0xd89032, 1.964, 0.069], [paint, white, 3.682, 0.104],
  ]) {
    const x = side * 1.276;
    const rise = y > 3 ? 0 : 0.74;
    const points = [[-5.31, y], [-1.242, y], [0.549, y + rise], [8.037, y + rise]];
    for (let k = 1; k < points.length; k++) {
      const [a, u] = points[k - 1];
      const [b, v] = points[k];
      material.quad(tint, [x, u, a], [x, u + height, a], [x, v + height, b], [x, v, b], outward);
    }
  }
}

// Shared wheelbase and collision envelope, distinct upper bodies. The distant
// model uses the same profile stations to avoid a visible roofline jump.
function tallBody({ paint, matte, shiny }, van, color, reduced) {
  const hood = van ? 0.929 : 0.993;
  const belt = van ? 1.071 : 1.117;
  const base = [
    [-2.30, 0.78, 0.298, hood - 0.055], [-2.186, 0.898, 0.244, hood],
    [-1.479, 0.93, 0.223, belt - 0.047], [-0.672, 0.911, 0.228, belt],
    [1.435, 0.93, 0.225, belt + 0.037], [2.149, 0.915, 0.259, belt + 0.044],
    [2.294, 0.848, 0.312, belt + 0.007],
  ];
  if (reduced) paint.hull(color, base, true);
  else {
    const radius = van ? 0.341 : 0.394;
    fenders({ paint, matte }, base, radius, radius, true);
  }
  if (van) {
    shiny.hull(windowTint, [
      [-1.582, 0.808, 0.979, 1.031], [-1.418, 0.882, 1.02, 1.188],
      [-0.764, 0.862, 1.036, 1.803], [-0.473, 0.859, 1.034, 1.858],
      [0.238, 0.865, 1.055, 1.876],
    ], reduced);
    paint.hull(color, [
      [0.198, 0.862, 1.043, 1.897], [0.321, 0.894, 1.037, 1.929],
      [2.035, 0.894, 1.054, 1.926], [2.207, 0.863, 1.052, 1.907],
      [2.273, 0.818, 1.046, 1.836],
    ], reduced);
    paint.hull(color, [
      [-0.875, 0.721, 1.743, 1.776], [-0.632, 0.786, 1.785, 1.895],
      [-0.303, 0.805, 1.819, 1.934], [0.388, 0.817, 1.833, 1.938],
    ], reduced);
    matte.box(0x272d32, 0, 0.363, 2.238, 1.774, 0.229, 0.147);
    matte.box(0x303235, 0.128, 1.141, 2.293, 0.023, 1.337, 0.016);
    matte.box(charcoal, 0, 1.806, 2.275, 1.521, 0.022, 0.019);
    matte.box(charcoal, 0, 0.868, 2.292, 0.711, 0.076, 0.049);
  } else {
    shiny.hull(windowTint, [
      [-1.204, 0.8, 1.024, 1.104], [-1.035, 0.854, 1.037, 1.202],
      [-0.34, 0.832, 1.061, 1.658, 0.691], [-0.101, 0.846, 1.068, 1.713, 0.712],
      [1.228, 0.847, 1.09, 1.694, 0.711], [1.659, 0.828, 1.102, 1.603, 0.674],
      [2.191, 0.796, 1.113, 1.163],
    ], reduced);
    matte.hull(0x15191e, [
      [-0.385, 0.694, 1.615, 1.649], [-0.114, 0.724, 1.655, 1.738],
      [1.288, 0.722, 1.629, 1.717], [1.772, 0.711, 1.59, 1.655],
    ], reduced);
    matte.box(charcoal, 0, 1.009, 2.278, 1.69, 0.165, 0.061);
    matte.box(charcoal, 0, 0.374, 2.246, 1.748, 0.191, 0.137);
    shiny.box(silver, 0, 0.312, 2.307, 1.311, 0.088, 0.045);
  }
  matte.box(charcoal, 0, 0.244, 0, 1.674, 0.101, 3.211);
  matte.box(black, 0, 0.633, -2.296, van ? 1.246 : 0.991, van ? 0.358 : 0.524, 0.045);
}

function tallCar(parts, van) {
  const { paint, matte, shiny, lights } = parts;
  tallBody(parts, van, white, false);
  const belt = van ? 1.071 : 1.117;
  const radius = van ? 0.341 : 0.394;
  const lampHeight = van ? 0.755 : 0.836;
  const plateHeight = van ? 0.736 : 0.771;
  plate(parts, plateHeight, 2.306);
  plate(parts, 0.515, -2.335);
  matte.box(0x202327, 0, 0.341, -2.273, 1.686, 0.183, 0.112);
  shiny.box(silver, 0, 0.279, -2.329, 1.386, 0.026, 0.021);
  if (van) {
    for (const y of [0.624, 0.701, 0.779]) shiny.box(0x989da1, 0, y, -2.322, 1.129, 0.018, 0.012);
    lights.box(red, 0, 1.852, 2.272, 0.351, 0.037, 0.022);
    matte.box(black, -0.116, 1.01, 2.301, 0.218, 0.049, 0.033);
    for (const [x, width] of [[-0.296, 0.758], [0.426, 0.493]]) {
      matte.box(0x333943, x, 1.445, 2.277, width, 0.568, 0.012);
      shiny.box(0x1b2b35, x, 1.445, 2.285, width - 0.044, 0.533, 0.011);
      matte.box(0x272d33, x, 1.197, 2.299, width * 0.71, 0.024, 0.016);
      lights.box(0x9c2121, x, 0.38, 2.315, 0.192, 0.032, 0.009);
    }
    for (const x of [-0.726, 0.726]) matte.box(charcoal, x, 1.151, 2.295, 0.016, 1.338, 0.016);
  } else {
    for (let i = -6; i <= 6; i++) shiny.box(0x737982, 0.073 * i, 0.711, -2.324, 0.019, 0.344, 0.011);
    shiny.box(silver, 0, 0.889, -2.327, 1.026, 0.024, 0.026);
    shiny.oval(silver, 0, 1.011, 2.316, 0.061, 0.049, 0.015);
    matte.box(black, 0, 0.867, 2.301, 0.588, 0.038, 0.031);
    rearScreen(parts, 1.693, 1.596, 2.192, 1.163, true);
    hatch(parts, 2.295, plateHeight, 1.114, 0.712, false);
    matte.box(black, 0, 1.604, 1.745, 1.368, 0.042, 0.211, 0.082);
    lights.box(red, 0, 1.629, 1.778, 0.411, 0.025, 0.018);
  }
  shiny.oval(silver, 0, 0.724, -2.343, 0.067, 0.065, 0.017);
  for (const side of sides) {
    const screenBase = van ? -1.517 : -1.157;
    const mirrorZ = screenBase + 0.218;
    paint.rod(white, [side * 0.826, belt - 0.035, screenBase],
      [side * 0.736, van ? 1.812 : 1.666, van ? -0.701 : -0.333], 0.051);
    matte.rod(black, [side * 0.831, belt, mirrorZ], [side * 0.98, belt + 0.124, mirrorZ], 0.038);
    matte.oval(charcoal, side * 1.013, belt + 0.134, mirrorZ, 0.132, van ? 0.116 : 0.067, 0.088);
    shiny.oval(0x6c7985, side * 1.014, belt + 0.134, mirrorZ + 0.058, 0.109, van ? 0.096 : 0.051, 0.038);
    matte.box(charcoal, side * 0.91, 0.304, 0, 0.047, 0.136, 2.111);
    shiny.box(0x9ea5ae, side * 0.937, 0.275, 0, 0.015, 0.029, 2.027);
    matte.box(black, side * 0.69, lampHeight, -2.303, 0.413, 0.136, 0.042);
    lights.box(0xfff3db, side * 0.664, lampHeight, -2.329, 0.23, 0.065, 0.014);
    lights.box(white, side * 0.698, lampHeight + 0.052, -2.33, 0.371, 0.026, 0.014);
    lights.box(white, side * 0.858, lampHeight - 0.01, -2.33, 0.026, 0.136, 0.014);
    headlightGlow(lights, side * 0.68, lampHeight, -2.36);
    matte.box(0x171b22, side * 0.711, 0.466, -2.291, 0.209, 0.217, 0.063);
    shiny.box(silver, side * 0.715, 0.402, -2.325, 0.151, 0.019, 0.014);
    lights.box(0xffefd4, side * 0.734, 0.536, -2.329, 0.107, 0.022, 0.009);
    if (van) {
      // Stamped cargo panel, sliding door guide, split rear doors and hinges.
      matte.box(0x34383b, side * 0.925, 0.613, 0.139, 0.023, 0.091, 1.969);
      matte.box(charcoal, side * 0.916, 1.005, 1.549, 0.024, 0.038, 1.279);
      matte.box(charcoal, side * 0.903, 1.233, 0.221, 0.016, 1.092, 0.012);
      matte.box(charcoal, side * 0.903, 1.233, 1.326, 0.016, 1.092, 0.012);
      matte.box(charcoal, side * 0.915, 0.933, 0.037, 0.021, 0.042, 0.17);
      matte.box(charcoal, side * 0.915, 0.933, 0.394, 0.021, 0.042, 0.17);
      matte.box(0x34383b, side * 0.91, 0.94, 1.684, 0.037, 0.038, 0.484);
      for (const x of [0.18, 0.45, 0.673]) {
        paint.rod(white, [side * x, 1.933, -0.298], [side * x, 1.923, 1.944], 0.017);
      }
      paint.quad(0xdadada, [side * 0.899, 1.19, 0.283], [side * 0.899, 1.737, 0.283],
        [side * 0.899, 1.737, 1.263], [side * 0.899, 1.19, 1.263], side < 0);
      shiny.box(0x521723, side * 0.804, 1.12, 2.276, 0.113, 0.703, 0.079);
      for (const y of [0.881, 1.017, 1.322, 1.413]) lights.box(red, side * 0.804, y, 2.318, 0.084, 0.074, 0.017);
      lights.box(0xffddbc, side * 0.804, 1.184, 2.32, 0.071, 0.061, 0.014);
      for (const y of [0.671, 1.65]) shiny.box(0x888a90, side * 0.728, y, 2.305, 0.135, 0.049, 0.025);
    } else {
      for (const z of [0.178, 1.011]) {
        matte.rod(black, [side * 0.848, 1.106, z], [side * 0.792, 1.63, z - 0.066], 0.045);
        shiny.box(silver, side * 0.919, 0.935, z - 0.197, 0.028, 0.023, 0.163);
      }
      shiny.rod(silver, [side * 0.848, 1.099, -1.048], [side * 0.84, 1.145, 1.92], 0.015);
      shiny.rod(silver, [side * 0.653, 1.737, -0.177], [side * 0.651, 1.718, 1.428], 0.021);
      paint.rod(white, [side * 0.747, 1.632, 1.482], [side * 0.805, 1.131, 2.115], 0.093);
      shiny.box(0x48111f, side * 0.777, 0.925, 2.297, 0.109, 0.308, 0.054);
      for (let j = 0; j < 4; j++) {
        const x = 0.35 + j * 0.106;
        lights.quad(0xff1a29, [side * x, 0.982, 2.326], [side * (x + 0.072), 0.982, 2.326],
          [side * (x + 0.097), 1.011, 2.326], [side * (x + 0.025), 1.011, 2.326], side < 0);
      }
      lights.box(red, side * 0.573, 1.034, 2.319, 0.471, 0.026, 0.013);
      lights.box(red, side * 0.791, 0.941, 2.329, 0.034, 0.222, 0.013);
      lights.box(0xff7954, side * 0.753, 0.964, 2.329, 0.014, 0.129, 0.013);
      lights.box(red, side * 0.702, 0.494, 2.303, 0.198, 0.025, 0.013);
      shiny.oval(silver, side * 0.647, 0.363, 2.327, 0.121, 0.058, 0.024);
      matte.oval(black, side * 0.647, 0.363, 2.346, 0.102, 0.043, 0.014);
    }
  }
  wheelPair(parts, -1.406, 0.945, radius, 0.231);
  wheelPair(parts, 1.408, 0.945, radius, 0.231);
  rearSignal(parts, van ? 0.779 : 0.666, van ? 1.183 : 1.007, 2.354);
}

function semi(parts) {
  const { paint, matte, shiny, lights } = parts;
  const enamel = 0xf1f1ee;
  matte.box(charcoal, 0, 0.846, -5.3, 1.84, 0.33, 5.57);
  matte.hull(enamel, [
    [-8.2, 1.06, 0.38, 2.92], [-8.01, 1.2, 0.31, 3.28],
    [-7.55, 1.239, 0.31, 3.65], [-6.91, 1.239, 0.31, 3.918],
    [-5.62, 1.225, 0.41, 3.96],
  ]);
  matte.box(black, 0, 2.421, -8.169, 2.224, 1.095, 0.213, 0.138);
  shiny.box(windowTint, 0, 2.437, -8.207, 2.107, 0.93, 0.168, 0.138);
  matte.box(0x242e39, 0, 2.927, -8.14, 2.277, 0.165, 0.306, 0.15);
  matte.box(0x1d2126, 0, 1.394, -8.2, 1.773, 0.86, 0.085);
  matte.box(black, 0, 0.668, -8.206, 1.479, 0.49, 0.077);
  for (let i = 0; i < 6; i++) {
    const upper = i >= 2;
    shiny.box(upper ? 0x888f97 : 0x51565b, 0, 0.502 + i * 0.225, -8.246,
      upper ? 1.734 : 1.408, upper ? 0.062 : 0.043, 0.032);
  }
  matte.box(0xd5d6d5, 0, 0.932, -8.253, 2.229, 0.113, 0.064);
  paint.box(white, 0, 1.811, -8.285, 2.194, 0.116, 0.062);
  matte.box(0x212933, 0, 0.355, -8.183, 2.198, 0.116, 0.167);
  shiny.oval(silver, 0, 1.554, -8.277, 0.164, 0.162, 0.042);
  matte.oval(charcoal, 0, 1.554, -8.306, 0.122, 0.121, 0.024);
  plate(parts, 0.663, -8.272);
  matte.box(0x4c5158, 0, 1.025, 1.37, 2.46, 0.216, 13.5);
  matte.box(enamel, 0, 2.523, 1.359, 2.371, 2.78, 13.527);
  matte.box(silver, 0, 3.939, 1.359, 2.55, 0.065, 13.617);
  matte.box(0x494e54, 0, 2.53, 8.127, 2.51, 2.784, 0.021);
  matte.box(0xbfc6cc, 0, 0.43, 8.035, 2.423, 0.162, 0.14);
  matte.box(silver, 0, 1.123, 8.147, 2.5, 0.047, 0.061);
  matte.box(0x8c979e, 0, 3.891, 8.162, 2.446, 0.083, 0.031);
  matte.box(0xb91d29, 0, 3.829, 8.175, 2.38, 0.033, 0.019);
  matte.box(0xd2d3d4, 0, 0.422, 8.096, 2.369, 0.062, 0.044);
  for (const side of sides) {
    curtainSide(parts, side);
    matte.box(black, side * 1.224, 2.382, -7.273, 0.042, 0.941, 1.492);
    shiny.box(windowTint, side * 1.244, 2.382, -7.273, 0.039, 0.842, 1.379);
    matte.box(charcoal, side * 1.255, 2.382, -6.901, 0.042, 0.908, 0.064);
    matte.box(charcoal, side * 1.248, 1.655, -6.696, 0.034, 0.07, 0.261);
    matte.box(black, side * 1.363, 2.461, -7.901, 0.172, 0.676, 0.234);
    matte.box(charcoal, side * 1.266, 2.735, -7.908, 0.303, 0.075, 0.08);
    shiny.box(0x272d32, side * 0.967, 0.664, -8.204, 0.455, 0.403, 0.131);
    lights.box(0xfff0d7, side * 0.959, 0.693, -8.277, 0.32, 0.117, 0.024);
    lights.box(white, side * 0.954, 0.809, -8.278, 0.41, 0.039, 0.022);
    lights.box(white, side * 1.138, 0.684, -8.276, 0.039, 0.264, 0.022);
    lights.box(0xffac37, side * 1.099, 0.532, -8.278, 0.126, 0.04, 0.022);
    lights.box(0xfff3d9, side * 0.979, 2.96, -8.309, 0.177, 0.046, 0.037);
    headlightGlow(lights, side * 0.961, 0.711, -8.33, 1.16);
    matte.rod(black, [side * 0.119, 1.985, -8.371], [side * 0.956, 2.066, -8.356], 0.015);
    for (const z of [-6.963, -3.584, 4.197, 5.406, 6.615]) {
      matte.add(new THREE.RingGeometry(0.511, 0.592, 14, 1, -0.126, Math.PI + 0.252)
        .rotateY(side * Math.PI / 2).translate(side * 1.255, 0.498, z), charcoal);
    }
    matte.box(0x555c63, side * 1.152, 0.705, -4.979, 0.189, 0.636, 1.544);
    matte.box(0x9d9fa1, side * 1.154, 0.664, -4.979, 0.201, 0.523, 1.411);
    for (const z of [-5.46, -4.5]) matte.box(charcoal, side * 1.245, 0.664, z, 0.033, 0.528, 0.072);
    for (const z of [-1.915, 0.419, 3.187]) matte.box(charcoal, side * 1.151, 0.721, z, 0.067, 0.626, 0.066);
    for (const y of [0.509, 0.766]) matte.box(silver, side * 1.186, y, 0.684, 0.091, 0.138, 5.5);
    matte.box(charcoal, side * 0.962, 0.476, 7.259, 0.56, 0.721, 0.093);
    matte.box(enamel, side * 0.618, 2.52, 8.143, 1.199, 2.695, 0.021);
    matte.box(0xb91d29, side * 1.199, 2.496, 8.167, 0.034, 2.692, 0.019);
    matte.box(0x25445e, side * 0.618, 2.959, 8.158, 1.125, 0.238, 0.006);
    matte.box(0xd89032, side * 0.618, 2.773, 8.158, 1.125, 0.052, 0.006);
    matte.box(0x30363d, side * 0.778, 0.646, 8.044, 0.119, 0.43, 0.098);
    for (const x of [0.172, 0.998]) {
      shiny.box(0x848991, side * x, 2.511, 8.176, 0.037, 2.727, 0.038);
      matte.box(charcoal, side * (x - 0.052), 1.347, 8.186, 0.163, 0.063, 0.037);
    }
    for (const y of [1.435, 2.103, 2.917, 3.618]) {
      matte.box(0x828992, side * 1.169, y, 8.171, 0.177, 0.084, 0.042);
    }
    matte.box(0xd32123, side * 0.632, 1.671, 8.16, 0.473, 0.154, 0.01);
    matte.box(0xffb628, side * 0.632, 1.671, 8.17, 0.384, 0.091, 0.01);
    lights.box(red, side * 1.162, 3.943, 8.164, 0.106, 0.049, 0.023);
    matte.box(black, side * 0.958, 0.809, 8.123, 0.565, 0.243, 0.128);
    for (let i = 0; i < 5; i++) {
      const x = side * (0.765 + 0.085 * i);
      lights.quad(red, [x, 0.763, 8.198], [x + side * 0.069, 0.763, 8.198],
        [x + side * 0.069, 0.864, 8.198], [x, 0.864, 8.198], side < 0);
    }
    for (const h of [1.907, 3.381]) {
      matte.box(0xb9c2ca, side * 0.618, h, 8.158, 1.141, 0.014, 0.008);
    }
    lights.box(0xffc898, side * 0.805, 0.816, 8.2, 0.051, 0.092, 0.018);
  }
  for (const z of [-6.963, -3.584, 4.197, 5.406, 6.615]) wheelPair(parts, z, 1.234, 0.498, 0.403);
  plate(parts, 0.81, 8.143);
  rearSignal(parts, 1.021, 0.817, 8.229);
}

function formula(parts) {
  const { paint, matte, shiny, lights } = parts;
  matte.hull(0x141820, [[-1.196, 0.665, 0.069, 0.141], [-0.782, 0.841, 0.056, 0.166],
    [0.735, 0.825, 0.056, 0.146], [1.731, 0.49, 0.061, 0.209]], true);
  paint.hull(white, [
    [-2.64, 0.103, 0.132, 0.263], [-1.77, 0.167, 0.192, 0.396],
    [-0.762, 0.342, 0.106, 0.587], [0.615, 0.371, 0.103, 0.586],
    [1.258, 0.319, 0.128, 0.52], [2.236, 0.151, 0.166, 0.42],
  ]);
  paint.hull(white, [
    [0.398, 0.193, 0.51, 0.996], [0.621, 0.238, 0.454, 1.021],
    [1.14, 0.211, 0.397, 0.81], [1.984, 0.136, 0.308, 0.5],
  ]);
  matte.box(charcoal, 0, 1.041, 0.576, 0.284, 0.044, 0.06);
  shiny.box(0xf4c933, 0, 1.067, 0.576, 0.177, 0.039, 0.054);
  shiny.rod(0x25282c, [0, 0.966, 0.724], [0, 0.556, 1.846], 0.043);
  shiny.rod(0x272b31, [0, 0.515, 1.839], [0, 0.515, 2.143], 0.092, 10);
  matte.rod(black, [0, 0.515, 2.137], [0, 0.515, 2.149], 0.071, 10);
  shiny.oval(black, 0, 0.848, 0.408, 0.139, 0.106, 0.077);
  matte.oval(black, 0, 0.588, 0.018, 0.272, 0.051, 0.485);
  shiny.oval(0xf1bd21, 0, 0.688, 0.147, 0.146, 0.164, 0.175);
  shiny.oval(black, 0, 0.711, 0.076, 0.154, 0.066, 0.122);
  matte.rod(black, [0, 0.56, -0.417], [0, 0.785, -0.313], 0.026);
  // Two rear wing planes and exposed diffuser strakes.
  matte.box(black, 0, 0.812, 2.436, 1.194, 0.058, 0.377, -0.23);
  paint.box(white, 0, 0.926, 2.589, 1.2, 0.075, 0.187, -0.471);
  shiny.box(0xf7f7f5, 0, 0.992, 2.665, 1.12, 0.016, 0.031, -0.471);
  matte.box(black, 0, 0.217, 2.164, 1.089, 0.092, 0.605, -0.293);
  matte.box(0x1d2125, 0, 0.125, 2.168, 1.051, 0.058, 0.526, -0.103);
  for (let j = -2; j <= 2; j++) matte.box(black, j * 0.196, 0.193, 2.249, 0.029, 0.163, 0.474);
  matte.box(charcoal, 0, 0.393, 2.399, 0.183, 0.204, 0.18);
  for (let i = 0; i < 4; i++) lights.box(red, 0, 0.342 + i * 0.031, 2.497, 0.128, 0.023, 0.021);
  for (let j = 0; j < 3; j++) {
    matte.box(black, 0, 0.112 + j * 0.073, -2.585 + j * 0.121, 1.898, 0.032, 0.222, -0.214);
    paint.box(white, 0, 0.145 + j * 0.073, -2.501 + j * 0.121, 1.894, 0.017, 0.067, -0.214);
  }
  for (const side of sides) {
    const pod = new Batch();
    pod.hull(white, [
      [-0.662, 0.203, 0.266, 0.552], [-0.493, 0.291, 0.21, 0.601],
      [-0.176, 0.292, 0.172, 0.587], [0.32, 0.231, 0.142, 0.449],
      [0.92, 0.107, 0.14, 0.27], [1.156, 0.044, 0.133, 0.174],
    ]);
    paint.add(pod.finish().translate(side * 0.533, 0, 0), white);
    shiny.rod(0xf6f1e7, [side * 0.809, 0.481, -0.494], [side * 0.766, 0.379, 0.322], 0.022);
    shiny.rod(0xf6f1e7, [side * 0.766, 0.379, 0.322], [side * 0.622, 0.223, 0.977], 0.022);
    matte.rod(black, [side * 0.821, 0.141, -0.785], [side * 0.822, 0.146, 0.801], 0.037);
    for (let i = 0; i < 5; i++) {
      matte.box(charcoal, side * 0.54, 0.588 - i * 0.018, -0.156 + i * 0.081, 0.243, 0.012, 0.036, 0.194);
    }
    matte.oval(black, side * 0.533, 0.431, -0.651, 0.168, 0.083, 0.021);
    matte.rod(black, [0, 0.785, -0.313], [side * 0.224, 0.787, -0.154], 0.026);
    matte.rod(black, [side * 0.224, 0.787, -0.154], [side * 0.266, 0.605, 0.452], 0.027);
    matte.rod(black, [side * 0.306, 0.562, -0.382], [side * 0.598, 0.616, -0.421], 0.017);
    shiny.box(charcoal, side * 0.614, 0.638, -0.421, 0.171, 0.083, 0.1);
    paint.box(white, side * 0.955, 0.227, -2.442, 0.043, 0.258, 0.483);
    paint.box(white, side * 0.587, 0.784, 2.454, 0.048, 0.441, 0.467);
    matte.box(black, side * 0.12, 0.612, 2.345, 0.041, 0.491, 0.112);
    lights.box(red, side * 0.586, 0.779, 2.693, 0.036, 0.243, 0.014);
    for (const z of [-1.742, 1.806]) {
      for (const offset of sides) {
        matte.rod(black, [side * 0.124, 0.24, z + offset * 0.404], [side * 0.745, 0.271, z], 0.037);
        matte.rod(black, [side * 0.157, 0.382, z + offset * 0.274], [side * 0.741, 0.424, z], 0.027);
      }
    }
  }
  wheelPair(parts, -1.742, 0.984, 0.354, 0.312, true);
  wheelPair(parts, 1.806, 0.984, 0.364, 0.402, true);
  rearSignal(parts, 0.51, 0.834, 2.716);
}

function buildModel(style) {
  const parts = {
    style, paint: new Batch(), matte: new Batch(), shiny: new Batch(),
    lights: new Batch(), indicator: new Batch(),
  };
  if (style === 'formula') formula(parts);
  else if (style === 'truck') semi(parts);
  else if (style === 'van' || style === 'suv') tallCar(parts, style === 'van');
  else roadCar(parts, style === 'sport', style === 'wagon');
  return {
    paint: parts.paint.finish(), matte: parts.matte.finish(), shiny: parts.shiny.finish(),
    lights: parts.lights.finish(), indicator: parts.indicator.finish(),
  };
}

// Beyond ~40 screen pixels across, the silhouette and active lamps carry the
// identity of a vehicle. Bake all opaque surfaces into one draw at this range.
function distantBody(style, color) {
  const key = style + ':' + color;
  if (distanceModels.has(key)) return distanceModels.get(key);
  const body = new Batch();
  const truck = style === 'truck';
  const race = style === 'formula';
  const sport = style === 'sport';
  const wagon = style === 'wagon';
  if (truck) {
    body.hull(0xefede9, [[-8.2, 1.14, 0.3, 3.14], [-7, 1.23, 0.3, 3.96], [-5.62, 1.23, 0.3, 3.96]], true);
    body.box(windowTint, 0, 2.441, -8.193, 2.187, 1.035, 0.287, 0.106);
    body.box(charcoal, 0, 1.112, -8.235, 1.671, 1.334, 0.047);
    body.box(0xeceae6, 0, 2.533, 1.36, 2.54, 2.81, 13.55);
    body.box(0x25445e, 0, 2.736, 1.36, 2.56, 0.316, 13.47);
    body.box(charcoal, 0, 0.923, 1.36, 2.43, 0.384, 13.54);
    body.box(silver, 0, 0.43, 8.035, 2.423, 0.162, 0.14);
    for (const x of [-1, -0.166, 0.166, 1]) body.box(0x696b70, x, 2.5, 8.15, 0.05, 2.73, 0.061);
  } else if (race) {
    body.hull(color, [[-2.6, 0.1, 0.13, 0.247], [-0.642, 0.36, 0.102, 0.561],
      [0.65, 0.361, 0.1, 0.957], [2.216, 0.174, 0.164, 0.42]], true);
    body.box(black, 0, 0.16, -2.45, 1.949, 0.112, 0.439);
    body.box(black, 0, 0.768, 2.436, 1.198, 0.124, 0.39);
    body.box(color, 0, 0.911, 2.585, 1.182, 0.096, 0.18);
    body.box(charcoal, 0, 0.32, 2.151, 0.787, 0.304, 0.578);
    for (const side of sides) {
      body.box(color, side * 0.587, 0.784, 2.454, 0.048, 0.441, 0.467);
      body.box(color, side * 0.542, 0.33, 0.182, 0.48, 0.442, 1.674);
    }
  } else if (style === 'van' || style === 'suv') {
    tallBody({ paint: body, matte: body, shiny: body }, style === 'van', color, true);
    body.box(0xdddddd, 0, style === 'van' ? 0.736 : 0.771, 2.306, 0.51, 0.106, 0.023);
  } else {
    const belt = sport ? 0.795 : 0.977;
    const roof = sport ? 1.206 : wagon ? 1.513 : 1.435;
    const w = sport ? 1 : 0.93;
    const l = sport ? 2.35 : 2.3;
    body.hull(color, [[-l, w * 0.81, 0.236, belt - 0.236], [-1.4, w, 0.162, belt],
      [1.65, w, 0.156, belt + 0.049], [l, w * 0.86, 0.25, belt - 0.041]], true);
    body.hull(windowTint, [[-1.157, 0.813, belt - 0.058, belt],
      [-0.274, 0.745, belt - 0.056, roof], [wagon ? 1.55 : sport ? 0.461 : 0.8, 0.752, belt, roof],
      [wagon ? 2.09 : 1.738, 0.78, belt, belt + 0.083]], true);
    body.box(black, 0, belt - 0.155, l, 1.633, 0.106, 0.02);
    body.box(black, 0, 0.301, l, 1.593, 0.141, 0.028);
    body.box(0xdddddd, 0, belt - 0.38, l + 0.022, 0.51, 0.106, 0.023);
    body.box(charcoal, 0, belt - 0.481, -l, 0.887, 0.367, 0.047);
    if (sport) body.box(black, 0, 0.964, 2.18, 1.82, 0.057, 0.223);
  }
  const axles = truck ? [-6.963, -3.584, 4.197, 5.406, 6.615] : race ? [-1.742, 1.806] : [-1.406, 1.408];
  const r = truck ? 0.498 : race ? 0.36 : style === 'suv' ? 0.394 : 0.341;
  const width = truck ? 0.417 : race ? 0.37 : 0.233;
  const outer = truck ? 1.236 : sport || race ? 1 : 0.945;
  for (const z of axles) {
    for (const side of sides) {
      body.add(new THREE.CylinderGeometry(r, r, width, 8)
        .rotateZ(Math.PI / 2).translate(side * (outer - width / 2), r, z), charcoal);
    }
  }
  const geometry = body.finish();
  distanceModels.set(key, geometry);
  return geometry;
}

export function createTrafficVehicle(kind, colorHexNumber = 0x798795, id) {
  const oldStyle = colorHexNumber % 3 === 0 ? 'wagon' : 'car';
  const style = kind === 'car' ? carStyles[id % carStyles.length] ?? oldStyle : kind;
  if (!shapes.has(style)) shapes.set(style, buildModel(style));
  if (!paints.has(colorHexNumber)) {
    paints.set(colorHexNumber, new THREE.MeshStandardMaterial({
      color: colorHexNumber, vertexColors: true, metalness: 0.36, roughness: 0.196, envMapIntensity: 1.21,
    }));
  }
  const model = shapes.get(style);
  const group = new THREE.Group();
  group.name = style;
  const blinker = new THREE.Mesh(model.indicator, flash);
  blinker.name = 'indicator';
  blinker.visible = false;
  const detail = new THREE.LOD();
  const close = new THREE.Group();
  close.add(
    new THREE.Mesh(model.paint, paints.get(colorHexNumber)),
    new THREE.Mesh(model.matte, trim),
    new THREE.Mesh(model.shiny, glass),
  );
  const distant = new THREE.Mesh(distantBody(style, colorHexNumber), distanceFinish);
  detail.addLevel(close, 0);
  detail.addLevel(distant, style === 'truck' ? 85 : 54, 0.11);
  distant.visible = false;
  group.add(blinker, new THREE.Mesh(model.lights, lamps), detail);
  return group;
}

export function signalVehicle(group, blinkBool, direction = 1) {
  const indicator = group.getObjectByName('indicator');
  indicator.visible = blinkBool;
  indicator.scale.x = direction < 0 ? -1 : 1;
}

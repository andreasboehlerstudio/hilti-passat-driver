import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Metres, +Z at the tail. Each horizontal section describes height, half-width,
// tailgate depth and nose depth. Close section pairs form the bumper creases.
const sections = [
  [.205, .825, 2.227, -2.245], [.23, .876, 2.30, -2.32],
  [.268, .893, 2.35, -2.383], [.327, .906, 2.397, -2.42],
  [.352, .91, 2.415, -2.43], [.368, .914, 2.428, -2.438],
  [.418, .922, 2.444, -2.448], [.438, .924, 2.443, -2.447],
  [.454, .925, 2.434, -2.441], [.48, .927, 2.387, -2.431],
  [.493, .928, 2.377, -2.427], [.525, .929, 2.374, -2.425],
  [.608, .93, 2.385, -2.419], [.633, .931, 2.398, -2.414],
  [.649, .931, 2.402, -2.408], [.656, .93, 2.399, -2.404],
  [.682, .927, 2.384, -2.393], [.746, .923, 2.369, -2.372],
  [.817, .922, 2.368, -2.333], [.865, .923, 2.372, -2.29],
  [.91, .926, 2.371, -2.254], [.925, .923, 2.368, -2.23],
  [.939, .916, 2.36, -2.19], [.955, .896, 2.337, -2.126],
  [.976, .868, 2.308, -1.73], [.99, .846, 2.287, -1.31],
]
const wheels = [-1.365, 1.52]
const { cos, sin, PI, abs } = Math
const { lerp, smoothstep } = THREE.MathUtils

function sectionAt(y) {
  const i = sections.findIndex(row => row[0] >= y)
  if (i < 0) return sections.at(-1)
  if (i === 0) return sections[0]
  const a = sections[i - 1], b = sections[i]
  const t = (y - a[0]) / (b[0] - a[0])
  return a.map((v, j) => lerp(v, b[j], t))
}

function crown(u) {
  const x = abs(u)
  return .039 * x ** 2 + .068 * x ** 8 + .218 * x ** 38
}

function tail(x, y, offset = 0) {
  const [, width, z] = sectionAt(y)
  return [x, y, z - crown(x / width) + offset]
}

// Generate indexed, smooth surfaces with shared UVs for both solid panels
// and decals. Use the same parametrisation on the lens, lamps and LED cores.
function surface(cols, rows, point) {
  const positions = [], uv = [], indices = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows
      positions.push(...point(u, v, i, j))
      uv.push(u, v)
      if (i === cols || j === rows) continue
      const a = i + j * (cols + 1), b = a + cols + 1
      indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function wire(points, radius, curved = true, sides = 6) {
  const vectors = points.map(p => new THREE.Vector3(...p))
  const path = curved ? new THREE.CatmullRomCurve3(vectors) : new THREE.LineCurve3(...vectors)
  return new THREE.TubeGeometry(path, curved ? points.length * 3 : 1, radius, sides)
}

function oval(x, y, z, w, h, d) {
  return new THREE.SphereGeometry(1, 16, 10).scale(w, h, d).translate(x, y, z)
}

function texture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function plateArtwork() {
  return texture(1024, 224, ctx => {
    ctx.fillStyle = '#16161b'
    ctx.fillRect(0, 0, 1024, 224)
    ctx.fillStyle = '#f6f7f9'
    ctx.beginPath()
    ctx.roundRect(11, 10, 1002, 200, 15)
    ctx.fill()
    ctx.fillStyle = '#033f9b'
    ctx.fillRect(13, 12, 88, 195)
    ctx.fillStyle = '#ffd960'
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(54 + cos(i * PI / 6) * 29, 66 + sin(i * PI / 6) * 29, 6, 6)
    }
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 68px Arial'
    ctx.fillText('D', 32, 184)
    ctx.fillStyle = '#111219'
    ctx.font = 'bold 208px Arial'
    ctx.fillText('LL', 111, 185, 202)
    ctx.fillText('HI', 420, 185, 156)
    ctx.fillText('300', 617, 185, 365)
    for (const y of [64, 154]) {
      ctx.beginPath()
      ctx.arc(361, y, 34, 0, 2 * PI)
      ctx.fillStyle = y === 64 ? '#dac250' : '#bbbcbc'
      ctx.strokeStyle = '#464037'
      ctx.lineWidth = 5
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(361, y, 15, 0, 2 * PI)
      ctx.stroke()
    }
  })
}

function badgeArtwork() {
  return texture(512, 512, ctx => {
    ctx.translate(256, 256)
    const metal = ctx.createLinearGradient(0, -235, 0, 235)
    for (const [stop, value] of [[0, '#fff'], [.41, '#cad5ee'], [.51, '#8090a1'], [.82, '#fff'], [1, '#a8acb1']]) {
      metal.addColorStop(stop, value)
    }
    ctx.beginPath()
    ctx.arc(0, 0, 243, 0, 2 * PI)
    ctx.fillStyle = '#090e18'
    ctx.fill()
    ctx.strokeStyle = metal
    ctx.lineWidth = 29
    ctx.stroke()
    ctx.clip()
    ctx.lineWidth = 39
    ctx.beginPath()
    ctx.moveTo(-110, -230)
    ctx.lineTo(-11, -32)
    ctx.lineTo(11, -32)
    ctx.lineTo(110, -230)
    ctx.moveTo(-228, -71)
    ctx.lineTo(-104, 189)
    ctx.lineTo(-9, 21)
    ctx.lineTo(9, 21)
    ctx.lineTo(104, 189)
    ctx.lineTo(228, -71)
    ctx.stroke()
  })
}

function glassArtwork() {
  return texture(768, 256, (ctx, width, height) => {
    const tint = ctx.createLinearGradient(0, 0, 0, height)
    tint.addColorStop(0, '#080d16')
    tint.addColorStop(.42, '#121e28')
    tint.addColorStop(1, '#0f1521')
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#0a111b'
    for (const x of [126, 330, 536]) {
      ctx.beginPath()
      ctx.roundRect(x, x === 330 ? 168 : 146, 106, 180, 20)
      ctx.fill()
    }
    ctx.fillStyle = '#493525'
    ctx.globalAlpha = .19
    for (let y = 42; y < 232; y += 14) ctx.fillRect(0, y, width, 1)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#06080d'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(width, 0)
    ctx.lineTo(width, 36)
    ctx.quadraticCurveTo(width / 2, 60, 0, 36)
    ctx.fill()
    ctx.strokeStyle = '#070810'
    ctx.lineWidth = 22
    ctx.beginPath()
    ctx.roundRect(0, 0, width, height, 48)
    ctx.stroke()
  })
}

function bodywork(add, mat) {
  const { paint, trim, chrome, black } = mat
  // The tail, nose and both flanks share the same horizontal profiles.
  for (const rear of [true, false]) {
    add(paint, surface(rear ? 72 : 32, sections.length - 1, (u, v, i, j) => {
      const [y, w, z, nose] = sections[j]
      const ratio = sin((u - .5) * PI)
      return rear ? [ratio * w, y, z - crown(ratio)] : [-ratio * w, y, nose + crown(ratio)]
    }))
  }
  for (const side of [-1, 1]) {
    add(paint, surface(88, sections.length - 1, (u, v, i, j) => {
      const [y, width, z, nose] = sections[j]
      const depth = lerp(z - crown(1), nose + crown(1), side > 0 ? u : 1 - u)
      const dz = Math.min(abs(depth - wheels[0]), abs(depth - wheels[1]))
      const arch = .348 + Math.sqrt(Math.max(0, .373 ** 2 - dz ** 2))
      const raised = Math.max(y, lerp(.205, arch, 1 - smoothstep(dz, .357, .391)))
      return [side * sectionAt(raised)[1], raised, depth]
    }))
    for (const axle of wheels) {
      add(trim, surface(36, 1, (u, v) => {
        const a = lerp(-.36, PI + .36, u)
        const r = .361 + .017 * v
        return [side * .932, .348 + r * sin(a), axle + r * cos(a)]
      }))
    }
    add(chrome, wire([[side * .92, .309, -.975], [side * .92, .309, 1.125]], .012, false))
    for (const z of [-.985, .069, 1.052]) {
      add(black, wire([.313, .552, .759, .909, .939, .956, .985].map(y =>
        [side * (sectionAt(y)[1] + .001), y, z + .04 * y]), .003))
    }
    for (const z of [-.08, .891]) {
      add(paint, oval(side * .93, .859, z, .022, .017, .085))
    }
    add(mat.logo, surface(2, 10, (u, v) => {
      const y = lerp(.548, .685, v)
      return [side * (sectionAt(y)[1] + .003), y, -.468 + side * (.5 - u) * .96]
    }))
  }
  add(trim, new THREE.BoxGeometry(1.63, .13, 4.25).translate(0, .264, 0))
  // Close the shoulders, including the bonnet's curved outer edges.
  add(paint, surface(32, 4, (u, v) => {
    const t = 2 * u - 1
    return [t * .846, .99 + .013 * sin(v * PI), lerp(2.287 - crown(t), -1.31 + crown(t), v)]
  }))
  add(paint, surface(32, 6, (u, v) => {
    const t = 2 * u - 1
    return [t * lerp(.846, .923, v), lerp(.99, .925, v) + .019 * sin(v * PI), lerp(-1.31, -2.23, v) + crown(t)]
  }))
}

function cabin(add, mat) {
  const { paint, black, chrome, glass, stop } = mat
  // A single continuous greenhouse loft, with inset window borders and
  // narrowing pillars. t runs from the belt line to the roof.
  function rearGlass(u, t) {
    const x = 2 * u - 1
    const width = lerp(.846, .681, t) + .013 * sin(PI * t)
    return [x * width, .99 + .462 * t + .017 * t * (1 - x * x),
      2.287 - .404 * t + .033 * sin(t * PI) - crown(x) * lerp(1, .77, t)]
  }
  function sideWindow(side, u, t) {
    const [x, y, z] = rearGlass(1, t)
    return [side * x, y, lerp(z, -.985 + .654 * t, u)]
  }
  add(paint, surface(40, 8, rearGlass))
  add(mat.backlight, surface(38, 9, (u, v) => {
    const p = rearGlass(.04 + u * .92, .061 + v * .905)
    p[2] += .005
    return p
  }))
  add(glass, surface(32, 10, (u, v) => {
    const ratio = 1 - 2 * u
    const [w, y] = rearGlass(1, v)
    return [ratio * w, y + .017 * v * (1 - ratio * ratio), -.985 + .654 * v - .325 * (1 - ratio ** 2)]
  }))
  for (const side of [-1, 1]) {
    add(paint, surface(10, 12, (u, t) => sideWindow(side, side > 0 ? u : 1 - u, t)))
    for (const [start, end] of [[.031, .256], [.282, .611], [.652, .98]]) {
      add(glass, surface(4, 10, (u, v) => {
        const p = sideWindow(side, lerp(start, end, side > 0 ? u : 1 - u), .027 + .914 * v)
        p[0] += .004 * side
        return p
      }))
    }
    for (const t of [.027, .94]) {
      add(chrome, wire([sideWindow(side, 0, t), sideWindow(side, 1, t)], .011, false))
    }
    const pillar = Array.from({ length: 10 }, (_, i) => rearGlass(side === 1 ? .961 : .039, i / 9))
    add(black, wire(pillar, .009))
    add(chrome, wire(pillar.map(([x, y, z]) => [x + side * .02, y, z - .007]), .007))
    add(black, wire([[side * .82, 1, -.76], [side * .99, 1.061, -.721]], .029, false))
    add(paint, oval(side * 1.015, 1.056, -.723, .129, .067, .082))
    add(black, oval(side * 1.019, 1.044, -.684, .124, .063, .048))
    add(glass, oval(side * 1.023, 1.048, -.66, .101, .049, .029))
  }
  const roof = (u, v) => {
    const x = 2 * u - 1
    const [px, y, z] = rearGlass(u, 1)
    return [px, y + (.03 + .034 * sin(v * PI)) * (1 - x ** 12), lerp(z, -.331 - .325 * (1 - x ** 2), v)]
  }
  add(paint, surface(40, 20, roof))
  add(glass, surface(22, 8, (u, v) => {
    const point = roof(.115 + .77 * u, .477 + .476 * v)
    point[1] += .005
    return point
  }))
  add(black, wire(Array.from({ length: 19 }, (_, i) => roof(.077 + .846 * i / 18, .458)), .0035))
  for (const side of [-1, 1]) {
    const rail = [[-.37, 1.472], [-.231, 1.524], [.24, 1.557], [.97, 1.555], [1.53, 1.519], [1.66, 1.47]]
      .map(([z, y]) => [side * .586, y, z])
    add(black, wire(rail, .023))
    add(chrome, wire(rail.map(([x, y, z]) => [x, y + .009, z]), .022))
  }
  add(black, oval(0, 1.527, 1.387, .043, .025, .098))
  add(black, new THREE.ConeGeometry(.049, .103, 10).scale(.57, 1, 1.31).rotateX(.35).translate(0, 1.57, 1.395))
  // Spoiler lip, shadow below it, high brake light and rear wiper.
  for (const [material, delta] of [[black, -.021], [paint, .007]]) {
    add(material, surface(42, 4, (u, v) => {
      const t = 2 * u - 1
      return [t * .676, 1.481 + delta - .054 * t ** 4 + .011 * sin(v * PI),
        2.089 - .332 * v - .227 * t ** 8]
    }))
  }
  add(paint, wire(Array.from({ length: 13 }, (_, i) => {
    const t = (i - 6) / 6
    return [t * .671, 1.475 - .054 * t ** 4, 2.087 - .227 * t ** 8]
  }), .017))
  add(stop, wire([[-.245, 1.454, 2.092], [.245, 1.454, 2.092]], .01, false))
  add(black, oval(.01, 1.058, 2.263, .035, .031, .026))
  add(black, wire([[.012, 1.057, 2.275], [.194, 1.076, 2.26], [.34, 1.079, 2.25]], .014))
  add(black, wire([[.05, 1.062, 2.266], [.355, 1.068, 2.25], [.51, 1.057, 2.24]], .01))
}

function hatch(add, mat) {
  const { black, trim, chrome, lens, led, rear, front } = mat
  const decal = (map, brightness = 1) => new THREE.MeshBasicMaterial({
    map, alphaTest: .33, color: new THREE.Color().setScalar(brightness), toneMapped: false,
  })
  const panel = (width, bottom, top, offset) =>
    surface(24, 6, (u, v) => tail((u - .5) * width, lerp(bottom, top, v), offset))
  add(mat.logo, panel(.79, .677, .789, .005))
  add(black, new THREE.BoxGeometry(.588, .127, .034).translate(0, .567, 2.388))
  add(decal(plateArtwork(), .8), new THREE.PlaneGeometry(.577, .122).translate(0, .568, 2.407))
  const model = texture(768, 80, ctx => {
    ctx.font = 'bold 82px Arial'
    ctx.textAlign = 'center'
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#231913'
      ctx.fillText('PASSAT'[i], i * 128 + 64, 75)
      ctx.fillStyle = '#e2e3e7'
      ctx.fillText('PASSAT'[i], i * 128 + 64, 69)
    }
  })
  add(decal(model), panel(.451, .381, .423, .004))
  const lamp = (x, y, offset) => tail(x, y + .021 * (x / .91) ** 6, offset)
  add(black, surface(120, 4, (u, v) => {
    const x = (u - .5) * 1.837
    const low = .828 - .048 * smoothstep(abs(x), .423, .606)
    return lamp(x, lerp(low, .931, v), .009)
  }))
  add(lens, surface(120, 5, (u, v) => {
    const x = (u - .5) * 1.82
    const low = .842 - .05 * smoothstep(abs(x), .423, .606)
    return lamp(x, lerp(low, .918, v), .017 + .005 * sin(v * PI))
  }))
  for (const [material, y, h, depth] of [[rear, .881, .02, .026], [led, .883, .007, .029]]) {
    add(material, surface(108, 1, (u, v) => lamp((u - .5) * 1.793, y + (v - .5) * h, depth)))
  }
  add(mat.halo, surface(88, 1, (u, v) => lamp((u - .5) * 1.79, .881 + (v - .5) * .157, .036)))
  add(black, oval(0, .89, 2.412, .071, .071, .021))
  add(chrome, new THREE.TorusGeometry(.057, .004, 6, 40).translate(0, .892, 2.438))
  add(decal(badgeArtwork()), new THREE.CircleGeometry(.056, 48).translate(0, .892, 2.44))
  const seam = [[.002, .483], [.528, .483], [.623, .483], [.686, .49], [.722, .521],
    [.735, .59], [.739, .656], [.742, .76], [.746, .855], [.746, .943], [.74, .989]]
  for (const side of [-1, 1]) {
    for (const start of [.518, .638, .758]) {
      const shape = [[0, .846], [.028, .821], [.088, .821], [.104, .846], [.044, .846]]
      for (const [material, depth, width] of [[rear, .028, .014], [led, .035, .006]]) {
        add(material, surface(4, 1, (u, v, i) => {
          const [dx, y] = shape[i]
          return lamp((start + dx) * side, y + (v - .5) * width, depth)
        }))
      }
    }
    add(black, wire(seam.map(([x, y]) => tail(side * x, y, .005)), .0047))
    add(lens, wire([.584, .666, .768, .829].map(x => tail(side * x, .397, .007)), .014))
    add(front, wire([[side * .379, .797, -2.37], [side * .642, .804, -2.352], [side * .882, .806, -2.281]], .02))
  }
  // Lower valance and continuous brightwork around the two dark apertures.
  add(trim, surface(98, 9, (u, v) => {
    const x = (u - .5) * 1.745
    return tail(x, lerp(.218, .354 - .078 * smoothstep(abs(x), .782, .872), v), .012)
  }))
  for (const side of [-1, 1]) {
    const surround = [[0, .302], [.44, .302], [.724, .302], [.781, .296], [.804, .275], [.807, .25],
      [.788, .242], [.654, .241], [.584, .242], [.53, .261], [.48, .292]]
    add(chrome, wire(surround.map(([x, y]) => tail(x * side, y, .02)), .006))
    add(black, surface(24, 3, (u, v) => {
      const x = lerp(.582 - v * .06, .792 - .012 * v, u)
      return tail(side * x, .245 + v * .05, .016)
    }))
  }
}

function rollingGear(group, add, mat) {
  const hubs = []
  for (const z of wheels) {
    const spokes = []
    for (const side of [-1, 1]) {
      // Radial profile includes the tread grooves, the tyre shoulder and bead.
      const tyre = [[-.117, .239], [-.116, .311], [-.097, .337], [-.085, .343],
        [-.057, .343], [-.052, .336], [-.047, .343], [-.005, .343], [0, .336],
        [.005, .343], [.047, .343], [.052, .336], [.057, .343], [.085, .343],
        [.1, .337], [.114, .31], [.116, .264], [.11, .234], [.091, .218]]
      add(mat.trim, surface(32, tyre.length - 1, (u, v, i, j) => {
        const [x, r] = tyre[j]
        const angle = u * 2 * PI * side
        return [side * (.8 + x), .343 + r * cos(angle), z + r * sin(angle)]
      }))
      add(mat.black, new THREE.CylinderGeometry(.239, .239, .2, 40)
        .rotateZ(PI / 2).translate(side * .8, .343, z))
      add(mat.chrome, new THREE.TorusGeometry(.226, .012, 7, 40)
        .rotateY(PI / 2).translate(side * .908, .343, z))
      for (let i = 0; i < 10; i++) {
        const a = i * PI / 5
        spokes.push(new THREE.BoxGeometry(.024, .226, .029).translate(side * .906, .112, 0).rotateX(a))
      }
      spokes.push(new THREE.CylinderGeometry(.068, .068, .035, 18)
        .rotateZ(PI / 2).translate(side * .918, 0, 0))
    }
    const axle = new THREE.Mesh(mergeGeometries(spokes), mat.chrome)
    axle.position.set(0, .343, z)
    group.add(axle)
    hubs.push(axle)
  }
  return hubs
}

// A close row of trees moves relative to the distant environment map. Both
// reflections use the existing scenery textures, with no second scene render.
function reflectRoadside(material, trees, valley, travel, glazing) {
  material.onBeforeCompile = shader => {
    shader.uniforms.treeRow = { value: trees }
    shader.uniforms.horizon = { value: valley }
    shader.uniforms.travel = travel
    shader.uniforms.glazing = { value: glazing }
    shader.vertexShader = 'varying vec3 carPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncarPoint = position;')
    shader.fragmentShader = `
      varying vec3 carPoint;
      uniform sampler2D treeRow, horizon;
      uniform float travel;
      uniform bool glazing;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float roof = smoothstep(1.40, 1.47, carPoint.y);
      float sill = smoothstep(.921, .975, carPoint.y) * (1. - smoothstep(1.03, 1.09, carPoint.y));
      bool rearWindow = glazing && carPoint.z > 1.75;
      if (rearWindow || roof > 0.0 || sill > 0.0) {
        vec3 ray = reflect(-normalize(vViewPosition), normal);
        float side = abs(carPoint.x);
        float lateral = side + abs(ray.x) * .22;
        float longitudinal = rearWindow ? (carPoint.y - 1.) * 2.2 : (2.1 - carPoint.z) * .36;
        float treeU = fract(travel + lateral * .37 + longitudinal * .016 + ray.z * .071
          + (carPoint.x > 0. ? .465 : .135));
        float height = clamp(.79 - lateral * .56 + longitudinal * .375, .03, .965);
        vec3 foliage = texture2D(treeRow, vec2(treeU, height), .55).rgb;
        float leaves = (1. - smoothstep(.08, .68, foliage.b)) * smoothstep(.19, .81, lateral);
        vec2 skyUV = vec2(.44 + ray.x * .33 + carPoint.x * .2, .4 + .24 * longitudinal + .18 * ray.y);
        vec3 sky = texture2D(horizon, skyUV, 1.).rgb;
        float sunward = smoothstep(.06, .69, -carPoint.x);
        vec3 reflection = mix(sky, foliage * .35 + vec3(.015,.021,.029), leaves);
        if (glazing) {
          float shade = 1. - smoothstep(.58, .92, longitudinal);
          vec3 tint = mix(vec3(.053, .069, .086), vec3(.37, .255, .16), sunward);
          outgoingLight = outgoingLight * .6 + (rearWindow ? shade : .64) * reflection * tint;
        } else {
          vec3 varnish = outgoingLight * vec3(.66,.23,.22) + reflection * vec3(.27,.18,.21);
          float rim = .35 + .65 * smoothstep(.2, .75, side);
          outgoingLight = mix(outgoingLight, varnish * (1. - .53 * leaves), max(roof, sill * rim));
        }
      }
      #include <opaque_fragment>
    `)
  }
}

export function createPassat(logoTexture, trees, valley) {
  const group = new THREE.Group()
  group.name = 'HILTI Passat Variant'
  const standard = (color, roughness, metalness, envMapIntensity = 1) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity, side: THREE.DoubleSide })
  const unlit = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false })
  const mat = {
    paint: new THREE.MeshPhysicalMaterial({
      color: 0xaa0715, metalness: .43, roughness: .25, clearcoat: .66,
      clearcoatRoughness: .125, envMapIntensity: .58, side: THREE.DoubleSide,
    }),
    black: standard(0x080a0e, .46, .22, .45),
    trim: standard(0x17181a, .82, .05, .31),
    lens: standard(0x4a0510, .23, .42, .45),
    chrome: standard(0xd0d5da, .22, .87),
    glass: standard(0x101c27, .115, .34, .47),
    backlight: new THREE.MeshStandardMaterial({
      map: glassArtwork(), roughness: .12, metalness: .24, envMapIntensity: .22,
    }),
    logo: new THREE.MeshBasicMaterial({ map: logoTexture, alphaTest: .35, color: 0xe7e7e7, toneMapped: false }),
    rear: unlit(0xff1025), led: unlit(0xffada6), stop: unlit(0x630912), front: unlit(0xddefff),
    halo: new THREE.MeshBasicMaterial({
      color: 0xff0818, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      toneMapped: false, map: texture(8, 128, ctx => {
        const bloom = ctx.createLinearGradient(0, 0, 0, 128)
        for (const [stop, a] of [[0, 0], [.32, .12], [.5, 1], [.68, .12], [1, 0]]) {
          bloom.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
        }
        ctx.fillStyle = bloom
        ctx.fillRect(0, 0, 8, 128)
      }),
    }),
  }
  const batches = new Map()
  const travel = { value: 0 }
  if (trees && valley) {
    reflectRoadside(mat.paint, trees, valley, travel, false)
    reflectRoadside(mat.backlight, trees, valley, travel, true)
    reflectRoadside(mat.glass, trees, valley, travel, true)
  }
  function add(material, geometry) {
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(geometry)
  }
  bodywork(add, mat)
  cabin(add, mat)
  hatch(add, mat)
  // Lift the rear sill and tuck its lower valance under the car. Apply once
  // to the body and its trim so the wheel tread stays on the road.
  for (const panels of batches.values()) {
    for (const geometry of panels) {
      const vertices = geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i++) {
        const z = vertices.getZ(i), y = vertices.getY(i)
        const rear = smoothstep(z, 1.88, 2.24)
        vertices.setY(i, y + rear * .083 * (1 - smoothstep(y, .23, 1.15)))
        vertices.setZ(i, z + rear * .082 * (1 - smoothstep(y, .218, .362)))
      }
    }
  }
  const hubs = rollingGear(group, add, mat)
  for (const [material, geometries] of batches) {
    const mesh = new THREE.Mesh(geometries.length === 1 ? geometries[0] : mergeGeometries(geometries), material)
    mesh.name = Object.keys(mat).find(key => mat[key] === material) || 'decal'
    mesh.receiveShadow = !material.isMeshBasicMaterial
    group.add(mesh)
  }
  group.userData.passat = { mat, hubs, travel }
  updatePassat(group, false, 0, 0)
  return group
}

export function updatePassat(group, braking, distanceMeters, flashStrength) {
  const { mat, hubs, travel } = group.userData.passat
  travel.value = (distanceMeters % 116) / 116
  for (const hub of hubs) hub.rotation.x = -distanceMeters / .343
  mat.stop.color.setHex(braking ? 0xff1e12 : 0x640813)
  mat.led.color.setHex(braking ? 0xffefe1 : 0xffada2)
  mat.halo.opacity = braking ? .94 : .47
  mat.lens.emissive.setHex(braking ? 0xc3000a : 0x180002)
  mat.front.color.setScalar(.68 + flashStrength * 2)
}

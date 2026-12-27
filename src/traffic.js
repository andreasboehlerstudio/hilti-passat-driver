import {createHorizonBatch} from './traffic-batch.js'
import {tractor} from './tractor.js'
import {semi,trailerFar} from './traffic-truck.js'
import { compactCar, compactMid } from './traffic-compact.js'
import { outdoorCar, outdoorMid } from './traffic-outdoors.js'
import {vanGraphics} from './traffic-vans.js'
import { tractorFor, compactStyles, outdoorStyles, freightStyles, vanStyles } from './vehicle-catalog.js'
import { roadCar } from './traffic-cars.js'
import { tallCar } from './traffic-utility.js'
import * as THREE from 'three';

// Each model shares its indexed geometry across the entire traffic pool. The
// paint is the only finish that changes from one instance to the next.
const shapes = new Map();
const carStyles = ['car', 'wagon', 'suv', 'van'];
const paints = new Map();
const distanceModels = new Map();
const midPaints=new Map(),cabPaints=new Map()
const paintTag=0xff00ff
// Cabins and opaque middle-distance meshes use magenta as a reserved paint mask.
// Sharing geometry across paint jobs keeps the pool bounded by body styles.
function finishFor(hex,mid=false,cab=false){
  const pool=mid?midPaints:cab?cabPaints:paints
  if(!pool.has(hex)){
    const mat=new THREE.MeshStandardMaterial({
      color:hex,side:THREE.DoubleSide,vertexColors:true,
      metalness:mid?.22:.358,roughness:mid?.39:.237,envMapIntensity:mid?1:.98,
    })
    if(mid)mat.customProgramCacheKey=()=>'traffic-mid'
    if(mid||cab)mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying float painted;\n'+shader.vertexShader.replace(
        '#include <color_vertex>',`
          #include <color_vertex>
          painted=float(color.r>0. && color.r==color.b && color.g==0.);
        `)
      shader.fragmentShader='varying float painted;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',
        'diffuseColor.rgb = painted>.5 ? diffuseColor.rgb*vColor.r : vColor.rgb;')
      // Match the near paint, glazing and matte trailer panels within
      // the single middle-distance draw. Keep the same specular response.
      if(mid)shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float pane=float(vColor.b>vColor.r*1.6 && vColor.b<.115);
        roughnessFactor=mix(mix(.68,.16,pane),.256,painted);
        metalnessFactor=mix(mix(.14,.32,pane),.35,painted);
      `)
    }
    pool.set(hex,mat)
  }
  return pool.get(hex)
}
const trim = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.68, metalness: 0.14 });
const glass = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.11, metalness: 0.32, envMapIntensity: 1.52 });
// The glass and chrome share a batch. Only cool tinted panes reflect the
// moving tree line. Model translation keeps it aligned as cars pass us.
export function trafficReflections(trees, valley) {
  const phase = { value: 0 };
  const metres = { value: 0 };
  glass.onBeforeCompile = shader => {
    shader.uniforms.treeRow = { value: trees };
    shader.uniforms.horizon = { value: valley };
    shader.uniforms.roadPhase = phase;
    shader.uniforms.metres=metres
    shader.vertexShader = `
      varying vec4 pane;
      attribute vec2 axle;
      uniform float metres;
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      mat2 spin=mat2(1.);
      if(axle.x>0.){
        float turn=(modelMatrix[3].z-metres)*sign(modelMatrix[2].z)/axle.x;
        float c=cos(turn),s=sin(turn);
        spin=mat2(c,s,-s,c);
        objectNormal.yz=spin*objectNormal.yz;
      }
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      if(axle.x>0.)transformed.yz=spin*(transformed.yz-axle)+axle;
      pane = vec4(transformed,modelMatrix[3].z);
    `);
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
  return distance => { phase.value = distance % 116 / 116; metres.value=distance; };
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
  axles = [];

  grid(color, cols, rows, point, reverse = false) {
    const start=this.positions.length/3, tint=new THREE.Color(color);
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const p=point(i/cols,j/rows,i,j);
      this.positions.push(p[0],p[1],p[2]);
      this.colors.push(tint.r,tint.g,tint.b);
      if(i===cols||j===rows)continue;
      const a=start+i+j*(cols+1), b=a+cols+1;
      if(reverse)this.indices.push(a,b,a+1,b,b+1,a+1);
      else this.indices.push(a,a+1,b,b,a+1,b+1);
    }
  }

  path(color, points, radius, sides=5) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    this.add(new THREE.TubeGeometry(curve,points.length-1,radius,sides,false),color);
  }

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
        // Keep the stamped shoulder at its original height through the
        // lower sections of the arch, then blend it over the tyre. Using
        // the same lift for all facets made the beltline dip twice.
        const flange=[w-.078,w+.007,w+.015,w+.012,w+.002,w-.004]
        const levels=[0,.031,.083,.162,.291,.424]
        for (let k = 0; k < 6; k++) {
          const y = Math.max(right[k][1], rise + (high - rise) * levels[k]);
          const u = k<3?1:THREE.MathUtils.smoothstep(y-right[k][1],0,.107);
          right[k] = [THREE.MathUtils.lerp(right[k][0],flange[k],u), y, z];
        }
        right[6][1] = Math.max(right[6][1], rise + (high - rise) * 0.68);
        right[7][1] = Math.max(right[7][1], rise + (high - rise) * 0.84);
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

  include(source,tint){
    const first=this.positions.length/3
    for(const n of source.indices)this.indices.push(first+n)
    this.positions.push(...source.positions)
    if(tint===paintTag){
      for(let i=0;i<source.colors.length;i+=3)
        this.colors.push(source.colors[i],0,source.colors[i])
    }else this.colors.push(...source.colors)
    if(source.alpha){
      this.alpha??=[]
      source.alpha.forEach((value,i)=>{this.alpha[first+i]=value})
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
    if(this.axles.length){
      const hubs=new Float32Array(this.positions.length/3*2)
      for(const [start,end,r,z] of this.axles){
        for(let i=start;i<end;i++){hubs[i*2]=r;hubs[i*2+1]=z}
      }
      geo.setAttribute('axle',new THREE.BufferAttribute(hubs,2))
    }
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
      // Inboard liner blocks daylight through the arch when looking along
      // the doors, while the actual wheel keeps its own turning axle.
      matte.grid(black,contour.length-1,1,(u,v,i)=>{
        const [z,w,low,,,cut]=contour[i]
        return [side*(w-.139),v?(cut??low):low-.007,z]
      },side>0)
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

// Wheels use the same material batches as the body. Only vertices marked
// with an axle centre turn. Callipers, liners and bodywork stay fixed.
function wheelPair({ matte, shiny, style, compact }, z, outside, radius, width, open=false) {
  const truck=freightStyles.includes(style), sport=style==='sport', steel=truck||vanStyles.includes(style)
  const rugged=style==='pickup'||style==='offroad'
  const rim=steel?.597:sport?.756:style==='suv'?.684:open?.714:rugged?.56:style==='coupe'?.616:.674
  const n=compact?(truck?12:16):(truck?24:32)
  const tau=Math.PI*2
  for(const side of sides){
    const point=(r,a,d)=>[side*(outside+d),radius*(1+r*Math.cos(a)),z+radius*r*Math.sin(a)]
    // Wrap the angular index instead of duplicating a lighting seam.
    // Disc centres use a single fan vertex, keeping the mobile rim budget
    // low enough for a rolled edge and a genuinely recessed brake assembly.
    function ring(batch,tint,profile,count=n){
      const base=batch.positions.length/3, c=new THREE.Color(tint)
      let previous=base
      for(const [j,[r,d,k=1]] of profile.entries()){
        const first=batch.positions.length/3
        for(let i=0;i<(r?count:1);i++){
          const a=i*tau/count
          batch.positions.push(...point(r,a,d))
          const shade=batch===matte?k*(.97-.55*Math.max(0,r*Math.cos(a))**2):k
          batch.colors.push(c.r*shade,c.g*shade,c.b*shade)
          if(!j)continue
          const next=(i+1)%count,p=first+i,q=first+next
          if(profile[j-1][0]===0){
            if(side>0)batch.indices.push(previous,p,q)
            else batch.indices.push(previous,q,p)
          }else{
            const a0=previous+i,b0=previous+next
            if(side>0)batch.indices.push(a0,p,b0,p,q,b0)
            else batch.indices.push(a0,b0,p,p,b0,q)
          }
        }
        previous=first
      }
    }
    const bead=compact?[[.01,-width],[.92,-width],[1,-width+.034],[1,-.034],[.92,-.004],[rim,0]]:
      [[.015,-width],[.89,-width],[.984,-width+.021],[1,-width+.044],
       [1,-.045],[.98,-.015],[.936,-.003],[.865,0],[rim+.02,-.004],[rim,-.009]]
    ring(matte,open?0x202126:0x1e1f21,bead)
    if(!compact){
      ring(matte,0x292a2b,[[.856,.001],[.878,.001]])
      if(!open)for(const t of [.34,.53,.69])
        ring(matte,0x07080b,[[1.002,-width*t-.004],[1.002,-width*t+.004]])
    }
    ring(shiny,0x181b1f,[[0,-.038],[rim,-.038],[rim,.005]])
    ring(shiny,open||rugged?0x454954:0xb6bfc8,[[rim-.047,-.009,.42],[rim-.027,.011,1.3],[rim,.006,.79]])
    const disc=rim-.134
    if(!steel&&!open){
      ring(shiny,0x596068,[[.12,-.031,.22],[disc,-.031,.89]])
      if(!compact){
        ring(shiny,0x272d33,[[disc-.036,-.029],[disc-.019,-.029]])
        ring(shiny,0x272d33,[[.16,-.023],[.24,-.023]])
      }
      const brake=sport||style==='hatch'?0xf2331d:0x464e57
      matte.box(brake,side*(outside-.019),radius,z+.39*radius,.018,.42*radius,.176*radius)
      if(!compact)matte.box(0x282b30,side*(outside-.009),radius,z+.39*radius,.005,.14*radius,.09*radius)
    }
    const start=shiny.positions.length/3
    function circle(r,a,size,d,tint,k=6){
      const [x,y,z0]=point(r,a,d)
      const base=shiny.positions.length/3,c=new THREE.Color(tint)
      shiny.positions.push(x,y,z0)
      shiny.colors.push(c.r,c.g,c.b)
      for(let j=0;j<k;j++){
        const theta=j*tau/k,b=base+1+j,e=base+1+(j+1)%k
        shiny.positions.push(x,y+size*radius*Math.cos(theta),z0+size*radius*Math.sin(theta))
        shiny.colors.push(c.r,c.g,c.b)
        if(side>0)shiny.indices.push(base,b,e)
        else shiny.indices.push(base,e,b)
      }
    }
    if(open){
      ring(shiny,0x262b31,[[.03,.013,.24],[.48,.007,1.2],[rim-.038,.001,.57]])
      ring(shiny,0xffd21e,[[.777,.004],[.808,.004]])
      // Segmented compound markings rotate with the race tyres.
      for(const a of [0,Math.PI]){
        shiny.grid(0xf7cd37,8,1,(u,v)=>point(.838+.07*v,a+u*.815,.004),side>0)
        shiny.grid(0xffe379,3,1,(u,v)=>point(.838+.07*v,a+.87+u*.19,.004),side>0)
      }
      for(let i=0;i<8;i++){
        const a=i*tau/8
        shiny.quad(0x454954,point(.3,a,.012),point(.62,a+.14,.006),point(.62,a+.23,.006),point(.3,a+.18,.012))
      }
    }else if(style==='mini'||style==='coupe'){
      // Contrasting pressed wheels for the city car and a deep chrome
      // lip with a recessed centre on the fastback.
      const retro=style==='coupe'
      if(retro)ring(matte,0xeae5d5,[[.756,.001],[.799,.001]])
      ring(shiny,retro?0x404550:0xf5ebd6,[[.10,.018],[.267,.027],[.407,.003],[rim-.027,.014]])
      ring(shiny,0xe0e2e4,[[.104,.026],[.241,.032],[.32,.014]])
      for(let j=0;j<(retro?5:9);j++)circle(retro?.432:.491,tau*j/(retro?5:9),
        retro?.096:.062,.016,0x151b21,compact?5:8)
    }else if(rugged){
      ring(shiny,0x25292e,[[.12,.02],[rim-.038,.013]])
      const spokes=style==='pickup'?6:8
      for(let j=0;j<spokes;j++){
        const a=tau*j/spokes
        shiny.quad(style==='pickup'?0x999fa3:0x60615c,
          point(.164,a-.224,.019),point(rim-.04,a-.12,.015),
          point(rim-.04,a+.12,.015),point(.164,a+.224,.019))
        if(!compact)circle(rim-.064,a+.25,.023,.019,0xc0c3c6)
      }
    }else if(steel){
      ring(shiny,0xa6aeb4,[[.10,.014,.71],[.245,.018,1.04],[.37,-.001,.38],[rim-.054,.002,1.1]])
      ring(shiny,0xc0c7ca,[[.194,.021,.53],[.255,.02]])
      if(!compact)ring(shiny,0x353943,[[rim-.097,.005],[rim-.076,.006]])
      const vents=truck?10:12
      for(let i=0;i<vents;i++){
        const a=tau*i/vents
        if(!compact)circle(.435,a,.075,.005,0xc7cdd3,8)
        circle(.418,a,.071,.006,0x11151c,compact?5:8)
      }
    }else{
      const count=sport?7:style==='suv'?6:style==='hatch'?8:5
      const color=sport?0x818994:style==='wagon'?0xaab3bd:style==='hatch'?0x73777b:0xc1c7ce
      for(let i=0;i<count;i++){
        const a=i*tau/count
        const flare=style==='wagon'?.168:style==='suv'?.073:sport?.126:.115
        const bias=style==='car'?.146:style==='wagon'?.038:style==='hatch'?.194:0
        for(const sign of sides){
          const tip=a+sign*flare+bias
          const w=style==='suv'?.105:sport?.04:style==='hatch'?.083:.066
          const root=a+sign*.085
          const l=point(.099,root-.19,.021), r=point(.099,root+.19,.021)
          const b=point(rim-.02,tip-w,.006), c=point(rim-.02,tip+w,.006)
          // A raised centre facet catches a moving edge of light. Black
          // returns continue underneath the face, ahead of the brake disc.
          const hub=point(.123,root,.024),crest=point(rim-.019,tip,.012)
          shiny.quad(color,l,b,crest,hub)
          shiny.quad(style==='hatch'?0x353a43:0x707982,hub,crest,c,r)
          shiny.quad(0x333941,r,c,point(rim-.028,tip+w+.026,-.012),point(.135,root+.225,-.007))
          if(!compact){
            shiny.quad(0x343b44,l,b,point(rim-.03,tip-w-.026,-.012),point(.13,root-.197,-.007))
            shiny.quad(0xe4e9ef,l,b,point(rim-.022,tip-w*.66,.009),point(.135,root-.12,.023))
          }
        }
      }
    }
    ring(shiny,0x656e78,[[0,.023,.34],[.152,.022,1.12],[.178,.008,.31]],compact?10:18)
    circle(0,0,.098,.024,0x141820,compact?8:16)
    circle(0,0,.05,.025,open?0xc62122:0x939ba5,8)
    if(!compact&&!open){
      if(sport||style==='hatch'){
        for(let j=0;j<24;j++)circle(disc-.089,j*tau/24,.017,-.028,0x191c20,4)
      }
      const bolts=truck?10:5
      for(let b=0;b<bolts;b++)circle(truck?.214:.122,b*tau/bolts,.022,.025,truck?0xe1e4e6:0x13181f)
    }
    shiny.axles.push([start,shiny.positions.length/3,radius,z])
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
  const serial = { wagon:728, suv:346, van:482, courier:569, service:277, truck:619, sport:916, hatch:293, coupe:702, mini:161,
    pickup:589, offroad:274, bus:687, tanker:604, container:925, reefer:413, curtain:466, cargo:873 }[style] || 875;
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
function tallBody({paint: body}, van, color) {
  // Medium distance. The near model's actual LEDs remain lit here. Build the
  // silhouettes and the lens surrounds on the same curves, in a single batch.
  const {lerp}=THREE.MathUtils;
  const shade=new THREE.Color(color).multiplyScalar(.69);
  const lip=new THREE.Color(color).multiplyScalar(.36);
  const belt=van?1.073:1.116, hood=van?.94:1.003, crest=van?1.865:1.635;
  const nose=van?-1.494:-1.155, end=2.14;
  const roofFront=van?-.735:-.312, roofBack=van?2.085:1.603;
  const h=z=>z<nose?lerp(hood,belt,(z+end)/(nose+end)):lerp(belt,belt+.044,(z-nose)/(end-nose));
  const top=van?.8:.73;
  const side=(s,z,v,d=0)=>[s*(lerp(.88,top,v)+d),lerp(h(z),crest,v),z];
  const screen=(f,x,v,d=0)=>{
    const z=f>0?lerp(end,roofBack,v):lerp(nose,roofFront,v);
    return [x*lerp(.88,top,v),lerp(h(z),crest,v)+.027*(1-x*x),
      z+f*((f<0?.126:van?.108:.079)*(1-x*x)+d)];
  };
  const face=(f,x,y,d=0)=>[x*lerp(.91,.88,THREE.MathUtils.smoothstep(y,.86,h(f*end))),y,
    f*(end+(.176-.034*x*x-.142*x**6)*(1-.18*THREE.MathUtils.smoothstep(y,.86,h(f*end)))+d)];
  const strip=(c,f,a,b,y,t,d,n=2)=>body.grid(c,n,1,(u,v)=>face(f,lerp(a,b,u),y+v*t,d),f<0);
  const pane=(c,f,a,b,y,t,d)=>body.grid(c,3,1,(u,v)=>screen(f,lerp(a,b,u),y+v*t,d),f<0);
  const stamp=(f,x,y)=>{
    const z=f*2.347;
    const mark=(c,a,b,w,t,d)=>body.quad(c,[a,b,z+f*d],[a+w,b,z+f*d],
      [a+w,b+t,z+f*d],[a,b+t,z+f*d],f<0);
    mark(black,x-.281,y-.079,.562,.158,0);
    mark(0xfafaf2,x-.261,y-.058,.522,.116,.008);
    mark(0x1156a5,x-.258,y-.058,.047,.116,.013);
    for(let i=0;i<6;i++)mark(charcoal,x-.19+.074*i,y-.034,.039,.068,.015);
  };

  // Arched wheel openings and dark backs. The wheels themselves are shared
  // with the other medium-distance vehicles.
  const r=van?.341:.39, arch=r+.042;
  const stations=[[-end,.22],[-1.89,.22]];
  for(const z of [-1.406,1.408]){
    stations.push([z-arch-.02,.22]);
    for(let i=0;i<=6;i++){
      const a=Math.PI*(i/6-.5);
      stations.push([z+arch*Math.sin(a),r+arch*Math.cos(a)]);
    }
    stations.push([z+arch+.02,.22]);
  }
  stations.push([1.895,.22],[end,.22]);
  for(const s of sides){
    body.grid(color,stations.length-1,2,(u,v,i)=>{
      const [z,y]=stations[i];
      return [s*(v===1?.88:Math.abs(z)===end||v===0?.91:.926),lerp(y,h(z),v),z];
    },s>0);
    const flank=(c,a,b,y,t,d=.935)=>body.quad(c,[s*d,y,a],[s*d,y,b],[s*d,y+t,b],[s*d,y+t,a],s>0);
    for(const z of [-1.406,1.408]){
      flank(black,z-.453,z+.453,.18,2*r-.071,.795);
      body.grid(charcoal,6,1,(u,v)=>{
        const a=Math.PI*(u-.5);
        const lip=arch-.035+.077*v;
        return [s*.937,r+lip*Math.cos(a),z+lip*Math.sin(a)];
      },s>0);
    }
    flank(charcoal,-.98,.98,.2,.16);
    flank(van?0x494c50:silver,-.921,.921,.282,.028,.941);
    for(const z of [-.941,.16,.954])flank(lip,z,z+.016,.357,h(z)-.357);
    for(const z of van?[.022,.33]:[.028,.788])flank(van?black:silver,z-.09,z+.09,.924,.043);
    body.grid(color,4,1,(u,v)=>side(s,lerp(lerp(nose,roofFront,v),lerp(end,roofBack,v),u),v),s>0);
    const windowSide=(c,a,b,p,q,y,t,d)=>body.grid(c,1,1,(u,v)=>
      side(s,lerp(lerp(a,p,v),lerp(b,q,v),u),y+t*v,d),s>0);
    windowSide(windowTint,nose+.088,.12,roofFront+.044,.055,.032,.894,.013);
    body.box(charcoal,s*.993,1.214,van?-1.104:-.865,.289,van?.179:.129,.153);
    if(van){
      windowSide(shade,.237,2.035,.237,2.035,.087,.792,.009);
      for(const [a,b] of [[.28,1.235],[1.317,1.995]])windowSide(color,a,b,a,b,.124,.713,.015);
      flank(charcoal,-.928,.925,.48,.082);
      flank(charcoal,1.118,2.043,.988,.046);
    }else{
      windowSide(0x11212c,.182,1.936,.117,1.347,.044,.884,.015);
      windowSide(black,.076,.241,.006,.178,.035,.895,.023);
      windowSide(black,1.203,1.284,.819,.905,.044,.886,.024);
      windowSide(silver,nose+.09,1.93,nose+.09,1.93,.028,.034,.024);
      body.box(0x494f55,s*.631,1.656,.641,.045,.043,1.631);
      flank(0x54101e,1.942,2.14,.954,.111,.91);
    }
  }
  body.box(black,0,.228,0,1.711,.113,4.35);
  for(const f of sides){
    body.grid(color,8,2,(u,v)=>face(f,u*2-1,lerp(.22,h(f*end),v)),f<0);
    body.grid(color,8,1,(u,v)=>{
      const x=u*2-1;
      return v?screen(f,x,0):face(f,x,h(f*end));
    },f<0);
    body.grid(color,6,1,(u,v)=>screen(f,u*2-1,v),f<0);
    strip(charcoal,f,-1,1,.214,van?.221:.186,.016,8);
    for(const s of sides){
      const z=van?1.792:1.849;
      const a=f*z,b=f*end,t=van?.435:.4;
      body.quad(charcoal,[s*.94,.212,a],[s*.94,.212,b],[s*.94,t,b],[s*.94,.37,a],s===f);
      body.quad(charcoal,[s*.94,.212,b],face(f,s,.212,.016),face(f,s,t,.016),[s*.94,t,b],s===f);
    }
  }
  body.grid(color,6,2,(u,v)=>{
    const a=screen(-1,2*u-1,1),b=screen(1,2*u-1,1);
    return [a[0],a[1]+.042*(1-4*(u-.5)**2)*Math.sin(v*Math.PI),lerp(a[2],b[2],v)];
  },true);
  pane(windowTint,-1,-.923,.923,.045,.875,.016);
  strip(black,-1,-.543,.543,van?.566:.394,van?.298:.529,.022,6);
  strip(black,-1,-.68,.68,.283,.158,.037,6);
  if(van){
    for(const y of [.644,.716,.802])strip(silver,-1,-.537,.537,y,.027,.039,4);
  }else{
    for(let i=-5;i<=5;i++)strip(0x848b93,-1,.088*i-.014,.088*i+.014,.42,.471,.039,1);
  }
  for(const s of sides){
    strip(0x171c22,-1,s*.512,s*.998,van?.712:.771,.175,.032,5);
    strip(0xfff3d9,-1,s*.58,s*.862,van?.763:.825,.049,.043);
    strip(black,-1,s*.688,s*.929,.384,.225,.033);
  }
  strip(silver,-1,-.069,.069,.691,.117,.052);
  stamp(-1,0,.523);

  if(van){
    for(const [a,b] of [[-.797,.132],[.235,.797]]){
      pane(black,1,a,b,.057,.824,.013);
      pane(windowTint,1,a+.029,b-.029,.089,.751,.027);
      pane(black,1,a+.056,b-.138,.143,.032,.039);
    }
    for(const x of [-.836,.18,.836]){
      strip(lip,1,x-.011,x+.011,.457,.66,.012,1);
      pane(lip,1,x-.011,x+.011,0,.961,.012);
    }
    pane(lip,1,-.82,.82,.948,.023,.021);
    for(const s of sides){
      body.grid(0x500d1a,1,2,(u,v)=>{
        const q=.843+.154*u;
        return [s*q*(.893-.057*v),.704+.851*v,2.164+.483*(1-q)-.025*v];
      },s<0);
      body.grid(0x430b17,2,2,(u,v)=>{
        const x=u===0?.997*(.893-.057*v):.942-.094*v;
        return [s*x,.704+.851*v,(u===1?2.092:2.16545)-.025*v];
      },s<0);
      strip(0xb9c0c6,1,s*.724,s*.87,.57,.047,.023);
      pane(0x4b4d52,1,s*.731,s*.893,.714,.055,.023);
    }
    strip(black,1,-.677,.022,.861,.063,.024,4);
    strip(0xbfc6cf,1,-.059,.059,.931,.115,.025);
    stamp(1,-.305,.756);
  }else{
    pane(0x142230,1,-.903,.903,.053,.847,.015);
    pane(black,1,-.103,.591,.128,.039,.033);
    body.box(charcoal,0,1.631,1.751,1.406,.047,.226);
    strip(0x190f16,1,-.954,.954,.949,.132,.019,10);
    for(const s of sides){
      strip(0x600f19,1,s*.422,s*.993,.924,.164,.035,6);
      strip(black,1,s*.587,s*.922,.405,.071,.02,3);
      strip(0x868a91,1,s*.535,s*.881,.249,.115,.036,3);
      strip(black,1,s*.567,s*.847,.274,.062,.047,3);
    }
    strip(silver,1,-.058,.058,.956,.118,.043);
    strip(black,1,-.357,.357,.792,.035,.028);
    stamp(1,0,.69);
  }
}

function formula(parts) {
  const { paint, matte, shiny, lights, compact } = parts;
  const gold = 0xffca21, carbon = 0x11151c
  const n = compact ? 8 : 16
  matte.hull(0x141820, [[-1.196, 0.665, 0.069, 0.141], [-0.782, 0.841, 0.056, 0.166],
    [0.735, 0.825, 0.056, 0.146], [1.731, 0.49, 0.061, 0.209]], true);
  paint.hull(white, [
    [-2.641,.054,.163,.224],[-2.583,.103,.139,.264], [-1.77, 0.167, 0.192, 0.396],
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
  // Radiused airbox mouth, carbon rim and a thin yellow highlight.
  const mouth = (u, r, z) => [.146*r*Math.cos(u*2*Math.PI), .846+.109*r*Math.sin(u*2*Math.PI), z]
  matte.grid(black, n, 2, (u,v)=>mouth(u,v,.368-.028*v))
  shiny.grid(gold, n, 1, (u,v)=>mouth(u,1+.085*v,.34+.001*v))
  paint.grid(white,n,2,(u,v)=>mouth(u,1.085+.071*v,.341+.063*v*v))
  for(const s of sides){
    // Engine cover flash and sculpted cooling vents
    const spine=(v,w)=>{
      const z=.684+.912*v
      const width=z<1.14?.238-.027*(z-.621)/.519:.211-.075*(z-1.14)/.844
      return [s*(width+.002),.905-v*.319-(.058-.025*v)*w,z]
    }
    matte.grid(carbon, 6, 1, spine)
    shiny.grid(gold, 6, 1, (u,v)=>spine(u,1+.28*v))
    if(!compact)for(let i=0;i<5;i++){
      matte.rod(black, [s*(.237-i*.003),.703-i*.016,.660+i*.051],
        [s*(.235-i*.003),.622-i*.014,.603+i*.051],.011)
    }
  }
  matte.oval(black, 0, 0.588, 0.018, 0.272, 0.051, 0.485);
  const helmet = (a,b,r=1)=>[.153*r*Math.sin(a)*Math.cos(b), .696+.168*r*Math.sin(b),.134-.17*r*Math.cos(a)*Math.cos(b)]
  shiny.grid(gold, n, 8, (u,v)=>helmet(u*2*Math.PI,(v-.5)*Math.PI))
  shiny.grid(0x182338, n, 3, (u,v)=>helmet((u-.5)*3.65, v*.56-.145,1.024))
  matte.grid(white,n,1,(u,v)=>helmet(u*2*Math.PI,.425+.12*v,1.02))
  matte.grid(0xc42824,n,1,(u,v)=>helmet(u*2*Math.PI,-.25-.15*v,1.02))
  // Continuous stripe wrapping up the top of the nose.
  const hood = [[-2.641,.226],[-2.583,.266],[-1.77,.398],[-.762,.589],[-.435,.588]]
  for (const [w,c,d] of [[.055,carbon,0],[.016,gold,.002]]) {
    matte.grid(c,1,4,(u,v,i,j)=>[(u*2-1)*w,hood[j][1]+d,hood[j][0]])
  }
  matte.rod(black, [0, 0.56, -0.417], [0, 0.785, -0.313], 0.026);
  // Multi-element swept wings. The lower surface folds back onto the
  // leading edge, keeping the aerofoils solid when seen from below.
  function wing(batch, c, width, y, z, chord, rise, bow, sweep) {
    const foil=(u,v)=>{
      const x=u*2-1, a=1-Math.abs(2*v-1)
      const curve=Math.sin(a*Math.PI)
      return [width*x,y+bow*x*x+rise*a*a-.019*curve+(v>.5?-.019:.013)*curve,z+chord*a+sweep*x*x]
    }
    batch.grid(c,n,compact?4:8,foil)
    shiny.grid(gold,n,1,(u,v)=>foil(u,.447+.053*v))
  }
  wing(matte,carbon,.591,.713,2.214,.358,.104,.085,.043)
  wing(paint,white,.592,.843,2.47,.182,.129,.027,.02)
  wing(matte,black,.567,.312,2.135,.291,.083,.05,.034)
  for(let i=0;i<3;i++)wing(i===2?paint:matte,i===2?white:carbon,.953,
    .08+.047*i,-2.698+.13*i,.181-.018*i,.048+.02*i,.026,.067)
  matte.rod(charcoal,[0,.751,2.316],[0,.959,2.595],.026)
  shiny.rod(silver,[0,.795,2.354],[0,.977,2.616],.009)
  matte.box(black, 0, 0.217, 2.164, 1.089, 0.092, 0.605, -0.293);
  matte.box(0x1d2125, 0, 0.125, 2.168, 1.051, 0.058, 0.526, -0.103);
  for (let j = -2; j <= 2; j++) matte.box(black, j * 0.196, 0.193, 2.249, 0.029, 0.163, 0.474);
  matte.box(charcoal, 0, 0.393, 2.399, 0.183, 0.204, 0.18);
  for (let i = 0; i < 4; i++) lights.box(red, 0, 0.342 + i * 0.031, 2.497, 0.128, 0.023, 0.021);
  // Waterfall sidepods narrow to a waist around the gearbox. Livery
  // follows the actual cross-sections, including the flared front lip.
  for(const side of sides){
    const sections=[[-.69,.526,.185,.411,.115],[-.645,.53,.253,.414,.161],
      [-.44,.535,.29,.409,.198],[-.126,.529,.29,.38,.208],
      [.31,.487,.265,.321,.171],[.78,.42,.229,.253,.12],[1.253,.36,.19,.207,.076]]
    const pod=(a,j,r=1)=>{
      const [z,x,w,y,h]=sections[j]
      const b=t=>Math.sign(t)*Math.pow(Math.abs(t),.668)
      return [side*(x+w*b(Math.cos(a))*r),y+h*b(Math.sin(a))*r,z]
    }
    paint.grid(white,n,6,(u,v,i,j)=>pod(u*2*Math.PI,j))
    matte.grid(black,n,1,(u,v)=>pod(u*2*Math.PI,0,v))
    matte.grid(carbon,n,1,(u,v)=>pod(u*2*Math.PI,6,v))
    shiny.grid(gold,n,1,(u,v)=>pod(u*2*Math.PI,0,.916+.084*v))
    // Sample the sidepod at the exact triangulation of its parent surface,
    // including the angular seam. The livery no longer sinks into the pod.
    const wrap=(a,j)=>{
      const t=(a+2*Math.PI)*n/(Math.PI*2),i=Math.floor(t)
      const p=pod(i*Math.PI*2/n,j,1.012),q=pod((i+1)*Math.PI*2/n,j,1.012)
      return p.map((c,k)=>THREE.MathUtils.lerp(c,q[k],t-i))
    }
    matte.grid(carbon,5,6,(u,v,i,j)=>wrap(.37-.81*u-.044*j,j))
    shiny.grid(gold,1,6,(u,v,i,j)=>wrap(.546-.157*u-.044*j,j))
    shiny.grid(gold,1,6,(u,v,i,j)=>wrap(-.49-.094*u-.044*j,j))
    matte.path(black,[[.561*side,.128,-1.19],[.822*side,.14,-.783],[.824*side,.142,.713],[.582*side,.162,1.365]],.023)
    for (let i=0;i<(compact?3:6);i++){
      matte.box(charcoal,side*.54,.588-i*.014,-.156+i*.072,.203,.012,.032,.194)
    }
    matte.path(black,[[0,.785,-.313],[side*.14,.796,-.287],[side*.236,.786,-.152],[side*.267,.693,.247],[side*.264,.603,.457]],.025,compact?5:8)
    matte.rod(black, [side * 0.306, 0.562, -0.382], [side * 0.598, 0.616, -0.421], 0.017);
    shiny.box(charcoal, side * 0.614, 0.638, -0.421, 0.171, 0.083, 0.1);
    const endPlate=(x,y,z,dy,dz,rake)=>{
      const point=(u,v,offset=0)=>[side*(x+offset),y+dy*v,z+dz*(side>0?1-u:u)+v*rake]
      paint.grid(white,1,1,(u,v)=>point(u,v))
      matte.grid(carbon,1,1,(u,v)=>point(u,v*.25,.002))
      shiny.grid(gold,1,1,(u,v)=>point(u,.25+.085*v,.002))
      // Race number 17
      const mark=(a,b,c,d,slant=0)=>shiny.quad(white,point(a,b,.004),
        point(a+c,b,.004),point(a+c+slant,b+d,.004),point(a+slant,b+d,.004))
      mark(.298,.411,.068,.454,.053)
      mark(.487,.78,.239,.085)
      mark(.492,.411,.072,.37,.159)
    }
    endPlate(.953,.088,-2.642,.259,.46,.075)
    endPlate(.602,.536,2.205,.466,.481,.006)
    matte.box(black,side*.584,.769,2.662,.046,.428,.059)
    if(!compact)for(let j=0;j<3;j++){
      matte.rod(carbon,[side*(.35+.19*j),.11,-2.54],[side*(.35+.19*j),.282,-2.26],.009)
    }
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

const tools = {wheelPair, plate, headlightGlow, rearSignal,fenders}
// A truck is assembled from shared buffers. Each tractor is modelled once
// per quality tier, as are the six chassis / trailer sets. Only the small
// light strip needs a new buffer per pairing. Keep the three opaque draws.
const tractors=new Map(), trailers=new Map()
// Bake sky tint and tyre/rocker occlusion into the cached vertex colours,
// rather than sampling extra textures in every fragment or adding AO quads.
// Work on the separate streams before the cab's mixed paint mask is encoded.
function shadeVehicle({paint,matte,shiny,style,cab}){
  const truck=!!cab||freightStyles.includes(style)
  const open=style==='formula'
  const high=vanStyles.includes(style)||outdoorStyles.includes(style)
  const skirt=truck?1.31:open?.48:high?.89:.74
  const sill=truck?1.98:open?.54:style==='sport'?.81:style==='coupe'?.91:high||style==='suv'?1.105:.975
  const glassHeight=truck?.88:open?.26:style==='sport'?.32:high?.76:style==='suv'?.55:.405
  for(const batch of [paint,matte,shiny]){
    if(!batch)continue
    const {colors,positions}=batch
    for(let i=0;i<positions.length;i+=3){
      const x=Math.abs(positions[i]), y=positions[i+1], z=positions[i+2]
      const r=colors[i],g=colors[i+1],b=colors[i+2]
      if(batch===shiny&&y>sill-.092&&b>.016&&b<.05&&g>r*1.52&&b>r*2){
        // Laminate is darker at the rubber joint. Graduated blue toward
        // the roof leaves enough range for the moving reflected treeline.
        const level=THREE.MathUtils.smoothstep(y,sill-.022,glassHeight+sill)
        const tint=(.34+1.63*level)*(truck||z<.1?1.11:.88)
        colors[i]=r*tint+.008*level
        colors[i+1]=g*tint+.007*level
        colors[i+2]=b*tint+.004*level
        continue
      }
      const foot=THREE.MathUtils.smoothstep(y,0,skirt)
      let factor=.53+.47*foot
      if(batch===paint){
        const edge=THREE.MathUtils.smoothstep(x,.42,truck?1.17:.86)
        const shoulder=THREE.MathUtils.smoothstep(y,sill*.68,sill*.97)
        factor*=1+edge*(.11*shoulder-.105*(1-shoulder))
      }else if(batch===shiny&&y<skirt){
        // Wheel faces rotate. Keep their lighting in the view-dependent
        // material so a highlight doesn't orbit along with each spoke.
        continue
      }else if(truck&&y>=1.15&&!cab){
        // Keep lettering and backing panels in the same light.
        factor*=.79+.21*THREE.MathUtils.smoothstep(y,1.15,3.8)
      }
      colors[i]=r*factor
      colors[i+1]=g*factor
      colors[i+2]=b*factor
    }
  }
}

function truckModel(style,compact,cab){
  const suffix=compact?'-compact':''
  const front=cab+suffix, back=style+suffix
  if(!tractors.has(front)){
    const paint=new Batch(), matte=new Batch(), shiny=new Batch(), lights=new Batch()
    tractor({paint,matte,shiny,lights,compact,cab},tools)
    shadeVehicle({paint,matte,shiny,cab})
    const shell=new Batch()
    shell.include(paint,paintTag)
    shell.include(matte)
    shell.include(shiny)
    tractors.set(front,{paint:shell.finish(),lights})
  }
  if(!trailers.has(back)){
    const matte=new Batch(), shiny=new Batch(), lights=new Batch(), indicator=new Batch()
    semi({style,variant:freightStyles.indexOf(style),compact,matte,shiny,lights,indicator},tools)
    shadeVehicle({matte,shiny,style})
    trailers.set(back,{matte:matte.finish(),shiny:shiny.finish(),indicator:indicator.finish(),lights})
  }
  const tractorModel=tractors.get(front), trailer=trailers.get(back)
  const lights=new Batch()
  lights.include(tractorModel.lights)
  lights.include(trailer.lights)
  return {...trailer,paint:tractorModel.paint,lights:lights.finish()}
}

function buildModel(style, compact, cab) {
  if(cab)return truckModel(style,compact,cab)
  const parts = {
    style, compact, paint: new Batch(), matte: new Batch(), shiny: new Batch(),
    lights: new Batch(), indicator: new Batch(),
  };
  if (style === 'formula') formula(parts);
  else if (compactStyles.includes(style)) compactCar(parts, tools);
  else if (outdoorStyles.includes(style)) outdoorCar(parts, tools);
  else if (vanStyles.includes(style) || style === 'suv') {
    tallCar(parts, vanStyles.includes(style), tools);
    if(style==='courier'||style==='service')vanGraphics(parts.matte,style,false)
  }
  else roadCar(parts, style === 'sport', style === 'wagon', tools);
  shadeVehicle(parts)
  return {
    paint: parts.paint.finish(), matte: parts.matte.finish(), shiny: parts.shiny.finish(),
    lights: parts.lights.finish(), indicator: parts.indicator.finish(),
  };
}

// Beyond ~40 screen pixels across, the silhouette and active lamps carry the
// identity of a vehicle. Bake all opaque surfaces into one draw at this range.
function distantBody(style,cab) {
  const key=cab?style+':'+cab:style
  if (distanceModels.has(key)) return distanceModels.get(key);
  const color=paintTag;
  const body = new Batch();
  const truck = freightStyles.includes(style);
  const race = style === 'formula';
  const sport = style === 'sport';
  const wagon = style === 'wagon';
  if (truck) {
    const marker=new Batch()
    tractor({paint:marker,matte:body,shiny:body,compact:true,cab},tools,true)
    body.include(marker,paintTag)
    trailerFar(body,freightStyles.indexOf(style),false)
  } else if (compactStyles.includes(style)) {
    compactMid(body,style,color)
  } else if (outdoorStyles.includes(style)) {
    outdoorMid(body,style,color)
  } else if (race) {
    body.hull(color, [[-2.6, 0.1, 0.13, 0.247], [-0.642, 0.36, 0.102, 0.561],
      [0.65, 0.361, 0.1, 0.957], [2.216, 0.174, 0.164, 0.42]], true);
    body.box(black, 0, 0.16, -2.45, 1.949, 0.112, 0.439);
    body.box(black, 0, 0.768, 2.436, 1.198, 0.124, 0.39);
    body.box(color, 0, 0.911, 2.585, 1.182, 0.096, 0.18);
    body.box(charcoal, 0, 0.32, 2.151, 0.787, 0.304, 0.578);
    body.oval(0xffbf22,0,.7,.134,.153,.168,.17)
    body.box(0x171b22,0,.324,2.214,.986,.191,.431)
    for (const s of sides) {
      body.box(color,s*.947,.216,-2.39,.039,.249,.42)
      body.box(black,s*.127,.614,2.345,.052,.494,.115)
      body.rod(black, [0,.785,-.313],[s*.243,.69,.195],.026)
      for (const z of [-1.742,1.806])for(const offset of sides)
        body.rod(black,[s*.164,.353,z+offset*.397],[s*.72,.271,z],.04,4)
    }
    for (const side of sides) {
      body.box(color, side * 0.587, 0.784, 2.454, 0.048, 0.441, 0.467);
      body.box(color, side * 0.542, 0.33, 0.182, 0.48, 0.442, 1.674);
    }
  } else if (vanStyles.includes(style) || style === 'suv') {
    tallBody({ paint: body, matte: body, shiny: body }, vanStyles.includes(style), color);
    if(style==='courier'||style==='service')vanGraphics(body,style,true)
  } else {
    // The full-resolution emitters stay on the car when this level cuts
    // in. Match their lamp heights, wrap, window rake and bumper positions.
    const belt = sport ? .822 : wagon ? .992 : .972;
    const roof = sport ? 1.218 : wagon ? 1.487 : 1.404;
    const w = sport ? 1 : wagon ? .928 : .944;
    const l = sport ? 2.34 : wagon ? 2.402 : 2.373;
    const sill = sport ? .138 : .174;
    const nose = sport ? .587 : wagon ? .782 : .739;
    const deck = sport ? .867 : wagon ? .998 : 1.009;
    const tail = sport ? .707 : wagon ? .845 : .833;
    const upperZ = sport ? -.403 : wagon ? -.437 : -.294;
    const aftZ = sport ? .492 : wagon ? 1.639 : .799;
    const roofW = sport ? .547 : .64;
    const frontZ = sport ? -1.372 : wagon ? -1.199 : -1.142;
    const backZ = sport ? 1.529 : wagon ? 2.143 : 1.794;
    const { lerp } = THREE.MathUtils;

    // Five arch samples keep the sidewalls visible without the close-up
    // wheel-well liners. Pull the corners behind the curved lamp panels.
    function arch(z, radius, high, slope) {
      return [-.412,-.371,-.248,0,.248,.371,.412].map(d => [
        z+d, w*(1-.016*Math.abs(d)/.412), sill, high+slope*d, w*.857,
        Math.abs(d)>.4 ? 0 : radius+Math.sqrt(.139-d*d),
      ]);
    }
    body.hull(color, [
      [.015-l,.684*w,sill+.025,nose,.681*w],
      [.119-l,.875*w,sill+.021,nose+.063,.758*w],
      [.298-l,.973*w,sill+.012,nose+.125,.821*w],
      ...arch(-1.406,.336,belt-.026,.122),
      [0,w*(sport ? .918 : .978),sill,belt+.022,.868*w],
      ...arch(1.408,.345,belt+(sport ? .112 : .055),.016),
      [l-.31,.976*w,sill+.016,deck+.047,.856*w],
      [l-.121,.882*w,sill+.018,deck+.023,.819*w],
      [l-.017,.672*w,sill+.036,deck,.701*w],
    ], true);

    // From belt to roof and back, share sample points across all panes.
    const cab = [
      [frontZ,.819,belt-.064,.748,belt-.027],
      [upperZ,.843,belt-.011,roofW,roof-.082],
      [upperZ+.17,.84,belt-.004,roofW-.01,roof-.043],
      [aftZ-.155,.837,belt+.022,roofW-.01,roof-.04],
      [aftZ,.827,belt+.035,roofW,roof-.078],
      [backZ,.793,deck-.036,sport ? .626 : .716,deck+.024],
    ];
    const top = (i,x) => {
      const [z,,,width,y]=cab[i];
      return [x*width,y+.035*(1-x*x),z];
    };
    const base = (i,s) => [s*cab[i][1],cab[i][2],cab[i][0]];
    body.grid(color,4,3,(u,v,i,j)=>top(j+1,2*u-1),true);
    for(const i of [0,4])body.grid(windowTint,4,1,(u,v,k,j)=>top(i+j,2*u-1),true);

    const fascia = (tint,sign,x0,x1,y,h,depth) => {
      const point=(x,dy)=>[x,y+dy,sign*(l+depth)];
      body.quad(tint,point(x0,0),point(x1,0),point(x1,h),point(x0,h),sign*(x1-x0)<0);
    };
    const py=sport ? .479 : wagon ? .603 : .609;
    const fy=sport ? .334 : .424;
    fascia(black,-1,-.446,.446,sill+.048,nose-sill-.235,.014);
    if(!sport)fascia(charcoal,-1,-.365,.365,nose-.245,.183,.017);
    fascia(silver,-1,-.351,.351,nose-.082,.019,.02);
    fascia(black,1,-.711,.711,sill+.029,.18,.018);
    if(sport)fascia(black,1,-.706,.706,py-.096,.181,.019);
    fascia(sport ? charcoal : silver,1,-.704,.704,sill+.209,.016,.02);
    if(sport){
      fascia(black,1,-.723,.723,py-.099,.205,.014);
      body.box(black,0,deck+.167,l-.15,1.854,.041,.199,-.118);
      body.box(charcoal,0,deck+.101,1.77,1.25,.04,.624,.154);
    }else if(wagon){
      body.box(color,0,roof-.051,aftZ+.085,1.354,.064,.186);
    }
    for(const s of sides){
      const y=s===1 ? py : fy;
      fascia(black,s,-.292,.292,y-.074,.148,.023);
      fascia(0xe4e6e2,s,-.263,.263,y-.058,.116,.031);
      fascia(0x244882,s,-.262*s,-.22*s,y-.058,.116,.033);
      fascia(0x44484f,s,-.17,.218,y-.019,.038,.033);
      fascia(silver,s,-.043,.043,(s===1 ? tail : nose-.13)-.035,.069,.024);

      for(let i=0;i<4;i++){
        body.quad(windowTint,base(i,s),base(i+1,s),top(i+1,s),top(i,s),s>0);
      }
      body.rod(color,base(0,s),top(1,s),.033,4);
      if(!sport)body.rod(black,[s*.845,belt,.153],[s*roofW,roof-.054,.078],.037,4);
      const C=top(4,s),D=base(5,s),B=base(4,s);
      const post= B.map((p,i)=>lerp(p,D[i],wagon ? .59 : .32));
      body.quad(windowTint,B,post,C,B.map((p,i)=>lerp(p,C[i],.5)),s>0);
      body.quad(color,C,post,D,top(5,s),s<0);
      if(wagon){
        body.rod(silver,[s*.581,roof-.008,-.238],[s*.575,roof-.008,aftZ-.136],.022,3);
        for(const z of [-.238,aftZ-.136])body.box(charcoal,s*.576,roof-.039,z,.039,.079,.094);
        body.rod(black,[s*.848,belt+.02,1.217],[s*.64,roof-.054,1.105],.027,3);
      }
      body.box(color,s*.987,belt+.084,sport ? -.884 : -.801,.253,.107,.166);
      body.box(0x46525d,s*.987,belt+.076,sport ? -.807 : -.723,.201,.079,.022);
      for(const z of [-1.406,1.408]){
        body.grid(charcoal,6,1,(u,v)=>{
          const a=Math.PI*u;
          return [s*(w-.008),lerp(sill,.346+.364*Math.sin(a),v),z-.374*Math.cos(a)];
        },s>0);
      }
      body.box(charcoal,s*w*.949,sill+.025,0,.07,.092,2.035);
      if(sport){
        body.box(black,s*.482,deck+.073,l-.162,.06,.22,.11,-.26);
        body.quad(black,[s*.945,.317,.375],[s*.991,.718,.94],[s*1.001,.322,.96],[s*.968,.317,.69],s<0);
      }

      // Recesses under the common LED strips. The last two facets wrap
      // the cheek in depth so glowing guides don't appear detached.
      for(const sign of sides){
        const rear=sign>0;
        const start=rear ? (sport ? .075 : wagon ? .236 : .284) : (sport ? .453 : .381);
        const y=rear ? tail-.075 : nose-(sport ? .173 : .19);
        const corner=[[start,.004],[.676,-.006],[.843,-.047],[.944,-.166]];
        body.grid(rear ? 0x460818 : 0x263344,3,1,(u,v,i)=>{
          const [k,z]=corner[i];
          return [s*w*k,y+(rear ? .059 : .064)*u*u+(rear ? .146 : .119)*v,sign*(l+z)];
        },s*sign<0);
      }
      fascia(black,-1,s*.511,s*.7,sill+.052,nose-sill-.297,.009);
      body.quad(black,[s*.7,sill+.052,-l-.009],[s*w*.86,sill+.092,.081-l],
        [s*w*.86,nose-.209,.081-l],[s*.7,nose-.245,-l-.009],s>0);
      body.quad(black,[s*.711,sill+.029,l+.018],[s*w*.86,sill+.084,l-.133],
        [s*w*.86,sill+.219,l-.133],[s*.711,sill+.209,l+.018],s<0);
      body.quad(black,[s*.511,sill+.052,-l-.009],[s*.511,sill+.056,-l+.036],
        [s*.511,nose-.245,-l+.036],[s*.511,nose-.245,-l-.009],s<0);
      fascia(0x858994,1,s*.516,s*.701,sill+.071,.082,.026);
      fascia(black,1,s*.532,s*.688,sill+.084,.055,.03);
      if(!sport){
        for(const z of [.026,.793])body.box(0x89969f,s*w*.986,belt-.106,z,.016,.026,.173);
      }
    }
  }
  const customWheels=compactStyles.includes(style)||outdoorStyles.includes(style)
  const axles = customWheels ? [] : truck ? [-6.963, -3.584, 4.197, 5.406, 6.615] : race ? [-1.742, 1.806] : [-1.406, 1.408];
  const outer = truck ? 1.234 : race ? .984 : sport ? 1.017 : .945;
  for (const z of axles) {
    const r = truck ? .498 : race ? .36 : style === 'suv' ? .39 : .341;
    const width = truck ? .403 : race ? .37 : .233;
    for (const s of sides) {
      // A few flat spokes and a dark brake disc keep the wheels legible
      // between the detailed rims and the tiny batched silhouettes.
      body.add(new THREE.CylinderGeometry(r,r,width,10)
        .rotateZ(Math.PI / 2).translate(s*(outer-width/2),r,z),0x11151a);
      const point=(h,angle,d=.006)=>[s*(outer+d),r+h*r*Math.cos(angle),z+h*r*Math.sin(angle)]
      const metal = truck || vanStyles.includes(style);
      const size=metal?.585:sport?.756:.67;
      body.add(new THREE.CircleGeometry(size*r,10).rotateY(s*Math.PI/2)
        .translate(s*(outer+.004),r,z),race?0x262b31:metal?0x848b92:0x484c54);
      for(let j=0;j<5;j++){
        const a=j*2*Math.PI/5
        body.quad(race?0xffcc18:metal?0x383d44:0xc2c9cf,
          point(metal?.29:race?.48:.12,a-.41),point(size,a-.14),
          point(size,a+.14),point(metal?.29:race?.48:.12,a+.41))
      }
    }
  }
  const geometry = body.finish();
  distanceModels.set(key, geometry);
  return geometry;
}

// Silhouettes share one draw across vehicle families. Only tagged surfaces
// use the chosen paint, while lamps retain their colours at dusk.
function proxyBody(style,tractorStyle) {
  const mesh = new Batch()
  const head = 0xfff0ce, tail=0xfb192c
  const truck=freightStyles.includes(style), race=style==='formula', van=vanStyles.includes(style)
  const wagon=style==='wagon', sport=style==='sport', suv=style==='suv'
  const hatch=style==='hatch',mini=style==='mini',coupe=style==='coupe'
  const pickup=style==='pickup',offroad=style==='offroad',bus=style==='bus'
  const h=van?1.93:suv?1.685:wagon?1.52:sport?1.2:hatch?1.445:mini?1.547:coupe?1.318:1.43
  const y=van?1.02:suv?1.105:sport?.793:coupe?.921:.965
  const l=sport?2.35:hatch?2.14:mini?2.05:coupe?2.345:2.3
  const cab=wagon||van||suv||hatch||mini
  function rectangle(color,x,height,z,w,d){
    const x0=x-w/2,x1=x+w/2
    mesh.quad(color,[x0,height,z],[x1,height,z],[x1,height+d,z],[x0,height+d,z],z<0)
  }
  const lamp=(front,x,height,z,w,d)=>rectangle(front?head:tail,x,height,z,w,d)
  // At this distance a cabin is four panes, not a fully enclosed hull.
  function windows(lo,hi,start,end,roofStart,roofEnd,w,top){
    const lower=(s,z)=>[w*s,lo,z],upper=(s,z)=>[top*s,hi,z]
    for(const s of sides)mesh.quad(windowTint,lower(s,start),lower(s,end),upper(s,roofEnd),upper(s,roofStart),s>0)
    mesh.quad(windowTint,lower(-1,start),lower(1,start),upper(1,roofStart),upper(-1,roofStart),true)
    mesh.quad(windowTint,lower(-1,end),lower(1,end),upper(1,roofEnd),upper(-1,roofEnd))
  }
  if(truck){
    const high=tractorStyle==='scania',star=tractorStyle==='mercedes'
    const roof=high?4:star?3.94:3.88
    mesh.box(paintTag,0,(roof+.43)/2,-6.91,2.43,roof-.43,2.58)
    rectangle(0x192331,0,1.92,-8.213,2.29,high?1.27:1.08)
    rectangle(charcoal,0,.505,-8.219,high?1.64:star?1.53:2.31,1.34)
    rectangle(silver,0,star?1.22:1.57,-8.232,star?.42:high?1.02:1.88,star?.41:.136)
    trailerFar(mesh,freightStyles.indexOf(style),true)
    for(const x of [-.9,.9]){
      lamp(true,x,high?.87:star?.72:.69,-8.26,high?.36:.46,star?.16:.21)
      lamp(false,x,.734,8.19,.49,.185)
    }
  }else if(race){
    mesh.box(paintTag,0,.32,0,1.32,.42,3.77)
    mesh.box(charcoal,0,.159,-2.445,1.94,.127,.477)
    mesh.box(paintTag,0,.28,-2.208,.276,.162,.816)
    mesh.box(charcoal,0,.86,2.45,1.26,.29,.45)
    mesh.box(paintTag,0,.742,.72,.44,.49,.5)
    lamp(false,0,.303,2.53,.204,.188)
  }else if(pickup||bus||offroad){
    const w=pickup?.968:bus?.931:.95
    const front=pickup?-2.46:bus?-2.37:-2.22, back=pickup?2.46:bus?2.37:2.17
    const low=bus?.17:.247, belt=bus?1.06:1.17
    const cabStart=bus?-2.26:-1.13, cabEnd=pickup?.89:back
    const top=bus?2:pickup?1.84:1.96
    mesh.box(paintTag,0,(belt+low)/2,(front+back)/2,2*w,belt-low,back-front)
    windows(belt-.035,top-.036,cabStart,cabEnd,cabStart+.39,cabEnd-.12,w*.94,w*.886)
    mesh.box(bus?0xfff8ea:paintTag,0,top-.044,(cabStart+cabEnd+.33)/2,1.77,.102,cabEnd-cabStart-.37)
    if(pickup){
      mesh.box(charcoal,0,belt+.001,1.611,1.72,.035,1.409)
      mesh.box(black,0,.362,2.46,1.91,.198,.087)
    }else if(offroad){
      mesh.box(charcoal,0,2.044,.619,1.59,.131,2.39)
      mesh.add(new THREE.CylinderGeometry(.398,.398,.278,8).rotateX(Math.PI/2).translate(0,1.046,2.301),charcoal)
    }else{
      mesh.box(0xf5ebd6,0,2.074,.136,1.53,.168,3.98)
      mesh.box(0xfff8ea,0,1.117,0,1.879,.14,4.76)
      for(const z of [-.703,.273,1.277])mesh.box(white,0,1.549,z,1.763,.81,.096)
    }
    rectangle(charcoal,0,.592,front-.02,.99,.328)
    rectangle(0xe4e3df,0,.479,back+.02,.55,.124)
    for(const s of sides){
      lamp(true,s*.682,bus?.647:.797,front-.05,.395,.147)
      lamp(false,s*.809,bus?.619:.724,back+.041,.156,.332)
    }
  }else{
    const w=sport?1:mini?.88:coupe?.955:.93
    mesh.hull(paintTag,[[-l,w*.87,.226,y-.143],[-1.42,w,.16,y],[1.76,w,.165,y+.025],[l,w*.9,.2,y-.027]],true)
    windows(y-.045,h-.027,van?-1.495:-1.152,van?.32:cab?l-.145:1.77,-.32,van?.3:cab?l-.73:.698,.824,.721)
    mesh.box(mini?0xfff9ea:paintTag,0,h-.028,cab?(l-1.04)*.5:.194,1.45,.083,cab?l-.383:1.04)
    if(hatch)mesh.box(charcoal,0,h-.02,1.558,1.549,.081,.361)
    if(van){
      mesh.box(paintTag,0,1.458,1.216,1.78,.896,2.112)
      mesh.box(windowTint,0,1.5,2.276,1.505,.589,.025)
    }
    rectangle(charcoal,0,y-.612,-l-.02,.97,.366)
    rectangle(0xe4e3df,0,y-.428,l+.02,.55,.124)
    for(const s of sides){
      lamp(true,.666*s,y-.292,-l-.05,.432,.126)
      lamp(false,(van?.792:.632)*s,y-.203,l+.035,van?.157:.498,van?.642:.12)
    }
  }
  const wheels=truck?[-6.94,-3.58,4.24,6.6]:race?[-1.74,1.806]:pickup||bus?[-1.536,1.536]:hatch||coupe||mini?[-1.314,1.301]:[-1.406,1.408]
  // Squared-off inner contact patch is hidden behind the sill at this range.
  for(const z of wheels){
    const r=truck?.505:suv||pickup||offroad?.397:.347
    mesh.box(0x11151c,0,r*.874,z,truck?2.46:race?2:mini?1.76:1.873,r*1.748,r*1.735)
  }
  const geo=mesh.finish()
  const colors=geo.attributes.color
  const treatment=new Float32Array(colors.count)
  const rgb=new THREE.Color()
  for(let i=0;i<colors.count;i++){
    const c=rgb.fromBufferAttribute(colors,i).getHex()
    if(c===paintTag||(rgb.r>0&&rgb.r===rgb.b&&rgb.g===0))treatment[i]=1
    else if(c===head||c===tail)treatment[i]=2
  }
  geo.setAttribute('treatment',new THREE.BufferAttribute(treatment,1))
  return geo
}

export function distantTraffic(scene) {
  return createHorizonBatch(scene,proxyBody)
}

function geometryFor(style, compact, cab) {
  const key=style+(cab||'')+(compact?'-compact':'')
  if(!shapes.has(key))shapes.set(key,buildModel(style,compact,cab))
  return shapes.get(key)
}

// Build one cached body during an idle slice of the intro or menu. The
// on-demand path remains available to browsers without idle callbacks.
export function warmVehicle(style,compact){
  const cab=tractorFor(style)
  geometryFor(style,compact,cab)
  distantBody(style,cab)
}

export function selectTrafficDetail(group,compact){
  const data=group.userData
  if(data.compact===compact)return
  const model=geometryFor(group.name,compact,data.cab)
  const {detail,lights,blinker}=data
  const close=detail.levels[0].object
  close.children[0].geometry=model.paint
  close.children[1].geometry=model.matte
  close.children[2].geometry=model.shiny
  lights.geometry=model.lights
  blinker.geometry=model.indicator
  const truck=freightStyles.includes(group.name)
  detail.levels[1].distance=compact?(truck?34:22):(truck?54:39)
  data.compact=compact
}

export function createTrafficVehicle(kind, colorHexNumber=0x798795, id, compact=false, tractorStyle) {
  const oldStyle=colorHexNumber%3===0?'wagon':'car'
  const style=kind==='car'?carStyles[id%carStyles.length]??oldStyle:kind
  const cab=tractorFor(style,tractorStyle)
  const model=geometryFor(style,compact,cab)
  const group=new THREE.Group()
  group.name=style
  const blinker=new THREE.Mesh(model.indicator,flash)
  blinker.name='indicator'
  blinker.visible=false
  const detail=new THREE.LOD()
  const close=new THREE.Group()
  close.add(
    new THREE.Mesh(model.paint,finishFor(colorHexNumber,false,cab)),
    new THREE.Mesh(model.matte,trim),
    new THREE.Mesh(model.shiny,glass),
  )
  const distant=new THREE.Mesh(distantBody(style,cab),finishFor(colorHexNumber,true))
  detail.addLevel(close,0)
  detail.addLevel(distant,34,.11)
  distant.visible=false
  const lights=new THREE.Mesh(model.lights,lamps)
  group.add(blinker,lights,detail)
  Object.assign(group.userData,{cab,lights,detail,blinker,tint:new THREE.Color(colorHexNumber)})
  selectTrafficDetail(group,compact)
  return group
}

export function repaintVehicle(group,color,cab=group.userData.cab){
  const data=group.userData
  const {detail,tint}=data
  if(cab!==data.cab){
    data.cab=tractorFor(group.name,cab)
    const model=geometryFor(group.name,data.compact,data.cab)
    detail.levels[0].object.children[0].geometry=model.paint
    data.lights.geometry=model.lights
    detail.levels[1].object.geometry=distantBody(group.name,data.cab)
  }
  tint.setHex(color)
  detail.levels[0].object.children[0].material=finishFor(color,false,data.cab)
  detail.levels[1].object.material=finishFor(color,true)
}

export function signalVehicle(group, blinkBool, direction = 1) {
  const indicator = group.getObjectByName('indicator');
  indicator.visible = blinkBool;
  indicator.scale.x = direction < 0 ? -1 : 1;
}

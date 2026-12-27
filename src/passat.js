import { rollingGear } from './passat-wheels.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Metres, +Z at the tail. Each horizontal section describes height, half-width,
// and tailgate depth. Close section pairs form the bumper creases.
const sections = [
  [.205, .825, 2.227], [.23, .876, 2.30],
  [.268, .893, 2.35], [.327, .906, 2.397],
  [.352, .91, 2.415], [.368, .914, 2.428],
  [.418, .922, 2.444], [.438, .924, 2.443],
  [.454, .925, 2.434], [.48, .927, 2.387],
  [.493, .928, 2.377], [.525, .929, 2.374],
  [.608, .93, 2.385], [.633, .931, 2.398],
  [.649, .931, 2.402], [.656, .93, 2.399],
  [.682, .927, 2.384], [.746, .923, 2.369],
  [.817, .922, 2.368], [.865, .923, 2.372],
  [.91, .926, 2.371], [.925, .923, 2.368],
  [.939, .916, 2.36], [.955, .896, 2.337],
  [.976, .868, 2.308], [.99, .846, 2.287],
]
const wheels = [-1.511, 1.33]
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
  // Pressed-in license plate pocket, broad shoulders and a shallow crease
  // under the lamps. All the decals share this surface.
  const recess = smoothstep(y, .48, .522) * (1 - smoothstep(y, .604, .65))
  const slope = .37 + (y - .56) * .22
  const shoulder = smoothstep(abs(x), .44, .75) * (1 - smoothstep(abs(x), .75, .91))
  const sculpt = .012 * shoulder * smoothstep(y, .45, .74) * (1 - smoothstep(y, .85, .97))
  return [x, y, z - crown(x / width) + sculpt + offset -
    .036 * recess * (1 - smoothstep(abs(x), slope - .1, slope + .16))]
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

function wire(points, radius, curved = true, sides = 5) {
  const vectors = points.map(p => new THREE.Vector3(...p))
  const path = curved ? new THREE.CatmullRomCurve3(vectors) : new THREE.LineCurve3(...vectors)
  return new THREE.TubeGeometry(path, curved ? Math.ceil(points.length * 1.65) : 1, radius, sides)
}

function oval(x, y, z, w, h, d) {
  return new THREE.SphereGeometry(1, 12, 6).scale(w, h, d).translate(x, y, z)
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
    const white = ctx.createLinearGradient(0, 0, 0, 210)
    for (const [t, c] of [[0, '#979ba2'], [.19, '#ecece9'], [.7, '#fff'], [1, '#e6e5e4']]) white.addColorStop(t, c)
    ctx.fillStyle = white
    ctx.beginPath()
    ctx.roundRect(11, 10, 1002, 200, 15)
    ctx.fill()
    ctx.fillStyle = '#003b98'
    ctx.fillRect(13, 12, 88, 195)
    ctx.fillStyle = '#ffdb50'
    for (let i = 0; i < 12; i++) {
      ctx.beginPath()
      for (let point = 0; point < 10; point++) {
        const a = PI * (.2 * point - .5), r = point % 2 ? 2 : 5
        ctx.lineTo(56 + cos(i * PI / 6) * 29 + r * cos(a), 64 + sin(i * PI / 6) * 29 + r * sin(a))
      }
      ctx.fill()
    }
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 68px Arial'
    ctx.fillText('D', 32, 184)
    // Condensed plate glyphs use vectors to stay identical across devices.
    const glyphs = {
      L: 'M0 0H25V128H86V151H0Z',
      H: 'M0 0H25V63H69V0H94V151H69V87H25V151H0Z',
      I: 'M0 0H25V151H0Z',
      3: 'M0 0H93V22L57 62H72L95 84V128L72 151H23L0 128V108H24V119L34 128H61L71 118V93L61 83H34V64L67 23H0Z',
      0: 'M22 0H73L95 22V129L73 151H22L0 129V22ZM32 23L24 31V119L32 128H62L71 119V32L62 23Z',
    }
    ctx.fillStyle = '#101216'
    for (const [letter, x] of [['L', 122], ['L', 229], ['H', 421], ['I', 552], ['3', 631], ['0', 752], ['0', 873]]) {
      ctx.save()
      ctx.translate(x, 34)
      ctx.fill(new Path2D(glyphs[letter]), 'evenodd')
      ctx.restore()
    }
    for (const y of [64, 154]) {
      ctx.beginPath()
      ctx.arc(361, y, 34, 0, 2 * PI)
      ctx.fillStyle = y === 64 ? '#dac250' : '#bbbcbc'
      ctx.strokeStyle = '#464037'
      ctx.lineWidth = 5
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(361, y, 16, 0, 2 * PI)
      ctx.stroke()
      ctx.fillStyle = y === 64 ? '#171a1c' : '#3a638b'
      for (let i = 0; i < 12; i++) ctx.fillRect(359 + 26 * cos(i * PI / 6), y - 2 + 26 * sin(i * PI / 6), 4, 4)
      ctx.fillRect(354, y - 9, 14, 18)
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
    // Head restraints and the cargo cover sit behind the heater grid.
    ctx.fillStyle = '#060b11'
    for (const x of [126, 330, 536]) {
      ctx.beginPath()
      ctx.roundRect(x, x === 330 ? 168 : 146, 106, 180, 20)
      ctx.fill()
    }
    ctx.fillRect(0, 208, width, 48)
    ctx.fillStyle = '#ad7a55'
    ctx.globalAlpha = .45
    for (let y = 50; y < 228; y += 15) ctx.fillRect(0, y, width, 1.4)
    for (const x of [24, width - 25]) ctx.fillRect(x, 50, 2, 166)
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

// The B9 wheel openings share a single centre with the moving tyres. Use
// radiused cut-outs, a painted return and a dark inner liner at both axles.
const wheelGap = .377, outerArch = .421
const frontJoint = -1.965, rearJoint = 1.868
// The lower facet climbs towards the rear wheel. Sampling at the actual
// crease heights preserves a long unbroken reflection across both doors.
const waist = z => .866 + z * .055 - .028*smoothstep(z,.81,1.79)
const rocker = z => .352 + .047*z
const topEdge = z => .99 - .135 * Math.max(0, (-.985-z)/1.106) ** 1.65
const profileWidth = (z,y) => {
  const high=waist(z), top=topEdge(z), crease=rocker(z)
  const strength=smoothstep(z,-1.69,-1.03)*(1-smoothstep(z,.69,1.53))
  const lower=.854+.041*smoothstep(y,.185,.241)
  // Fold the sill back in, then roll the middle of the door gently out.
  const roll=.888+.012*smoothstep(y,.25,crease)-.017*smoothstep(y,crease,crease+.139)
  const bulge=.022*smoothstep(y,crease+.048,high-.084)
  const cut=.013*smoothstep(y,high-.036,high-.002)*(1-smoothstep(y,high+.003,high+.029))
  const crown=.91+.004*sin((y-.45)*5)
  let x=lerp(lower,lerp(crown,roll+bulge+.008*sin((z+1.23)*1.48),strength)+cut,smoothstep(y,.228,.296))
  const shoulder=Math.min(high+.017,top-.037)
  const topWidth=.846+.054*Math.max(0,(-.985-z)/1.07)
  x=lerp(x,topWidth,smoothstep(y,shoulder,top))
  const dz=Math.min(abs(z-wheels[0]),abs(z-wheels[1]))
  const radius=Math.hypot(dz,Math.max(0,y-.343))
  const flare=.916+.015*smoothstep(y,.186,.33)-.005*smoothstep(radius,.414,.498)
  return lerp(x,flare,1-smoothstep(radius,.414,.606))
}

const flankPoint = (side,z,y,out=0) => [side*(profileWidth(z,y)+out),y,z]

// The entire front shares this skin, including the projector beds and
// grille. Insetting each corner avoids the flat plane across the nose.
const lid = s => .765 + .09*s*s
function nose(x,y,offset=0){
  const u = abs(x)/.9
  const arch = .052*u*u + .061*u**6 + .156*u**18
  const depth = 2.464 - .055*smoothstep(y,.405,.68) - .049*smoothstep(y,.68,.80)
    - .058*(1-smoothstep(y,.192,.27)) - .038*smoothstep(y,.318,.477)*(1-smoothstep(y,.5,.602))
  return [x,y, -depth + arch - offset]
}

function doorLettering(){
  return new THREE.MeshBasicMaterial({
    map: texture(512, 132, ctx => {
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 64px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('0800 - 888 55 22', 256, 57, 498)
      ctx.fillText('www.hilti.de', 256, 124, 445)
    }),
    color: 0xe7e7e7, alphaTest: .35, toneMapped: false,
  })
}

function bodywork(add, mat, compact) {
  const {paint,trim,chrome,black}=mat
  const doorInfo = doorLettering()
  add(paint, surface(compact?30:48, sections.length-1, (u,v,i,j)=>{
    const [y,w]=sections[j]
    return tail(sin((u-.5)*PI)*w,y)
  }))
  const lipY=[.192,.214,.237,.263,.305,.366,.422,.473,.515,.566,.594,.628,.67,.705,.744,.765]
  const frontLevel=(i,u)=>lipY[i]+smoothstep(lipY[i],.5,.765)*(lid(u)-.765)
  add(paint,surface(compact?32:60,lipY.length-1,(u,v,i,j)=>{
    const t=cos(PI*u)
    return nose(.9*t,frontLevel(j,t))
  }))
  // A low centre and two rising ridges frame the bonnet. The last row
  // is the exact lower edge of the windscreen, including its curvature.
  function hood(u,t){
    const s=2*u-1, a=abs(s)
    const start=nose(.9*s,lid(s)), back=-1.31+.325*s*s
    const z=lerp(start[2],back,t)
    const w=lerp(.9,.846,t)
    const crease= .55+.17*t
    const y=lerp(lid(s),.99,t) + sin(PI*t)*(.043+.026*smoothstep(a,crease-.068,crease+.045)
      -.019*smoothstep(a,.76,1))
    return [s*w,lerp(y,topEdge(z),smoothstep(a,.86,1)),z]
  }
  add(paint,surface(compact?36:72,compact?9:16,hood))
  // Seal the whole underside, leaving the space between the wheel faces
  // and inner fender liners free, even when seen from ground level.
  // Composite floor guards overlap along the centre tunnel. Shallow
  // pressed ribs and front / rear crossmembers catch grazing light.
  const pan = (m,x,y,z,w,h,d)=>add(m,new THREE.BoxGeometry(w,h,d).translate(x,y,z))
  pan(trim,0,.243,-.08,1.34,.1,4.32)
  pan(black,0,.207,-.09,1.712,.035,1.991)
  pan(trim,0,.196,-.07,.36,.046,2.117)
  for(const z of wheels){
    pan(black,0,.201,z,1.424,.049,.204)
    pan(trim,0,.202,z+.173,1.142,.049,.115)
  }
  for(const side of [-1,1]){
    pan(trim,.515*side,.197,-.09,.575,.041,1.903)
    pan(black,.613*side,.22,1.87,.113,.061,.551)
    if(!compact){
      for(let j=0;j<4;j++)pan(trim,side*(.29+j*.142),.177,-.117,.033,.019,1.678)
      for(let j=0;j<5;j++)pan(black,side*.351,.192,-1.827+j*.128,.498,.017,.041)
      for(const z of wheels) for(const d of [-1,1])
        add(black,wire([[side*.289,.191,z+d*.177],[side*.713,.221,z+d*.063]],.031,false))
    }
  }
  add(trim,surface(28,1,(u,v)=>{
    const x=(u-.5)*1.8
    return [x,.192-.007*sin(u*PI),lerp(nose(x,.192)[2],frontJoint,v)]
  }))
  add(trim,surface(28,1,(u,v)=>{
    const x=(u-.5)*1.65
    return [x,.205,lerp(rearJoint,tail(x,.205)[2],v)]
  }))
  const span = (n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
  for (const side of [-1,1]){
    const at = (z,y,out=0)=>flankPoint(side,z,y,out)
    // Rows track the shoulder crease through both door handles. Sample
    // wheel openings by angle to keep the ends vertical on mobile.
    const columns=[]
    function column(z,bottom){
      const h=waist(z), top=topEdge(z), k=rocker(z)
      const rows=[.19,.207,.232,.245,.267,k-.018,k-.004,k+.004,k+.031,k+.139,.601,h-.094,h-.042,h-.016,h-.003,h+.007,h+.026,lerp(h,top,.54),top-.011,top]
      const prev=columns.at(-1)
      if(prev&&prev.z===z&&prev.bottom===bottom)return
      let level=bottom
      const points=rows.map((n,j)=>{
        level=Math.min(top,Math.max(j===0?bottom:n,level))
        return at(z,level)
      })
      columns.push({z,bottom,points})
    }
    column(frontJoint,.19)
    for (const axle of wheels){
      const n=compact?16:32
      column(axle-outerArch,.19)
      for(let j=0;j<=n;j++){
        const angle=j/n*PI
        column(axle-outerArch*cos(angle),.343+outerArch*sin(angle))
      }
      column(axle+outerArch,.19)
      if(axle===wheels[0]){
        for(let i=1;i<20;i++)column(lerp(wheels[0]+outerArch,wheels[1]-outerArch,i/20),.19)
      }
      function arc(j,r){
        if(!j)return [axle-r,.19]
        if(j===n+2)return [axle+r,.19]
        const a=PI*(j-1)/n
        return [axle-r*cos(a),.343+r*sin(a)]
      }
      add(paint,surface(n+2,3,(u,v,i,j)=>{
        const [z,y]=arc(i,[wheelGap,wheelGap+.007,outerArch-.008,outerArch][j])
        return at(z,y,[-.008,.003,.0015,0][j])
      }))
      add(trim,surface(n+2,2,(u,v,i,j)=>{
        const [z,y]=arc(i,wheelGap-.004*v)
        return [side*[profileWidth(z,y)-.008,.893,.636][j],y,z]
      }))
      add(black,surface(n+2,1,(u,v,i)=>{
        const [z,y]=arc(i,wheelGap)
        return [side*.639,lerp(y,.218,v),z]
      }))
    }
    column(rearJoint,.19)
    const last=columns.length-1
    add(paint,surface(last,columns[0].points.length-1,(u,v,i,j)=>columns[side>0?last-i:i].points[j]))
    // Round the bumper into the wheel return, and bridge the hatch recess
    // to the rear quarter without pulling the flank into the tail lights.
    add(paint,surface(5,lipY.length-1,(u,v,i,j)=>{
      const a=nose(side*.9,frontLevel(j,1))
      const b=at(frontJoint,lerp(.19,topEdge(frontJoint),(a[1]-.192)/(.855-.192)))
      return [lerp(a[0],b[0],u)+.007*side*sin(PI*u),lerp(a[1],b[1],u),lerp(a[2],b[2],u)]
    }))
    add(paint,surface(7,sections.length-1,(u,v,i,j)=>{
      const [y,w]=sections[j]
      const p=tail(side*w,y)
      const a=at(rearJoint,j===0?.19:y)
      return [lerp(a[0],p[0],u)+side*.004*sin(PI*u),lerp(a[1],p[1],u),lerp(a[2],p[2],u)]
    }))
    add(paint,surface(14,2,(u,v)=>{
      const a=hood(side>0?1:0,u)
      const z=lerp(frontJoint,-.985,u)
      const b=at(z,topEdge(z))
      return a.map((n,i)=>lerp(n,b[i],v))
    }))
    const lower=[frontJoint,wheels[0]-wheelGap,wheels[0]+wheelGap,wheels[1]-wheelGap,wheels[1]+wheelGap,rearJoint]
    for(let i=0;i<6;i+=2){
      add(trim,surface(3,2,(u,v)=>{
        const z=lerp(lower[i],lower[i+1],u)
        return [side*lerp(.637,profileWidth(z,.19),v),.188+.002*v,z]
      }))
    }
    // The lip returns into both arch edges. Flush ribbons follow the door
    // stamping more closely than tiny tubular meshes and need fewer vertices.
    const sillStart=wheels[0]+wheelGap, sillEnd=wheels[1]-wheelGap
    add(trim,surface(42,4,(u,v)=>at(lerp(sillStart,sillEnd,u),.188+v*.041,.010)))
    add(chrome,surface(24,1,(u,v)=>at(lerp(sillStart,sillEnd,u),.232+.010*v+.01*u,.01)))
    function seam(points,n=compact?27:52,width=.005){
      const path=new THREE.CatmullRomCurve3(points.map(([z,y])=>new THREE.Vector3(z,y,0)))
      const p=path.getPoints(n)
      add(black,surface(n,1,(u,v,i)=>{
        const a=p[Math.max(i-1,0)],b=p[Math.min(i+1,n)]
        const d=(v-.5)*width/Math.hypot(b.x-a.x,b.y-a.y)
        return at(p[i].x-d*(b.y-a.y),p[i].y+d*(b.x-a.x),.0042)
      }))
    }
    seam([[-1.038,.255],[-1.061,.308],[-1.077,.515],[-1.074,.744],[-1.054,.90],[-.985,.99]])
    seam([[.09,.269],[.081,.383],[.068,.616],[.077,.79],[.107,.911],[.132,.99]])
    seam([[.612,.281],[.766,.316],[.859,.414],[.97,.608],[1.113,.814],[1.167,.932],[1.166,.99]])
    seam([[-1.04,.255],[-.574,.261],[.09,.269],[.613,.281]],24)
    // Fuel door sits on the passenger quarter above the wheel opening.
    if(side===1){
      const z=1.51,y=.875
      seam(span(24,u=>{
        const c=cos(2*PI*u),s=sin(2*PI*u)
        return [z+.093*Math.sign(c)*abs(c)**.47,y+.068*Math.sign(s)*abs(s)**.47+.005*c]
      }),32,.0037)
    }
    for (const z of [-.076,.956]){
      const y=waist(z)
      // Finger recess, lit lower return, and body-colour bridge handle.
      add(black,surface(14,3,(u,v)=>{
        const dz=(u-.5)*.242
        const rise=(v-.5)*.075*sin(u*PI)**.44
        return at(z+dz,y-.004+rise+.055*dz,.005)
      }))
      add(paint,surface(14,5,(u,v)=>{
        const q=2*u-1, dz=q*.121
        const h=Math.max(0,1-q**4)**.55
        const phase=(v-.5)*PI
        return at(z+dz,y+.005+.053*dz+.019*h*sin(phase),.006+h*(.013+.018*cos(phase)))
      }))
      add(chrome,surface(10,1,(u,v)=>{
        const q=(u-.5)*1.57
        return at(z+.121*q,y+.007+.006*q+.004*v,.007+.031*(1-q**4)**.55)
      }))
    }
    // Place both decals on the rolled skin. Keep clear of the door cuts.
    const livery = (material,z,width,height)=>add(material,surface(compact?12:20,6,(u,v)=>{
      const s=z+side*(.5-u)*width
      return at(s,.607+.028*s+(v-.5)*height,.0055)
    }))
    livery(mat.logo,-.496,.866,.15)
    livery(doorInfo,.528,.535,.146)


    // Bonnet shut lines and matching front wings.
    add(trim,wire(span(14,t=>{
      const p=hood(.5+side*(.409+.049*t),t)
      p[1]+=.001
      return p
    }),.0028))
  }
  // Body underneath the glasshouse.
  add(paint,surface(22,2,(u,v)=>{
    const x=2*u-1
    return [.846*x,.99,lerp(2.287-crown(x),-1.31+.325*x*x,v)]
  }))
  face(add,mat,compact)
}

// The painted bumper folds around a broad, tapering Elegance grille.
// Trace the same profile for the recess, polished louvers and the plate.
function face(add,mat,compact){
  const {black,trim,chrome,front,glass}=mat
  const screen=(material,x1,x2,y1,y2,d,cols=10,rows=2)=>
    add(material,surface(cols,rows,(u,v)=>nose(lerp(x1,x2,u),lerp(y1,y2,v),d)))
  const grilleW=y=>.443+.294*smoothstep(y,.251,.467)-.028*smoothstep(y,.5,.572)
  const strip = (material,y,h,w,d)=>screen(material,-w,w,y,y+h,d,compact?14:28,1)
  for(const [material,d,dy,dx] of [[chrome,.006,0,0],[black,.009,.006,.007],[trim,.012,.014,.017]]){
    add(material,surface(compact?16:32,compact?12:18,(u,v)=>{
      const y=lerp(.247+dy,.571-dy,v)
      return nose((u*2-1)*(grilleW(y)-dx),y,d)
    }))
  }
  for(const y of [.274,.323,.382,.445,.507]){
    const w=grilleW(y-.01)-.018
    strip(black,y-.01,.023,w,.02)
    strip(chrome,y+.003,.0056,w,.025)
  }
  for(let i=-6;i<=6;i++){
    const x=i*.101
    screen(black,x-.006,x+.006,abs(x)>.55?.364:abs(x)>.44?.32:.256,.561,.017,1,7)
  }
  add(black,new THREE.BoxGeometry(.115,.073,.028).translate(0,.313,-2.485))
  add(glass,new THREE.BoxGeometry(.096,.059,.009).translate(0,.313,-2.501))
  add(black,new THREE.BoxGeometry(.546,.129,.05).translate(0,.49,-2.459))
  const flat = map=>new THREE.MeshBasicMaterial({map,alphaTest:.32,color:0xdfdfdf,toneMapped:false})
  add(flat(plateArtwork()),new THREE.PlaneGeometry(.525,.113).rotateY(PI).translate(0,.491,-2.486))
  screen(black,-.455,.455,.657,.763,.013,24,7)
  strip(chrome,.746,.011,.451,.018)
  strip(front,.739,.009,.449,.022)
  strip(trim,.67,.011,.442,.017)
  for(const side of [-1,1]){
    for (const x of [.16,.281,.388])
      screen(trim,side*x,side*(x+.011),.671,.719,.022,1,2)
    // Slender outer air curtains, with the bright painted lip left visible.
    const vent=[[.741,.606,.005],[.783,.599,.027],[.81,.558,.034],
      [.838,.408,.028],[.847,.307,.022],[.835,.292,.014],[.804,.275,.001]]
    add(black,surface(4,vent.length-1,(u,v,i,j)=>{
      const [x,y,w]=vent[j]
      return nose((x+(u*2-1)*w)*side,y,.006+.012*sin(PI*u))
    }))
    // Dual light engines under a swept continuous upper DRL.
    const lamp=(material,start,end,low,high,depth,cols=18)=>{
      add(material,surface(compact?Math.max(3,Math.round(cols*.64)):cols,3,(u,v)=>{
        const t=lerp(start,end,u)
        const edge=.657+.013*t+.12*smoothstep(t,.65,1)
        const brow=.764+.072*t+.009*sin(PI*t)
        const y=lerp(edge,brow,lerp(low,high,v))
        const x=side*(.423+.472*t+.01*v-.005*t*t)
        return nose(x,y,depth)
      }))
    }
    lamp(black,0,1.005,0,1,.012)
    lamp(glass,.015,.988,.065,.927,.017)
    lamp(chrome,.01,1,.875,.955,.022)
    lamp(front,0,.996,.82,.909,.024)
    lamp(trim,.04,.875,.10,.18,.022)
    for(const t of [.20,.522]){
      lamp(trim,t-.142,t+.142,.19,.78,.024,5)
      lamp(chrome,t-.125,t+.125,.21,.705,.028,5)
      lamp(black,t-.103,t+.104,.273,.733,.033,5)
      const x=side*(.429+t*.467), y=.702+t*.045
      const [, ,z]=nose(x,y,.035)
      add(glass,oval(x,y,z,.041,.028,.018))
      add(front,oval(x,y,z-.015,.017,.007,.004))
      if(!compact){
        for(let i=-2;i<=2;i++)
          lamp(chrome,t+i*.04,t+i*.04+.014,.21,.292,.037,1)
      }
    }
    lamp(chrome,.718,.76,.21,.776,.025,3)
    lamp(front,.73,.752,.258,.738,.027,3)
    for(const x of [.329,.63,.861]){
      const [,y,z]=nose(x,.55,x>.75?.006:.022)
      add(trim, new THREE.TorusGeometry(.012,.002,4,10).rotateY(x>.75?-side*1.04:0).translate(side*x,y,z))
    }
    // Continue the light into the fender with a tapered, flush lens.
    for(const [m,base,h,d] of [[black,.789,.046,.003],[glass,.793,.036,.005],[front,.826,.006,.007]]){
      add(m,surface(8,2,(u,v)=>{
        const y=lerp(base+v*h,.808,u)
        const x=lerp(.893,profileWidth(frontJoint,.808),u)+.007*sin(u*PI)
        const z=lerp(nose(.891,y,.016)[2],frontJoint,u)
        return [side*(x+d),y,z]
      }))
    }
  }
  add(black,oval(0,.702,-2.442,.09,.09,.035))
  add(chrome,new THREE.TorusGeometry(.078,.005,6,36).translate(0,.702,-2.47))
  add(flat(badgeArtwork()),new THREE.CircleGeometry(.076,40).rotateY(PI).translate(0,.702,-2.478))
  add(trim,surface(30,2,(u,v)=>{
    const x=1.738*(u-.5)
    return nose(x,.19+.024*v,.013)
  }))
}

function frontGlassArtwork(){
  return texture(512,256,(ctx,w,h)=>{
    const air=ctx.createLinearGradient(0,0,0,h)
    air.addColorStop(0,'#0c141c')
    air.addColorStop(.58,'#273946')
    air.addColorStop(1,'#111921')
    ctx.fillStyle=air
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#111f29'
    ctx.globalAlpha=.72
    for(const x of [70,340]){
      ctx.beginPath()
      ctx.roundRect(x,108,102,128,26)
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(x-21,181,144,122,25)
      ctx.fill()
    }
    ctx.fillStyle='#0d151e'
    ctx.globalAlpha=.86
    ctx.fillRect(0,221,w,35)
    ctx.fillStyle='#070b11'
    ctx.fillRect(0,0,w,10)
    ctx.beginPath()
    ctx.roundRect(224,-27,64,78,20)
    ctx.roundRect(209,37,94,25,8)
    ctx.fill()
    ctx.strokeStyle='#090f18'
    ctx.lineWidth=8
    ctx.beginPath()
    ctx.arc(391,232,52,0,Math.PI*2)
    ctx.stroke()
  })
}

// A single small atlas supplies the shadowed interior behind all six panes.
// The actual sky, moving trees and Fresnel highlights are shaded separately.
function sideGlassArtwork(){
  return texture(768,144,(ctx,w,h)=>{
    const shade=ctx.createLinearGradient(0,0,0,h)
    shade.addColorStop(0,'#1b2736')
    shade.addColorStop(.38,'#435567')
    shade.addColorStop(.86,'#4e6171')
    shade.addColorStop(1,'#202a33')
    ctx.fillStyle=shade
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#21313e'
    ctx.globalAlpha=.52
    for(const x of [210,439]){
      ctx.beginPath()
      ctx.roundRect(x-4,56,35,33,12)
      ctx.roundRect(x-9,94,58,79,20)
      ctx.fill()
      ctx.fillRect(x+11,79,4,22)
    }
    ctx.lineWidth=7
    ctx.strokeStyle='#243341'
    ctx.beginPath()
    ctx.moveTo(74,132)
    ctx.lineTo(99,95)
    ctx.lineTo(109,97)
    ctx.stroke()
    ctx.globalAlpha=1
    ctx.fillStyle='#162433'
    ctx.fillRect(0,128,768,16)
    ctx.fillStyle='#0a1422a8'
    ctx.fillRect(304,0,464,h)
    ctx.fillStyle='#0a1321ab'
    ctx.fillRect(0,0,768,17)
  })
}

function cabin(add, mat, compact) {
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
    const p=rearGlass(1,t)
    return edge(side,lerp(p[2],-.985+.654*t,u),t)
  }
  const windowCols = compact ? 20 : 32
  add(paint, surface(windowCols, 7, rearGlass))
  add(mat.backlight, surface(windowCols, 7, (u, v) => {
    const p = rearGlass(.04 + u * .92, .061 + v * .905)
    p[2] += .005
    return p
  }))
  // Three panes set into a continuous seal. The rear quarter light rises
  // into the D-pillar. Keep B and C tied to the actual door shut lines.
  const wind = (u, t, lift=0) => {
    const s = 1 - u * 2
    const [w, y] = rearGlass(1,t)
    return [s*w,y+.017*t*(1-s*s),-.985+.654*t-.325*(1-s*s)-lift]
  }
  add(black, surface(windowCols, 7, (u,t)=>wind(u,t)))
  add(mat.windshield, surface(windowCols, 7, (u,v)=>{
    const t=.027+.92*v
    const margin=.027+.02*t**9+.014*(1-t)**10
    return wind(lerp(margin,1-margin,u),t,.005)
  }))
  const edge=(side,z,t,out=0)=>{
    const [x,y,back]=rearGlass(1,t)
    const k=THREE.MathUtils.clamp((back-z)/(back+.985-.654*t),0,1)
    return [side*(x+out+.018*sin(PI*k)*sin(PI*t)),y,z]
  }
  // Constant-world UVs across three independent panes. The pillars remain
  // exposed between them, and the rear quarter tapers to a rounded point.
  const stations=[
    // lower z / height, upper z / height, in metres and loft coordinates
    [-.930,.021,-.930,.026],[-.888,.022,-.851,.146],
    [-.747,.024,-.735,.306],[-.58,.027,-.591,.489],
    [-.402,.034,-.445,.658],[-.249,.045,-.292,.797],
    [-.081,.059,-.119,.875],[.067,.071,.103,.911],
    [.164,.082,.249,.92],[.39,.099,.439,.921],
    [.665,.124,.687,.911],[.905,.15,.887,.889],
    [.926,.152,.909,.887],[1.14,.179,1.104,.87],
    [1.328,.198,1.301,.839],[1.465,.215,1.44,.797],
    [1.557,.24,1.545,.714],[1.635,.273,1.633,.615],
    [1.702,.322,1.699,.518],[1.733,.362,1.734,.461],
    [1.748,.399,1.748,.415],
  ]
  const run=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
  for (const side of [-1, 1]) {
    const count=compact?7:10
    add(paint,surface(7,count,(u,v)=>sideWindow(side,side>0?u:1-u,v)))
    add(black,wire(run(10,t=>wind(side===1?0:1,.015+.965*t)),.011))
    add(paint,wire(run(10,t=>edge(side,-.958+.654*(.026+.944*t),.026+.944*t,.001)),.018))
    const panel=(start,end,rows,gap,out)=>{
      const geo=surface(end-start,rows,(u,v,i)=>{
        const [lo,b,hi,t]=stations[start+i]
        const f=lerp(gap,1-gap,v)
        return edge(side,lerp(lo,hi,f),lerp(b,t,f),out)
      })
      const {uv,position}=geo.attributes
      for(let k=0;k<position.count;k++){
        uv.setXY(k,(position.getZ(k)+1)/2.8,(position.getY(k)-.99)/.462)
      }
      return geo
    }
    const last=stations.length-1
    add(black,panel(0,last,count,0,.005))
    for(const [a,b] of [[0,7],[8,11],[12,last]]){
      add(mat.doorGlass,panel(a,b,count,.026,.011))
    }
    // A soft gasket backs the rolled metal strip. At the rear the bright
    // part widens like the boomerang trim on the Variant's D-pillar.
    for(const k of [0,2]){
      for(const [material,width,depth] of [[black,.012,.013],[chrome,.006,.015]]){
        add(material,surface(last,1,(u,v,i)=>{
          const z=stations[i][k], t=stations[i][k+1]
          const rise=smoothstep(z,1.38,1.72)
          const dz=rise*(v-.5)*(width+.009*rise)*2.1
          return edge(side,z+dz,t+(k===2?1:-1)*((2*v-1)*(width+.004*rise)/.462*(1-.92*rise)+(i===last?-.008:0)),depth)
        }))
      }
    }
    add(black,surface(1,10,(u,v)=>edge(side,.132+.074*v+(u-.5)*.006,v,.015)))
    // The rear door cut follows the leading edge of the quarter glass.
    add(black,surface(1,10,(u,v)=>edge(side,1.164-.132*v+.009*sin(PI*v)+(u-.5)*.005,v,.015)))


    const pillar = run(9,t=>rearGlass(side===1?.961:.039,t*.937+.017))
    add(black, wire(pillar, .009))
    add(black, wire(pillar.map(([x, y, z]) => [x + side * .013, y, z - .012]), .015))
    // Teardrop mirror, dark lower shell, integrated indicator and glass.
    add(black,wire([[side*.831,1.001,-.764],[side*.893,1.014,-.727],[side*.984,1.067,-.716]],.029))
    add(black, oval(side*1.004,1.059,-.71,.133,.071,.089))
    add(paint, oval(side*1.004,1.077,-.729,.131,.058,.082))
    add(glass, oval(side*1.008,1.06,-.655,.113,.053,.04))
    add(chrome,wire(run(8,t=>[side*(1.015+.121*sin(t*1.5)),1.066+.003*t,-.73-.082*cos(t*1.5)]),.005))
  }
  const roof = (u, v) => {
    const x = 2 * u - 1
    const [px, y, z] = rearGlass(u, 1)
    const curvature = (.049 * sin(v * PI)**.74) * (1 - x ** 6)
    const channels = .008 * Math.exp(-((abs(x) - .78) ** 2) * 460)
    return [px, y + curvature - channels * sin(v * PI), lerp(z, -.331 - .325 * (1 - x ** 2), v)]
  }
  add(paint, surface(compact ? 18 : 34, 10, roof))
  add(glass, surface(22, 10, (u, v) => {
    const point = roof(.133 + .734 * u, .378 + .562 * v)
    point[1] += .008
    return point
  }))
  for (const v of [.378, .655]) {
    const joint = Array.from({ length: 9 }, (_, i) => {
      const p = roof(.133 + .734 * i / 8, v)
      p[1] += .01
      return p
    })
    add(black, wire(joint, .004))
  }
  for (const side of [-1, 1]) {
    const rail=run(12,t=>{
      const [x,y,z]=roof(.5+side*.435,.078+.886*t)
      return [x,y-.021+.044*sin(t*PI)**.28,z]
    })
    add(black, wire(rail, .021))
    add(chrome, wire(rail.map(([x, y, z]) => [x, y + .008, z]), .017))
  }
  add(black, oval(0, 1.496, 1.387, .043, .025, .098))
  add(black, new THREE.ConeGeometry(.049, .103, 10).scale(.57, .81, 1.31).rotateX(.35).translate(0, 1.531, 1.395))
  // Spoiler lip, shadow below it, high brake light and rear wiper.
  for (const [material, delta] of [[black, -.021], [paint, .007]]) {
    add(material, surface(compact ? 16 : 26, 3, (u, v) => {
      const t = 2 * u - 1
      return [t * .676, 1.481 + delta - .054 * t ** 4 + .011 * sin(v * PI),
        2.089 - .332 * v - .227 * t ** 8]
    }))
  }
  add(paint, wire(Array.from({ length: 13 }, (_, i) => {
    const t = (i - 6) / 6
    return [t * .671, 1.475 - .054 * t ** 4, 2.087 - .227 * t ** 8]
  }), .017))
  add(black, wire([[-.294, 1.453, 2.09], [.294, 1.453, 2.09]], .017, false))
  add(stop, wire([[-.268, 1.453, 2.101], [.268, 1.453, 2.101]], .011, false))
  add(black, oval(.01, 1.058, 2.263, .035, .031, .026))
  add(black, wire([[.012, 1.057, 2.275], [.194, 1.076, 2.26], [.34, 1.079, 2.25]], .014))
  add(black, wire([[.05, 1.062, 2.266], [.355, 1.068, 2.25], [.51, 1.057, 2.24]], .01))
  const seal = Array.from({ length: 17 }, (_, i) => {
    const p = rearGlass(.04 + i * .92 / 16, .061)
    p[2] += .005
    return p
  })
  add(black, wire(seal, .005))
}

function hatch(add, mat, compact) {
  const { black, trim, chrome, lens, led, rear } = mat
  const decal = (map, brightness = 1) => new THREE.MeshBasicMaterial({
    map, alphaTest: .33, color: new THREE.Color().setScalar(brightness), toneMapped: false,
  })
  const panel = (width, bottom, top, offset) =>
    surface(10, 4, (u, v) => tail((u - .5) * width, lerp(bottom, top, v), offset))
  add(mat.logo, panel(.723, .663, .766, .005))
  add(black, new THREE.BoxGeometry(.544, .125, .024).translate(0, .565, 2.364))
  add(decal(plateArtwork(), .82), new THREE.PlaneGeometry(.526, .114).translate(0, .568, 2.377))
  add(black, new THREE.BoxGeometry(.224, .014, .02).translate(0, .645, 2.396))
  add(black, oval(0, .64, 2.393, .016, .006, .008))
  for (const x of [-.156, .156]) {
    add(trim, new THREE.BoxGeometry(.068, .013, .018).translate(x, .639, 2.388))
    add(chrome, new THREE.BoxGeometry(.051, .007, .01).translate(x, .637, 2.394))
  }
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
  add(decal(model), panel(.462, .772, .81, .005))
  const lamp = (x, y, offset) => tail(x, y + .021 * (x / .91) ** 6, offset)
  const segments = compact ? 50 : 72
  // Build the amber optics from the centre out, so one draw range animates the sweep.
  for (let i = 0; i < 10; i++) {
    add(mat.indicator, surface(1, 1, (u, v) => lamp(-.484 - i * .045 + .042 * u, .823 + v * .043, .048)))
  }
  add(black, surface(segments, 3, (u, v) => {
    const x = (u - .5) * 1.837
    const low = .829 - .06 * smoothstep(abs(x), .39, .557)
    return lamp(x, lerp(low, .931, v), .009)
  }))
  add(lens, surface(segments, 3, (u, v) => {
    const x = (u - .5) * 1.82
    const low = .841 - .061 * smoothstep(abs(x), .39, .557)
    return lamp(x, lerp(low, .918, v), .017 + .005 * sin(v * PI))
  }))
  for (const [material, y, h, depth] of [[rear, .888, .023, .026], [led, .89, .008, .029]]) {
    add(material, surface(segments, 1, (u, v) => lamp((u - .5) * 1.793, y + (v - .5) * h, depth)))
  }
  add(mat.halo, surface(segments, 1, (u, v) => lamp((u - .5) * 1.79, .889 + (v - .5) * .128, .036)))
  add(black, surface(segments, 1, (u, v) => lamp((u - .5) * 1.79, .865 + .008 * v, .025)))
  add(black, oval(0, .896, 2.396, .068, .068, .016))
  add(chrome, new THREE.TorusGeometry(.057, .004, 4, 24).translate(0, .896, 2.418))
  add(decal(badgeArtwork()), new THREE.CircleGeometry(.056, 28).translate(0, .896, 2.421))
  const seam = [[.002, .483], [.528, .483], [.623, .483], [.686, .49], [.722, .521],
    [.735, .59], [.739, .656], [.742, .76], [.746, .855], [.746, .943], [.74, .989]]
  for (const side of [-1, 1]) {
    for (const x of [.475, .847]) {
      const [px, y, z] = tail(x * side, .427, .002)
      add(black, new THREE.TorusGeometry(.012, .0025, 3, 10).translate(px, y, z))
    }
    // IQ.LIGHT. Separate stepped optics and brake elements under the
    // continuous light pipe, with a second layer of lit facets inside.
    for (const start of [.492, .626, .76]) {
      const strip = (material, depth, width, cap, low) => {
        const path = [[0, cap], [.032, low], [.093, low], [.118, cap]]
        add(material, surface(3, 1, (u, v, i) => {
          const [dx, y] = path[i]
          return lamp((start + dx + (.5 - v) * (i < 2 ? width : -width)) * side, y + (v - .5) * width, depth)
        }))
      }
      strip(black, .024, .023, .855, .803)
      strip(rear, .03, .014, .855, .807)
      strip(led, .034, .0055, .854, .808)
      add(mat.stop, surface(3, 1, (u, v) =>
        lamp((start + lerp(.041 - .014 * v, .085 + .017 * v, u)) * side, .821 + .03 * v, .028)))
      add(rear, surface(2, 1, (u, v) =>
        lamp((start + .033 + u * .063) * side, .849 + .008 * v, .033)))
      add(mat.halo, surface(4, 1, (u, v) =>
        lamp((start - .004 + u * .126) * side, .822 + (v - .5) * .136, .043)))
    }
    // Taper the cluster into the side panel instead of cutting it off at
    // the corner. UVs follow the wrap from the hatch to the rear wheel.
    const wrap = (u, v, height, thickness, outset) => {
      const y = height + u * .014 + thickness * (v - .5) * (1 - .57 * u)
      const width=sectionAt(y)[1]
      // Follow both skins through the tight corner. Put the lens above
      // the curved return even where the sheet metal pinches inward.
      const bend=1/3
      if(u<=bend){
        const t=u/bend
        const x=lerp(.894,width,t)
        const z=tail(x,y)[2]
        return [side*(x+(.002+outset)*t),y,z+(.024+outset)*(1-t)]
      }
      const t=(u-bend)/(1-bend)
      const z=tail(width,y)[2]
      const end=1.98-.117*smoothstep(y,.816,.924)
      const depth=lerp(z,end,t)
      const profile=profileWidth(rearJoint,y)
      const k=THREE.MathUtils.clamp((z-depth)/(z-rearJoint),0,1)
      const x=lerp(width,profile,k)+.004*sin(PI*k)
      return [side*(x+.004+outset),y,depth]
    }
    add(black, surface(18, 5, (u, v) => wrap(u, v, .868, .152, .003)))
    add(lens, surface(18, 5, (u, v) => wrap(u, v, .868, .128, .006)))
    add(rear, surface(18, 1, (u, v) => wrap(u, v, .893, .021, .009)))
    add(led, surface(18, 1, (u, v) => wrap(u, v, .894, .007, .011)))
    add(black, wire(seam.map(([x, y]) => tail(side * x, y, .004)), .0032))
    add(black, wire([.544, .67, .762, .853].map(x => tail(side * x, .399, .005)), .018))
    add(lens, wire([.549, .67, .762, .85].map(x => tail(side * x, .399, .012)), .014))
    add(mat.reflector, wire([.553, .67, .762, .847].map(x => tail(side * x, .401, .022)), .008))
  }
  // Lower valance and continuous brightwork around the two dark apertures.
  add(trim, surface(segments, 5, (u, v) => {
    const x = (u - .5) * 1.745
    return tail(x, lerp(.218, .354 - .078 * smoothstep(abs(x), .782, .872), v), .012)
  }))
  add(chrome, wire([-.77, -.6, -.35, 0, .35, .6, .77].map(x => tail(x, .353, .013)), .005))
  for (const x of [-.39, -.205, 0, .205, .39]) {
    add(black, new THREE.BoxGeometry(.018, .046, .105).translate(x, .236, 2.295))
  }
  for (const side of [-1, 1]) {
    const surround = [[0, .302], [.44, .302], [.724, .302], [.781, .296], [.804, .275], [.807, .25],
      [.788, .242], [.654, .241], [.584, .242], [.53, .261], [.48, .292]]
    add(chrome, wire(surround.map(([x, y]) => tail(x * side, y, .02)), .006))
    add(black, surface(8, 2, (u, v) => {
      const x = lerp(.582 - v * .06, .792 - .012 * v, u)
      return tail(side * x, .245 + v * .05, .016)
    }))
  }
}

function reflectRoadside(material, trees, valley, travel, glazing, radarLight) {
  material.onBeforeCompile = shader => {
    shader.uniforms.treeRow = { value: trees }
    shader.uniforms.horizon = { value: valley }
    shader.uniforms.travel = travel
    shader.uniforms.radarLight = radarLight
    shader.uniforms.glazing = { value: glazing }
    shader.vertexShader = 'varying vec3 carPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncarPoint = position;')
    shader.fragmentShader = `
      varying vec3 carPoint;
      uniform sampler2D treeRow, horizon;
      uniform float travel, radarLight;
      uniform bool glazing;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float roof = smoothstep(1.40, 1.47, carPoint.y);
      float sill = smoothstep(.921, .975, carPoint.y) * (1. - smoothstep(1.03, 1.09, carPoint.y));
      float shoulder = smoothstep(.47, .83, abs(carPoint.x)) * smoothstep(1.88, 2.2, carPoint.z);
      bool rearWindow = glazing && carPoint.z > 1.75;
      float door = smoothstep(.83,.895,abs(carPoint.x)) * (1.-smoothstep(1.63,2.05,abs(carPoint.z))) *
        smoothstep(.27,.53,carPoint.y)*(1.-smoothstep(.88,.98,carPoint.y));
      if (glazing || roof > 0.0 || sill > 0.0 || shoulder > 0. || door > 0.) {
        vec3 ray = reflect(-normalize(vViewPosition), normal);
        float side = abs(carPoint.x);
        float lateral = side + abs(ray.x) * .22;
        float sunlight = 1.;
        #if NUM_DIR_LIGHTS > 0
          sunlight = clamp(directionalLights[0].color.r * .3, .12, 1.);
        #endif
        float longitudinal = rearWindow ? (carPoint.y - 1.) * 2.2 : (2.1 - carPoint.z) * .36;
        float treeU = fract(travel + lateral * .37 + longitudinal * .016 + ray.z * .071
          + (carPoint.x > 0. ? .465 : .135));
        float height = clamp(.79 - lateral * .56 + longitudinal * .375, .03, .965);
        vec3 foliage = texture2D(treeRow, vec2(treeU, height), .55).rgb;
        float leaves = (1. - smoothstep(.08, .68, foliage.b)) * smoothstep(.19, .81, lateral);
        vec2 skyUV = vec2(.44 + ray.x * .33 + carPoint.x * .2, .4 + .24 * longitudinal + .18 * ray.y);
        vec3 sky = texture2D(horizon, skyUV, 1.).rgb;
        float sunward = smoothstep(.06, .69, -carPoint.x);
        vec3 reflection = mix(sky, foliage * .35 + vec3(.015,.021,.029), leaves) * (.2 + .8 * sunlight);
        if (glazing) {
          float shade = 1. - smoothstep(.58, .95, longitudinal);
          vec3 tint = mix(vec3(.053, .069, .086), vec3(.37, .255, .16), sunward);
          if (rearWindow) {
            outgoingLight = outgoingLight * .72 + shade * reflection * tint;
            // Keep copper heater lines readable inside the moving reflection.
            outgoingLight += max(diffuseColor.rgb - vec3(.018), vec3(.0)) * .34;
          } else {
            float band = smoothstep(.12, .94, longitudinal + ray.x * .38);
            float flank = smoothstep(.62, .7, abs(carPoint.x));
            outgoingLight = outgoingLight * mix(.16, .43, flank) +
              reflection * vec3(.13,.16,.22) * mix(band, .61, flank);
          }
        } else {
          float facing = smoothstep(.28, .9, ray.y + .24 * longitudinal);
          vec3 varnish = outgoingLight * vec3(.69,.17,.18) + reflection * vec3(.31,.22,.29) * (.3 + facing);
          float rim = .35 + .65 * smoothstep(.2, .75, side);
          float horizonLine = smoothstep(-.36,.18,ray.y);
          vec3 bodyReflection = reflection * (.032+.077*horizonLine);
          outgoingLight += door * bodyReflection * (1.-.7*leaves);
          float panel = max(max(roof, sill * rim), shoulder * .7);
          outgoingLight = mix(outgoingLight, varnish * (1. - .57 * leaves), panel);
          // Warm sunset glint along the clear coat where the panel curves.
          vec2 offset = (ray.xy - vec2(-.55, .23)) * vec2(5., 2.);
          float glint = 1. - smoothstep(.0, 1.65, dot(offset, offset));
          outgoingLight += vec3(.44,.27,.12) * sunlight * sunward * glint * (1. - leaves);
        }
      }
      // The median lamp catches the left shoulder, glass and roof edge.
      if (radarLight > 0.) {
        float left = 1. - smoothstep(-1., .42, carPoint.x);
        float contour = .18 + .82 * pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
        float exposed = (.22+.78*left) * smoothstep(.16,1.31,carPoint.y);
        outgoingLight += vec3(.84,.018,.005) * radarLight * contour * exposed;
      }
      #include <opaque_fragment>
      // In the driving scene this is a material tag in the lens buffer,
      // between the water and sky masks. Glass still gets the scene grade.
      if (!glazing) gl_FragColor.a = .52;
    `)
  }
}

// Where the rows converge on the top of an arch the grid collapses.
// Filter zero-area faces once, before upload, keeping the shared UV layout.
function trimCollapsedFaces(geometry){
  const pos=geometry.attributes.position
  const indices=geometry.index.array
  const faces=[]
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2]
    const abx=pos.getX(b)-pos.getX(a),aby=pos.getY(b)-pos.getY(a),abz=pos.getZ(b)-pos.getZ(a)
    const acx=pos.getX(c)-pos.getX(a),acy=pos.getY(c)-pos.getY(a),acz=pos.getZ(c)-pos.getZ(a)
    if((aby*acz-abz*acy)**2+(abz*acx-abx*acz)**2+(abx*acy-aby*acx)**2>1e-18)faces.push(a,b,c)
  }
  if(faces.length<indices.length)geometry.setIndex(faces)
}

// Ambient shadow is baked into the paint vertices. This keeps the pressed
// edges legible on compact hardware without a second material or AO pass.
function finishPaint(geometry,keepNormals){
  const p=geometry.attributes.position
  const tint=new Uint8Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const x=abs(p.getX(i)), y=p.getY(i), z=p.getZ(i)
    const side=smoothstep(x,.73,.886)*(1-smoothstep(abs(z),1.83,2.18))
    const panel=smoothstep(z,-1.34,-1.03)*(1-smoothstep(z,.79,1.22))
    const drop=y-waist(z)
    const rolled=(.19*smoothstep(drop,-.158,-.047)-.21*smoothstep(drop,-.046,-.009))*(1-smoothstep(drop,.004,.03))
    const lower=.26*(1-smoothstep(y,rocker(z)-.016,rocker(z)+.014))
    const inset=.18*Math.exp(-((y-.565)**2)*59)
    const paint=(.68+.32*smoothstep(y,.21,.61))*(1+side*(rolled-(lower+inset)*panel))
    tint.fill(Math.min(255,Math.round(paint*255)),i*3,i*3+3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(tint,3,true))
  if(!keepNormals)geometry.computeVertexNormals()
}

// The licensed body is already in wheel space. Glass is shaded opaque with
// a baked cabin so the hidden interior does not require another render pass.
function dressB9(add,mat,panels){
  for(const [name,geo] of panels)add(mat[name],geo)
  mat.windshield.side=mat.backlight.side=THREE.DoubleSide
  mat.windshield.roughness=.262
  mat.backlight.roughness=.225
  mat.doorGlass.roughness=.19
  mat.windshield.envMapIntensity=.14
  mat.backlight.envMapIntensity=.11
  mat.doorGlass.envMapIntensity=.19
  const mark=map=>new THREE.MeshBasicMaterial({map,alphaTest:.34,toneMapped:false})
  const badge=mark(badgeArtwork()),plate=mark(plateArtwork()),contact=doorLettering()
  const {black,trim}=mat
  // Follow the measured curvature rather than using floating labels.
  for(const side of [-1,1]){
    const panel=(m,centre,w,h)=>add(m,surface(10,4,(u,v)=>{
      const y=.645+(v-.5)*h,z=centre+side*(.5-u)*w
      const x=.916-.012*(z+.28)**2+.043*(y-.7)-.16*(y-.665)**2
      return [side*x,y,z]
    }))
    panel(mat.logo,-.42,.854,.144)
    panel(contact,.547,.508,.129)
    // Each row samples the outside of the original door cuts at one
    // height. Narrow ribbons stay legible in the oblique menu shot.
    const shuts=[
      [.36,.888,-1,.886,.09,.879,.768],
      [.39,.896,-1.013,.896,.086,.886,.813],
      [.42,.897,-1.017,.907,.082,.892,.839],
      [.48,.898,-1.022,.9,.091,.899,.888],
      [.51,.899,-1.025,.899,.095,.9,.911],
      [.63,.903,-1.031,.906,.091,.904,.998],
      [.72,.905,-1.032,.911,.091,.909,1.064],
      [.78,.899,-1.03,.908,.095,.906,1.106],
      [.84,.886,-1.027,.9,.106,.897,1.149],
      [.87,.887,-1.023,.893,.113,.89,1.169],
      [.9,.876,-1.017,.888,.119,.88,1.19],
      [.93,.863,-1.009,.878,.128,.873,1.207],
      [.96,.848,-1,.863,.136,.869,1.222],
      [.99,.82,-.986,.845,.146,.851,1.235],
      [1.02,.785,-.92,.82,.155,.828,1.24],
    ]
    for(const k of [1,3,5])add(black,surface(1,shuts.length-1,(u,v,i,j)=>{
      const row=shuts[j]
      return [side*(row[k]+.0028),row[0],row[k+1]+.0058*(u-.5)]
    }))
    // Black glazing bar between the rear door and the fixed quarter.
    add(black,surface(1,10,(u,v)=>{
      const y=1.078+.285*v,x=.759-.112*v-.033*v*v
      return [side*(x-.001*u),y,1.205-.108*v+.018*u]
    }))
    for(const z of wheels){
      add(trim,surface(20,1,(u,v)=>{
        const a=u*PI
        return [side*(.531+.353*v),.341+.405*sin(a),z+.408*cos(a)]
      }))
      add(trim,surface(20,1,(u,v)=>[side*.568,.258+.52*sin(u*PI)*v,z+.465*cos(u*PI)*v]))
      add(trim,surface(20,1,(u,v)=>{
        const a=u*(PI+.22)-.11,r=.357+.057*v
        return [side*(.856-.011*v),.34+r*sin(a),z+r*cos(a)]
      }))
    }
  }
  for(const z of wheels)add(trim,new THREE.BoxGeometry(1.17,.397,1.024).translate(0,.61,z))
  // Recessed floor pan, narrowing behind the wheels and rising into
  // both bumpers. A flat box sticks through the rounded nose and valance.
  const pan=[
    [-2.338,.43,.327,.61],[-2.25,.567,.296,.621],[-2.115,.716,.254,.595],
    [-1.936,.793,.251,.47],[-1.88,.595,.232,.444],[-1.124,.595,.205,.486],
    [-1.074,.832,.214,.495],[.908,.831,.215,.49],[.963,.595,.231,.46],
    [1.71,.595,.239,.455],[1.76,.788,.264,.51],[2.042,.687,.309,.533],
    [2.236,.539,.384,.536],[2.33,.415,.426,.545],
  ]
  add(trim,surface(4,pan.length-1,(_u,_v,i,j)=>{
    const [z,w,b,t]=pan[j]
    return [[-w,t,z],[-w,b+.06,z],[0,b,z],[w,b+.06,z],[w,t,z]][i]
  }))
  add(black,new THREE.BoxGeometry(1.09,.29,4.27).translate(0,.492,-.04))
  add(black,new THREE.BoxGeometry(1.13,.098,.034).translate(0,.537,-2.324))
  for(const z of wheels)add(trim,new THREE.BoxGeometry(1.43,.071,.089).translate(0,.295,z))
  for(const s of [-1,1]){
    add(trim,new THREE.BoxGeometry(.033,.19,2.025).translate(s*.811,.383,-.088))
    for(const x of [.16,.34,.51]){
      add(black,new THREE.BoxGeometry(.037,.042,1.85).translate(s*x,.216+x*.071,-.065))
    }
  }
  add(black,new THREE.BoxGeometry(.544,.124,.022).translate(0,.753,2.367))
  add(plate,new THREE.PlaneGeometry(.526,.112).translate(0,.753,2.38))
  add(plate,new THREE.PlaneGeometry(.526,.112).rotateY(PI).translate(0,.56,-2.459))
  add(badge,new THREE.CircleGeometry(.05,32).translate(0,.925,2.42))
  add(badge,new THREE.CircleGeometry(.074,32).rotateY(PI).rotateX(.34).translate(0,.74,-2.408))
  add(mat.logo,surface(14,3,(u,v)=>{
    const x=(u-.5)*.51
    return [x,.588+.082*v,2.384-.136*x*x]
  }))
  // Measured lamp depths across both halves of the wraparound light.
  const contour=[2.363,2.353,2.341,2.325,2.307,2.285,2.256,2.197,2.118]
  const depth=x=>{
    if(x<.49)return 2.409-.139*x*x-.221*x**4
    const index=(x-.49)/.04,i=Math.floor(index)
    return lerp(contour[i],contour[i+1],index-i)
  }
  for(const side of [-1,1]){
    add(mat.halo,surface(20,1,(u,v)=>{
      const x=.048+u*.69
      return [side*x,.912+.087*v,depth(x)+.004]
    }))
  }
  // Sequential left signal, one sorted strip for the existing animation.
  for(let i=0;i<10;i++)add(mat.indicator,surface(1,1,(u,v)=>{
    const x=.485+i*.027+.025*u
    return [-x,.869+.022*v,depth(x)+.005]
  }))
}

export function createPassat(logoTexture, trees, valley, compact = Math.min(globalThis.innerWidth, globalThis.innerHeight) < 560, panels=null) {
  const group = new THREE.Group()
  group.name = 'HILTI Passat Variant'
  const standard = (color, roughness, metalness, envMapIntensity = 1) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity, side: THREE.DoubleSide })
  const unlit = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false })
  const mat = {
    paint: compact ? standard(0xa40f20, .235, .35, .63) : new THREE.MeshPhysicalMaterial({
      color: 0xb60d20, metalness: .46, roughness: .245, clearcoat: .84,
      clearcoatRoughness: .145, envMapIntensity: .72, side: THREE.DoubleSide,
    }),
    black: standard(0x080a0e, .46, .22, .45),
    trim: standard(0x17181a, .82, .05, .31),
    lens: standard(0x4a0510, .23, .42, .45),
    chrome: standard(0xd0d5da, .22, .87),
    glass: standard(0x101c27, .115, .34, .47),
    doorGlass: new THREE.MeshStandardMaterial({
      map: sideGlassArtwork(), roughness:.125, metalness:.16,envMapIntensity:.35,side:THREE.DoubleSide,
    }),
    windshield: new THREE.MeshStandardMaterial({
      map: frontGlassArtwork(), roughness: .145, metalness: .24, envMapIntensity: .29,
    }),
    backlight: new THREE.MeshStandardMaterial({
      map: glassArtwork(), roughness: .12, metalness: .24, envMapIntensity: .22,
    }),
    logo: new THREE.MeshBasicMaterial({ map: logoTexture, alphaTest: .35, color: 0xe7e7e7, toneMapped: false }),
    indicator: new THREE.MeshBasicMaterial({ color: 0xffae0a, toneMapped: false, side: THREE.DoubleSide }),
    reflector: unlit(0x9b1321), rear: unlit(0xff1025), led: unlit(0xffada6), stop: unlit(0x630912), front: unlit(0xddefff),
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
  mat.paint.vertexColors=true
  const batches = new Map()
  const travel = { value: 0 }
  const radarLight = { value: 0 }
  if (trees && valley) {
    reflectRoadside(mat.paint, trees, valley, travel, false, radarLight)
    reflectRoadside(mat.backlight, trees, valley, travel, true, radarLight)
    reflectRoadside(mat.windshield, trees, valley, travel, true, radarLight)
    reflectRoadside(mat.glass, trees, valley, travel, true, radarLight)
    reflectRoadside(mat.doorGlass, trees, valley, travel, true, radarLight)
  }
  function add(material, geometry) {
    if (!batches.has(material)) batches.set(material, [])
    batches.get(material).push(geometry)
  }
  if(panels){
    dressB9(add,mat,panels)
  }else{
    bodywork(add, mat, compact)
    cabin(add, mat, compact)
    hatch(add, mat, compact)
    // Lift the rear sill and tuck its lower valance under the car. Apply once
    // to the body and its trim so the wheel tread stays on the road.
    for (const surfaces of batches.values()) {
      for (const geometry of surfaces) {
        const vertices = geometry.getAttribute('position')
        for (let i = 0; i < vertices.count; i++) {
          const z = vertices.getZ(i), y = vertices.getY(i)
          const rear = smoothstep(z, 1.88, 2.24)
          vertices.setY(i, y - .057*Math.max(0,y-.99) + rear * .083 * (1 - smoothstep(y, .23, 1.15))
            - (.034*smoothstep(-z,.035,.43)+.029*smoothstep(z,.84,1.79))*smoothstep(y,1.31,1.47))
          vertices.setZ(i, z + rear * .082 * (1 - smoothstep(y, .218, .362)))
        }
      }
    }
  }
  const hubs = rollingGear(group, compact, wheels)
  for (const [material, geometries] of batches) {
    const mesh = new THREE.Mesh(geometries.length === 1 ? geometries[0] : mergeGeometries(geometries), material)
    if(material===mat.paint){
      if(!panels)trimCollapsedFaces(mesh.geometry)
      finishPaint(mesh.geometry,!!panels)
    }
    mesh.name = Object.keys(mat).find(key => mat[key] === material) || 'decal'
    mesh.receiveShadow = !material.isMeshBasicMaterial
    group.add(mesh)
  }
  group.userData.passat = { imported:!!panels, mat, hubs, travel, radarLight, indicator: group.getObjectByName('indicator') }
  updatePassat(group, false, 0, 0)
  return group
}

export function updatePassat(group, braking, distanceMeters, flashStrength, phase = -1) {
  const { mat, hubs, travel, indicator } = group.userData.passat
  indicator.visible = phase >= 0 && phase < 20
  if (indicator.visible) indicator.geometry.setDrawRange(0, Math.min(10, phase + 1) * 6)
  travel.value = (distanceMeters % 116) / 116
  const rotation = -(distanceMeters / .343) % (2 * PI)
  for (const hub of hubs) hub.rotation.x = rotation
  mat.stop.color.setHex(braking ? 0xff1e12 : 0x640813)
  mat.led.color.setHex(braking ? 0xffefe1 : 0xff8375)
  mat.rear.color.setHex(braking ? 0xff1025 : 0xd71023)
  mat.halo.opacity = braking ? .72 : .23
  mat.lens.emissive.setHex(braking ? 0x820009 : 0x150104)
  mat.front.color.setScalar(.68 + flashStrength * 2)
}

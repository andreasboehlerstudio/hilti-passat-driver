import * as T from 'three'
import { gantryAhead } from './route.js'
import { sceneryAt, isWaterSide, overpassAhead } from './regions.js'

// Road coordinates use metres from the centre of lane one and metres ahead.
// Work relative to the tangent at the player to keep floating point error small.
export function alignment(distance) {
  const phase = distance / 281 - 0.6
  const bend = distance / 123 + 1.24
  const grade = distance / 196 - 1.18
  const heading = .12 * Math.cos(phase) + .051 * Math.cos(bend)
  const elevation = .018 * Math.cos(grade)
  const start = 33.72 * Math.sin(phase) + 6.273 * Math.sin(bend)
  const level = 3.528 * Math.sin(grade)
  return {
    distance, heading, elevation,
    x: z => 33.72 * Math.sin(phase + z / 281) + 6.273 * Math.sin(bend + z / 123) - start - heading * z,
    y: z => 3.528 * Math.sin(grade + z / 196) - level - elevation * z,
    yaw: z => .12 * Math.cos(phase + z / 281) + .051 * Math.cos(bend + z / 123) - heading,
  }
}

function grainMap() {
  const data = new Uint8Array(512 * 512)
  let seed = 124
  for (let i = 0; i < data.length; i++) {
    seed = (1664525 * seed + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const map = new T.DataTexture(data, 512, 512, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function roadSurface(gravel) {
  return new T.ShaderMaterial({
    uniforms: {
      tide:{value:0},coastShift:{value:0},coast:{value:new T.Color()},sunAngle:{value:0},hot:{value:0},dusk:{value:0},lightLevel:{value:1},shade:{value:1},pasture:{value:0},haze:{value:new T.Color()},
      wet:{value:0},cloud:{value:0},snow:{value:0},rear:{value:Array.from({length:4},()=>new T.Vector2())},
      aggregate:{value:gravel}, bridge:{value:0}, gantry:{value:0}, grain: {value:grainMap()}, travel: {value:0}, playerX: {value:0}, flash: {value:0},
    },
    vertexShader: `
      varying vec2 road;
      varying float water;
      attribute float shore;
      void main(){
        water=shore;
        road = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D grain, aggregate;
      uniform float bridge, gantry, wet, cloud, snow;
      uniform float tide,coastShift,sunAngle,hot,dusk,lightLevel,shade,pasture;
      varying float water;
      uniform vec3 coast,haze;
      uniform vec2 rear[4];
      uniform float travel, playerX, flash;
      varying vec2 road;
      float noiseAt(vec2 p) { return texture2D(grain, p).r - .5; }
      float line(float d,float w) {
        float aa = max(.001, .6*fwidth(d));
        return 1. - smoothstep(w-aa,w+aa,abs(d));
      }
      void main() {
        float x = road.x;
        float z = road.y;
        float s = z + travel;
        vec2 p = vec2(x,s);
        float grit = noiseAt(p * vec2(.159,.066)) + .44*noiseAt(p*.031);
        float fine = noiseAt(p*vec2(.023,.002)) + noiseAt(p*.004)*.54;
        float shadowField = sin(s*.055-x*.077)+.32*sin(s*.421-x*.68)+.17*noiseAt(p*.001);
        // Uneven penumbra under high crowns. The larger patches fade out
        // where the left bank dips and the open fields start.
        float source = s+2.55*(x+24.);
        float cover = .52+.36*sin(source*.013-1.)+.17*sin(source*.033);
        float grove = smoothstep(.19,.62,cover);
        float speckle = noiseAt(vec2(source*.0021, x*.0011));
        float canopy = shadowField+(speckle+.32*noiseAt(vec2(source*.0054,x*.003)))*.79*grove;
        float light = mix(1.,smoothstep(-1.1,-.38,canopy),(.24+.76*grove)*shade);
        float laneX = x < -3.25 ? -x - 6.50 : x;
        float stripe = mod(laneX + 1.875,3.75)-1.875;
        float distanceFromEdge = min(laneX+1.875,9.375-laneX);
        float asphalt = min(laneX+2.64,11.94-laneX);
        float tire = exp(-12.*pow(abs(abs(stripe)-.81),2.));
        float shimmer = pow(max(0.,dot(normalize(vec3(x-playerX,2.5,z)),normalize(vec3(sunAngle*1.35,.27,1.)))),15.);
        float dust = noiseAt(p*vec2(.006,.00032));
        float rock = texture2D(aggregate,p*vec2(.26,.061)).g-.295;
        float wear = texture2D(aggregate,p*vec2(.09,.004)).g-.295;
        vec3 base = vec3(.323,.313,.309) + .056*grit + .036*fine + .021*dust+.57*rock+.23*wear;
        float seam = abs(stripe)-1.51+.003*fine;
        base -= .029 * line(seam,.024) + .025*line(seam+.077,.038);
        base += .028*cos(stripe*1.67) - .032*tire;
        base += (.054+.028*fine)*smoothstep(8.,210.,z);
        base += vec3(.205,.143,.078) * shimmer * (.8+grit*.44)*(1.-cloud)*(1.-dusk);
        base -= .07 * (1.-smoothstep(-.4,.4,distanceFromEdge));
        base -= .023*line(stripe+.09+.016*fine,.014);
        float atDash = abs(mod(s+3.,18.)-9.);
        float dashes = line(atDash,3.);
        float paint = max(line(distanceFromEdge,.094),line(abs(stripe)-1.875,.086)*dashes*step(.5,distanceFromEdge));
        base = mix(base,vec3(.99,.967,.902)+.105*grit,paint*(.908+.09*fine+.316*rock));
        if(asphalt < 0.) {
          float meadow=texture2D(grain,p*.000046).r;
          float furrow=sin(.71*x+.172*s+1.5*meadow);
          float grass=noiseAt(p*vec2(.0022,.00093));
          vec3 green=mix(vec3(.216,.289,.136),vec3(.524,.536,.229),meadow);
          green=mix(green,vec3(.70,.518,.305),hot*(.75+.47*meadow));
          float plot=smoothstep(.45,.51,meadow+.18*sin(x*.049+s*.019));
          green=mix(green,vec3(.70,.56,.236),plot*pasture);
          green*=.91+.084*pasture*furrow+.39*grass+.22*fine;
          base = mix(vec3(.29,.284,.205),green,smoothstep(.0,.8,-asphalt+.21*grit));
          base += grit*.15 + fine*.08 + dust*.086 + .12*noiseAt(p*.00057);
          base *= .75+.27*smoothstep(-.8,1.0,cos(x*1.23+s*.079)+.8*dust);
        }
        if(wet>.001){
          // Broad sky reflection at grazing angles. Wheel tracks break up the
          // puddles. Reflected lights project towards the trailing camera.
          float pool=smoothstep(-.23,.29,dust+.68*wear+.22*fine+.42*rock);
          float angle=1.-clamp(3./(abs(z+6.)+2.7),0.,1.);
          float fresnel=angle*angle*angle;
          vec3 roadSky=vec3(.36,.456,.55)+vec3(.2,.19,.16)*exp(-.10*abs(x-playerX+z*.24));
          vec3 wetBase=base*vec3(.52,.61,.71);
          float glossy=.325+.325*pool+.1*grit-.12*tire;
          wetBase=mix(wetBase,roadSky,clamp((.16+fresnel)*glossy,0.,.86));
          wetBase+=vec3(.13,.14,.15)*(.72*rock+.30*dust+grit);
          if(asphalt>0.){
            base=mix(base,wetBase,wet*(1.-.77*paint));
            for(int i=0;i<4;i++){
              float dz=rear[i].y-z;
              float dx=abs(x-rear[i].x+(rear[i].x-playerX)*dz/max(4.,rear[i].y+7.));
              float glint=1.-smoothstep(.028,.21+.034*max(0.,dz),abs(dx-.71+.062*fine));
              base+=vec3(.7,.058,.022)*wet*glint*step(0.,dz)*(1.-smoothstep(0.,11.,dz))*(.45+.32*grit+.18*pool);
            }
          }
        }
        if(snow>.001){
          float shoulder=1.-smoothstep(-.30,.09,distanceFromEdge+.15*dust+.09*fine);
          float drift=clamp(.05+.22*dust+.16*fine+.15*rock+.06*abs(stripe)-.24*tire,0.,.28);
          float frost=max(shoulder,drift*(1.-paint));
          base=mix(base,vec3(.81,.875,.94)+.075*grit+.05*fine+.09*rock+.034*dust,snow*frost);
        }
        // Long, intermittent shadows across the surface from roadside vegetation.
        base *= mix(vec3(.64,.721,.85),vec3(1.09,1.019,.977),mix(light,.61,cloud));
        float pier = abs(z-bridge+3.7);
        float steel = abs(z-gantry+11.);
        float shadeMask = (1.-smoothstep(4.5,5.4,pier)) + (1.-smoothstep(1.3,1.8,steel)) * smoothstep(1.,3.,x);
        base *= mix(vec3(1.),vec3(.54,.65,.76),clamp(shadeMask,0.,1.));
        float rail = smoothstep(-2.01,-1.92,x)*(1.-smoothstep(-1.58,-1.47,x));
        float postDist = abs(mod(s+5.+(x+2.7)*2.5+2.,4.)-2.);
        float post = line(postDist,.078)*smoothstep(-2.72,-2.61,x)*(1.-smoothstep(-1.55,-1.47,x));
        float nearestRail=min(abs(laneX+2.69),abs(laneX-12.41));
        float footing=1.-smoothstep(.0,.54,nearestRail);
        float railRoot=1.-smoothstep(.06,.32,abs(mod(s+7.,4.)-2.));
        base *= (1.-.33*footing*(.53+.47*railRoot))*(1.-light*(1.-cloud*.7)*(.28*rail+.23*post*(1.-rail)));
        float beam = exp(-pow(abs((x-playerX)/(.65+.16*max(z,0.))),2.));
        base += vec3(.42,.52,.62)*flash*beam*smoothstep(2.,6.,z)*(1.-smoothstep(8.,60.,z));
        base*=mix(vec3(1.),vec3(.63,.72,.93),dusk)*(.77+.23*lightLevel);
        base+=vec3(.10,.096,.076)*beam*dusk*smoothstep(1.,8.,z)*(1.-smoothstep(20.,90.,z));
        // Pack a signed ripple into the otherwise unused alpha of visible
        // water. The lens can reuse the rendered skyline without another pass.
        float mask=1.;
        if(water>.001){
          vec2 pos=vec2(x+coastShift,s);
          float swell=texture2D(grain,pos*vec2(.00016,.00053)+vec2(.17,.13)*tide,-.9).r-.5;
          float chop=texture2D(grain,pos*vec2(.00086,.0043)-vec2(.1,.67)*tide,-1.7).r-.5;
          float crest=texture2D(grain,pos*vec2(.0017,.008)+swell*.004,-2.).r-.5;
          float wave=swell*.48+.74*chop+.39*crest;
          float grazing=smoothstep(8.,158.,z);
          vec3 sea=mix(coast,haze,.15+.42*grazing);
          sea*=.78+.22*smoothstep(12.,44.,abs(x))+.38*wave;
          sea+=vec3(.11,.134,.15)*smoothstep(.17,.41,wave);
          float angle=abs(atan(x-playerX,max(z+7.,1.))-sunAngle+.29*wave);
          sea+=vec3(.93,.65,.39)*(1.-cloud)*exp(-9.*angle)*(.34+.68*smoothstep(-.1,.38,wave));
          sea*=.65+.35*smoothstep(.35,1.,water);
          base=mix(base,sea,smoothstep(.1,.98,water));
          if(water>.92)mask=.25+.42*wave;
        }
        vec3 mist=mix(haze,mix(vec3(.53,.60,.68),vec3(.82,.87,.92),snow),cloud);
        base = mix(base,mist,smoothstep(55.-cloud*18.,554.-cloud*263.,z));
        gl_FragColor = sRGBTransferEOTF(vec4(max(base,vec3(0.)),mask));
      }`,
  })
}

const steps = 164
const zs = Array.from({length:steps+1},(_,i)=>-14 + i*1.4 + .011*i*i)

function strip(scene, section, material) {
  const geometry = new T.BufferGeometry()
  const count = (steps+1)*section.length
  const position = new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const uvs = [], colors = [], indices = []
  const shore=material.isShaderMaterial?new T.BufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage):null
  if(shore)geometry.setAttribute('shore',shore)
  for (let i=0; i<=steps; i++) {
    for (let j=0; j<section.length; j++) {
      const [x,,color] = section[j]
      uvs.push(x,zs[i])
      if (color) colors.push(...new T.Color(color).toArray())
      const a=i*section.length+j, b=a+section.length
      if (i<steps && j<section.length-1) indices.push(a,a+1,b,b,a+1,b+1)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position',position)
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  if (colors.length) geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh = new T.Mesh(geometry,material)
  mesh.frustumCulled = false
  scene.add(mesh)
  return (centres, levels, coasts) => {
    let v=0
    for (let i=0;i<=steps;i++) {
      for (const [x,y] of section){
        let height=y
        if(shore){
          const water=x>=16?coasts[i].waterRight:x<=-22?coasts[i].waterLeft:0
          shore.setX(v,water)
          height=T.MathUtils.lerp(y,-.72,water)
        }
        position.setXYZ(v++,centres[i]+x,levels[i]+height,-zs[i])
      }
    }
    if(shore)shore.needsUpdate=true
    position.needsUpdate=true
  }
}

export function instances(scene, geometry, material, count) {
  const batch = new T.InstancedMesh(geometry,material,count)
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  batch.frustumCulled = false
  scene.add(batch)
  return batch
}

export function buildRoad(scene,gravel,wood) {
  const surface=roadSurface(gravel)
  const banks=[-1,1].map(side=>verge(scene,side,wood))
  const road = strip(scene,[[-400,3.1],[-86,1.8],[-22,-.12],[-19.1,0],[-18,0],[12,0],[12.68,0],[16,.12],[18,.28],[65,3.3],[400,4.2]],surface)
  const metal=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  const rails=[-2.69,-3.81,12.41,-18.91]
  const barriers = rails.map(x=>{
    const dir = (x === -2.69 || x===-18.91) ? 1 : -1
    return strip(scene, [
      [x,.38,0x443d33],[x+dir*.09,.44,0x9a9388],[x+dir*.09,.49,0x6a6561],
      [x,.566,0x4e4b47],[x+dir*.09,.64,0xd1c4b5],[x+dir*.09,.7,0x88847e],
      [x,.76,0xcac2b6],[x-dir*.092,.76,0xffe6c3],
    ],metal)
  })
  const postMat=new T.MeshStandardMaterial({color:0x928e87,roughness:.65})
  const posts=instances(scene,new T.BoxGeometry(.115,.82,.127),postMat,4*127)
  const markers=instances(scene,new T.BoxGeometry(.13,.96,.095),new T.MeshBasicMaterial({color:0xfff8ec}),20)
  const black=instances(scene,new T.BoxGeometry(.137,.24,.1),new T.MeshBasicMaterial({color:0x15181b}),20)
  const reflect=instances(scene,new T.BoxGeometry(.053,.133,.107),new T.MeshBasicMaterial({color:0xfff6d5}),20)
  const obj=new T.Object3D()
  const centres=[],levels=[],coasts=[]
  return (frame,run)=>{
    const {wet,cloud,snow}=scene.userData.weather
    const u=surface.uniforms
    const area=scene.userData.region
    u.coast.value.copy(area.sea)
    u.tide.value=(run.tick/60)*.0016
    u.coastShift.value=33.72*Math.sin(frame.distance/281-.6)+6.273*Math.sin(frame.distance/123+1.24)
    u.sunAngle.value=frame.sunX-frame.heading
    u.hot.value=area.dry
    u.lightLevel.value=area.brightness
    u.haze.value.copy(scene.fog.color).convertLinearToSRGB()
    u.shade.value=area.density
    u.pasture.value=area.paddock
    u.dusk.value=area.dusk
    u.wet.value=wet
    u.cloud.value=cloud
    u.snow.value=snow
    metal.color.setRGB(1-.21*cloud-.37*area.dusk,1-.08*cloud-.23*area.dusk,1-.12*area.dusk)
    metal.color.multiplyScalar(.81+.19*area.brightness)
    markers.material.color.setRGB(.88-.47*area.dusk,.86-.38*area.dusk,.83-.24*area.dusk)
    reflect.material.color.setRGB(1,.95-.16*area.dusk,.8-.32*area.dusk)
    if(wet>.001){
      const rear=u.rear.value
      rear[0].set(run.x,-2.36)
      let count=1
      for(const car of run.cars){
        if(car.z<0||car.z>67)continue
        rear[count++].set(car.x,car.z-car.length*.5)
        if(count===4)break
      }
      while(count<4)rear[count++].set(-100,-100)
    }
    surface.uniforms.travel.value=frame.distance%18000
    surface.uniforms.bridge.value=overpassAhead(frame.distance)
    surface.uniforms.gantry.value=gantryAhead(frame.distance)

    surface.uniforms.flash.value=run.flash
    surface.uniforms.playerX.value=run.x
    for (let i=0;i<=steps;i++) {
      coasts[i]=sceneryAt(frame.distance+zs[i])
      centres[i]=frame.x(zs[i])
      levels[i]=frame.y(zs[i])
    }
    for(const bank of banks)bank(frame,coasts)
    road(centres,levels,coasts)
    for (const barrier of barriers) barrier(centres,levels)
    let id=0
    for (let n=0;n<127;n++) {
      const z=4*n-5-frame.distance%4
      const x=frame.x(z), level=frame.y(z)
      for (const edge of rails) {
        obj.position.set(x+edge,level+.36,-z)
        obj.updateMatrix()
        posts.setMatrixAt(id++,obj.matrix)
      }
    }
    for (let i=0;i<20;i++) {
      const z=50*Math.floor(i/2)+16-frame.distance%50
      const offset=i%2===0 ? -2.64 : 12.38
      obj.position.set(frame.x(z)+offset,frame.y(z)+.61,-z)
      obj.updateMatrix()
      markers.setMatrixAt(i,obj.matrix)
      obj.position.y+=.33
      obj.updateMatrix()
      black.setMatrixAt(i,obj.matrix)
      reflect.setMatrixAt(i,obj.matrix)
    }
    for(const batch of [posts,markers,black,reflect]) batch.instanceMatrix.needsUpdate=true
  }
}

// Follow the same centreline as the carriageway. The bank eases down
// into the fields in open sections and rises into woodland in cuttings.
function verge(scene,side,wood) {
  const geo=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array(zs.length*12),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(zs.length*8),2).setUsage(T.DynamicDrawUsage)
  const indices=[]
  for(let i=0;i<steps;i++){
    for(let j=0;j<3;j++){
      const n=i*4+j
      indices.push(n,n+4,n+1,n+1,n+4,n+5)
    }
  }
  geo.setAttribute('position',positions)
  geo.setAttribute('uv',uv)
  geo.setIndex(indices)
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:wood,side:T.DoubleSide,color:0xdfdbcb}))
  const coat={value:0}
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.coat=coat
    shader.fragmentShader='uniform float coat;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 hills=diffuseColor.rgb;
      float fine=dot(hills,vec3(.25,.68,.07));
      float layer=smoothstep(.005,.14,fine+.09*(1.-vMapUv.y));
      vec3 snowfield=vec3(.53,.65,.77)*(.51+.51*layer+.36*fine);
      diffuseColor.rgb=mix(hills,snowfield,coat*(.69+.31*layer));
    `)
  }
  mesh.frustumCulled=false
  scene.add(mesh)
  const edge=side>0?12.85:19.38
  const offsets=[0,3,7,10]
  const heights=[0,.23,.69,1]
  return (frame,coasts)=>{
    const style=scene.userData.region
    mesh.material.color.setRGB(.75+style.dry*.7,.72-style.dry*.29,.62-style.dry*.45).multiplyScalar(style.brightness)
    coat.value=scene.userData.weather.snow
    for (let i=0;i<zs.length;i++){
      const z=zs[i], s=frame.distance+z
      const forest=.52+.36*Math.sin(s*.013+side)+.17*Math.sin(s*.033)
      const area=coasts[i]
      const submerged=isWaterSide(area,side)
      const hill=.48+Math.max(0,forest)*(3.45+1.65*Math.sin(s*.102)+.36*Math.cos(s*.46))*Math.min(1,area.density*1.45)
      const x=frame.x(z), level=frame.y(z)
      for(let j=0;j<4;j++){
        const span=edge+offsets[j]+(j===0?0:1.55*Math.cos(s*.053))
        positions.setXYZ(i*4+j,x+side*span,level+(submerged?-1.27:-.12+heights[j]*hill),-z)
        uv.setXY(i*4+j,(frame.distance%56+z)/28,heights[j]*.94)
      }
    }
    positions.needsUpdate=uv.needsUpdate=true
  }
}

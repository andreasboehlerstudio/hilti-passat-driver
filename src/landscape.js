import * as T from 'three'
import { instances } from './road.js'
import { routeAt, boardAt, LANDMARK_LEAD, gantryAhead } from './route.js'
import { highlands } from './highlands.js'
import { region, sceneryAt, overpassAhead } from './regions.js'
import { approachModel } from './landmarks.js'
import { forest } from './trees.js'
import { roadView, stationPose } from './route-props.js'
import { terrainSky } from './sky.js'

function signColor(country) {
  return ['IT','CH','CZ','SK','HR','SI','DK'].includes(country)?'#006142':'#063b7c'
}

function roadShield(ctx,route,x,y,w,h) {
  const {country,road}=route
  ctx.save()
  ctx.translate(x,y)
  ctx.strokeStyle=ctx.fillStyle='#fffcf2'
  ctx.lineWidth=w*.032
  ctx.beginPath()
  const german=country==='DE'&&road.startsWith('A')
  if(german) {
    ctx.moveTo(-w/2,-h*.35)
    ctx.lineTo(0,-h/2)
    ctx.lineTo(w/2,-h*.35)
    ctx.lineTo(w/2,h*.35)
    ctx.lineTo(0,h/2)
    ctx.lineTo(-w/2,h*.35)
    ctx.closePath()
  } else ctx.roundRect(-w/2,-h/2,w,h,h*.08)
  if(['CH','FR','AT','NL','PL','CZ'].includes(country)) {
    ctx.fillStyle='#b12623'
    ctx.fill()
  }
  ctx.stroke()
  ctx.textAlign='center'
  ctx.fillStyle='#fffef6'
  ctx.font='bold '+h*.68+'px Arial'
  ctx.fillText(german?road.slice(2):road.replace(' ',''),0,h*.24,w*.82)
  ctx.restore()
}

function directionSign() {
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=320
  const ctx=canvas.getContext('2d')
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  function paint(distance) {
    const route=routeAt(distance)
    const coat=ctx.createLinearGradient(0,0,0,320)
    coat.addColorStop(0,signColor(route.country))
    coat.addColorStop(1,signColor(route.country)==='#006142'?'#08432e':'#062959')
    ctx.fillStyle=coat
    ctx.fillRect(0,0,1536,320)
    ctx.strokeStyle='#eee9d9'
    ctx.lineWidth=7
    ctx.beginPath()
    ctx.roundRect(6,6,1524,308,22)
    ctx.stroke()
    roadShield(ctx,route,186,101,186,112)
    ctx.fillStyle='#fff9ed'
    ctx.textAlign='center'
    ctx.font='bold 119px Arial'
    ctx.fillText(route.city,762,141,870)
    ctx.textAlign='right'
    ctx.font='bold 81px Arial'
    ctx.fillText(route.km+' km',1464,131,244)
    for(const x of [256,768,1280]){
      ctx.beginPath()
      ctx.moveTo(x,187)
      ctx.lineTo(x+43,230)
      ctx.lineTo(x+30,243)
      ctx.lineTo(x+10,222)
      ctx.lineTo(x+10,286)
      ctx.lineTo(x-10,286)
      ctx.lineTo(x-10,222)
      ctx.lineTo(x-30,243)
      ctx.lineTo(x-43,230)
      ctx.closePath()
      ctx.fill()
    }
    texture.needsUpdate=true
  }
  return {texture,paint}
}


// Hipped roofs share one eight-triangle mesh across the entire district.
function hippedRoof(){
  const a=[-.5,-.5,.5],b=[.5,-.5,.5],c=[.5,-.5,-.5],d=[-.5,-.5,-.5]
  const e=[-.31,.5,0],f=[.31,.5,0]
  const points=[a,b,f, a,f,e, b,c,f, c,d,e, c,e,f, d,a,e, d,c,b, b,a,d]
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
  g.computeVertexNormals()
  return g
}

// Windows use building-local metres. Antialias their silhouettes and
// converge to the average facade colour as bays fall below a pixel.
function cityMaterial(nightLights,snow) {
  const mat=new T.MeshLambertMaterial({color:0xf7f6f5,transparent:true,depthWrite:true})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.streetDusk=nightLights
    shader.uniforms.roofSnow=snow
    shader.vertexShader=`
      attribute float useType;
      varying vec4 wallXY;
      varying vec3 building;
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 ext=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 p=(position+.5)*ext;
      bool sideWall=abs(normal.x)>.5;
      wallXY=vec4(sideWall?p.z:p.x,p.y,sideWall?ext.z:ext.x,ext.y);
      building=vec3(useType,fract(dot(instanceMatrix[3].xz,vec2(.433,.183))),normal.y);
    `)
    shader.fragmentShader=`
      uniform float streetDusk,roofSnow;
      varying vec4 wallXY;
      varying vec3 building;
      float paneSeed(vec2 id) {
        vec3 p=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(building.x>.5&&abs(building.z)<.1){
        bool office=building.x>1.5;
        float variant=building.y;
        vec2 bays=floor(wallXY.zw/vec2((office?1.64:2.41)+variant*.51,3.22)+.5);
        vec2 p=wallXY.xy/wallXY.zw*bays;
        vec2 aa=fwidth(p);
        vec2 edge=clamp(aa*.5,vec2(.012),vec2(.39));
        vec2 q=abs(fract(p)-.5);
        float fine=1.-smoothstep(.37,.98,max(aa.x,aa.y));
        vec2 width=office?vec2(.43,.354):vec2(.244,.29);
        vec2 mask=1.-smoothstep(width-edge,width+edge,q);
        float pane=mix(4.*width.x*width.y,mask.x*mask.y,fine);
        float light=paneSeed(floor(p)+floor(variant*100.));
        float row=paneSeed(vec2(floor(p.y),floor(variant*144.)));
        float occupancy=.012+streetDusk*(office?.29:.21);
        float on=mix(occupancy,step(1.-occupancy,light*.88+.12*row),fine);
        float t=wallXY.y/wallXY.w;
        vec3 wall=diffuseColor.rgb*(.43+.56*t);
        float band=smoothstep(.417-edge.y,.417+edge.y,q.y);
        wall*=1.-fine*band*(office?.3:.17);
        // Dark recesses, spandrels and warm strips of occupied offices.
        float mullion=1.-smoothstep(.0,.045+edge.x,q.x);
        vec3 glass=mix(vec3(.016,.032,.048),vec3(.145,.213,.268),t*t);
        glass*=.5+.45*t+.34*mix(.5,light,fine);
        glass*=1.-streetDusk*.55;
        glass=mix(glass,wall,.36*mullion*fine);
        diffuseColor.rgb=mix(wall,glass,pane);
        vec3 glow=mix(vec3(1.,.46,.146),vec3(.87,.884,.82),row*row);
        totalEmissiveRadiance+=glow*on*pane*(.092+.90*streetDusk);
      }
      if(building.z>.25)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.80,.85),roofSnow*.83);
    `).replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float depth=vFogDepth*fogDensity*.675;
        float fade=(1.-smoothstep(630.,840.,vFogDepth))*exp(-depth*depth);
        gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,fade);
      #endif
    `)
  }
  return mat
}

export function cityApproach(scene,profile={}) {
  const district=new T.Group()
  const pose=new T.Matrix4()
  district.matrixAutoUpdate=false
  scene.add(district)
  const landmark=approachModel(scene,profile)
  const nightLights={value:0},snow={value:0}
  const material=cityMaterial(nightLights,snow)
  const batches=[new T.BoxGeometry(),hippedRoof()].map((geo,i)=>{
    const capacity=i===0?700:146
    geo.setAttribute('useType',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
    const mesh=new T.InstancedMesh(geo,material,capacity)
    mesh.count=0
    mesh.frustumCulled=false
    mesh.renderOrder=-50
    district.add(mesh)
    return mesh
  })
  const tmp=new T.Object3D(), tint=new T.Color()
  function part(x,y,z,w,h,d,color,style=0,angle=0) {
    tmp.position.set(x,y+h/2,z)
    tmp.scale.set(w,h,d)
    tmp.rotation.set(0,angle,0)
    tmp.updateMatrix()
    const batch=batches[style===-1?1:0]
    const i=batch.count++
    batch.setMatrixAt(i,tmp.matrix)
    batch.setColorAt(i,tint.setHex(color))
    batch.geometry.attributes.useType.setX(i,style)
  }
  let previous=-1,small
  function assemble(leg) {
    for(const batch of batches)batch.count=0
    let seed
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const pick=list=>list[Math.floor(random()*list.length)]
    const area=region(leg.city)
    const port=area.type==='port',city=area.type==='city'
    const warm=area.dry>.4||leg.city==='Barcelona'
    const walls=port?[0x8c5847,0xa36c56,0xaa8164,0x89756d,0xc09878,0xb7bdba]
      :warm?[0xe4caa2,0xce926e,0xefd8be,0xddd2bb,0xb99881,0xdbae81]
        :[0x998473,0xb3a99b,0xcdc0ae,0xd6c9bb,0xa68b78,0xddd3c1,0x989893,0xb37251]
    const roofs=warm?[0x985948,0x814537,0xa26141]:[0x514c53,0x5d5c61,0x734339,0x4f5659,0x854d40]
    const offices=[0x4f6571,0x667880,0x9ca5a5,0x979797,0x6a6f75]
    const skyline=['Frankfurt','Warschau','Düsseldorf','Brüssel','Madrid'].includes(leg.city)
    for(const side of [-1,1]){
      seed=leg.index*35899+(side===1?9097:107)
      const waterfront=side<0?area.waterLeft:area.waterRight
      // Ground the first row in a continuous stone embankment.
      part(side*207,-11,22,341,11.44,53,waterfront?0x655a54:0x5d5b48)
      part(side*207,.44,22,341,.54,53,0xab9d87)
      const centre=151+92*random()
      for(let row=0;row<3;row++){
        // Compact devices omit only the most distant row. The same seed
        // keeps the foreground intact if the driver changes quality mid-run.
        if(row===2&&small)break
        let curb=40+random()*11
        while(curb<358){
          const w=10+row*3.2+random()*10
          const d=10+random()*7
          const x=side*(curb+w*.5)
          const z=[31,-21,-93][row]-random()*(row===0?19:31)
          const mass=Math.max(0,1-Math.abs(centre-curb)/115)
          const highrise=skyline&&row>0&&mass>.51&&random()<.58
          const office=highrise||(row!==0&&random()<(city?.47:port?.25:.12))
          const angle=(random()-.5)*(row===0?.12:.30)
          const floors=2+row+Math.floor(random()*(2+row+mass*3)+(city?mass*2:0))
          const h=highrise?36+(21+random()*36)*mass:3.2*floors+.83
          const colour=pick(office?offices:walls)
          const tile=pick(roofs)
          part(x,-7,z,w,7+h,d,colour,office?2:1,angle)
          part(x,h,z,w+.45,.45,d+.43,0x655f59,0,angle)
          if(highrise){
            const crown=4+random()*8
            part(x,h+.45,z,w*.76,crown,d*.83,colour,2,angle)
            part(x,h+crown+.45,z,w*.79,.58,d*.86,0x404552,0,angle)
            if(random()>.42)part(x,h+crown+1,z,.46,4+10*random(),.46,0x524e4b)
          }else if(!office&&random()<(city?.4:.76)){
            const roof=2.3+random()*2.9
            part(x,h+.45,z,w+.5,roof,d+.5,tile,-1,angle)
            if(random()<.66)part(x-w*.27,h+.44,z,.87,roof+1.3,1.05,0x614d44,0,angle)
          }else{
            part(x-w*.15,h+.45,z,w*.36,1.2+random()*1.8,d*.5,0x777677,0,angle)
            if(random()<.28)part(x+w*.24,h+.45,z,.45,3.5+random()*3,.45,0x544e49)
          }
          if(row===0){
            part(x,1,z,w+.46,1.14,d+.5,0x70655a,0,angle)
            part(x,4.24,z,w+.56,.29,d+.46,0xc1b8aa,0,angle)
          }
          curb+=w+1+random()*3+(random()<.135?11:0)
        }
      }
    }
    for(const batch of batches){
      batch.visible=batch.count>0
      batch.instanceMatrix.needsUpdate=true
      batch.geometry.attributes.useType.needsUpdate=true
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true
    }
  }
  return frame=>{
    // Retain the previous district until its last row has passed the camera.
    const trail=Math.min(frame.distance,260)
    const leg=routeAt(frame.distance-trail)
    landmark(frame,leg,trail)
    const z=leg.remaining-trail+24
    nightLights.value=scene.userData.region.dusk
    snow.value=scene.userData.weather?.snow||0
    district.visible=z<840&&z> -220
    if(!district.visible)return
    // Fade distant silhouettes into the sky instead of popping in a solid
    // block of fog colour. Keep the actual footprints fixed throughout.
    material.opacity=1-T.MathUtils.smoothstep(z,535,840)
    if(previous!==leg.index||small!==profile.compact){
      small=profile.compact
      assemble(leg)
      previous=leg.index
    }
    roadView(district.matrix,frame).multiply(stationPose(pose,frame,z))
    district.matrixWorldNeedsUpdate=true
  }
}

// The same formwork scale on the gantry footings, the bridge deck and
// the piers, even though all are differently scaled instances of one cube.
function shutteredConcrete(){
  const mat=new T.MeshStandardMaterial({color:0xb5b0a7,roughness:.89})
  const grid=128
  const pixels=new Uint8Array(grid*grid)
  let seed=873
  for(let i=0;i<pixels.length;i++)pixels[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24
  const map=new T.DataTexture(pixels,grid,grid,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  mat.onBeforeCompile=shader=>{
    shader.uniforms.concreteNoise={value:map}
    shader.vertexShader='varying vec3 formwork;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 site=(instanceMatrix*vec4(position,1.)).xyz;
      formwork=vec3(abs(normal.x)>.5?site.z:site.x,abs(normal.y)>.5?site.z:site.y,site.y);
    `)
    shader.fragmentShader='uniform sampler2D concreteNoise;varying vec3 formwork;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 wall=formwork.xy;
      float rain=texture2D(concreteNoise,wall*vec2(.042,.0014)).r;
      float gravel=texture2D(concreteNoise,wall*.26).r;
      float cloud=texture2D(concreteNoise,wall*.007).r;
      vec2 panel=wall/vec2(2.4,1.2)+.5;
      vec2 joint=abs(fract(panel)-.5);
      vec2 aa=fwidth(panel);
      vec2 seam=1.-smoothstep(vec2(.003,.006),vec2(.007,.012)+aa*.6,joint);
      float detail=1.-smoothstep(.016,.14,max(aa.x,aa.y));
      float holes=1.-smoothstep(.017,.029,length((joint-.25)*vec2(2.,1.)));
      float age=.51+.22*rain+.19*gravel+.28*cloud;
      age*=1.-detail*(.30*max(seam.x,seam.y)+.72*holes);
      float footing=smoothstep(.03,1.63,formwork.z+.36*cloud);
      float overhang=smoothstep(4.34,5.74,formwork.z)*(1.-smoothstep(5.74,6.65,formwork.z));
      diffuseColor.rgb*=age*(.46+.54*footing)*(1.-.56*overhang);
    `)
  }
  return mat
}

function gantries(scene,profile) {
  const sign=directionSign()
  const city=cityApproach(scene,profile)
  let lastIndex=-1
  const group = new T.Group()
  const steel=new T.MeshStandardMaterial({color:0x898783,roughness:.65,metalness:.6})
  const concrete=shutteredConcrete()
  const soffit=new T.MeshStandardMaterial({color:0x494741,roughness:.92})
  const cube=new T.BoxGeometry()
  function beam(parent,x,y,z,w,h,d,mat=steel){
    const object=new T.Mesh(cube,mat)
    object.scale.set(w,h,d)
    object.position.set(x,y,z)
    parent.add(object)
    return object
  }
  for(const x of [-3.23,13.2]) {
    beam(group,x,3.8,0,.32,7.6,.47)
    beam(group,x,.40,0,.68,1.04,.78,concrete)
    beam(group,x,.96,0,.55,.09,.69)
    beam(group,x,6.85,0,.48,.41,.76)
    const dir=x<0?1:-1
    beam(group,x+.62*dir,6.46,0,.13,1.59,.23).rotation.z=-dir*.88
  }
  beam(group,5,7.15,0,16.9,.45,.65)
  beam(group,5,8,0,16.9,.08,.08)
  beam(group,5,7.44,-.13,16.94,.09,.91)
  beam(group,3.75,7.06,.24,11.44,2.50,.14)
  for(const x of [-1.6,3.75,9.1]){
    beam(group,x,5.8,.51,.069,.076,.62)
    beam(group,x,5.84,.77,.56,.14,.21)
  }
  for(let x=-3.2;x<=13.45;x+=1.36)beam(group,x,7.65,0,.045,.8,.046)
  const face=new T.MeshBasicMaterial({map:sign.texture})
  beam(group,3.75,7.06,.372,11.25,2.34,.12,face)
  scene.add(group)
  const bridge=new T.Group()
  beam(bridge,-3,6.85,0,98,1.1,10,concrete)
  beam(bridge,-3,6.43,5.03,98,.1,.12,soffit)
  beam(bridge,-3,7.22,5.05,98,.064,.13,soffit)
  for(const z of [-3.88,-1.24,1.24,3.88])beam(bridge,-3,6.05,z,98,.62,.86,soffit)
  for(const x of [-26,-3.25,18]){
    // Two recessed uprights instead of a solid wall in the central reserve.
    beam(bridge,x,5.36,0,1.67,.66,9.25,concrete)
    beam(bridge,x,.21,0,1.03,.86,8.52,concrete)
    for(const z of [-2.32,2.32]){
      beam(bridge,x,2.78,z,.87,4.59,2.35,concrete)
      beam(bridge,x,4.89,z,1.16,.33,2.86,concrete)
      beam(bridge,x,.73,z,.94,.18,2.46,soffit)
      if(!profile.compact){
        for(const xEdge of [-.424,.424])beam(bridge,x+xEdge,2.82,z,.08,4.14,.28,soffit)
      }
    }
    for(const z of [-3.88,-1.24,1.24,3.88])beam(bridge,x,5.71,z,1.13,.14,1.09,soffit)
  }
  for(let x=-30;x<32;x+=7)beam(bridge,x,6.8,5.016,.031,.78,.032,soffit)
  beam(bridge,-3,7.35,5,98,.32,.3)
  for(const y of [7.73,8.05,8.37])beam(bridge,-3,y,5,98,.09,.08)
  for(let x=-34;x<34;x+=2.6)beam(bridge,x,7.89,5,.075,1.1,.08)
  beam(bridge,-3,7.49,-4.88,98,.24,.25)
  beam(bridge,-3,8.32,-4.88,98,.09,.08)
  for(let x=-34;x<34;x+=3.8)beam(bridge,x,7.9,-4.88,.085,.94,.1)
  // Static parts can share a draw, including all of the railings.
  for(const parent of [bridge,group]){
    for(const material of [steel,concrete,soffit]){
      const parts=parent.children.filter(obj=>obj.material===material)
      if(!parts.length)continue
      const combined=new T.InstancedMesh(cube,material,parts.length)
      parts.forEach((part,i)=>{
        part.updateMatrix()
        combined.setMatrixAt(i,part.matrix)
        parent.remove(part)
      })
      parent.add(combined)
    }
  }
  scene.add(bridge)
  function locate(obj,frame,z){
    obj.visible=z<500&&z> -60
    if(!obj.visible)return
    obj.position.set(frame.x(z),frame.y(z),-z)
    obj.rotation.y=-frame.yaw(z)
  }
  return frame=>{
    const distance=frame.distance
    city(frame)
    const index=Math.floor((distance+530)/615)
    if(index!==lastIndex) {
      sign.paint(97+index*615)
      lastIndex=index
    }
    locate(group,frame,gantryAhead(distance))
    locate(bridge,frame,overpassAhead(distance))
  }
}

export function landscape(scene, valley, trees, grove, profile) {
  const background=terrainSky(scene,valley)
  const mountainRange=highlands(scene,profile,grove)
  const woods=forest(scene,trees,grove,profile)
  const structures=gantries(scene,profile)
  const roadsideObjects=roadside(scene)
  return (frame,camera)=>{
    background(frame,camera)
    mountainRange(frame)
    woods(frame)
    structures(frame)
    roadsideObjects(frame)
  }
}

// Kilometer plaques and distance boards are separate from the overhead signs.
function roadside(scene) {
  const postMat = new T.MeshStandardMaterial({color:0x9d9a95,metalness:.45})
  function board(w,h,paint) {
    const group = new T.Group()
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * 180)
    canvas.height = Math.round(h * 180)
    const ctx = canvas.getContext('2d')
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const panel = new T.Mesh(new T.BoxGeometry(w,h,.09),new T.MeshBasicMaterial({map}))
    panel.position.y = h/2+1.6
    group.add(panel)
    for (const x of w>2 ? [-w*.31,w*.31] : [0]) {
      const post=new T.Mesh(new T.CylinderGeometry(.065,.078,2.4,8),postMat)
      post.position.set(x,.96,-.13)
      group.add(post)
    }
    scene.add(group)
    let last = -1
    return (frame,z,sequence) => {
      group.visible=z<315
      if(!group.visible)return
      if(sequence!==last) {
        const distance=frame.distance+z
        const route=routeAt(distance)
        ctx.fillStyle=signColor(route.country)
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.strokeStyle=ctx.fillStyle='#fffef2'
        ctx.lineWidth=w>2?9:4
        ctx.beginPath()
        ctx.roundRect(6,6,canvas.width-12,canvas.height-12,14)
        ctx.stroke()
        paint(ctx,sequence,route,distance)
        map.needsUpdate=true
        last=sequence
      }
      group.position.set(frame.x(z)+13.24+w*.5,frame.y(z),-z)
      group.rotation.y=-frame.yaw(z)-.12
    }
  }
  const kmSign=board(1.05,.86,(ctx,n,route)=>{
    ctx.textAlign='center'
    ctx.font='bold 50px Arial'
    ctx.fillText(route.road,95,61,153)
    ctx.font='bold 49px Arial'
    ctx.fillText((route.index===0?718.4+route.passed:route.passed).toFixed(1).replace('.',','),95,126,160)
  })
  const destinations=board(5.1,3.55,(ctx,n,route,distance)=>{
    ctx.textAlign='left'
    ctx.font='bold 78px Arial'
    const rows=boardAt(distance)
    rows.forEach(([name,km],i)=>{
      ctx.fillText(name,62,271+i*143,640)
      ctx.textAlign='right'
      ctx.fillText(String(km),851,271+i*143,150)
      ctx.textAlign='left'
    })
    roadShield(ctx,route,146,101,165,99)
    if(route.road==='A 5'&&route.country==='DE'&&['Basel','Breisgau'].includes(route.city)) {
      ctx.fillStyle='#096644'
      ctx.fillRect(667,54,184,94)
      ctx.lineWidth=6
      ctx.strokeRect(667,54,184,94)
      ctx.fillStyle='#fffef2'
      ctx.textAlign='center'
      ctx.font='bold 64px Arial'
      ctx.fillText('E 35',759,124)
      return
    }
    ctx.fillStyle='#fffef2'
    ctx.beginPath()
    ctx.ellipse(771,99,81,48,0,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='#1f2732'
    ctx.textAlign='center'
    ctx.font='bold 62px Arial'
    ctx.fillText(({DE:'D',AT:'A',IT:'I',FR:'F',ES:'E',PT:'P',BE:'B',LU:'L',HU:'H',SI:'SLO'})[route.country]||route.country,771,121,132)
  })

  // Sections of acoustic fencing follow the curve, with the panels
  // stepping down at each end. The same geometry is reused per section.
  const posts=instances(scene,new T.BoxGeometry(.145,1,.16),postMat,59)
  const ribs=document.createElement('canvas')
  ribs.width=32
  ribs.height=256
  const paint=ribs.getContext('2d')
  for(let strip=0;strip<32;strip++){
    const y=strip*8
    paint.fillStyle=strip<7?'#789089':strip<21?'#526963':'#34403b'
    paint.fillRect(0,y,32,8)
    paint.fillStyle='#19242c'
    paint.fillRect(0,y,32,1)
    paint.fillStyle='#ffffff38'
    paint.fillRect(0,y+1,32,1)
  }
  const coating=new T.CanvasTexture(ribs)
  coating.colorSpace=T.SRGBColorSpace
  const panels=instances(scene,new T.BoxGeometry(.14,1,4.04),
    new T.MeshStandardMaterial({map:coating,roughness:.72}),58)
  const cap=instances(scene,new T.BoxGeometry(.26,.16,4.08),postMat,58)
  const tmp=new T.Object3D()
  function wall(frame,start) {
    const place=sceneryAt(frame.distance+start+118)
    const leg=routeAt(Math.round(frame.distance+start+118))
    const active=start<340&&start> -250&&leg.remaining>LANDMARK_LEAD+535&&
      leg.passed>5&&(place.type==='forest'||place.type==='city')
    for(const obj of [panels,posts,cap])obj.visible=active
    if(!active)return
    for(let i=0;i<=58;i++) {
      const z=start+i*4
      const h=Math.min(4.65,.95+.55*Math.min(i,58-i))
      tmp.rotation.y=-frame.yaw(z)
      tmp.position.set(frame.x(z)+14,frame.y(z)+h/2,-z)
      tmp.scale.y=h+.32
      tmp.updateMatrix()
      posts.setMatrixAt(i,tmp.matrix)
      if(i===58)break
      tmp.position.set(frame.x(z+2)+14.06,frame.y(z+2)+h/2,-z-2)
      tmp.scale.y=h
      tmp.updateMatrix()
      panels.setMatrixAt(i,tmp.matrix)
      tmp.position.y+=h/2
      tmp.scale.y=1
      tmp.updateMatrix()
      cap.setMatrixAt(i,tmp.matrix)
    }
    for(const obj of [panels,posts,cap])obj.instanceMatrix.needsUpdate=true
  }
  return frame=>{
    const distance=frame.distance
    const plaque=Math.floor((distance+440)/500)
    kmSign(frame,75+plaque*500-distance,plaque)
    const boardIndex=Math.floor((distance+1595)/1800)
    const location=221+boardIndex*1800
    destinations(frame,routeAt(location).remaining<LANDMARK_LEAD+285?500:location-distance,boardIndex)
    wall(frame,(1074-distance%1800+1800)%1800-264)
  }
}

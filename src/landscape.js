import * as T from 'three'
import { instances } from './road.js'
import { routeAt, boardAt } from './route.js'
import { highlands } from './highlands.js'
import { sceneryAt, overpassAhead } from './regions.js'
import { forest } from './trees.js'
import { roadView, stationPose } from './route-props.js'

function terrainSky(scene, image) {
  const mat = new T.ShaderMaterial({
    uniforms:{
      horizon:{value:new T.Color()},zenith:{value:new T.Color()},dusk:{value:0},skyBase:{value:0},
      landHeight:{value:0},sunY:{value:.15},lightTone:{value:new T.Color()},
      cloud:{value:0},snow:{value:0},sunX:{value:-.29},panorama:{value:image}, heading:{value:0}, pitch:{value:0}, fov:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main(){
        st = position.xy;
        gl_Position = vec4(st,.99999,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D panorama;
      uniform float heading, pitch, sunX, cloud, snow, sunY, skyBase, landHeight, dusk;
      uniform vec3 zenith, horizon, lightTone;
      uniform vec2 fov;
      void main(){
        vec2 ray = st * fov;
        float forward = cos(pitch) + ray.y*sin(pitch);
        vec2 dir = vec2(atan(ray.x,forward)+heading,(ray.y*cos(pitch)-sin(pitch))/forward);
        vec2 uv = vec2(.5+dir.x*.488,.082+dir.y*1.56);
        vec3 photo=texture2D(panorama,vec2(uv.x,.082+dir.y*1.56*clamp(.104/landHeight,.74,8.))).rgb;
        float level=clamp(dir.y,0.,.9);
        vec3 cloudSample=texture2D(panorama,vec2(uv.x,.355+.71*level)).rgb;
        float veil=clamp((cloudSample.r-cloudSample.b)*1.12+.32,0.,1.);
        vec3 air=mix(horizon,zenith,smoothstep(-.05,.51,pow(level,.69)));
        air+=vec3(.11,.10,.08)*(cloudSample.g-.35);
        air=mix(air,vec3(.94,.88,.79)*lightTone,veil*smoothstep(.04,.31,level)*(.54-.36*dusk));
        vec3 ground=mix(photo,photo*vec3(.39,.48,.74),dusk)+.10*horizon;
        vec3 landscape=mix(ground,air,smoothstep(.027,.155,dir.y*.104/landHeight));
        vec3 col=mix(landscape,texture2D(panorama,uv).rgb,skyBase);
        float d=length(vec2(sunX,sunY)-dir);
        float mist=exp(-8.*d);
        col+=lightTone*(.22*mist+.83*exp(-26.*d));
        col+=vec3(1.,.97,.83)*(1.-smoothstep(.011,.0135,d));
        if(cloud>.001){
          float luma=dot(landscape,vec3(.25,.65,.1));
          vec3 bank=texture2D(panorama,vec2(.18+.64*uv.x,.39+clamp(dir.y,0.,.5)*.8)).rgb;
          float roll=smoothstep(.02,.42,dir.y);
          vec3 storm=vec3(.15,.21,.286)*(.52+1.29*luma)+vec3(.21,.22,.23)*bank.g;
          storm*=1.-roll*.48;
          storm+=vec3(.19,.178,.155)*exp(-9.*d);
          vec3 alpine=mix(vec3(.32,.43,.57),vec3(.89,.94,.98),clamp(luma*1.1,0.,1.));
          alpine*=1.-roll*.22;
          col=mix(col,mix(storm,alpine,snow),min(1.,cloud*1.09));
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`, depthTest:false, depthWrite:false,
  })
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  sky.frustumCulled=false
  sky.renderOrder=-100
  scene.add(sky)
  return (frame,camera)=>{
    const tan = Math.tan(camera.fov*Math.PI/360)
    mat.uniforms.fov.value.set(tan*camera.aspect,tan)
    const area=scene.userData.region
    mat.uniforms.horizon.value.copy(area.horizon)
    mat.uniforms.zenith.value.copy(area.zenith)
    mat.uniforms.lightTone.value.copy(area.light)
    mat.uniforms.dusk.value=area.dusk
    mat.uniforms.skyBase.value=T.MathUtils.smoothstep(area.density,.59,.9)
    mat.uniforms.landHeight.value=area.ridge*(1-.83*area.alpine)
    mat.uniforms.sunY.value=frame.sunY
    mat.uniforms.sunX.value=frame.sunX
    mat.uniforms.snow.value=scene.userData.weather.snow
    mat.uniforms.cloud.value=scene.userData.weather.cloud
    mat.uniforms.pitch.value=-camera.rotation.x-frame.elevation
    mat.uniforms.heading.value=frame.heading-camera.rotation.y
  }
}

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


// A single reused set of instanced primitives. The roofs, glazing, landmarks
// and skyline are assembled only when approaching a new city, never per frame.
export function cityApproach(scene) {
  const district=new T.Group()
  const pose=new T.Matrix4()
  district.matrixAutoUpdate=false
  scene.add(district)
  const nightLights={value:0}
  const material=new T.MeshLambertMaterial({color:0xf7f6f5})
  // Generate facade details in building-local metres. Large walls share
  // a material with the landmarks and stay in the same instanced draws.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec4 elevation;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 ext=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 facade=(position+.5)*ext;
      elevation=vec4(abs(normal.x)>.5?facade.z:facade.x,facade.y,instanceMatrix[3].x,0.);
      if(ext.y>9.&&min(ext.x,ext.z)>5.&&abs(normal.y)<.2)
        elevation.w=ext.y;
    `)
    shader.uniforms.streetDusk=nightLights
    shader.fragmentShader='uniform float streetDusk; varying vec4 elevation;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(elevation.w>0.){
        float variant=fract(elevation.z*.13764);
        vec2 p=elevation.xy/vec2(1.82+variant*.83,3.15);
        vec2 rel=abs(fract(p)-.5);
        vec2 aa=clamp(fwidth(p)*.4,vec2(.01),vec2(.24));
        vec2 width=vec2(.31+.07*variant,.285);
        vec2 mask=1.-smoothstep(width-aa,width+aa,rel);
        float light=fract(sin(dot(floor(p),vec2(31.3,17.2))+elevation.z)*391.34);
        vec3 windowColor=mix(vec3(.016,.043,.062),vec3(.113,.17,.22),light);
        if(light>.957-.23*streetDusk)windowColor=vec3(1.72,.87,.27)*(1.+streetDusk);
        vec3 wall=diffuseColor.rgb*(.54+.1*variant);
        wall*=.64+.36*smoothstep(0.,elevation.w,elevation.y);
        diffuseColor.rgb=mix(wall,windowColor,mask.x*mask.y);
      }
    `)
  }
  const shapes=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,10),new T.ConeGeometry(.5,1,8),new T.SphereGeometry(.5,12,8)]
  const batches=shapes.map((geo,i)=>{
    const mesh=new T.InstancedMesh(geo,material,i===0?550:75)
    mesh.count=0
    mesh.frustumCulled=false
    district.add(mesh)
    return mesh
  })
  const tmp=new T.Object3D(), tint=new T.Color()
  const stone=0xb3a38b, slate=0x424654, copper=0x43665f, glass=0x657a87, iron=0x433d3c, bone=0xd4cab8
  function part(x,y,z,w,h,d,color,shape=0,tilt=0) {
    tmp.position.set(x,y+h/2,z)
    tmp.scale.set(w,h,d)
    tmp.rotation.set(0,0,tilt)
    tmp.updateMatrix()
    const batch=batches[shape]
    const i=batch.count++
    batch.setMatrixAt(i,tmp.matrix)
    batch.setColorAt(i,tint.setHex(color))
  }
  function dome(x,y,size) {
    part(x,y,0,size*.89,7,size*.89,stone,1)
    part(x,y+5,0,size,size*.94,size,copper,3)
    part(x,y+size*.94+4,0,2,4,2,bone,1)
    part(x,y+size*.94+8,0,2.7,5,2.7,copper,2)
  }
  function tower(x,h,roof=13,color=slate,w=5) {
    part(x,0,0,w,h,w,stone)
    part(x,h-2,0,w+.65,1,w+.65,color)
    for(const dx of [-1,1])part(x+dx,h-8,w*.51,.8,4,.2,iron)
    part(x,h,0,w*1.35,roof,w*1.35,color,2)
  }
  function diagonal(x,y,x2,y2,z,w,color) {
    const h=Math.hypot(x2-x,y2-y)
    part((x+x2)/2,(y+y2-h)/2,z,w,h,w,color,0,Math.atan2(x-x2,y2-y))
  }
  function landmark(type) {
    switch(type) {
      case 'roche':
        for(const [x,h] of [[-13,48],[9,61]]) {
          for(let k=0;k<h;k+=2) {
            const w=19-Math.floor(k/8)*1.8
            part(x+w/2-9,k,0,w,1.3,12,glass)
            part(x+w/2-9,k+1.3,0,w+.4,.7,12.4,bone)
          }
        }
        break
      case 'tv': case 'rhein':
        part(0,0,0,4,57,4,stone,1)
        part(0,45,0,12,type==='tv'?12:6,12,glass,type==='tv'?3:1)
        for(let i=0;i<7;i++)part(0,55+i*3,0,1.1,3,1.1,i%2?bone:0x9b4432,1)
        part(0,50,0,12.4,1.5,12.4,slate,1)
        break
      case 'eiffel':
        for(const side of [-1,1]){
          const path=[[17,0],[9,18],[5,30],[2,50],[1,66]]
          for(let j=1;j<path.length;j++){
            const [a,b]=path[j-1], [c,d]=path[j]
            diagonal(side*a,b,side*c,d,0,4.7-j*.8,iron)
            diagonal(side*a,b,side*c,d,-5,4.7-j*.8,iron)
            diagonal(side*a,b,-side*c,d,-2,.7,iron)
          }
        }
        part(0,17,0,24,2,11,iron)
        part(0,29,0,16,2,8,iron)
        part(0,63,0,6,3,6,iron)
        part(0,65,0,1,9,1,iron)
        break
      case 'atom':
        for(const [x,y] of [[0,60],[-16,48],[16,48],[-16,25],[16,25],[0,13],[0,37]]){
          part(x,y-5,0,10,10,10,glass,3)
          if(x||y!==37)diagonal(x,y,0,37,0,1.4,glass)
          if(x)diagonal(x,y,0,y>36?60:13,0,1.5,glass)
        }
        for(const x of [-16,16])diagonal(x,47,x,0,0,1.4,glass)
        part(0,0,0,3,13,3,glass,1)
        break
      case 'bridge': case 'viaduct':
        for(const x of [-51,-34,-17,0,17,34,51])part(x,0,0,3,22,6,stone)
        part(0,21,0,117,3,9,iron)
        if(type==='bridge'){
          const red=0x913f32
          for(const x of [-29,29])part(x,0,0,3,53,4,red)
          for(let i=-57;i<57;i+=3) {
            const h=x=>28+23*(1-Math.cos(x*Math.PI/29))/2
            diagonal(i,h(i),i+3,h(i+3),0,.8,red)
            part(i,23,0,.32,h(i)-23,.32,red)
          }
        } else tower(18,34,13)
        break
      case 'munich': case 'minster':
        part(0,0,-5,24,26,13,stone)
        part(0,25,-5,25,6,14,0x733e34)
        for(const x of [-8,8]){
          tower(x,41,5,copper,7)
          if(type==='munich')part(x,40,0,8,8,8,copper,3)
        }
        break
      case 'castle': case 'fort':
        part(0,0,0,47,24,17,stone)
        for(const x of [-20,-10,0,10,20])tower(x,29+(x===0?9:0),type==='castle'?15:6,copper,7)
        if(type==='castle')dome(0,27,15)
        break
      case 'basilica': case 'parliament':
        part(0,0,0,50,21,23,stone)
        dome(0,21,22)
        for(const x of [-21,-16,16,21])tower(x,25,type==='parliament'?19:7,copper)
        for(let x=-22;x<24;x+=3)part(x,6,11.8,1,11,1,bone)
        break
      case 'bank': case 'gates': case 'palace':
        for(const side of [-1,1]){
          const h=type==='gates'?46:side<0?35:53
          const tilt=type==='gates'?side*.22:0
          part(17*side,0,0,15,h,15,glass,0,tilt)
          for(let j=0;j<h;j+=3)part(17*side-(j-h*.5)*tilt,j,0,15.2,.6,15.2,bone,0,tilt)
        }
        if(type!=='gates'){
          part(0,0,0,17,32,14,stone)
          part(0,31,0,11,23,11,stone)
          part(0,53,0,6,6,6,slate)
          part(0,59,0,1,9,1,iron)
        }
        break
      case 'port': case 'elbe':
        for(const x of [-29,28]){
          part(x,0,0,2,34,3,0x86533d)
          part(x+5,30,0,32,1,2,0x86533d)
          diagonal(x,34,x+18,30,0,.5,iron)
          part(x+14,21,0,.3,9,.3,iron)
        }
        if(type==='elbe'){
          part(0,0,0,42,19,21,0x894935)
          for(let i=0;i<21;i++)part(-20+i*2,19,0,2,20+5*Math.sin(i*.65)+.39*i,22,glass)
        }
        break
      case 'sagrada':
        for(const x of [-17,-11,-5,0,5,11,17])tower(x,32-Math.abs(x)*.68,29-Math.abs(x)*.45,stone,6)
        break
      case 'campanile': case 'clock':
        tower(0,41,14,copper,9)
        part(0,30,4.6,6,6,.45,bone,3)
        diagonal(0,33,0,35,5,.36,slate)
        diagonal(0,33,2,32,5,.36,slate)
        break
      default:
        part(0,0,-4,23,24,18,stone)
        part(0,24,-4,25,11,18,slate,2)
        for(const x of type==='cathedral'?[-7,7]:[0])tower(x,36,26,slate,8)
    }
  }

  let previous=-1
  function assemble(leg) {
    for(const batch of batches)batch.count=0
    let seed=leg.index+17
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const palette=[0x697176,0x93918a,0x8c7d72,0xb6ac98,0x827874,0x4d626e,0x675955,0x494447]
    for(const side of [-1,1]){
      for(let j=0;j<25;j++){
        const w=12+random()*15,x=side*(45+12*j)
        const h=10+random()*(j<6?11:32)
        const z=-54-random()*50
        part(x,-7,z,w,7+h,17,palette[Math.floor(random()*palette.length)])
        part(x,h,z,w+.45,1.3,18,slate)
        if(random()>.6)part(x,h,z+.39,1,7,1,iron)
      }
    }
    for(const side of [-1,1]){
      const flank=side===(leg.index%2?-1:1)
      for(let j=0;j<20;j++){
        const w=8+random()*11
        const x=side*(43+11*j)
        const h=7+random()*(flank&&j<7?10:21)
        const z=4+random()*39
        part(x,-7,z,w,7+h,11,palette[Math.floor(random()*palette.length)])
        part(x,h,z,w+.6,.75,12,slate)
        part(x+w*.16,h,z,3,2,3,slate)
        if(random()>.46)part(x-w*.27,h,z,.56,2+random()*5,.67,iron)
        if(random()>.68)part(x,h+.5,z,w*.98,3.15,12,0x814537,2)
      }
    }
    const before=batches.map(batch=>batch.count)
    landmark(leg.landmark)
    const matrix=new T.Matrix4()
    for(const [n,batch] of batches.entries()){
      for(let i=before[n];i<batch.count;i++){
        batch.getMatrixAt(i,matrix)
        matrix.elements[12]+=(leg.index%2?-1:1)*(['bridge','viaduct'].includes(leg.landmark)?92:70)
        batch.setMatrixAt(i,matrix)
      }
      batch.visible=batch.count>0
      batch.instanceMatrix.needsUpdate=true
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true
    }
  }
  return frame=>{
    // Each district straddles the destination. Retain the previous one
    // until its back row has passed the camera, including on the last lap.
    const trail=Math.min(frame.distance,260)
    const leg=routeAt(frame.distance-trail)
    const z=leg.remaining-trail+24
    nightLights.value=scene.userData.region.dusk
    district.visible=z<840&&z> -220
    if(!district.visible)return
    if(previous!==leg.index){
      assemble(leg)
      previous=leg.index
    }
    roadView(district.matrix,frame).multiply(stationPose(pose,frame,z))
    district.matrixWorldNeedsUpdate=true
  }
}

function gantries(scene) {
  const sign=directionSign()
  const city=cityApproach(scene)
  let lastIndex=-1
  const group = new T.Group()
  const steel=new T.MeshStandardMaterial({color:0x898783,roughness:.65,metalness:.6})
  const concrete=new T.MeshStandardMaterial({color:0x928c81})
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
    beam(group,x,.46,0,.68,.92,.78,concrete)
  }
  beam(group,5,7.15,0,16.9,.45,.65)
  beam(group,5,8,0,16.9,.08,.08)
  for(let x=-3.2;x<=13.45;x+=1.36)beam(group,x,7.65,0,.045,.8,.046)
  const face=new T.MeshBasicMaterial({map:sign.texture})
  beam(group,3.75,7.06,.372,11.25,2.34,.12,face)
  scene.add(group)
  const bridge=new T.Group()
  beam(bridge,-3,6.85,0,98,1.1,10,concrete)
  beam(bridge,-3,6.43,5.03,98,.1,.12,soffit)
  beam(bridge,-3,7.22,5.05,98,.064,.13,soffit)
  for(const z of [-3.88,-1.24,1.24,3.88])beam(bridge,-3,6.05,z,98,.62,.86,soffit)
  for(const x of [-26,-3.22,18])beam(bridge,x,5.46,0,1.85,.61,9.3,concrete)
  for(let x=-30;x<32;x+=7)beam(bridge,x,6.8,5.016,.031,.78,.032,soffit)
  beam(bridge,-3,7.35,5,98,.32,.3)
  for(const y of [7.73,8.05,8.37])beam(bridge,-3,y,5,98,.09,.08)
  for(const x of [-26,-3.22,18])beam(bridge,x,2.85,0,1.14,6,8,concrete)
  for(let x=-34;x<34;x+=2.6)beam(bridge,x,7.89,5,.075,1.1,.08)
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
    locate(group,frame,97+index*615-distance)
    locate(bridge,frame,overpassAhead(distance))
  }
}

export function landscape(scene, valley, trees, grove, profile) {
  const background=terrainSky(scene,valley)
  const mountainRange=highlands(scene,profile)
  const woods=forest(scene,trees,grove,profile)
  const structures=gantries(scene)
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
    const active=start<340&&start> -250&&(place.type==='forest'||place.type==='city')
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
    destinations(frame,221+boardIndex*1800-distance,boardIndex)
    wall(frame,(1074-distance%1800+1800)%1800-264)
  }
}

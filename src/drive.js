import * as T from 'three'
import { sampleRegion, overpassAhead } from './regions.js'
import { createRouteProps } from './route-props.js'
import { createWeather } from './weather.js'
import { graphicsProfile } from './device.js'
import { adaptiveResolution } from './resolution.js'
import { chaseCamera, steeringAngle } from './chase.js'
import {makeLens} from './optics.js'
import { b9Tier,loadB9 } from './b9.js'
import { createPassat, updatePassat } from './passat.js'
import {catalog} from './vehicle-catalog.js'
import {fleetSequence} from './fleet-sequence.js'
import { createTrafficVehicle, repaintVehicle, warmVehicle, signalVehicle, trafficReflections, selectTrafficDetail, distantTraffic } from './traffic.js'
import { buildRoad, alignment } from './road.js'
import { landscape } from './landscape.js'
import { createSpeedCamera } from './speed-camera.js'

import { paintMap,fleetLogo } from './fleet-logo.js'

export async function loadImages(){
  const loader=new T.TextureLoader()
  const [valley,trees,gravel,wood,grove,svg]=await Promise.all([
    loader.loadAsync('./valley.webp'), loader.loadAsync('./trees.webp'),
    loader.loadAsync('./asphalt.webp'),loader.loadAsync('./forest.webp'),loader.loadAsync('./grove.webp'),
    fetch('./hilti.svg').then(response=>response.text()),
  ])
  grove.wrapS=T.MirroredRepeatWrapping
  grove.anisotropy=4
  trees.anisotropy=4
  grove.colorSpace=trees.colorSpace=valley.colorSpace=T.SRGBColorSpace
  const logo=fleetLogo(svg)
  const environment=paintMap(2048,1024,ctx=>{
    const dome=ctx.createLinearGradient(0,0,0,510)
    dome.addColorStop(0,'#5275a4')
    dome.addColorStop(.67,'#b3c9df')
    dome.addColorStop(1,'#ffe8c7')
    ctx.fillStyle=dome
    ctx.fillRect(0,0,2048,1024)
    ctx.drawImage(valley.image,0,190,2048,405)
    // Road, guard rail and sky occupy separate bands in the same PMREM
    // image. The low steel strip reads in door creases, including Eco.
    const ground=ctx.createLinearGradient(0,538,0,1024)
    ground.addColorStop(0,'#29282a')
    ground.addColorStop(.16,'#5e5654')
    ground.addColorStop(1,'#302e32')
    ctx.fillStyle=ground
    ctx.fillRect(0,547,2048,477)
    for(let i=0;i<60;i++){
      const n=(i*173)%2048
      const h=65+Math.cos(i*25.39)*43
      ctx.fillStyle='#25241e'
      ctx.beginPath()
      ctx.ellipse(n,553,36,h*.64,0,0,Math.PI*2)
      ctx.fill()
    }
    ctx.fillStyle='#b9b8b2'
    ctx.fillRect(0,543,2048,6)
    ctx.fillStyle='#716c65'
    ctx.fillRect(0,552,2048,4)
    for(let i=0;i<8;i++){
      ctx.fillStyle='#847e74'
      ctx.fillRect(52+256*i,667,135,8)
    }
  })
  environment.mapping=T.EquirectangularReflectionMapping
  gravel.wrapS=gravel.wrapT=T.RepeatWrapping
  gravel.anisotropy=8
  wood.wrapS=T.MirroredRepeatWrapping
  wood.anisotropy=4
  wood.colorSpace=T.SRGBColorSpace
  return {valley,trees,logo,environment,gravel,wood,grove}
}

export function shadowMaker(scene){
  const shadow=paintMap(192,256,ctx=>{
    ctx.shadowColor='#000'
    // Bake penumbra, underbody and tyre contact into one small texture.
    // Avoid a hard rectangular edge and keep the two instanced draws.
    ctx.shadowBlur=18
    ctx.fillStyle='rgba(0,0,0,.58)'
    ctx.beginPath()
    ctx.roundRect(32,26,128,204,36)
    ctx.fill()
    ctx.shadowBlur=9
    ctx.fillStyle='rgba(0,0,0,.75)'
    ctx.beginPath()
    ctx.roundRect(37,34,118,188,23)
    ctx.fill()
    ctx.shadowBlur=5
    ctx.fillStyle='#000'
    for(const x of [38,154])for(const y of [62,188]){
      ctx.beginPath()
      ctx.ellipse(x,y,11,14,0,0,Math.PI*2)
      ctx.fill()
    }
  })
  const contact=new T.MeshBasicMaterial({map:shadow,transparent:true,opacity:.83,depthWrite:false})
  const cast=contact.clone()
  cast.opacity=.38
  cast.color.setHex(0x171420)
  const plane=new T.PlaneGeometry(1,1)
  // The postcard renderer only needs a static shadow for its hero car.
  // During a drive the contact and sun shadows share two draws for all cars.
  if(scene){
    const layers=[contact,cast].map((material,i)=>{
      // Changing visibility should not leave a dark contact patch behind
      // or make a long cast shadow appear in a single frame on the road.
      const surface=i?plane.clone():plane
      surface.setAttribute('shadowWeight',new T.InstancedBufferAttribute(new Float32Array(256),1).setUsage(T.DynamicDrawUsage))
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float shadowWeight; varying float strength;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nstrength=shadowWeight;')
        shader.fragmentShader='varying float strength;\n'+shader.fragmentShader.replace(
          '#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=strength;')
      }
      const batch=new T.InstancedMesh(surface,material,256)
      batch.count=0
      batch.renderOrder=i?1:2
      batch.frustumCulled=false
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(batch)
      return batch
    })
    const fleet=[]
    const register=(group,w,l)=>fleet.push({group,w,l})
    const matrix=new T.Matrix4()
    register.project=(frame,bearing,light,weather)=>{
      const strength=light*(1-weather.cloud*.96)
      cast.opacity=.38*strength
      contact.opacity=.79-.19*weather.wet
      const reach=Math.min(5.3,1.22/(frame.sunY+.16))
      const dx=-Math.sin(bearing)*reach,dz=Math.cos(bearing)*reach
      for(const batch of layers)batch.count=0
      for(const {group,w,l} of fleet){
        if(!group.visible)continue
        const {x,y,z}=group.position
        const slope=(frame.y(-z-1)-frame.y(-z+1))*.5
        // Both directions use the same world-space sun and grade.
        const yaw=group.rotation.y
        const c=Math.abs(Math.cos(yaw)),s=Math.sin(yaw)*Math.sign(Math.cos(yaw))
        for(let i=0;i<2;i++){
          if(i&&(strength<.02||z< -210))continue
          const batch=layers[i]
          const wide=w*(i?1.57:1.415)
          const length=l*(i?1.13:1.15)
          const offset=i?.47:0
          const xz=-s*length-i*dx,zz=-c*length-i*dz
          const wx=c*wide,wz=-s*wide
          matrix.set(wx,xz,0,x+offset*dx,
            -wz*slope,-zz*slope,1,y+.027-offset*dz*slope,
            wz,zz,0,z+offset*dz,
            0,0,0,1)
          const weight=i?1-T.MathUtils.smoothstep(-z,168,210):group.userData.horizonWeight??1
          batch.geometry.attributes.shadowWeight.setX(batch.count,weight)
          batch.setMatrixAt(batch.count++,matrix)
        }
      }
      for(const batch of layers){
        batch.instanceMatrix.needsUpdate=true
        batch.geometry.attributes.shadowWeight.needsUpdate=true
      }
    }
    return register
  }
  return (group,w,l)=>{
    for (const mat of [contact,cast]) {
      const mesh=new T.Mesh(plane,mat)
      const long=mat===cast
      mesh.scale.set(w*(long?2.16:1.41),l*(long?1.76:1.13),1)
      mesh.rotation.order='YXZ'
      mesh.rotation.x=-Math.PI/2
      mesh.rotation.y=long?.38:0
      mesh.position.set(long?1.12:0,.031,long?1.83:-.16)
      mesh.renderOrder=long?1:2
      group.add(mesh)
    }
  }
}

function vehicles(scene,addShadow,profile,headlamps) {
  const distant=distantTraffic(scene)
  // Traffic is repeated many times per frame. In Auto use the light
  // meshes on phones without reducing the player car or canvas resolution.
  const lightweight=()=>profile.compact||(profile.handheld&&profile.mode==='auto')
  const available=new Map(), visible=new Map()
  const oncoming=Array(16).fill(null)
  let current,forward,opposite
  if(typeof requestIdleCallback==='function'){
    const queue=Object.keys(catalog)
    function prepare(deadline){
      if(current)return
      if(deadline.timeRemaining()>5)warmVehicle(queue.shift(),lightweight())
      if(queue.length)requestIdleCallback(prepare)
    }
    requestIdleCallback(prepare)
  }
  function take({style,color,cab},width,length){
    // Repaint an idle vehicle in place. A new combination of paint and
    // body style never requires another geometry or another shadow.
    if(!available.has(style))available.set(style,[])
    let model=available.get(style).pop()
    if(model){
      repaintVehicle(model,color,cab)
    }else{
      model=createTrafficVehicle(style,color,0,lightweight(),cab)
      model.userData.key=style
      addShadow(model,width,length)
      scene.add(model)
    }
    model.visible=true
    return model
  }
  function release(model){
    signalVehicle(model,false)
    model.visible=false
    available.get(model.name).push(model)
  }
  function place(frame,obj,x,z,turn,oncoming=false){
    obj.position.set(frame.x(z)+x,frame.y(z),-z)
    obj.rotation.set((frame.y(z+1)-frame.y(z-1))*.5,turn,0)
    const compact=lightweight()
    selectTrafficDetail(obj,compact)
    distant.place(obj,z,compact,oncoming)
  }
  return (frame,run)=>{
    distant.reset()
    if(current!==run){
      for(const obj of visible.values())release(obj)
      visible.clear()
      for(const obj of oncoming)if(obj)release(obj)
      oncoming.fill(null)
      current=run
      forward=fleetSequence(run.rng)
      opposite=fleetSequence(run.rng^0x3c6ef372)
    }
    for(const [id,obj] of visible){
      if(run.cars.some(c=>c.id===id && c.z> -13 && c.z<412))continue
      release(obj)
      visible.delete(id)
    }
    for(const car of run.cars){
      if(car.z<= -13 || car.z>=412)continue
      let obj=visible.get(car.id)
      if(!obj){
        obj=take(forward(car.kind),car.width,car.length)
        visible.set(car.id,obj)
      }
      const turning=car.blink ? .095*car.direction*Math.sin(Math.PI*Math.abs(car.x/3.75-car.lane)) : 0
      place(frame,obj,car.x,car.z,-frame.yaw(car.z)-turning)
      signalVehicle(obj,car.blink&&car.merge%32<19,car.direction)
    }
    // A slot wraps only behind the camera. Give it a new model before it
    // comes over the horizon instead of recycling the same 16 vehicles.
    let lights=0
    for(let i=0;i<oncoming.length;i++){
      const z= (504 + 31.5*i+28-(run.distance+run.tick*.52)%504)%504-13
      if(z>=330){
        if(oncoming[i])release(oncoming[i])
        oncoming[i]=null
        continue
      }
      const truck=i%6===5
      const obj=oncoming[i]??=take(opposite(truck?'truck':'car'),truck?2.55:1.86,truck?16.4:4.6)
      const x=truck?-14:i%3===0?-6.5:-10.25
      place(frame,obj,x,z,Math.PI-frame.yaw(z),true)
      // The visible bumper is nearer than the vehicle origin. Three
      // slots cover all oncoming lamps within the 82 m reflection band.
      const bumper=z-(truck?8.21:2.31)
      if(bumper>0&&bumper<82&&lights<headlamps.length)headlamps[lights++].set(x,bumper,truck?.91:.68)
    }
    while(lights<headlamps.length)headlamps[lights++].set(0,-100,0)
    distant.flush()
  }
}

export async function createDrive(canvas,mode='auto',progress) {
  const profile=graphicsProfile(mode)
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
  const lens=makeLens(renderer,profile)
  const camera=new T.PerspectiveCamera(43,1,.12,1060)
  const scene=new T.Scene()
  const [{valley,trees,logo,environment,gravel,wood,grove},body]=await Promise.all([
    loadImages(),loadB9(b9Tier(profile)),
  ])
  // Give touch events and the loading UI a turn between expensive setup
  // steps. Capture tools that construct scenes offline do not need to yield.
  async function checkpoint(phase){
    progress(phase)
    if(document.hidden)return
    await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
  }
  if(progress)await checkpoint('scene')
  scene.environment=environment
  scene.environmentIntensity=.78
  scene.fog=new T.FogExp2(0xab9c89,.00283)
  const sun=new T.DirectionalLight(0xffdfae,3.55)
  sun.position.set(-12,6,-14)
  const hemi=new T.HemisphereLight(0xf4f3ff,0xa48a81,1.31)
  scene.add(sun,hemi)
  const bounce=new T.DirectionalLight(0xfff0e2,.71)
  bounce.position.set(6,4,8)
  scene.add(bounce)
  const light=new T.SpotLight(0xdbf4ff,0,130,.235,.63,1.22)
  scene.add(light,light.target)
  const addShadow=shadowMaker(scene)
  const weather=createWeather(scene,profile)
  const region=scene.userData.region=sampleRegion(0)
  let climate='auto'
  let player
  const models=new Map()
  const pending=new Map()
  function switchCar(panels){
    const tier=b9Tier(profile)
    if(!models.has(tier)){
      if(panels===undefined){
        // Keep driving with the current car while the new LOD downloads.
        if(!pending.has(tier))pending.set(tier,loadB9(tier).then(data=>{
          pending.delete(tier)
          if(tier===b9Tier(profile))switchCar(data)
        }))
        return
      }
      const car=createPassat(logo,trees,valley,profile.compact||profile.handheld,panels)
      addShadow(car,1.86,4.92)
      models.set(tier,car)
      scene.add(car)
    }
    if(player)player.visible=false
    player=models.get(tier)
    player.visible=true
  }
  const headlamps=Array.from({length:3},()=>new T.Vector3(0,-100,0))
  const road=buildRoad(scene,gravel,wood,headlamps)
  const scenery=landscape(scene,valley,trees,grove,profile)
  const speedCamera=createSpeedCamera(scene)
  const reduceFlash=matchMedia('(prefers-reduced-motion: reduce)')
  const props=createRouteProps(scene,profile)
  if(progress)await checkpoint('cars')
  switchCar(body)
  const reflectTraffic=trafficReflections(trees,valley)
  const cars=vehicles(scene,addShadow,profile,headlamps)
  let stageStart=0
  let resolution=adaptiveResolution(profile)
  function resize(){
    camera.aspect=innerWidth/innerHeight
    const cap=Math.min(profile.pixelRatio,Math.sqrt(profile.maxPixels/(innerWidth*innerHeight)))
    renderer.setDrawingBufferSize(innerWidth,innerHeight,resolution.scale*cap)
  }
  window.addEventListener('resize',resize)
  resize()

  function draw(run,brake,dt=1/60,shot=null){
    if(run.tick===0)resolution.restart()
    if(!shot&&resolution.sample(dt))resize()
    const frame=alignment(run.distance+(shot?0:stageStart))
    sampleRegion(frame.distance,region)
    frame.sunX=region.bearing*T.MathUtils.clamp(camera.aspect*1.25,.42,1)
    frame.sunY=region.height
    const sunBearing=frame.sunX-frame.heading
    sun.position.set(17*Math.sin(sunBearing),1.35+17*region.height,-17*Math.cos(sunBearing))
    sun.color.copy(region.light)
    const sky=weather(run,camera,climate,shot,canvas.height,frame.distance)
    const overcast=sky.cloud
    const radar=shot?null:run.radar, last=radar?.last
    // A single short exposure followed by a softer retinal afterglow.
    // Hold the peak through a possible slow frame on mobile.
    const age=last?run.tick-last.tick:99
    const flash=reduceFlash.matches?0:1-T.MathUtils.smoothstep(age,5,21)
    const station=last && run.distance-last.at<=32 ? last.at : radar?.next
    const z=station==null?Infinity:station+18-run.distance
    const incident=z>0?flash*T.MathUtils.smoothstep(z,0,5):0
    road(frame,run,incident,z)
    player.userData.passat.radarLight.value=incident
    reflectTraffic(frame.distance)
    cars(frame,run)
    player.position.x=run.x
    player.rotation.y=shot?0:steeringAngle(run)
    updatePassat(player,brake,run.distance,run.flash,run.indicatorPhase)
    light.position.set(run.x,.72,-2)
    light.target.position.set(run.x,.52,-50)
    light.intensity=run.flash*1200
    const bridge=Math.abs(overpassAhead(frame.distance)-3.7)
    const daylight=T.MathUtils.smoothstep(bridge,4.2,8.5)
    const roadside=frame.distance+2.55*(24+run.x)
    const density=.52+.36*Math.sin(roadside*.013-1)+.17*Math.sin(roadside*.033)
    const shade=Math.sin(frame.distance*.055-run.x*.077)+.32*Math.sin(frame.distance*.421-run.x*.68)
    const direct=daylight*(1-.64*region.density*T.MathUtils.smoothstep(density,.21,.65)*(1-T.MathUtils.smoothstep(shade,-1.1,-.38)))
    const lightLevel=region.brightness
    sun.intensity=(.22+3.83*direct)*(1-.992*overcast)*lightLevel
    hemi.intensity=.79+daylight*.64+.25*overcast+.43*sky.snow
    hemi.color.setRGB(.73-.17*overcast,.83-.07*overcast,1).lerp(region.zenith,.24+.31*region.dusk)
    hemi.intensity*=.68+.37*lightLevel
    bounce.intensity=(.43+.39*direct)*(1-.64*overcast)
    scene.environmentIntensity=(.51+.29*daylight)*(1-.45*overcast+.18*sky.snow)
    scene.environmentIntensity*=.58+.42*lightLevel
    bounce.intensity*=lightLevel
    addShadow.project(frame,sunBearing,direct*lightLevel,sky)
    chaseCamera(camera,run,frame,profile)
    if(shot){
      const p=shot.progress
      const portrait=camera.aspect<1
      const side=shot.index%2===0
      // A low tracking shot reveals the entire window line and both doors.
      // Keep the chase camera and the portrait framing independent.
      const profileShot=shot.index%6===2&&camera.aspect>=1.35
      const x=portrait ? 1.32-.97*p : profileShot?8.74-2.85*p+Math.max(0,1.77-camera.aspect)*2.1:side ? 3.95-2.67*p : -1.87+1.91*p
      const z=portrait ? 9.5+1.36*p : profileShot?2.36+3.03*p:side ? 5.85+.9*p : 7.65-1.6*p
      const height=portrait ? 1.53+.47*p : profileShot?1.12+.33*p:side ? 1.08+.85*p : 2.88-1.75*p
      camera.fov=portrait ? 51+Math.max(0,.54-camera.aspect)*77 : 38+Math.max(0,1.72-camera.aspect)*14
      const tan=Math.tan(camera.fov*Math.PI/360)
      camera.updateProjectionMatrix()
      camera.position.set(x,height,z)
      const yaw=Math.atan2(x,z)+Math.atan((portrait ? .015 : profileShot ? .323 : .361)*tan*camera.aspect)
      camera.rotation.set(-Math.atan2(height-.78,Math.hypot(x,z))+(portrait?.055:.115)*tan,yaw,0)
    }
    // The lens sits down the road from the measurement line. Keep the
    // same physical pole in place until the chase camera has passed it.
    const emitter=speedCamera(frame,z,flash)
    scenery(frame,camera)
    props(frame,run)
    lens(scene,camera,frame,shot ? 0 : run.speed,player,(1-overcast)*daylight,emitter,flash)
    return sky
  }
  draw.setStage=start=>{stageStart=start}
  draw.setWeather=mode=>{climate=mode}
  draw.setQuality=next=>{
    if(profile.mode===next)return
    Object.assign(profile,graphicsProfile(next))
    switchCar()
    resolution=adaptiveResolution(profile)
    resize()
  }
  return draw
}

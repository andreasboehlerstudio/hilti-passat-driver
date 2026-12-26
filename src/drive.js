import * as T from 'three'
import { createWeather } from './weather.js'
import { graphicsProfile } from './device.js'
import {makeLens} from './optics.js'
import { createPassat, updatePassat } from './passat.js'
import { createTrafficVehicle, signalVehicle } from './traffic.js'
import { buildRoad, alignment } from './road.js'
import { landscape } from './landscape.js'

function paintMap(width,height,paint){
  const element=document.createElement('canvas')
  element.width=width
  element.height=height
  paint(element.getContext('2d'))
  const tex=new T.CanvasTexture(element)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

async function loadImages(){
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
  const path=new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('path')
  const logo=paintMap(1050,150,ctx=>{
    ctx.scale(2.5,2.5)
    ctx.translate(-31,-26.7)
    ctx.fillStyle='white'
    ctx.fill(new Path2D(path.getAttribute('d')))
  })
  const environment=paintMap(2048,1024,ctx=>{
    ctx.fillStyle='#809aba'
    ctx.fillRect(0,0,2048,1024)
    ctx.drawImage(valley.image,0,190,2048,405)
    ctx.fillStyle='#463731'
    ctx.fillRect(0,595,2048,429)
    for(let i=0;i<60;i++){
      const n=(i*173)%2048
      const h=65+Math.cos(i*25.39)*43
      ctx.fillStyle='#25241e'
      ctx.beginPath()
      ctx.ellipse(n,553,36,h*.64,0,0,Math.PI*2)
      ctx.fill()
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

function shadowMaker(){
  const shadow=paintMap(192,256,ctx=>{
    ctx.shadowColor='#000'
    ctx.shadowBlur=15
    ctx.fillStyle='black'
    ctx.beginPath()
    ctx.roundRect(25,21,142,214,21)
    ctx.fill()
  })
  const contact=new T.MeshBasicMaterial({map:shadow,transparent:true,opacity:.83,depthWrite:false})
  const cast=contact.clone()
  cast.opacity=.38
  cast.color.setHex(0x171420)
  const plane=new T.PlaneGeometry(1,1)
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

const paint = [0x414c5b,0xb7bdc1,0x26334a,0xeee9da,0x252326,0x476474,0x706459,0x852224,0x9799a0]
const exotic = [0xff990d,0xc41b13,0x227ab4,0xe5d61c]

function vehicles(scene, addShadow) {
  const available=new Map()
  const visible=new Map()
  const oncoming=[]
  function make(kind,color,width,length,id){
    const model=createTrafficVehicle(kind,color,id)
    addShadow(model,width,length)
    scene.add(model)
    return model
  }
  for(let i=0;i<16;i++){
    const truck=i%6===5
    oncoming.push(make(truck?'truck':'car',paint[i%paint.length],truck?2.55:1.86,truck?16.4:4.6,i))
  }
  return (frame,run)=>{
    for(const [id,obj] of visible){
      if(run.cars.some(c=>c.id===id && c.z> -13 && c.z<412))continue
      obj.visible=false
      available.get(obj.userData.key).push(obj)
      visible.delete(id)
    }
    for(const car of run.cars){
      if(car.z<= -13 || car.z>=412)continue
      let obj=visible.get(car.id)
      if(!obj){
        const palette=['sport','formula'].includes(car.kind)?exotic:paint
        const color=car.kind==='truck'?0xe9e6d9:palette[(car.id-1)%palette.length]
        const key=car.kind+color+':'+(car.kind==='car'?car.id%4:0)
        if(!available.has(key))available.set(key,[])
        obj=available.get(key).pop() || make(car.kind,color,car.width,car.length,car.id)
        obj.userData.key=key
        obj.visible=true
        visible.set(car.id,obj)
      }
      obj.position.set(car.x+frame.x(car.z),frame.y(car.z),-car.z)
      const turning=car.blink ? .095*Math.sin(Math.PI*car.x/3.75) : 0
      obj.rotation.y=-frame.yaw(car.z)-turning
      signalVehicle(obj,car.blink&&car.merge%32<19)
    }
    for(const [i,obj] of oncoming.entries()){
      const z= (504 + 31.5*i+28-(run.distance+run.tick*.52)%504)%504-13
      const x=i%6===5?-14:i%3===0?-6.5:-10.25
      obj.position.set(frame.x(z)+x,frame.y(z),-z)
      obj.rotation.y=Math.PI-frame.yaw(z)
      obj.visible=z<330
    }
  }
}

export async function createDrive(canvas,mode='auto') {
  const profile=graphicsProfile(mode)
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
  const lens=makeLens(renderer,profile)
  const camera=new T.PerspectiveCamera(43,1,.12,645)
  const scene=new T.Scene()
  const {valley,trees,logo,environment,gravel,wood,grove}=await loadImages()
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
  const addShadow=shadowMaker()
  const weather=createWeather(scene,profile)
  let climate='auto'
  let player
  const models=new Map()
  function switchCar(){
    if(player)player.visible=false
    player=models.get(profile.compact)
    if(!player){
      player=createPassat(logo,trees,valley,profile.compact)
      addShadow(player,1.86,4.92)
      models.set(profile.compact,player)
      scene.add(player)
    }
    player.visible=true
  }
  switchCar()
  const road=buildRoad(scene,gravel,wood)
  const scenery=landscape(scene,valley,trees,grove,profile)
  const cars=vehicles(scene,addShadow)
  let follow=0, previous=0, roll=0
  let quality=1, steady=0
  function resize(){
    camera.aspect=innerWidth/innerHeight
    const cap=Math.min(profile.pixelRatio,Math.sqrt(profile.maxPixels/(innerWidth*innerHeight)))
    renderer.setPixelRatio(quality*cap)
    renderer.setSize(innerWidth,innerHeight,false)
  }
  window.addEventListener('resize',resize)
  resize()

  let measured=0, frames=0
  function draw(run,brake,dt=1/60,shot=null){
    if(run.tick===0) {
      previous=follow=run.x
      roll=0
      measured=frames=0
    }
    if (!shot&&profile.mode!=='ultra'&&dt>0&&dt<.2) {
      measured+=dt
      frames++
      if(measured>=1.15 && frames>=14){
        const average=measured/frames
        const next=average>.026 ? Math.max(.58,quality*.83)
          : average<.018 && ++steady>=3 ? Math.min(1,quality+.08) : quality
        if(average>=.018 || next!==quality)steady=0
        if(next!==quality){
          quality=next
          resize()
        }
        measured=frames=0
      }
    }
    const frame=alignment(run.distance)
    frame.sunX=T.MathUtils.clamp(-.33*camera.aspect+.087,-.262,-.065)
    const sunBearing=frame.sunX-frame.heading
    sun.position.set(17*Math.sin(sunBearing),4.3,-17*Math.cos(sunBearing))
    const sky=weather(run,camera,climate,shot,canvas.height)
    const overcast=sky.cloud
    road(frame,run)
    cars(frame,run)
    const lean = Math.min(1,Math.max(-1,(run.x-previous)/Math.max(.001,dt)/12))
    follow = T.MathUtils.damp(follow,run.x,10,dt)
    roll = T.MathUtils.damp(roll,lean,13,dt)
    previous=run.x
    player.position.x=run.x
    player.rotation.y=-roll*.102
    player.rotation.z=-roll*.037
    player.position.y=.003*Math.sin(run.distance*.85)
    updatePassat(player,brake,run.distance,run.flash)
    light.position.set(run.x,.72,-2)
    light.target.position.set(run.x,.52,-50)
    light.intensity=run.flash*1200
    const bridge=Math.abs(517.5-((run.distance+164)%1035))
    const daylight=T.MathUtils.smoothstep(bridge,4.2,8.5)
    const roadside=run.distance+2.55*(24+run.x)
    const density=.52+.36*Math.sin(roadside*.013-1)+.17*Math.sin(roadside*.033)
    const shade=Math.sin(run.distance*.055-run.x*.077)+.32*Math.sin(run.distance*.421-run.x*.68)
    const direct=daylight*(1-.64*T.MathUtils.smoothstep(density,.21,.65)*(1-T.MathUtils.smoothstep(shade,-1.1,-.38)))
    sun.intensity=(.22+3.83*direct)*(1-.992*overcast)
    hemi.intensity=.79+daylight*.64+.25*overcast+.43*sky.snow
    hemi.color.setRGB(.91-.24*overcast,.90-.11*overcast,1)
    bounce.intensity=(.43+.39*direct)*(1-.64*overcast)
    scene.environmentIntensity=(.51+.29*daylight)*(1-.45*overcast+.18*sky.snow)
    const boost=T.MathUtils.clamp((run.speed-204)/261,0,1)
    const narrow=Math.max(0,1.37-camera.aspect)
    const motion=profile.motion.matches ? 0 : 1
    camera.fov=43+boost*6.2*motion+narrow*23
    camera.updateProjectionMatrix()
    camera.position.set(follow*.64+run.x*.36,2.29+.18*boost+narrow*.87,7.01+1.48*narrow)
    camera.rotation.order='YXZ'
    camera.rotation.set(-(.141+narrow*.064), (follow-run.x)*.052-frame.yaw(38)*.36, -roll*.017*motion)
    if(shot){
      const p=shot.progress
      const portrait=camera.aspect<1
      const side=shot.index%2===0
      const x=portrait ? 1.32-.97*p : side ? 3.95-2.67*p : -1.87+1.91*p
      const z=portrait ? 9.5+1.36*p : side ? 5.85+.9*p : 7.65-1.6*p
      const height=portrait ? 1.53+.47*p : side ? 1.08+.85*p : 2.88-1.75*p
      camera.fov=portrait ? 51+Math.max(0,.54-camera.aspect)*77 : 38+Math.max(0,1.72-camera.aspect)*14
      const tan=Math.tan(camera.fov*Math.PI/360)
      camera.updateProjectionMatrix()
      camera.position.set(x,height,z)
      const yaw=Math.atan2(x,z)+Math.atan((portrait ? .015 : .361)*tan*camera.aspect)
      camera.rotation.set(-Math.atan2(height-.78,Math.hypot(x,z))+(portrait?.055:.115)*tan,yaw,0)
    }
    if(!shot)lens.shake(camera,run)
    scenery(frame,camera)
    lens(scene,camera,frame,shot ? 0 : run.speed,player,1-overcast)
    return sky
  }
  draw.setWeather=mode=>{climate=mode}
  draw.setQuality=next=>{
    if(profile.mode===next)return
    Object.assign(profile,graphicsProfile(next))
    switchCar()
    quality=1
    measured=frames=steady=0
    resize()
  }
  return draw
}

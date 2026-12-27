import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createPassat } from './passat.js'
import { fleetLogo } from './fleet-logo.js'
import { studioLight } from './studio-light.js'
import { graphicsProfile } from './device.js'

const canvas=document.querySelector('canvas')
const status=document.querySelector('[role=status]')
const buttons=[...document.querySelectorAll('button')]
const angles={
  hero:[6,1.1,-6.6],front:[0,.54,-7.3],side:[10,.46,0],
  rear:[0,.78,7.3],floor:[4.8,-7.5,-4.7],
}

async function start(){
  const profile=graphicsProfile()
  const response=await fetch('./hilti.svg')
  if(!response.ok)throw Error('Logo unavailable')
  const car=createPassat(fleetLogo(await response.text()),null,null,profile.compact)
  const scene=new T.Scene()
  scene.add(car)
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  const {shadows}=studioLight(renderer,scene,car)
  const camera=new T.PerspectiveCamera(20,1,.1,140)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.target.set(0,.71,0)
  controls.minPolarAngle=.04
  controls.maxPolarAngle=Math.PI-.04
  controls.minDistance=3.1
  const toPolar=view=>new T.Spherical().setFromVector3(new T.Vector3(...angles[view]))
  let active='hero',tween=null
  function radius(view){
    const end=view==='rear'||view==='front'
    const width=end?3.12:view==='hero'&&camera.aspect<1?5.31:5.76
    const height=view==='floor'?6.67:innerHeight<480?3.59:3.15
    return Math.max(height,width/camera.aspect)*.5/Math.tan(camera.fov*Math.PI/360)
  }
  function draw(){
    // Centre the three-quarter views despite the perspective of the nose.
    // No lateral offset for the front, rear and side presets.
    const d=controls.getDistance()
    const offset=-Math.sin(2*controls.getAzimuthalAngle())*.235*T.MathUtils.smoothstep(d,4,8)
    const px=innerHeight/(2*d*Math.tan(camera.fov*Math.PI/360))
    camera.setViewOffset(innerWidth,innerHeight,offset*px,.076*px,innerWidth,innerHeight)
    shadows.visible=camera.position.y>.03
    renderer.render(scene,camera)
  }
  function orient(polar){
    camera.position.setFromSpherical(polar).add(controls.target)
    controls.update()
  }
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(profile.pixelRatio,Math.sqrt(profile.maxPixels/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
    controls.maxDistance=radius('floor')*2
    tween=null
    if(active){
      const p=toPolar(active)
      p.radius=radius(active)
      orient(p)
    }else controls.update()
    draw()
  }
  function mark(view){
    active=view
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.view===view))
  }
  function interrupt(){
    tween=null
    mark(null)
  }
  function animate(now){
    if(!tween)return
    const {from,to,start}=tween
    const t=T.MathUtils.smoothstep(now-start,0,490)
    const p=new T.Spherical()
    for(const key of ['radius','theta','phi'])p[key]=T.MathUtils.lerp(from[key],to[key],t)
    orient(p)
    if(t<1)requestAnimationFrame(animate)
    else tween=null
  }
  function choose(view){
    mark(view)
    const from=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    const to=toPolar(view)
    to.radius=radius(view)
    to.theta=from.theta+T.MathUtils.euclideanModulo(to.theta-from.theta+Math.PI,Math.PI*2)-Math.PI
    if(profile.motion.matches){tween=null;orient(to);return}
    if(!tween)requestAnimationFrame(animate)
    tween={from,to,start:performance.now()}
  }
  for(const button of buttons)button.onclick=()=>choose(button.dataset.view)
  controls.addEventListener('start',interrupt)
  controls.addEventListener('change',draw)
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','+','-'].includes(e.key))return
    e.preventDefault()
    interrupt()
    const p=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    if(e.key==='ArrowRight')p.theta+=.11
    if(e.key==='ArrowLeft')p.theta-=.11
    if(e.key==='ArrowDown')p.phi+=.09
    if(e.key==='ArrowUp')p.phi-=.09
    if(e.key==='+')p.radius*=.9
    if(e.key==='-')p.radius*=1.1
    orient(p)
  })
  window.addEventListener('resize',resize)
  resize()
  status.hidden=true
}

start().catch(error=>{
  console.error(error)
  status.textContent='Das Modell konnte nicht geladen werden. Bitte prüfe WebGL und lade die Seite neu.'
})

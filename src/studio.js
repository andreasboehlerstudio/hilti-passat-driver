import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createTrafficVehicle } from './traffic.js'
import { b9Tier,loadB9 } from './b9.js'
import { createPassat } from './passat.js'
import { fleetLogo } from './fleet-logo.js'
import { studioLight } from './studio-light.js'
import { graphicsProfile } from './device.js'

import {catalog,freightStyles,passengerStyles,cabNames,tractorFor} from './vehicle-catalog.js'

const picker=document.querySelector('#fahrzeug')
const cabPicker=document.querySelector('#zugmaschine')
for(const [key,name] of Object.entries(cabNames))cabPicker.add(new Option(name,key))
for(const [label,keys] of [['Pkw und Transporter',passengerStyles],['Rennwagen',['sport','formula']],['Lkw',freightStyles]]){
  const group=document.createElement('optgroup')
  group.label=label
  for(const key of keys)group.append(new Option(catalog[key][3],key))
  picker.append(group)
}
const canvas=document.querySelector('canvas')
const status=document.querySelector('[role=status]')
const buttons=[...document.querySelectorAll('button')]
const angles={
  hero:[6,1.1,-6.6],front:[0,.54,-7.3],side:[10,.46,0],
  rear:[0,.78,7.3],floor:[4.8,-7.5,-4.7],
}

async function start(){
  const profile=graphicsProfile()
  const [response,body]=await Promise.all([fetch('./hilti.svg'),loadB9(b9Tier(profile))])
  if(!response.ok)throw Error('Logo unavailable')
  const passat=createPassat(fleetLogo(await response.text()),null,null,profile.compact||profile.handheld,body)
  const scene=new T.Scene()
  const garage=new Map([['passat',passat]])
  let car,truck=false,lengthScale=1
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  const {shadows,tyreShadows}=studioLight(renderer,scene,passat)
  const camera=new T.PerspectiveCamera(20,1,.1,140)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.target.set(0,.71,0)
  controls.minPolarAngle=.04
  controls.maxPolarAngle=Math.PI-.04
  controls.minDistance=3.1
  function toPolar(view){
    // On portrait screens let the long trailer recede into the distance.
    const pose=truck&&camera.aspect<1&&view==='hero'?[3.68,2.24,-8.6]:angles[view]
    return new T.Spherical().setFromVector3(new T.Vector3(...pose))
  }
  let active='hero',tween=null
  function radius(view){
    const end=view==='rear'||view==='front'
    const carWidth=view==='hero'&&camera.aspect<1?5.31:5.76
    const width=truck?(end?6.2:view==='hero'?(camera.aspect<1?10.95:16.94):19.1):end?3.12:carWidth*Math.max(1,lengthScale)
    const carHeight=innerHeight<480?3.59:3.15
    const height=truck?(view==='floor'?20:end?9.8:10.1)
      :view==='floor'?6.67*lengthScale:carHeight*(['van','courier','service','bus','offroad'].includes(picker.value)?1.15:1)
    return Math.max(height,width/camera.aspect)*.5/Math.tan(camera.fov*Math.PI/360)
  }
  function draw(){
    // Centre the three-quarter views despite the perspective of the nose.
    // No lateral offset for the front, rear and side presets.
    const d=controls.getDistance()
    const offset=-Math.sin(2*controls.getAzimuthalAngle())*(truck?Math.min(1.13,32/d):Math.min(.235,2.25/d))*T.MathUtils.smoothstep(d,4,8)
    const px=innerHeight/(2*d*Math.tan(camera.fov*Math.PI/360))
    camera.setViewOffset(innerWidth,innerHeight,offset*px,.076*lengthScale*px,innerWidth,innerHeight)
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
    camera.far=Math.max(140,controls.maxDistance+14)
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
    updateLink()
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
  function show(key,requestedCab){
    const cab=tractorFor(key,requestedCab)
    const cacheKey=cab?key+':'+cab:key
    const keepPose=truck&&!!cab
    const [paint,height,scale]=catalog[key]??[0,.71,1]
    picker.value=key
    cabPicker.closest('label').hidden=!cab
    if(cab)cabPicker.value=cab
    document.body.toggleAttribute('data-truck',!!cab)
    if(car)scene.remove(car)
    if(!garage.has(cacheKey)){
      const model=createTrafficVehicle(key,paint,0,profile.compact,cab)
      // Stay at studio detail even when zoomed out on tall phones.
      model.userData.detail.autoUpdate=false
      garage.set(cacheKey,model)
    }
    car=garage.get(cacheKey)
    scene.add(car)
    truck=freightStyles.includes(key)
    lengthScale=scale
    shadows.scale.set(truck?1.32:1,1,scale)
    for(const s of tyreShadows)s.visible=!truck
    controls.target.set(0,height,0)
    controls.minDistance=truck?9.4:3.1
    const name=picker.selectedOptions[0].text+(cab?' · '+cabNames[cab]:'')
    document.title=name+' · HILTI Passat Driver'
    canvas.setAttribute('aria-label',name+' in 3D. Ziehen oder Pfeiltasten zum Drehen, Mausrad oder zwei Finger zum Zoomen.')
    // Keep an inspected angle or manual close-up across tractor changes.
    if(keepPose)draw()
    else{
      mark(active||'hero')
      resize()
    }
  }
  function updateLink(){
    const url=new URL(location.href)
    url.searchParams.set('fahrzeug',picker.value)
    if(active==='side')url.searchParams.set('ansicht','seite')
    else url.searchParams.delete('ansicht')
    if(truck)url.searchParams.set('zugmaschine',cabPicker.value)
    else url.searchParams.delete('zugmaschine')
    history.replaceState(null,'',url)
  }
  const search=new URLSearchParams(location.search)
  const key=search.get('fahrzeug')
  if(search.get('ansicht')==='seite')active='side'
  // Use each trailer's default until a tractor is selected explicitly.
  let preferred=freightStyles.includes(key)&&Object.hasOwn(cabNames,search.get('zugmaschine'))
    ?search.get('zugmaschine'):null
  for(const control of [picker,cabPicker])control.addEventListener('change',()=>{
    if(control===cabPicker)preferred=cabPicker.value
    show(picker.value,preferred)
    updateLink()
  })
  window.addEventListener('resize',resize)
  show(Object.hasOwn(catalog,key)?key:'passat',preferred)
  if(search.has('zugmaschine')&&!preferred)updateLink()
  status.hidden=true
}

start().catch(error=>{
  console.error(error)
  status.textContent='Das Modell konnte nicht geladen werden. Bitte prüfe WebGL und lade die Seite neu.'
})

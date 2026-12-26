// Offline Three.js key art. Reuse the game's car, material maps and route lighting.
// Coordinates inside each landmark are normalized only when the shot is composed.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {loadImages, shadowMaker} from '../src/drive.js'
import {createPassat, updatePassat} from '../src/passat.js'
import {region} from '../src/regions.js'
import {stagesForMenu} from '../src/route.js'
import {treeGeometry, woodlandMaterial} from '../src/trees.js'
import {highlands} from '../src/highlands.js'
import {east} from './east.js'
import {west} from './west.js'
import {north} from './north.js'
import {atmosphere, finish} from './city-light.js'

function kit(random,dusk){
  const group=new T.Group()
  const geo=new Map(),paint=new Map()
  function mesh(key,create,x,y,z,w,h,d,color,ry){
    if(!geo.has(key))geo.set(key,create())
    if(!paint.has(color))paint.set(color,new T.MeshLambertMaterial({color}))
    const part=new T.Mesh(geo.get(key),paint.get(color))
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    part.rotation.y=ry||0
    group.add(part)
    return part
  }
  function box(x,y,z,w,h,d,color,ry){
    return mesh('box',()=>new T.BoxGeometry(),x,y,z,w,h,d,color,ry)
  }
  function ball(x,y,z,w,h,d,color){
    return mesh('ball',()=>new T.SphereGeometry(1,20,12),x,y,z,w,h,d,color)
  }
  function cyl(x,y,z,a,b,h,color,n=24){
    const r=Math.max(a,b)||1
    return mesh('c'+a/r+':'+b/r+':'+n,()=>new T.CylinderGeometry(a/r,b/r,1,n),x,y,z,r,h,r,color)
  }
  function beam(x,y,z,X,Y,Z,r,color){
    const dir=new T.Vector3(X-x,Y-y,Z-z)
    const m=cyl((x+X)/2,(y+Y)/2,(z+Z)/2,r,r,dir.length(),color,8)
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
    return m
  }
  function roof(x,y,z,w,h,d,color,ry){
    return mesh('roof',()=>{
      const profile=new T.Shape()
      profile.moveTo(-.5,-.5);profile.lineTo(.5,-.5);profile.lineTo(0,.5);profile.closePath()
      return new T.ExtrudeGeometry(profile,{depth:1,bevelEnabled:false}).translate(0,0,-.5).rotateY(Math.PI/2)
    },x,y,z,w,h,d,color,ry)
  }
  function windows(x,y,z,w,h,cols,rows,ry=0){
    const dx=w/cols,dy=h/rows
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const u=(i+.5-cols/2)*dx
      const color=random()<.04+.56*dusk?0xffcb72:random()>.5?0x293d53:0x435969
      box(x+u*Math.cos(ry),y+dy*(j+.5-rows/2),z-u*Math.sin(ry),dx*.49,dy*.65,Math.min(dx,dy)*.09,color,ry)
    }
  }
  // Flatten a finished set into one geometry. The authoring modules remain editable.
  function batch(){
    group.updateMatrixWorld(true)
    const shapes=[]
    group.traverse(part=>{
      if(!part.isMesh)return
      const g=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone()
      g.applyMatrix4(part.matrixWorld)
      if(!g.attributes.normal)g.computeVertexNormals()
      for(const field of Object.keys(g.attributes))if(!['position','normal'].includes(field))g.deleteAttribute(field)
      const c=part.material.color
      const rgb=new Float32Array(g.attributes.position.count*3)
      const k=c.getHex()===0xffcb72?1+dusk*2.7:1
      for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r*k;rgb[i+1]=c.g*k;rgb[i+2]=c.b*k}
      g.setAttribute('color',new T.BufferAttribute(rgb,3))
      shapes.push(g)
    })
    if(!shapes.length)throw Error('Missing architecture')
    const m=new T.Mesh(mergeGeometries(shapes),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    m.castShadow=m.receiveShadow=true
    return m
  }
  return {T,group,box,cyl,ball,beam,roof,windows,batch}
}

function cityscape(random,area,river,base,skyline,trees){
  const {box,roof,windows,ball,cyl,batch}=kit(random,area.dusk)
  const reds=[0x94462e,0x964737,0xb85e3f,0x54525a,0x794635]
  const walls=[0xc9ac8c,0xce9276,0xcacdd3,0xe3d4b8,0xa18367,0xd1bb93,0xe4c7a2]
  const modern=area.type==='city'||area.type==='port'
  const pick=a=>a[Math.floor(random()*a.length)]
  // Backlit roofs with varied eaves and window bays.
  for(let row=0;row<3;row++){
    for(let x=-78;x<80;){
      const w=2.7+random()*5.4,z=-78-row*17-random()*5
      const tower=modern&&random()<.25
      const h=(2+random()*(tower?10:4)+row*.54)*(Math.abs(x-skyline)<14?.65:1)
      const tint=tower?0x526777:pick(walls)
      box(x,base+h/2,z,w,h,5,tint)
      windows(x,base+h/2,z+2.52,w*.95,h*.93,Math.floor(w),Math.max(3,Math.floor(h)))
      if(tower){
        box(x,h+base,z,w+0.12,.24,5.25,0x9ca5ae)
        box(x,h+base+.42,z,w*.5,.74,2.4,0x626671)
      }else{
        roof(x,base+h+.6,z,w+.33,1.35,5.6,area.wintry?0xf9f8ff:pick(reds))
        box(x+w*.29,base+h+1,z,.35,1.88,.45,0x736059)
      }
      x+=w+.1
    }
  }
  // Sunlit trees on the embankment, with an opening for the landmark.
  const park=new T.Group()
  const leaves=woodlandMaterial(trees,{value:area.wintry},{value:new T.Vector2(100,160)})
  leaves.color.copy(area.leaves).multiplyScalar(area.brightness*1.14)
  const tmp=new T.Object3D()
  for(let k=0;k<4;k++){
    const layer=new T.InstancedMesh(treeGeometry(k),leaves,29)
    for(let i=0;i<29;i++){
      const x=(random()-.5)*68
      const central=Math.abs(x-skyline)<14
      const h=(k===3?1.86:central?1.65:6.25)*(.5+random()*.8)
      tmp.position.set(x,base,-41-random()*3)
      tmp.rotation.y=random()*.91-.47
      tmp.scale.set(h*.85,h,h*.85)
      tmp.updateMatrix()
      layer.setMatrixAt(i,tmp.matrix)
      layer.setColorAt(i,new T.Color().setScalar(.8+random()*.42))
    }
    park.add(layer)
  }
  box(0,base-1.6,-71,175,3.2,62,area.wintry?0xd4e1f3:0x607a35)
  box(0,base-.68,-40,130,1.4,.4,0x796f63)
  box(0,base+.04,-40,130,.14,.53,0xdbd6c9)
  if(!river)box(0,-.8,-22,100,1.32,38,area.wintry?0xb7c9dd:0x4e6631)
  park.add(batch())
  return park
}

function highway(random,area,theta){
  const {box,cyl,beam,batch}=kit(random,area.dusk)
  const dir=Math.sign(theta)
  const bend=area.wintry
  for(const z of [-1.76,1.76]){
    if(z<0){
      box(0,.006,z,90,.012,.12,0xfffdfb)
      box(0,.081,z-.69,92,.16,.39,0x999a93)
      box(0,.108,z-.69,92,.11,.44,bend?0xf2faff:0xbbbeb9)
      for(let i=-38;i<=38;i+=1.3){
        box(i,.314,z-.78,.055,.54,.08,0x76808a)
      }
      for(const h of [.31,.58])box(0,h,z-.78,80,.046,.09,0xbac2c7)
    }else{
      for(let i=-42;i<45;i+=4)box(i,.006,z,2.4,.012,.125,0xf7f4df)
    }
  }
  // Sparse street lamps with long tapered posts and angled outriggers.
  for(let i=-40;i<=40;i+=16){
    if(i*dir>0 && Math.abs(i)<12)continue
    const x=i+2.3*dir
    cyl(x,2.21,-2.62,.023,.056,4.42,0x39474f,10)
    beam(x,4.4,-2.62,x,4.73,-1.62,.029,0x39474f)
    box(x,4.73,-1.52,.118,.074,.58,0x303b4a)
    box(x,4.68,-1.52,.096,.028,.52,0xffcb72)
  }
  const mesh=batch()
  mesh.rotation.y=theta
  mesh.position.z=-12
  return mesh
}

export async function makeStudio(){
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
  const width=1152,height=648
  renderer.setSize(width,height)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const frame=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples:4})
  const {valley,trees,logo,environment,gravel}=await loadImages()
  const car=createPassat(logo,trees,valley,false)
  shadowMaker()(car,1.94,4.935)
  car.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true})
  const street=new T.Mesh(new T.PlaneGeometry(120,20),new T.MeshStandardMaterial({
    map:gravel,roughness:.7,metalness:.21,color:0x555966
  }))
  gravel.colorSpace=T.SRGBColorSpace
  gravel.repeat.set(28,4.5)
  street.rotation.order='YXZ'
  street.rotation.x=-Math.PI*.5
  street.receiveShadow=true
  const canvas=document.createElement('canvas')
  canvas.width=576;canvas.height=324
  const ctx=canvas.getContext('2d',{alpha:false})
  ctx.imageSmoothingQuality='high'
  return id=>{
    let state=id*1737+91
    const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
    const area=region(stagesForMenu[id-1].city)
    const scene=new T.Scene()
    scene.environment=environment
    scene.environmentIntensity=.65+.35*area.brightness
    scene.fog=new T.Fog(area.haze.clone().multiplyScalar(1-.38*area.dusk),47,area.alpine?212:169)
    const camera=new T.PerspectiveCamera(31,16/9,.2,250)
    const river=[1,3,7,8,11,15,17,18,20,22,24,25,26,27,29,31,32,33,34,35,37,38,39,41].includes(id)
    const base=river?-1.26:.43
    const dir=area.bearing>0?-1:1
    const theta=dir*(.33+((id*7)%11)*.064)
    const roadZ=-12.5-(id%4)*.36
    camera.position.set(0,1.75+random()*.19,0)
    camera.rotation.x=.019+random()*.025
    camera.updateMatrixWorld()
    const sunUV=new T.Vector2(dir===1?.146+random()*.19:.66+random()*.194,.61+Math.min(.29,area.height*.87))
    const sky=atmosphere(area,sunUV,id)
    scene.add(sky)
    if(area.alpine||area.dry){
      scene.userData.region={...area,ridge:area.ridge*.85}
      scene.userData.weather={snow:area.wintry}
      highlands(scene,{compact:false})({sunX:area.bearing,elevation:0,heading:(id%7-3)*.22})
    }
    const sun=new T.DirectionalLight(area.light,area.brightness*3.25)
    sun.target.position.set(0,0,-38)
    sun.position.set(-dir*55,30+area.height*70,-14)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-52,right:52,bottom:-45,top:45,near:.1,far:170})
    sun.shadow.mapSize.set(2048,2048)
    sun.shadow.bias=-.00015
    sun.shadow.normalBias=.023
    const hemi=new T.HemisphereLight(0xfffaff,0x9398b6,.79+area.brightness*.65-area.dusk*.49)
    hemi.color.lerp(area.zenith,.45)
    const rim=new T.DirectionalLight(0xffb06a,1.82-area.dusk*1.6)
    rim.position.set(-dir*.6,.5,-1)
    scene.add(sun,sun.target,hemi,rim)
    const parts=kit(random,area.dusk)
    const build=id<=14?east:id<=29?west:north
    build(id,parts)
    const subject=parts.batch()
    subject.geometry.rotateY(dir*(.145+.21*random()))
    subject.geometry.computeBoundingBox()
    const bounds=subject.geometry.boundingBox
    const size=bounds.getSize(new T.Vector3())
    const center=bounds.getCenter(new T.Vector3())
    const scale=Math.min(35/size.x,(river?17.65:15.78)/(id===5?bounds.max.y:size.y),23/size.z)
    const shift=dir*Math.min(9.2,15-size.x*scale*.295)
    subject.geometry.translate(-center.x,id===5?0:-bounds.min.y,-center.z)
    subject.scale.setScalar(scale)
    subject.position.set(shift,base,-57)
    scene.add(subject,cityscape(random,area,river,base,shift,trees))
    if(river){
      const water=new T.Mesh(new T.PlaneGeometry(150,39),new T.MeshBasicMaterial({color:0x091743,fog:false}))
      water.rotation.x=-Math.PI/2
      water.position.set(0,base-.5,-20.4)
      scene.add(water)
    }
    const road=highway(random,area,theta)
    street.rotation.y=theta
    road.position.z=roadZ
    street.position.set(4*Math.sin(theta),0,roadZ+4*Math.cos(theta))
    car.rotation.y=theta-Math.PI*.5*dir
    car.position.x=-dir*(1.02+random()*.48+Math.abs(theta)*.33)
    car.position.z=roadZ-car.position.x*Math.tan(theta)
    updatePassat(car,false,317*id,0)
    scene.add(street,road,car)
    renderer.setRenderTarget(frame)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    const yOnImage=(y,z)=>(1+new T.Vector3(0,y,z).project(camera).y)*.5
    const post=finish(frame.texture,area,sunUV,river?yOnImage(base-.5,-40):0,.14)
    const stage=new T.Scene()
    stage.add(post)
    renderer.render(stage,camera)
    ctx.drawImage(renderer.domElement,0,0,canvas.width,canvas.height)
    scene.remove(car,street)
    scene.traverse(m=>{if(m.isMesh){m.material.uniforms?.tex?.value?.dispose();if(m.isInstancedMesh)m.dispose();m.geometry.dispose();m.material.dispose()}})
    post.geometry.dispose();post.material.dispose()
    sun.shadow.dispose()
    return canvas.toDataURL('image/webp',.94)
  }
}

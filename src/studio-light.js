import * as T from 'three'

// Shared by the browser turntable and the vehicle QA captures.
export function studioLight(renderer,scene,car){
  // A black cyclorama, broad ceiling lights, tall white reflectors and
  // side strip lights become the material environment, in linear radiance.
  const studio=new T.Scene()
  studio.background=new T.Color(.055,.058,.068)
  function softbox(x,y,z,w,h,p,color=0xffffff){
    const tint=new T.Color(color).multiplyScalar(p)
    const card=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:tint}))
    card.position.set(x,y,z)
    card.lookAt(0,0,0)
    studio.add(card)
  }
  softbox(0,6,0,8,16,1.05)
  softbox(0,-6,0,40,40,.16,0xd7dfea)
  softbox(-4,3,0,11,1.8,5.6,0xf7fbff)
  softbox(4,3.8,0,14,1.1,3.2,0xe9f3ff)
  // Low bounce cards pick up door scallops and the rear haunch in profile.
  softbox(6,1.22,0,12,.64,2.4)
  softbox(6,.14,-1.85,7,.35,1.66,0xe5edff)
  softbox(6,-1.15,1.12,12,.74,.96,0xffeee0)
  softbox(-6,-.24,2.31,9,.61,1.26,0xe8f1ff)
  softbox(5.6,.18,4,1.31,4.6,1.4,0xfff3dd)
  softbox(-3,1,-7,.88,6,2.4)
  softbox(3,3,-7,7,1.8,.85,0xfffaff)
  softbox(-3,2,7,1.2,8,3.3,0xffead3)
  softbox(2,2,7,4.2,3.4,2.8)
  softbox(-4,.85,-2,7,.6,3.8)
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(studio,.015).texture
  pmrem.dispose()
  studio.children.forEach(o=>{o.geometry.dispose();o.material.dispose()})
  renderer.toneMapping=T.NeutralToneMapping
  renderer.toneMappingExposure=1.1
  const backdrop=document.createElement('canvas')
  backdrop.width=16
  backdrop.height=512
  const ctx=backdrop.getContext('2d')
  const grad=ctx.createLinearGradient(0,0,0,512)
  for (const [v,c] of [[0,'#939da9'],[.52,'#e6eaed'],[.8,'#c7c9cd'],[1,'#a4a8ae']])grad.addColorStop(v,c)
  ctx.fillStyle=grad
  ctx.fillRect(0,0,16,512)
  const sky=new T.CanvasTexture(backdrop)
  sky.colorSpace=T.SRGBColorSpace
  scene.background=sky
  const light=(x,y,z,p,color)=>{
    const s=new T.DirectionalLight(color,p)
    s.position.set(x,y,z)
    scene.add(s)
  }
  scene.add(new T.HemisphereLight(0xfffbff,0xb8bec9,.5))
  light(4,7,-4,1.92,0xfff8ec)
  light(-4,4,0,1.3,0xe7f4ff)
  light(2,6,6,1.3,0xf5f7ff)
  const shadows=new T.Group()
  scene.add(shadows)
  const contact=(x,z,w,h,blur,opacity)=>{
    const bitmap=document.createElement('canvas')
    bitmap.width=bitmap.height=256
    const brush=bitmap.getContext('2d')
    brush.fillStyle='#111216'
    brush.filter='blur('+blur+'px)'
    brush.beginPath()
    brush.roundRect(56,56,144,144,38)
    brush.fill()
    const map=new T.CanvasTexture(bitmap)
    map.colorSpace=T.SRGBColorSpace
    const s=new T.Mesh(new T.PlaneGeometry(w*256/144,h*256/144),new T.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false,toneMapped:false}))
    s.rotation.x=-Math.PI/2
    s.position.set(x,0,z)
    shadows.add(s)
  }
  contact(-.12,.17,2.11,4.74,28,.53)
  contact(0,0,1.52,4.02,8,.95)
  contact(0,0,1.79,4.39,17,.82)
  const pads=shadows.children.length
  for(const x of [-.8,.8])for(const axle of car?.userData.passat?.hubs??[]){
    const z=axle.position.z
    contact(x,z,.35,.51,33,.88)
    contact(x,z,.24,.31,12,.95)
  }
  return {shadows,sky,tyreShadows:shadows.children.slice(pads)}
}

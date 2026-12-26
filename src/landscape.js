import * as T from 'three'
import { instances } from './road.js'

function terrainSky(scene, image) {
  const mat = new T.ShaderMaterial({
    uniforms:{panorama:{value:image}, heading:{value:0}, pitch:{value:0}, fov:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main(){
        st = position.xy;
        gl_Position = vec4(st,.99999,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D panorama;
      uniform float heading, pitch;
      uniform vec2 fov;
      void main(){
        vec2 ray = st * fov;
        float forward = cos(pitch) + ray.y*sin(pitch);
        vec2 dir = vec2(atan(ray.x,forward)+heading,(ray.y*cos(pitch)-sin(pitch))/forward);
        vec2 uv = vec2(.5+dir.x*.488,.082+dir.y*1.56);
        vec3 col = texture2D(panorama,uv).rgb;
        float d = length(vec2(-.29,.156)-dir);
        col += vec3(.79,.293,.051)*exp(-7.*d);
        col += vec3(.9,.6,.18)*exp(-38.*d);
        col += vec3(1.,.95,.79)*(1.-smoothstep(.012,.017,d));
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
    mat.uniforms.pitch.value=-camera.rotation.x-frame.elevation
    mat.uniforms.heading.value=frame.heading-camera.rotation.y
  }
}

function forest(scene,atlas) {
  const clumps = []
  let seed=36578
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const batches=[]
  for(let i=0;i<4;i++) {
    const geo=new T.PlaneGeometry(1,1)
    const uv=geo.attributes.uv
    for(let v=0;v<uv.count;v++) uv.setX(v,(i+.006+.988*uv.getX(v))*.25)
    const mat=new T.MeshBasicMaterial({map:atlas,alphaTest:.38,side:T.DoubleSide})
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
        vec4 leaves = texture2D(map, vMapUv);
        float mask = 1.0 - smoothstep(.11,.39,min(leaves.r,min(leaves.g,leaves.b)));
        diffuseColor *= vec4(max(vec3(.006),leaves.rgb - min(leaves.b,.34)*.83)*mix(.36,.88,mask),mask*leaves.a);
      `)
    }
    batches.push(instances(scene,geo,mat,430))
  }
  for(const side of [-1,1]) {
    for(let i=0;i<475;i++){
      const row=i%5
      const bush = row===0
      const z= i*2.7 + rng()*5
      const type = bush?3:Math.floor(rng()*4)
      const height=bush?1.8+rng()*3.2:7+12*rng()
      const x=side*(15+row*6+rng()*8)+(side===-1?-6:0)
      clumps.push({x,z,type,height,width:height*(type===1?.62:.87)*(.8+rng()*.49),mirror:rng()>.5?-1:1,shade:.57+rng()*.5})
    }
  }
  const tmp=new T.Object3D(), tint=new T.Color()
  const counts=[0,0,0,0]
  return frame=>{
    counts.fill(0)
    for(const tree of clumps){
      const z=(tree.z+1300-frame.distance%1300)%1300-50
      if(z>381||z< -4)continue
      const density=.54+.35*Math.sin((z+frame.distance)/78+tree.x*.07)+.18*Math.cos((z+frame.distance)/35)
      if(Math.abs(tree.x)<39 && density<.29)continue
      const height=tree.height*(.87+density*.57)
      const x=tree.x+frame.x(z)
      const hill= Math.max(Math.abs(tree.x)-21,0)*(.075+.066*Math.sin((z+frame.distance)*.03))
      tmp.position.set(x,frame.y(z)+hill+height*.44-.58,-z)
      tmp.rotation.y=-Math.atan2(tree.x,Math.max(1,z+7))
      tmp.scale.set(tree.width*tree.mirror,height,1)
      tmp.updateMatrix()
      const i=counts[tree.type]++
      const batch=batches[tree.type]
      batch.setMatrixAt(i,tmp.matrix)
      const shade=tree.shade*(tree.x<0?.77:1)
      batch.setColorAt(i,tint.setRGB(shade*1.01,shade*.89,shade*.84))
    }
    for (const [i,batch] of batches.entries()){
      batch.count=counts[i]
      batch.instanceMatrix.needsUpdate=true
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true
    }
  }
}

function directionSign(name,route) {
  const canvas=document.createElement('canvas')
  canvas.width=1536
  canvas.height=320
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#063472'
  ctx.fillRect(0,0,1536,320)
  ctx.strokeStyle='#eee9d9'
  ctx.lineWidth=7
  ctx.beginPath()
  ctx.roundRect(6,6,1524,308,22)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(154,64)
  ctx.lineTo(252,43)
  ctx.lineTo(350,64)
  ctx.lineTo(350,146)
  ctx.lineTo(252,167)
  ctx.lineTo(154,146)
  ctx.closePath()
  ctx.stroke()
  ctx.fillStyle='#fff9ed'
  ctx.textAlign='center'
  ctx.font='bold 80px Arial'
  ctx.fillText(route,252,131)
  ctx.font='bold 116px Arial'
  ctx.fillText(name,864,141,970)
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
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

function gantries(scene) {
  const signs=['Freiburg','Freiburg-Nord','Freiburg-Mitte','Freiburg-Süd','Bad Krozingen','Basel'].map(city=>directionSign(city,'5'))
  const group = new T.Group()
  const steel=new T.MeshStandardMaterial({color:0x898783,roughness:.65,metalness:.6})
  const concrete=new T.MeshStandardMaterial({color:0x8e8576})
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
  const face=new T.MeshBasicMaterial({map:signs[0]})
  beam(group,3.75,7.06,.372,11.25,2.34,.12,face)
  scene.add(group)
  const bridge=new T.Group()
  beam(bridge,-3,6.65,0,98,1.52,10,concrete)
  beam(bridge,-3,7.35,5,98,.32,.3)
  for(const y of [7.73,8.05,8.37])beam(bridge,-3,y,5,98,.09,.08)
  for(const x of [-26,-3.22,18])beam(bridge,x,2.85,0,1.14,6,8,concrete)
  for(let x=-34;x<34;x+=2.6)beam(bridge,x,7.89,5,.075,1.1,.08)
  scene.add(bridge)
  function locate(obj,frame,z){
    obj.visible=z<500
    obj.position.set(frame.x(z),frame.y(z),-z)
    obj.rotation.y=-frame.yaw(z)
  }
  return frame=>{
    const distance=frame.distance
    const index=Math.floor((distance+530)/615)
    face.map=signs[index%signs.length]
    locate(group,frame,97+index*615-distance)
    locate(bridge,frame,(1420-distance%1035)%1035-27)
  }
}

export function landscape(scene, valley, trees) {
  const background=terrainSky(scene,valley)
  const woods=forest(scene,trees)
  const structures=gantries(scene)
  return (frame,camera)=>{
    background(frame,camera)
    woods(frame)
    structures(frame)
  }
}

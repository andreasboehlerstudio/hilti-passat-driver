import * as T from 'three'
import { instances } from './road.js'

function terrainSky(scene, image) {
  const mat = new T.ShaderMaterial({
    uniforms:{sunX:{value:-.29},panorama:{value:image}, heading:{value:0}, pitch:{value:0}, fov:{value:new T.Vector2()}},
    vertexShader:`
      varying vec2 st;
      void main(){
        st = position.xy;
        gl_Position = vec4(st,.99999,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D panorama;
      uniform float heading, pitch, sunX;
      uniform vec2 fov;
      void main(){
        vec2 ray = st * fov;
        float forward = cos(pitch) + ray.y*sin(pitch);
        vec2 dir = vec2(atan(ray.x,forward)+heading,(ray.y*cos(pitch)-sin(pitch))/forward);
        vec2 uv = vec2(.5+dir.x*.488,.082+dir.y*1.56);
        vec3 col = texture2D(panorama,uv).rgb;
        float d = length(vec2(sunX,.156)-dir);
        float mist=exp(-8.*d);
        col=mix(col,col*vec3(1.11,1.01,.92)+vec3(.29,.12,.034),mist);
        col+=vec3(1.,.41,.095)*exp(-26.*d);
        col+=vec3(1.,.97,.83)*(1.-smoothstep(.011,.0135,d));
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
    mat.uniforms.sunX.value=frame.sunX
    mat.uniforms.pitch.value=-camera.rotation.x-frame.elevation
    mat.uniforms.heading.value=frame.heading-camera.rotation.y
  }
}

// Continuous distant woodland, with a second layer of individual trees
// on the banks. Geometry and UVs stay anchored in road coordinates.
function canopy(scene,grove,side) {
  const count=114
  const geo=new T.PlaneGeometry(1,1,count-1,1)
  const {position,uv}=geo.attributes
  position.setUsage(T.DynamicDrawUsage)
  uv.setUsage(T.DynamicDrawUsage)
  const mat=new T.MeshBasicMaterial({map:grove,side:T.DoubleSide,alphaTest:.49,
    color:side<0 ? 0xbfc6bf : 0xf0f0ef})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 boughs=texture2D(map,vMapUv);
      float key=boughs.b-max(boughs.r,boughs.g);
      float crown=1.-smoothstep(.028,.39,key);
      boughs.b=min(boughs.b,boughs.g*.87);
      vec3 pigment=boughs.rgb*vec3(1.09,1.05,.86)+vec3(.008,.009,.012);
      diffuseColor*=vec4(pigment,crown);
    `)
  }
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  scene.add(mesh)
  return frame=>{
    for(let i=0;i<count;i++){
      const z=4*i-10, s=frame.distance+z
      const thickness=.52+.36*Math.sin(s*.013+side)+.17*Math.sin(s*.033)
      const extent=T.MathUtils.smoothstep(thickness,.21,.65)
      const x=frame.x(z)+side*(37-extent*5+5*Math.cos(s*.053))+(side<0 ? -6 : 0)
      const h=frame.y(z)-1
      const u=(frame.distance%144+z)/72+side*.37
      const height=(6+extent*15+2.2*Math.sin(s*.071))*(1-T.MathUtils.smoothstep(z,228,367))
      position.setXYZ(i,x+side*2,h+height,-z)
      position.setXYZ(i+count,x,h,-z)
      uv.setXY(i,u,1)
      uv.setXY(i+count,u,0)
    }
    position.needsUpdate=uv.needsUpdate=true
  }
}

function forest(scene,atlas,grove,profile) {
  const back=[canopy(scene,grove,-1),canopy(scene,grove,1)]
  const batches=[]
  const mat=new T.MeshBasicMaterial({map:atlas,alphaTest:.49,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 leaves=texture2D(map,vMapUv);
      float white=min(leaves.r,min(leaves.g,leaves.b));
      float coverage=1.-smoothstep(.078,.39,white);
      vec3 leaf=max(vec3(.006,.007,.009),leaves.rgb-.87*min(leaves.b,.34));
      float warmth=smoothstep(.57,.98,vMapUv.y);
      leaf*=mix(vec3(.71,.81,.76),vec3(1.12,1.02,.92),warmth);
      diffuseColor*=vec4(leaf*mix(.28,1.,coverage),coverage*leaves.a);
    `)
  }
  // Shallow, curved crowns prevent the nearest silhouettes going edge-on.
  for(let i=0;i<4;i++) {
    const geo=new T.PlaneGeometry(1,1,6,1)
    const {position,uv}=geo.attributes
    for(let v=0;v<uv.count;v++){
      const u=uv.getX(v)
      position.setZ(v,-.72*Math.pow(u-.5,2))
      uv.setX(v,(i+.006+.988*u)*.25)
    }
    batches.push(instances(scene,geo,mat,256))
  }

  let seed=36578
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const cells=Array.from({length:331},()=>{
    const trees=[]
    for(const side of [-1,1]){
      for(let row=0;row<3;row++){
        const bush=row===0
        const type=bush?3:Math.floor(rng()*3)
        const height=bush?2.1+rng()*3.4:8+10*rng()
        const x=side*(15.9+row*5.25+rng()*5)+(side<0?-6.5:0)
        const width=height*(type===1?.59:.84)*(.87+rng()*.39)
        const shade=(.58+rng()*.51)*(side<0?.82:1)
        const tint=new T.Color().setRGB(shade*(.91+rng()*.21),shade*.95,shade*.83)
        trees.push({x,side,z:rng()*8,type,width:width*(rng()>.5?-1:1),height,tint,
          rotation:(rng()-.5)*.8,threshold:rng()*(bush?.44:.64)+.09})
      }
    }
    return trees
  })
  const tmp=new T.Object3D()
  const counts=[0,0,0,0]
  return frame=>{
    for(const layer of back)layer(frame)
    counts.fill(0)
    const range=profile.compact ? 176 : profile.mode==='ultra' ? 320 : 248
    const base=Math.floor(frame.distance/8)
    for(let n=-1;n<=range/8;n++){
      const cell=base+n
      for(const tree of cells[(cell+cells.length)%cells.length]){
        const s=cell*8+tree.z, z=s-frame.distance
        if(z>range||z< -6)continue
        const density=.52+.36*Math.sin(s*.013+tree.side)+.17*Math.sin(s*.033)
        if(density<tree.threshold)continue
        const sink=T.MathUtils.smoothstep(z,range-64,range)
        const height=tree.height*(.77+density*.41)
        const rise=Math.max(0,Math.abs(tree.x)-(tree.side>0?14:20))*.11
        tmp.position.set(tree.x+frame.x(z),frame.y(z)+rise+height*(.45-sink)-.25,-z)
        tmp.rotation.y=tree.rotation-tree.side*.38-.44*Math.atan2(tree.x,z+7)
        tmp.scale.set(tree.width,height,Math.abs(tree.width))
        tmp.updateMatrix()
        const i=counts[tree.type]++
        const batch=batches[tree.type]
        batch.setMatrixAt(i,tmp.matrix)
        batch.setColorAt(i,tree.tint)
      }
    }
    for (let i=0;i<4;i++){
      const batch=batches[i]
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
  const face=new T.MeshBasicMaterial({map:signs[0]})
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

export function landscape(scene, valley, trees, grove, profile) {
  const background=terrainSky(scene,valley)
  const woods=forest(scene,trees,grove,profile)
  const structures=gantries(scene)
  const roadsideObjects=roadside(scene)
  return (frame,camera)=>{
    background(frame,camera)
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
        ctx.fillStyle='#063c83'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.strokeStyle=ctx.fillStyle='#fffef2'
        ctx.lineWidth=w>2?9:4
        ctx.beginPath()
        ctx.roundRect(6,6,canvas.width-12,canvas.height-12,14)
        ctx.stroke()
        paint(ctx,sequence)
        map.needsUpdate=true
        last=sequence
      }
      group.position.set(frame.x(z)+13.24+w*.5,frame.y(z),-z)
      group.rotation.y=-frame.yaw(z)-.12
    }
  }
  const kmSign=board(1.05,.86,(ctx,n)=>{
    ctx.textAlign='center'
    ctx.font='bold 50px Arial'
    ctx.fillText('A 5',95,61)
    ctx.font='bold 49px Arial'
    ctx.fillText((718.4+(n%640)*.5).toFixed(1).replace('.',','),95,126)
  })
  const destinations=board(5.1,3.55,(ctx,n)=>{
    ctx.textAlign='left'
    ctx.font='bold 78px Arial'
    const names=['Basel','Müllheim','Freiburg']
    const distance=[92,56,28]
    for(let i=0;i<names.length;i++){
      ctx.fillText(names[i],62,271+i*143)
      ctx.fillText(String(distance[i]-n%13*2),750,271+i*143)
    }
    ctx.lineWidth=6
    ctx.strokeRect(56,44,124,91)
    ctx.fillText('5',97,116)
    ctx.fillStyle='#08704b'
    ctx.fillRect(661,44,192,91)
    ctx.strokeRect(661,44,192,91)
    ctx.fillStyle='#fff'
    ctx.font='bold 64px Arial'
    ctx.fillText('E 35',691,113)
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
    const active=start<340&&start> -250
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

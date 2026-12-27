// node scripts/build-b9.mjs <path to original model (4).glb>
// Volkswagen Passat MK9 (B9) 2023 by Merc_TV, CC BY 4.0
// https://sketchfab.com/3d-models/volkswagen-passat-mk9-b9-2023-b3af4f6996cb474ba82260a0dbdf7043
// The full source stays offline. Select exterior panels, weld corners, simplify
// each by finish, transform to game space and pack geometry by draw call.
import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { MeshoptEncoder as encoder, MeshoptSimplifier as simplifier } from 'meshoptimizer'
const input=await readFile(process.argv[2])
if(input.toString('ascii',0,4)!=='glTF'||input.readUInt32LE(4)!==2)throw Error('Expected GLB v2')
const end=20+input.readUInt32LE(12)
const doc=JSON.parse(input.toString('utf8',20,end))
if(doc.meshes.length!==141 || doc.meshes[110].name!=='passatb9_door_FR' || doc.meshes[121].name!=='passatb9_bumper_F')
  throw Error('Expected original GLB by Merc_TV. Use the original format, not a converted variant.')
const types={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}
function read(id){
  const a=doc.accessors[id], b=doc.bufferViews[a.bufferView]
  if(b.byteStride||b.buffer!==0||a.sparse)throw Error('Unexpected layout')
  return new types[a.componentType](input.buffer,input.byteOffset+end+8+(b.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1))
}

// One coherent trim level. The source also contains an alternate R-Line
// body kit, overlapping wheels at the origin, mechanicals and a complete cabin.
// The left front door has lost its material assignments. Mirror the intact one.
const parts=[
  1,55,68,69,70,71,72,73,74,75,76,80,81,83,84,85,88,89,
  91,92,93,95,97,99,100,101,102,103,105,106,107,108,109,110,-110,111,
  112,113,114,116,117,118,120,121,122,123,124,125,126,127,129,
]
// [batch, triangle target on eco, target on auto, target on ultra]
function finish(id,m){
  if(id===1)return ['paint',2630,4180,6580]
  if([106,108].includes(id))return ['doorGlass',355,418,512]
  if(id===103||id===111)return ['doorGlass',340,340,340]
  if(id===91||id===124)return ['doorGlass',158,205,228]
  if(id===129)return ['windshield',306,458,670]
  if(id===102)return ['backlight',286,435,690]
  if(id===123)return ['glass',120,210,360]
  if(id===125)return ['black',95,140,230]
  if(id===126)return ['black',70,110,180]
  if(id===127)return ['chrome',330,540,900]
  if(id===122)return ['paint',260,420,810]
  if(id===112 && m===15)return ['paint',520,860,1320]
  if(id===93||id===113)return ['paint',400,560,780]
  if([107,109,110].includes(id)){
    if(m===15)return ['paint',840,1220,1890]
    if(m===3)return ['chrome',326,438,584]
    if(m===2||m===0)return ['black',114,230,380]
    return
  }
  if(id===121||id===120){
    if(m===15)return ['paint',1740,2700,4300]
    if(m===2)return ['black',843,1710,3050]
    if(m===0)return ['black',315,624,1040]
    if(m===3)return ['chrome',470,840,1450]
    if(m===23)return ['reflector',112,177,260]
    return
  }
  if(id===97){
    if(m===15)return ['paint',1080,1740,2420]
    if(m===0||m===2)return ['black',470,1100,1960]
    if(m===3)return ['chrome',100,155,240]
    return
  }
  if(id===55)return ['black',85,145,186]
  if(id===99||id===100)return ['stop',60,96,164]
  if(id===101)return ['black',205,390,730]
  if(id===68||id===72)return ['chrome',55,76,98]
  if(id===70||id===105)return m===15?['paint',213,330,510]:['black',180,292,475]
  if(id===69||id===83||id===71||id===92)return ['black',70,102,138]
  if(id===73)return ['black',126,230,395]
  if(id===75||id===89)return ['black',97,172,278]
  if(id===74||id===88)return ['front',68,98,136]
  if(id===84||id===117)return m===3?['chrome',235,590,1280]:['black',200,388,735]
  if(id===76||id===116){
    if(m===36||m===44||m===32||m===33)return ['front',122,155,252]
    return ['chrome',75,133,227]
  }
  if(id===85||id===118)return ['lens',222,463,905]
  if([80,81,95,114].includes(id)){
    if(m===37)return ['rear',215,310,451]
    if(m===38||m===39)return ['led',70,107,166]
    if(m===40)return ['chrome',38,52,70]
    return ['lens',52,80,117]
  }
}
// The file shares smoothed normals across rubber seals, panel edges and
// thin glass returns. Split steep corners, then weight neighbouring faces by
// their angle and area so a narrow bevel cannot dent a large, flat panel.
function panelNormals(pos,index){
  const corners=new Map(),normal=new Float32Array(pos.length)
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
    const x=pos[b]-pos[a],y=pos[b+1]-pos[a+1],z=pos[b+2]-pos[a+2]
    const u=pos[c]-pos[a],v=pos[c+1]-pos[a+1],w=pos[c+2]-pos[a+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    const area=Math.hypot(nx,ny,nz)||1e-14
    for(let k=0;k<3;k++){
      const n=index[i+k]*3,j=index[i+(k+1)%3]*3,l=index[i+(k+2)%3]*3
      let dot=0
      for(let d=0;d<3;d++)dot+=(pos[j+d]-pos[n+d])*(pos[l+d]-pos[n+d])
      const key=[pos[n],pos[n+1],pos[n+2]].map(a=>Math.round(a*5e4)).join(',')
      if(!corners.has(key))corners.set(key,[])
      corners.get(key).push([n,nx/area,ny/area,nz/area,Math.atan2(area,dot)*Math.sqrt(area)])
    }
  }
  for(const faces of corners.values())for(const [n,x,y,z] of faces){
    let a=0,b=0,c=0
    for(const [,u,v,w,weight] of faces){
      if(x*u+y*v+z*w<.74)continue
      a+=weight*u;b+=weight*v;c+=weight*w
    }
    const length=Math.hypot(a,b,c)||1
    normal[n]=a/length
    normal[n+1]=b/length
    normal[n+2]=c/length
  }
  return normal
}
// The unlabelled shell mesh contains trim and inner linings as disconnected
// islands. Keep the outer sheet and fuel flap. Reassign the window gaskets
// so a second red surface cannot intersect the actual windshield.
function separateShell(pos,indices){
  const first=new Map(),parent=Int32Array.from({length:indices.length/3},(_,i)=>i)
  const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]))
  for(let i=0;i<indices.length;i++){
    const p=3*indices[i],face=Math.floor(i/3)
    const key=[pos[p],pos[p+1],pos[p+2]].map(a=>Math.round(a*1e5)).join(',')
    if(first.has(key))parent[root(face)]=root(first.get(key))
    else first.set(key,face)
  }
  const sizes=new Map()
  for(let i=0;i<parent.length;i++){
    const key=root(i)
    sizes.set(key,1+(sizes.get(key)||0))
  }
  const out={paint:[],black:[],chrome:[]}
  for(let i=0;i<parent.length;i++){
    const size=sizes.get(root(i))
    const part=size===10040||size===240?'paint':size===416?'chrome':
      [1364,574,898,900,820].includes(size)?'black':null
    if(part)out[part].push(indices[i*3],indices[i*3+1],indices[i*3+2])
  }
  if(out.paint.length<30000)throw Error('Missing external shell')
  return out
}
function weld(p,mirrored,id,index=read(p.indices)){
  const pos=read(p.attributes.POSITION)
  const normals=panelNormals(pos,index)
  const verts=[],dirs=[],tri=[],map=new Map()
  function vertex(i){
    let x=pos[3*i]*(mirrored?1:-1),y=pos[3*i+2]+.024,z=pos[3*i+1]*1.009-.07
    let nx=normals[3*i]*(mirrored?1:-1),ny=normals[3*i+2],nz=normals[3*i+1]/1.009
    // Continuous reflected highlights over thin glazing and its returns.
    if(p.material===18){
      if(id===129){nx=.38*x;ny=1.72+.82*(y-1.16);nz=-1;z-=.004;y+=.003}
      else if(id===102){nx=.7*x;ny=1.51+1.55*(y-1.21);nz=1;z+=.003}
      else if(id===123){nx=.18*x;ny=1;nz=.07*(z-.5)}
      else{nx=Math.sign(x);ny=.34+.59*(y-1);nz=.05*z;x+=nx*.003}
    }
    const key=[Math.round(x*1e4),Math.round(y*1e4),Math.round(z*1e4),Math.round(nx*500),Math.round(ny*500),Math.round(nz*500)].join(',')
    if(map.has(key))return map.get(key)
    const n=verts.length/3,scale=1/(Math.hypot(nx,ny,nz)||1)
    verts.push(x,y,z)
    dirs.push(nx*scale,ny*scale,nz*scale)
    map.set(key,n)
    return n
  }
  for(let i=0;i<index.length;i+=3){
    const a=vertex(index[i]),b=vertex(index[i+1]),c=vertex(index[i+2])
    if(a===b||a===c||b===c)continue
    tri.push(a,mirrored?c:b,mirrored?b:c)
  }
  return {pos:new Float32Array(verts),normals:new Float32Array(dirs),idx:new Uint32Array(tri)}
}

await Promise.all([encoder.ready,simplifier.ready])
const panels=[]
for(const part of parts){
  const id=Math.abs(part)
  if(doc.nodes.find(node=>node.mesh===id).matrix)throw Error('Unbaked node')
  for(const p of doc.meshes[id].primitives){
    if(id===1){
      for(const [name,index] of Object.entries(separateShell(read(p.attributes.POSITION),read(p.indices)))){
        const targets={paint:finish(1,46),black:['black',408,740,1280],chrome:['chrome',255,360,560]}[name]
        panels.push({id,targets,...weld(p,false,id,index)})
      }
      continue
    }
    const targets=finish(id,p.material)
    if(targets)panels.push({id,targets,...weld(p,part<0,id)})
  }
}
await mkdir('src/models',{recursive:true})
for(const [level,tier] of ['eco','auto','ultra'].entries()){
  const batches=new Map()
  for(const {id,targets,pos,normals,idx} of panels){
    const material=targets[0],target=targets[level+1]*3
    if(!batches.has(material))batches.set(material,{points:[],indices:[]})
    const {points,indices}=batches.get(material)
    const w=material==='paint'?.042:.008
    const tris=target>=idx.length ? idx : simplifier.simplifyWithAttributes(
      idx,pos,3,normals,3,[w,w,w],null,target,.8,['Permissive','Prune','RegularizeLight'])[0]
    const map=new Map()
    for(const i of tris){
      if(!map.has(i)){
        map.set(i,points.length/6)
        for(let a=0;a<3;a++)points.push(Math.round(pos[i*3+a]*1e4))
        for(let a=0;a<3;a++)points.push(Math.round(normals[i*3+a]*2047)*16)
      }
      indices.push(map.get(i))
    }
  }
  const header=[],streams=[]
  let count=0
  for(const [name,{points,indices}] of batches){
    // Position in tenths of a millimetre + signed normalized normals.
    const faces=new Uint32Array(indices)
    const [order,n]=encoder.reorderMesh(faces,true,true)
    if(n>65535||points.some(v=>Math.abs(v)>32767))throw Error('Quantization overflow')
    const vertices=new Int16Array(n*6)
    for(let i=0;i<order.length;i++)vertices.set(points.slice(6*i,6*i+6),6*order[i])
    const vb=encoder.encodeGltfBuffer(new Uint8Array(vertices.buffer),n,12,'ATTRIBUTES',0)
    const ib=encoder.encodeGltfBuffer(new Uint8Array(new Uint16Array(faces).buffer),faces.length,2,'TRIANGLES',1)
    header.push([name,n,faces.length,vb.byteLength,ib.byteLength])
    streams.push(vb,ib)
    count+=faces.length/3
  }
  const table=Buffer.from(JSON.stringify(header))
  const prefix=Buffer.alloc(8)
  prefix.write('HPD1')
  prefix.writeUInt32LE(table.length,4)
  const data=Buffer.concat([prefix,table,...streams])
  await writeFile('src/models/b9-'+tier+'.bin',data)
  console.log(tier,count,'faces',data.length,'bytes',header.map(([k,n,c])=>k+':'+c/3).join(' '))
}

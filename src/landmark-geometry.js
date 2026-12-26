import {
  BufferAttribute, BufferGeometry, Color, Euler, Float32BufferAttribute,
  Matrix4, Quaternion, ShapeUtils, Vector2, Vector3
} from 'three'
import {east} from '../scripts/east.js'
import {west} from '../scripts/west.js'
import {north} from '../scripts/north.js'
import {stagesForMenu} from './route.js'
import {region} from './regions.js'

// The gallery also uses a few raw triangles (north) and extruded outlines
// (west). Record just those inputs, without creating scene nodes or materials.
class Detail {
  constructor(geometry,{color}){
    this.geometry=geometry
    this.color=color
    this.position=new Vector3()
  }
}
class Outline {
  constructor(points){this.points=points}
}
class Solid {
  constructor({points},{depth}){
    this.points=points
    this.depth=depth
    this.faces=ShapeUtils.triangulateShape(points,[])
  }
}
const drawing={
  Vector2,Shape:Outline,ExtrudeGeometry:Solid,Mesh:Detail,MeshStandardMaterial:Object,
  BufferGeometry,Float32BufferAttribute
}

// Keep the same seed as the postcards, including the four camera/sun draws.
function collect(id,compact){
  const parts=[]
  let vertices=0,indices=0,seed=id*1737+91
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<4;i++)random()
  const {dusk}=region(stagesForMenu[id-1].city)

  // A short command pass supports rotations applied after construction and
  // lets us allocate the GPU buffers once at their exact length.
  function add(kind,x,y,z,w,h,d,color,ry,v,t,n=0,m=0){
    const part={kind,x,y,z,w,h,d,color,rotation:{x:0,y:ry,z:0},n,m}
    parts.push(part)
    vertices+=v
    indices+=t*3
    return part
  }
  function box(x,y,z,w,h,d,color,ry=0){
    // Thin facade plates (notably Hamburg's glass) need only the two
    // exposed faces. Keep the original depth and both viewing directions.
    if(d<.1&&Math.min(w,h)>5*d)return add('plate',x,y,z,w,h,d,color,ry,8,4)
    if(w<.1&&Math.min(d,h)>5*w)return add('plate',x,y,z,d,h,w,color,ry+Math.PI/2,8,4)
    return add('box',x,y,z,w,h,d,color,ry,24,12)
  }
  function roof(x,y,z,w,h,d,color,ry=0){
    return add('roof',x,y,z,w,h,d,color,ry,18,8)
  }
  function ball(x,y,z,w,h,d,color){
    const size=Math.max(w,h,d)
    const n=size<.21?(compact?4:6):size<.85?(compact?8:12):size<3?(compact?12:16):(compact?16:20)
    const m=Math.ceil(n/4)*2
    return add('sphere',x,y,z,w,h,d,color,0,n*(m-1)+2,n*(m-1)*2,n,m)
  }
  function cyl(x,y,z,a,b,h,color,segments=24){
    const size=Math.max(a,b)
    const n=Math.min(segments,size<.16?(compact?4:8):size<.64?(compact?8:12):(compact?12:20))
    const ends=(a>0?1:0)+(b>0?1:0)
    return add('cyl',x,y,z,a,h,b,color,0,n*(2+ends),ends*(2*n-2),n)
  }
  function beam(x,y,z,X,Y,Z,r,color){
    const dx=X-x,dy=Y-y,dz=Z-z
    const h=Math.sqrt(dx*dx+dy*dy+dz*dz)
    if(!h)return
    const segments=r<.04?(compact?3:4):(compact?4:6)
    const part=cyl((x+X)*.5,(y+Y)*.5,(z+Z)*.5,r,r,h,color,segments)
    part.axis=[dx/h,dy/h,dz/h]
    return part
  }
  function windows(x,y,z,w,h,cols,rows,ry=0){
    // Hamburg's two side rows share one angle in the double-sided gallery.
    if(id===33&&x<0)ry=-ry
    const dx=w/cols,dy=h/rows,c=Math.cos(ry),s=Math.sin(ry),offset=Math.min(dx,dy)*.045
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const u=(i+.5-cols/2)*dx
      const color=random()<.04+.56*dusk?0xffcb72:random()>.5?0x293d53:0x435969
      // Only the outward glass face is visible on the facade.
      add('pane',x+u*c+s*offset,y+dy*(j+.5-rows/2),z-u*s+c*offset,dx*.49,dy*.65,0,color,ry,4,2)
    }
  }
  const group={add({geometry:g,position:{x,y,z},color}){
    if(g instanceof Solid){
      const count=g.points.length
      add('solid',x,y,z,0,0,g.depth,color,0,6*count,2*(count+g.faces.length)).shape=g
    }else{
      const positions=g.attributes.position
      add('panel',x,y,z,0,0,0,color,0,positions.count,positions.count/3).shape=positions.array
    }
  }}
  const build=id<=14?east:id<=29?west:north
  build(id,{T:drawing,group,box,roof,ball,cyl,beam,windows})
  return {parts,vertices,indices,dusk}
}

export function landmarkGeometry(index,compact=false){
  if(!Number.isInteger(index)||index<0||index>=stagesForMenu.length)throw RangeError('Invalid landmark index')
  const {parts,vertices,indices,dusk}=collect(index+1,compact)
  const pos=new Float32Array(vertices*3),normal=new Float32Array(vertices*3),rgb=new Float32Array(vertices*3)
  const faces=vertices<65536?new Uint16Array(indices):new Uint32Array(indices)
  const matrix=new Matrix4(),e=matrix.elements,angles=new Euler(),q=new Quaternion()
  const up=new Vector3(0,1,0),dir=new Vector3(),paint=new Color()
  let at=0,idx=0,X,Y,Z
  function point(x,y,z,nx,ny,nz){
    pos[at]=e[0]*x+e[4]*y+e[8]*z+X
    pos[at+1]=e[1]*x+e[5]*y+e[9]*z+Y
    pos[at+2]=e[2]*x+e[6]*y+e[10]*z+Z
    normal[at]=e[0]*nx+e[4]*ny+e[8]*nz
    normal[at+1]=e[1]*nx+e[5]*ny+e[9]*nz
    normal[at+2]=e[2]*nx+e[6]*ny+e[10]*nz
    rgb[at]=paint.r
    rgb[at+1]=paint.g
    rgb[at+2]=paint.b
    at+=3
  }
  function tri(a,b,c){
    faces[idx++]=a
    faces[idx++]=b
    faces[idx++]=c
  }
  function quad(ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz,nx,ny,nz){
    const base=at/3
    point(ax,ay,az,nx,ny,nz)
    point(bx,by,bz,nx,ny,nz)
    point(cx,cy,cz,nx,ny,nz)
    point(dx,dy,dz,nx,ny,nz)
    tri(base,base+1,base+2)
    tri(base,base+2,base+3)
  }
  function prism(kind,x,y,z){
    if(kind!=='roof'){
      quad(-x,-y,z, x,-y,z, x,y,z, -x,y,z, 0,0,1)
      if(kind==='pane')return
      quad(x,-y,-z, -x,-y,-z, -x,y,-z, x,y,-z, 0,0,-1)
      if(kind==='plate')return
      quad(x,-y,z, x,-y,-z, x,y,-z, x,y,z, 1,0,0)
      quad(-x,-y,-z, -x,-y,z, -x,y,z, -x,y,-z, -1,0,0)
      quad(-x,y,z, x,y,z, x,y,-z, -x,y,-z, 0,1,0)
    }else{
      const inv=1/Math.sqrt(z*z+4*y*y)
      quad(-x,-y,z, x,-y,z, x,y,0, -x,y,0, 0,z*inv,2*y*inv)
      quad(x,-y,-z, -x,-y,-z, -x,y,0, x,y,0, 0,z*inv,-2*y*inv)
      for(let s=-1;s<=1;s+=2){
        const i=at/3
        point(x*s,-y,z*s,s,0,0)
        point(x*s,-y,-z*s,s,0,0)
        point(x*s,y,0,s,0,0)
        tri(i,i+1,i+2)
      }
    }
    quad(-x,-y,-z, x,-y,-z, x,-y,z, -x,-y,z, 0,-1,0)
  }

  function cylinder(a,b,h,n){
    const base=at/3,y=h*.5,slope=(b-a)/h,k=1/Math.sqrt(1+slope*slope)
    // Keep a separate ring around each flat end for the hard edge.
    for(let i=0;i<n;i++){
      const angle=i*2*Math.PI/n,s=Math.sin(angle),c=Math.cos(angle)
      point(a*s,y,a*c,s*k,slope*k,c*k)
      point(b*s,-y,b*c,s*k,slope*k,c*k)
      const j=base+2*i,next=base+2*((i+1)%n)
      if(b)tri(j,j+1,next+1)
      if(a)tri(j,next+1,next)
    }
    for(let end=1;end>=-1;end-=2){
      if(!(end>0?a:b))continue
      const start=at/3
      for(let i=0;i<n;i++){
        const angle=i*2*Math.PI/n,r=end>0?a:b
        point(r*Math.sin(angle),y*end,r*Math.cos(angle),0,end,0)
        if(i>1){
          if(end>0)tri(start,start+i-1,start+i)
          else tri(start,start+i,start+i-1)
        }
      }
    }
  }
  function sphere(w,h,d,n,m){
    const top=at/3,bottom=top+n*(m-1)+1
    point(0,h,0,0,1,0)
    for(let j=1;j<m;j++){
      const t=j*Math.PI/m,r=Math.sin(t),y=Math.cos(t),base=at/3
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n,x=r*Math.sin(a),z=r*Math.cos(a)
        const nx=x/w,ny=y/h,nz=z/d,k=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
        point(x*w,y*h,z*d,nx*k,ny*k,nz*k)
        const b=base+i,c=base+(i+1)%n
        if(j===1)tri(top,b,c)
        else{
          tri(b-n,b,c)
          tri(b-n,c,c-n)
        }
        if(j===m-1)tri(bottom,c,b)
      }
    }
    point(0,-h,0,0,-1,0)
  }
  function solid({points,faces:cap,depth}){
    const base=at/3,n=points.length
    for(const {x,y} of points)point(x,y,0,0,0,-1)
    for(const {x,y} of points)point(x,y,depth,0,0,1)
    for(const [a,b,c] of cap){
      tri(base+c,base+b,base+a)
      tri(base+n+a,base+n+b,base+n+c)
    }
    // The stone arch and pediment outlines run clockwise.
    for(let i=0;i<n;i++){
      const {x,y}=points[i],{x:u,y:v}=points[(i+1)%n]
      const k=1/Math.hypot(u-x,v-y)
      quad(x,y,0, x,y,depth, u,v,depth, u,v,0, (y-v)*k,(u-x)*k,0)
    }
  }
  for(const p of parts){
    const {kind,w,h,d,n,m,rotation:r}=p
    X=p.x
    Y=p.y
    Z=p.z
    if(p.axis)matrix.makeRotationFromQuaternion(q.setFromUnitVectors(up,dir.fromArray(p.axis)))
    else if(r.x||r.z)matrix.makeRotationFromEuler(angles.set(r.x,r.y,r.z))
    else matrix.makeRotationY(r.y)
    paint.setHex(p.color)
    if(p.color===0xffcb72)paint.multiplyScalar(1+2.7*dusk)
    if(kind==='cyl')cylinder(w,d,h,n)
    else if(kind==='sphere')sphere(w,h,d,n,m)
    else if(kind==='solid')solid(p.shape)
    else if(kind==='panel'){
      const v=p.shape
      for(let i=0;i<v.length;i+=9){
        const j=at/3
        for(let l=i;l<i+9;l+=3)point(v[l],v[l+1],v[l+2],0,0,1)
        if(v[i+7]>v[i+1])tri(j,j+1,j+2)
        else tri(j,j+2,j+1)
      }
    }else prism(kind,w*.5,h*.5,d*.5)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(pos,3))
  geo.setAttribute('normal',new BufferAttribute(normal,3))
  geo.setAttribute('color',new BufferAttribute(rgb,3))
  geo.setIndex(new BufferAttribute(faces,1))
  geo.computeBoundingBox()
  const bounds=geo.boundingBox,shift=bounds.getCenter(new Vector3()).negate()
  // The Salzburg hillside intersects the terrain at the model's original zero.
  shift.y=index===4?0:-bounds.min.y
  for(let i=0;i<pos.length;i+=3){
    pos[i]+=shift.x
    pos[i+1]+=shift.y
    pos[i+2]+=shift.z
  }
  bounds.translate(shift)
  geo.computeBoundingSphere()
  return geo
}

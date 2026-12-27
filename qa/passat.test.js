import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createPassat,updatePassat } from '../src/passat.js'

// Geometry only. The studio test exercises the actual browser canvas,
// paint maps, WebGL materials and interaction.
function model(compact) {
  const noop=()=>{}
  const ctx=Object.fromEntries(('fillRect beginPath roundRect fill lineTo fillText save translate restore arc stroke clip moveTo quadraticCurveTo')
    .split(' ').map(key=>[key,noop]))
  ctx.createLinearGradient=()=>({addColorStop:noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  globalThis.Path2D=class {}
  try{return createPassat(new T.Texture(),null,null,compact)}
  finally{delete globalThis.document;delete globalThis.Path2D}
}

for(const compact of [false,true]){
  const tier=compact?'compact':'full'
  test(tier+' B9 wheelbase, tyre contact, arch clearance and rendering budget',()=>{
    const car=model(compact)
    const { hubs }=car.userData.passat
    assert.ok(Math.abs(hubs[1].position.z-hubs[0].position.z-2.841)<1e-6)
    const paint=car.getObjectByName('paint').geometry.getAttribute('position')
    for(const hub of hubs){
      const tyre=new T.Box3().setFromObject(hub)
      assert.ok(Math.abs(tyre.min.y)<.001)
      assert.ok(tyre.max.x<.925)
      for(let i=0;i<paint.count;i++){
        if(Math.abs(paint.getX(i))<.79)continue
        const dz=paint.getZ(i)-hub.position.z
        const dy=Math.max(0,paint.getY(i)-hub.position.y)
        assert.ok(Math.hypot(dz,dy)>.351,'body touches tyre')
      }
    }
    let tris=0
    for(const {geometry} of car.children){
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
      tris+=geometry.index.count/3
    }
    assert.ok(tris<(compact?45000:72000))
    assert.ok(car.children.length<=25)
  })

  test(tier+' B9 side glass has three separate panes per side in one mesh',()=>{
    const car=model(compact)
    const glass=car.getObjectByName('doorGlass').geometry
    const {position,uv}=glass.attributes
    assert.ok(uv.array.every(Number.isFinite))
    // Count connected panes by their shared vertex indices, independent
    // of the tessellation level or the order of the merged surfaces.
    const groups=Array.from({length:position.count},(_,i)=>i)
    const root=i=>groups[i]===i?i:(groups[i]=root(groups[i]))
    const index=glass.index.array
    for(let i=0;i<index.length;i+=3){
      const a=root(index[i])
      groups[root(index[i+1])]=a
      groups[root(index[i+2])]=a
    }
    const bounds=new Map()
    const point=new T.Vector3()
    for(const i of index){
      const id=root(i)
      if(!bounds.has(id))bounds.set(id,new T.Box3())
      bounds.get(id).expandByPoint(point.fromBufferAttribute(position,i))
    }
    assert.equal(bounds.size,6)
    const panes=[...bounds.values()]
    const side=s=>panes.filter(b=>s*b.min.x>0).sort((a,b)=>a.min.z-b.min.z)
    const left=side(-1),right=side(1)
    assert.equal(left.length,3)
    assert.equal(right.length,3)
    for(let i=0;i<3;i++){
      const a=left[i],b=right[i]
      assert.ok(a.max.x<-.55 && a.max.z-a.min.z>.25 && a.max.y-a.min.y>.15)
      assert.ok(Math.abs(a.min.x+b.max.x)<1e-5 && Math.abs(a.max.x+b.min.x)<1e-5)
      assert.equal(a.min.z,b.min.z)
      assert.equal(a.max.z,b.max.z)
    }
    const paint=car.getObjectByName('paint').geometry.attributes
    assert.equal(paint.color.normalized,true)
    assert.equal(paint.color.count,paint.position.count)
  })

  test(tier+' lamps, left indicator and paired wheels remain animated',()=>{
    const car=model(compact)
    const { hubs,mat,indicator }=car.userData.passat
    const off=mat.front.color.r
    updatePassat(car,true,.343,1,7)
    assert.ok(mat.front.color.r>off)
    assert.ok(indicator.visible)
    assert.equal(indicator.geometry.drawRange.count,48)
    for(const hub of hubs)assert.equal(hub.rotation.x,-1)
    updatePassat(car,false,.686,0,20)
    assert.equal(indicator.visible,false)
    assert.equal(mat.front.color.r,off)
  })
}

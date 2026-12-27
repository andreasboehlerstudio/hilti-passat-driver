import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { b9Tier,decodeB9 } from '../src/b9.js'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createPassat,updatePassat } from '../src/passat.js'

// Geometry only. The studio test exercises the actual browser canvas,
// paint maps, WebGL materials and interaction.
function model(compact,panels=null) {
  const noop=()=>{}
  const ctx=Object.fromEntries(('fillRect beginPath roundRect fill lineTo fillText save translate restore arc stroke clip moveTo quadraticCurveTo')
    .split(' ').map(key=>[key,noop]))
  ctx.createLinearGradient=()=>({addColorStop:noop})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  globalThis.Path2D=class {}
  try{return createPassat(new T.Texture(),null,null,compact,panels)}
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

test('B9 selects only the needed geometry and keeps mobile on the two smaller tiers',()=>{
  assert.equal(b9Tier({compact:true,handheld:true}),'eco')
  assert.equal(b9Tier({compact:true,handheld:false}),'eco')
  assert.equal(b9Tier({compact:false,handheld:true}),'auto')
  assert.equal(b9Tier({compact:false,handheld:false}),'ultra')
})

for(const [tier,faceLimit,fileLimit] of [['eco',40000,330000],['auto',58000,475000],['ultra',96000,690000]]){
  test(tier+' imported exterior fits rendering, download, light and tyre limits',async()=>{
    const bytes=await readFile(new URL('../src/models/b9-'+tier+'.bin',import.meta.url))
    assert.ok(bytes.length<fileLimit)
    const panels=await decodeB9(bytes)
    const car=model(tier!=='ultra',panels)
    const {imported,hubs,mat,indicator}=car.userData.passat
    assert.ok(imported)
    assert.equal(car.getObjectByName('paint').geometry,panels.get('paint'))
    assert.ok(car.children.length<=23)
    let tris=0
    for(const {geometry} of car.children){
      const {position,normal,uv}=geometry.attributes
      assert.equal(position.count,normal.count)
      assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)&&uv.array.every(Number.isFinite))
      assert.ok(geometry.index.array.every(i=>i<position.count))
      tris+=geometry.index.count/3
    }
    assert.ok(tris<faceLimit,`${tris} triangles`)
    const body=panels.get('paint'), p=body.attributes.position
    body.computeBoundingBox()
    const size=body.boundingBox.getSize(new T.Vector3())
    assert.ok(size.z>4.85&&size.z<5.02&&size.y>1.17&&size.x>1.8)
    for(const hub of hubs)for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i))<.69)continue
      assert.ok(Math.hypot(p.getY(i)-hub.position.y,p.getZ(i)-hub.position.z)>.35)
    }
    const before=mat.front.color.r
    updatePassat(car,true,.343,1,7)
    assert.equal(indicator.visible,true)
    assert.equal(indicator.geometry.drawRange.count,48)
    assert.equal(mat.stop.color.getHex(),0xff1e12)
    assert.ok(mat.front.color.r>before)
    assert.ok(hubs.every(h=>h.rotation.x===-1))
    updatePassat(car,false,.686,0,20)
    assert.equal(indicator.visible,false)
    assert.equal(mat.front.color.r,before)
  })
}

test('B9 rejects a broken file so the built-in car can take over',async()=>{
  await assert.rejects(decodeB9(new Uint8Array(12)),/Unknown vehicle data/)
  const data=await readFile(new URL('../src/models/b9-eco.bin',import.meta.url))
  await assert.rejects(decodeB9(data.subarray(0,data.length-50)),/Invalid B9 panel/)
})

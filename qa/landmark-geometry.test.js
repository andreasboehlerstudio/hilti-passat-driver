import {test} from 'node:test'
import assert from 'node:assert/strict'
import {landmarkGeometry} from '../src/landmark-geometry.js'
import {stagesForMenu} from '../src/route.js'

test('all 44 landmarks are single indexed meshes in both detail levels',()=>{
  assert.equal(stagesForMenu.length,44)
  const signatures=new Set()
  for(const {index,city} of stagesForMenu){
    let fullCount
    for(const compact of [false,true]){
      const geo=landmarkGeometry(index,compact)
      const {attributes,boundingBox:{min,max},boundingSphere}=geo
      const count=attributes.position.count,faces=geo.index.array
      const label=city+(compact?' compact':' full')
      assert.ok(Math.abs(min.x+max.x)<1e-4&&Math.abs(min.z+max.z)<1e-4,label)
      assert.ok(index===4?min.y<0:min.y===0,label)
      assert.ok(max.x>0&&max.y>0&&max.z>0&&boundingSphere.radius>0,label)
      assert.ok(faces instanceof Uint16Array&&faces.length>0&&faces.length%3===0,label)
      assert.ok(faces.every(i=>i<count),label)
      assert.equal(geo.groups.length,0,label)
      for(const name of ['position','normal','color']){
        const attr=attributes[name]
        assert.equal(attr.count,count,label)
        assert.equal(attr.itemSize,3,label)
        assert.ok(attr.array.every(Number.isFinite),label)
      }
      const n=attributes.normal.array
      for(let i=0;i<n.length;i+=3){
        const len=n[i]**2+n[i+1]**2+n[i+2]**2
        if(Math.abs(len-1)>1e-4)assert.fail(label+' has invalid normals')
      }
      const triangles=faces.length/3
      if(compact)assert.ok(triangles<=fullCount&&triangles<=20000,label)
      else{
        assert.ok(triangles<=32000,label)
        fullCount=triangles
        signatures.add([max.x,max.y,max.z,triangles].join(','))
      }
      geo.dispose()
    }
  }
  assert.equal(signatures.size,44)
})

test('rebuilding a landmark reproduces the lights without sharing mutable buffers',()=>{
  const a=landmarkGeometry(7),b=landmarkGeometry(7)
  assert.notEqual(a.attributes.position.array.buffer,b.attributes.position.array.buffer)
  assert.deepEqual(a.attributes.color.array,b.attributes.color.array)
  assert.deepEqual(a.index.array,b.index.array)
  a.dispose()
  b.dispose()
  for(const index of [-1,44,2.5])assert.throws(()=>landmarkGeometry(index),RangeError)
})

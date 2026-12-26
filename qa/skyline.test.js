import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {alignment} from '../src/road.js'
import {cityApproach} from '../src/landscape.js'
import {createRouteProps} from '../src/route-props.js'
import {chaseCamera} from '../src/chase.js'
import {stagesForMenu,routeLength,LANDMARK_LEAD} from '../src/route.js'

// Undo the exact tangent-space translation used to render the road.
// A stationary model must have the same transform for all camera positions.
function world(frame){
  const d=frame.distance
  return new T.Matrix4().set(
    1,0,-frame.heading,d*frame.heading-frame.x(-d),
    0,1,-frame.elevation,d*frame.elevation-frame.y(-d),
    0,0,1,-d,
    0,0,0,1
  )
}
function assertSame(a,b,tolerance){
  const error=Math.max(...a.elements.map((n,i)=>Math.abs(n-b.elements[i])))
  assert.ok(error<tolerance,'world-space drift of '+error)
}

test('every skyline stays fixed across curves and destinations, then leaves behind the camera',()=>{
  const scene=new T.Scene()
  scene.userData.region={dusk:.1}
  const draw=cityApproach(scene)
  const district=scene.children[0]
  for(const leg of stagesForMenu){
    const end=leg.start+leg.length
    let anchor
    for(const delta of [-700,-550,-413,-266,-10,0,12,100,180,236,243]){
      const frame=alignment(end+delta)
      draw(frame)
      scene.updateMatrixWorld()
      assert.equal(district.visible,true)
      const model=world(frame).multiply(district.matrixWorld)
      if(!anchor)anchor=model
      assertSame(anchor,model,1e-7)
    }
    const bounds=new T.Box3()
    for(const batch of district.children){
      if(!batch.count)continue
      batch.computeBoundingBox()
      bounds.union(batch.boundingBox.clone().applyMatrix4(batch.matrixWorld))
    }
    assert.ok(bounds.min.z>12,leg.city+' is still visible when unloaded')
    draw(alignment(end+244))
    assert.equal(district.visible,false)
  }
  draw(alignment(routeLength+261))
  assert.equal(district.visible,false)
})

test('roadside buildings hold their footprint and orientation on both profiles',()=>{
  const leg=stagesForMenu.find(leg=>leg.city==='Berlin')
  for(const compact of [false,true]){
    const scene=new T.Scene()
    const draw=createRouteProps(scene,{compact})
    let reference
    for(let i=0;i<80;i++){
      const frame=alignment(leg.start+i)
      draw(frame,{tick:0})
      scene.updateMatrixWorld()
      const walls=scene.children[0]
      const stationary=[]
      for(let j=0;j<walls.count;j++){
        if(walls.geometry.attributes.finish.getX(j)!==1)continue
        const local=new T.Matrix4()
        walls.getMatrixAt(j,local)
        const m=world(frame).multiply(walls.matrixWorld).multiply(local)
        if(m.elements[14]<-leg.start-150&&m.elements[14]>-leg.start-580)stationary.push(m)
      }
      if(!reference)reference=stationary
      assert.ok(stationary.length>0)
      assert.equal(stationary.length,reference.length)
      for(const [j,transform] of stationary.entries())assertSame(reference[j],transform,.0001)
    }
  }
})

test('all 44 landmarks are visible on approach, fixed clear of the lanes and passed before removal',()=>{
  for(const compact of [false,true]){
    const scene=new T.Scene()
    scene.userData.region={dusk:.1}
    const profile={compact,motion:{matches:false}}
    const draw=cityApproach(scene,profile)
    const site=scene.getObjectByName('City landmark')
    const camera=new T.PerspectiveCamera(54,compact?390/844:16/9,.1,1060)
    for(const leg of stagesForMenu){
      const station=leg.start+leg.length-LANDMARK_LEAD
      let anchor,seen=0
      for(const z of [650,550,450,375,330,285,240,110,0,-100]){
        const distance=station-z
        const frame=alignment(distance)
        draw(frame)
        scene.updateMatrixWorld()
        assert.ok(site.visible,leg.city+' missing at '+z)
        const building=site.getObjectByName(leg.city)
        assert.ok(building,leg.city)
        const model=world(frame).multiply(building.matrixWorld)
        if(!anchor)anchor=model
        assertSame(anchor,model,1e-6)
        if(z>=240){
          chaseCamera(camera,{speed:350,x:0,distance},frame,profile)
          camera.updateMatrixWorld()
          const center=building.geometry.boundingBox.getCenter(new T.Vector3())
            .applyMatrix4(building.matrixWorld).project(camera)
          if(Math.abs(center.x)<.96&&Math.abs(center.y)<.96&&center.z<1)seen++
        }
        if(z===0){
          const box=new T.Box3().setFromObject(site)
          assert.ok(box.min.x>15||box.max.x< -20,leg.city+' overlaps the road')
        }
      }
      assert.ok(seen>=3,leg.city+' outside chase view on approach ('+seen+')')
      draw(alignment(station+125))
      assert.equal(site.visible,false)
    }
  }
})

test('switching cities replaces pending background work, including a jump into the approach',t=>{
  const jobs=new Map()
  const scene=new T.Scene()
  scene.userData.region={dusk:0}
  const draw=cityApproach(scene)
  let id=0
  globalThis.requestIdleCallback=fn=>{jobs.set(++id,fn);return id}
  globalThis.cancelIdleCallback=key=>jobs.delete(key)
  t.after(()=>{
    delete globalThis.requestIdleCallback
    delete globalThis.cancelIdleCallback
  })
  const [a,b]=stagesForMenu
  draw(alignment(a.start+350))
  draw(alignment(a.start+351))
  assert.equal(jobs.size,1)
  draw(alignment(b.start+350))
  assert.equal(jobs.size,1)
  assert.ok(!jobs.has(1))
  jobs.get(2)()
  jobs.delete(2)
  const site=scene.getObjectByName('City landmark')
  assert.ok(site.getObjectByName(b.city))
  draw(alignment(a.start+350))
  draw(alignment(a.start+a.length-300))
  assert.equal(jobs.size,0)
  assert.ok(site.visible&&site.getObjectByName(a.city))
})

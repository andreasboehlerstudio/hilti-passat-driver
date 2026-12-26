import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {alignment} from '../src/road.js'
import {cityApproach} from '../src/landscape.js'
import {createRouteProps} from '../src/route-props.js'
import {stagesForMenu,routeLength} from '../src/route.js'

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

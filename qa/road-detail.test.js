import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FogExp2,Scene,Texture} from 'three'
import {alignment,buildRoad} from '../src/road.js'
import {region} from '../src/regions.js'
import {createRouteProps} from '../src/route-props.js'
import {routeLength} from '../src/route.js'

test('the four W-beams share a draw without polygons spanning separate barriers',()=>{
  const scene=new Scene()
  scene.fog=new FogExp2()
  scene.userData={weather:{wet:0,cloud:0,snow:0},region:region('Basel')}
  const render=buildRoad(scene,new Texture(),new Texture())
  const frame=alignment(391)
  render({...frame,sunX:.1},{tick:0,x:0,flash:0})
  const rails=scene.children.filter(m=>!m.isInstancedMesh&&m.material.vertexColors)
  assert.equal(rails.length,1)
  assert.ok(scene.children.length<=7)
  const {index,attributes:{position:p}}=rails[0].geometry
  const edges=[-18.91,-3.81,-2.69,12.41]
  const seen=new Set()
  const lane=Array.from({length:p.count},(_,i)=>{
    const x=p.getX(i)-frame.x(-p.getZ(i))
    const edge=edges.find(e=>Math.abs(e-x)<.11)
    assert.ok(edge,'A rail vertex left the roadside')
    seen.add(edge)
    return edge
  })
  assert.equal(seen.size,4)
  for(let i=0;i<index.count;i+=3){
    const first=lane[index.getX(i)]
    assert.equal(first,lane[index.getX(i+1)])
    assert.equal(first,lane[index.getX(i+2)])
  }
})

test('fixed roadside batches cover every section including streetlights on both profiles',()=>{
  const scene=new Scene()
  const profile={compact:true}
  const place=createRouteProps(scene,profile)
  // 56 m is a quarter of the station spacing, so this covers every
  // five-station combination the renderer can display on a full tour.
  for(const compact of [true,false]){
    profile.compact=compact
    for(let d=0;d<routeLength;d+=56){
      place(alignment(d),{tick:120})
      for(const batch of scene.children)assert.ok(batch.count<=batch.instanceMatrix.count,'capacity at '+d)
    }
  }
})

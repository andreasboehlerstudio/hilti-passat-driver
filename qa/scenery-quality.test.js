import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Texture} from 'three'
import {alignment} from '../src/road.js'
import {stagesForMenu} from '../src/route.js'
import {forest} from '../src/trees.js'
import {createRouteProps} from '../src/route-props.js'

const alps=stagesForMenu.find(leg=>leg.city==='Bern').start
const frame=alignment(alps+391)
const run={tick:64}
const settings=compact=>({mode:compact?'eco':'ultra',compact})

function landscape(profile){
  const scene=new Scene()
  const plant=forest(scene,new Texture(),new Texture(),profile)
  const trees=scene.children.filter(mesh=>mesh.isInstancedMesh)
  const props=new Scene()
  const place=createRouteProps(props,profile)
  return {
    trees,props:props.children,
    draw(at){plant(at);place(at,run)}
  }
}

function compare(actual,expected){
  assert.equal(actual.count,expected.count)
  assert.equal(actual.geometry.attributes.position.count,expected.geometry.attributes.position.count)
  for(const key of ['instanceMatrix','instanceColor']){
    if(!actual.count)continue
    const n=actual.count*actual[key].itemSize
    assert.deepEqual(actual[key].array.subarray(0,n),expected[key].array.subarray(0,n))
  }
  const finish=actual.geometry.attributes.finish
  if(finish)assert.deepEqual(finish.array.subarray(0,actual.count),
    expected.geometry.attributes.finish.array.subarray(0,actual.count))
}

test('switching quality in place rebuilds trees, rocks and cached stations once',()=>{
  const profile=settings(false)
  const active=landscape(profile)
  const rocks=active.props.at(-1)
  const changing=[...active.trees,rocks]
  const previous=alignment(alps+167)
  active.draw(previous)
  active.draw(frame)
  assert.ok(rocks.count>0)
  for(const compact of [true,false]){
    const geometries=changing.map(mesh=>mesh.geometry)
    let disposed=0
    for(const geometry of geometries)geometry.addEventListener('dispose',()=>disposed++)
    Object.assign(profile,settings(compact))
    active.draw(frame)
    assert.equal(disposed,changing.length)
    const fresh=landscape(settings(compact))
    fresh.draw(frame)
    active.trees.forEach((mesh,i)=>compare(mesh,fresh.trees[i]))
    active.props.forEach((mesh,i)=>compare(mesh,fresh.props[i]))
    assert.ok(rocks.geometry.attributes.finish.version>0)
    const current=changing.map(mesh=>mesh.geometry)
    // Re-enter a cached neighbouring station, then return to the same spot.
    for(const at of [previous,frame]){
      fresh.draw(at)
      active.draw(at)
      active.props.forEach((mesh,i)=>compare(mesh,fresh.props[i]))
      changing.forEach((mesh,i)=>assert.equal(mesh.geometry,current[i]))
    }
  }
})

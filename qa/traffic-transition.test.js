import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createTrafficVehicle,distantTraffic,repaintVehicle,selectTrafficDetail,signalVehicle} from '../src/traffic.js'
import {trafficBands} from '../src/traffic-batch.js'

function uniforms(mesh){
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  mesh.material.onBeforeCompile(shader)
  return shader.uniforms
}
const cut=mesh=>uniforms(mesh).trafficCut?.value
const vehicle=style=>createTrafficVehicle(style,0x405789,0,true)
function setup(){
  const scene=new Scene()
  const fleet=distantTraffic(scene)
  return {fleet,proxy:scene.children[0]}
}

for(const style of ['car','truck'])for(const [compact,oncoming] of [[false,false],[true,false],[true,true]]){
  test(style+' '+(compact?'mobile':'full')+(oncoming?' oncoming':'')+' keeps complementary coverage across both transitions',()=>{
    const {fleet,proxy}=setup()
    const slopes=uniforms(proxy).fleetSlopes.value
    const car=vehicle(style)
    selectTrafficDetail(car,compact)
    const {detail,lights,blinker}=car.userData
    const [near,mid,far,end]=trafficBands(compact,style==='truck',oncoming)
    const [body,reduced]=detail.levels.map(l=>l.object)
    const paints=body.children.map(mesh=>mesh.material)
    assert.ok(near>0 && mid-near>=12 && far>mid && end-far>=20)
    car.rotation.x=.037
    signalVehicle(car,true,-1)
    function place(z){
      fleet.reset()
      car.position.z=-z
      fleet.place(car,z,compact,oncoming)
      fleet.flush()
      assert.equal(detail.autoUpdate,false)
      assert.ok(blinker.visible)
      assert.equal(detail.visible,z<end)
      assert.equal(body.visible,z<mid)
      assert.equal(detail.visible&&reduced.visible,z>near&&z<end)
      assert.equal(lights.visible,z<end)
      assert.equal(proxy.visible,z>far)
    }
    for(const z of [end,far,mid,near,0,near,mid,far,end]){
      place(z)
      body.children.forEach((mesh,i)=>assert.equal(mesh.material,paints[i]))
      assert.equal(cut(reduced),undefined)
      assert.equal(cut(lights),undefined)
    }
    let previous=0
    for(let i=1;i<20;i++){
      place(near+(mid-near)*i/20)
      const t=-cut(reduced)
      assert.ok(t>previous&&t<1)
      for(const mesh of body.children)assert.equal(cut(mesh),t)
      assert.equal(cut(lights),undefined)
      previous=t
    }
    previous=0
    for(let i=1;i<20;i++){
      place(far+(end-far)*i/20)
      const t=cut(reduced)
      assert.ok(t>previous&&t<1)
      assert.equal(cut(lights),t)
      assert.ok(Math.abs(slopes[1]-t)<1e-6)
      assert.ok(Math.abs(slopes[0]-Math.sin(car.rotation.x))<1e-6)
      previous=t
    }
    place(1)
    assert.equal(car.userData.horizonWeight,1)
  })
}

test('sharing paint never shares fade progress, even after recycling a car',()=>{
  const {fleet}=setup()
  const a=vehicle('car'),b=vehicle('car')
  const paint=o=>o.userData.detail.levels[0].object.children[0]
  const original=paint(a).material
  assert.equal(paint(b).material,original)
  const [near,mid]=trafficBands(true,false)
  const z=near+(mid-near)*.25
  const materials=new Set()
  for(let i=0;i<20;i++){
    fleet.reset()
    assert.equal(paint(a).material,original)
    assert.equal(paint(b).material,original)
    fleet.place(a,z,true)
    fleet.place(b,(near+mid)/2,true)
    fleet.flush()
    assert.ok(cut(paint(a))<cut(paint(b)))
    for(const car of [a,b])materials.add(paint(car).material)
  }
  assert.equal(materials.size,2)
  fleet.reset()
  repaintVehicle(a,0xff8844)
  fleet.place(a,z,true)
  fleet.flush()
  assert.equal(paint(a).material.color.getHex(),0xff8844)
  fleet.reset()
  assert.equal(paint(a).material.color.getHex(),0xff8844)
  assert.equal(paint(b).material,original)
})

test('opposing and forward traffic enter from their own horizons with attached shadows',()=>{
  const {fleet,proxy}=setup()
  const car=vehicle('wagon')
  const values=uniforms(proxy).fleetSlopes.value
  for(const distance of [330,412]){
    for(const [delta,weight] of [[0,0],[21,.5],[42,1],[90,1]]){
      fleet.reset()
      fleet.place(car,distance-delta,true,distance===330)
      fleet.flush()
      assert.equal(car.userData.horizonWeight,weight)
      assert.equal(values[1],weight)
    }
  }
})

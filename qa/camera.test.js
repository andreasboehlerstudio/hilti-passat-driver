import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {chaseCamera,steeringAngle} from '../src/chase.js'
import {createRun,step,LEFT,RIGHT} from '../src/sim.js'
import {alignment} from '../src/road.js'

test('lane changes, fast corrections and frame skips never tilt, lag or kick the camera',()=>{
  const profile={motion:{matches:false}}
  for(const ratio of [16/9,390/844]){
    const car=new PerspectiveCamera(43,ratio),straight=new PerspectiveCamera(43,ratio)
    const run=createRun(33)
    for(let i=0;i<97;i++){
      run.cars.length=0
      step(run,({0:RIGHT,27:RIGHT,32:LEFT,52:LEFT})[i]||0)
      const frame=alignment(run.distance)
      chaseCamera(car,run,frame,profile)
      chaseCamera(straight,{...run,x:0},frame,profile)
      assert.equal(car.position.x,run.x)
      assert.equal(car.position.y,straight.position.y)
      assert.equal(car.position.z,straight.position.z)
      assert.equal(car.rotation.z,0)
      assert.ok(car.quaternion.equals(straight.quaternion))
      assert.ok(Math.abs(steeringAngle(run))<=.038)
    }
    assert.equal(run.x,0)
    assert.equal(Math.abs(steeringAngle(run)),0)
  }
})
test('speed vibration stays vertical, bounded, and respects reduced motion',()=>{
  const camera=new PerspectiveCamera(43,16/9)
  const frame=alignment(0)
  const run=createRun(33)
  let previous=0
  for(const speed of [105,204,290,380,465,500,550]){
    run.speed=speed
    chaseCamera(camera,run,frame,{motion:{matches:true}})
    const base=camera.position.y
    let peak=0
    for(run.distance=0;run.distance<150;run.distance+=.5){
      chaseCamera(camera,run,frame,{motion:{matches:false}})
      peak=Math.max(peak,Math.abs(camera.position.y-base))
      chaseCamera(camera,run,frame,{motion:{matches:true}})
      assert.equal(camera.position.y,base)
    }
    assert.ok(peak<=.003)
    if(speed<=204)assert.equal(peak,0)
    else assert.ok(peak>previous)
    previous=peak
  }
})

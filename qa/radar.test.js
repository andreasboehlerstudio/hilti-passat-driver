import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRun,step,FLASH,LANE_WIDTH,RADAR_WINDOW} from '../src/sim.js'

function approach(metres=1,speed=300,lane=0){
  const run=createRun(123)
  run.speed=speed
  run.lane=lane
  run.x=run.steerFrom=lane*LANE_WIDTH
  run.distance=run.radar.next-metres
  return run
}

test('new runs start clear of cameras with a repeatable, variable first surprise',()=>{
  const locations=new Set()
  for(const seed of [0,1,123,520,521,7111,0xffffffff]){
    const s=createRun(seed)
    const station=s.radar.next
    assert.ok(station>=1460 && station<=1980)
    assert.equal(station,createRun(seed).radar.next)
    locations.add(station)
    const early=createRun(seed,'early')
    assert.equal(early.radar.next,210)
    assert.equal(s.rng,early.rng)
    assert.deepEqual(s.cars,early.cars)
    while(!s.crashed)step(s,0)
    assert.equal(s.radar.photos,0)
    assert.equal(s.radar.last,null)
    assert.equal(s.score,3962n)
  }
  assert.ok(locations.size>=4)
})

test('a photo pays once, independently of the overtaking combo and traffic RNG',()=>{
  for(const combo of [1,8])for(const mask of [0,FLASH]){
    const s=approach()
    s.combo=combo
    const old=structuredClone(s)
    delete old.radar
    for(let i=0;i<15;i++){
      step(s,i%2?0:mask)
      step(old,i%2?0:mask)
    }
    const bonus=mask?6000:3000
    assert.equal(s.radar.points,bonus)
    assert.equal(s.radar.photos,1)
    assert.equal(s.radar.replies,mask?1:0)
    assert.equal(s.radar.armed,false)
    const {radar,score,...rest}=s
    assert.deepEqual({...rest,score:score-BigInt(bonus)},old)
  }
})

test('only a new flash during the last 60 m can double a photo',()=>{
  for(const [distance,secondTap,multiplier] of [[RADAR_WINDOW,false,20],[RADAR_WINDOW+.1,false,10],[RADAR_WINDOW+3,true,20]]){
    const s=approach(distance)
    for(let i=0;i<60&&!s.radar.photos;i++)step(s,secondTap&&i===5?0:FLASH)
    assert.equal(s.radar.points,Math.round(s.speed)*multiplier)
  }
})

test('the actual lane and unrounded speed at the measuring line determine eligibility',()=>{
  for(const [lane,speed,points] of [[0,179.6,0],[0,180,3600],[1,300,0],[2,300,0]]){
    const s=approach(.5,speed,lane)
    step(s,FLASH)
    assert.equal(s.radar.photos,1)
    assert.equal(s.radar.points,points)
    assert.equal(s.radar.replies,points?1:0)
    if(!points)assert.equal(s.score,0n)
  }
})

test('a flash at full speed pays 11,000 points once',()=>{
  const s=approach(1,550)
  step(s,FLASH)
  assert.equal(s.radar.points,11000)
  assert.equal(s.radar.last.speed,550)
  assert.equal(s.radar.replies,1)
})

test('the next station resets the flash and retains the most valuable photo',()=>{
  const s=approach()
  step(s,FLASH)
  s.distance=s.radar.next-1
  step(s,0)
  assert.equal(s.radar.photos,2)
  assert.equal(s.radar.replies,1)
  assert.equal(s.radar.best.points,6000)
  assert.equal(s.radar.last.points,3000)
  assert.equal(s.radar.points,9000)
})

test('a crash on the line ends scoring before the camera fires',()=>{
  const s=approach()
  s.cars.find(c=>c.lane===0).z=1
  step(s,FLASH)
  assert.equal(s.crashed,true)
  assert.equal(s.score,0n)
  assert.equal(s.radar.photos,0)
  assert.equal(s.radar.best,null)
})

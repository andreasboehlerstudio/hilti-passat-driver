import {test} from 'node:test'
import assert from 'node:assert/strict'
import {adaptiveResolution} from '../src/resolution.js'

function play(resolution,count,...intervals){
  let resizes=0
  for(let i=0;i<count;i++){
    if(resolution.sample(intervals[i%intervals.length]))resizes++
  }
  return resizes
}

test('a steady 30 Hz phone stays sharp in all graphics modes',()=>{
  for(const mode of ['eco','auto','ultra']){
    const resolution=adaptiveResolution({mode,handheld:true})
    assert.equal(play(resolution,900,.032,.034,.034),0)
    assert.equal(resolution.scale,1)
  }
})

test('mobile Ultra ignores a brief dip, then scales gradually under sustained load',()=>{
  const resolution=adaptiveResolution({mode:'ultra',handheld:true})
  assert.equal(play(resolution,28,1/24),0)
  assert.equal(play(resolution,72,1/60),0)
  assert.equal(play(resolution,56,1/24),1)
  assert.equal(resolution.scale,.9)
  play(resolution,300,1/18)
  assert.equal(resolution.scale,.75)
  play(resolution,1000,1/45)
  assert.equal(resolution.scale,1)
})

test('Auto responds to uneven frames and recovers even on a 30 Hz phone',()=>{
  const resolution=adaptiveResolution({mode:'auto',handheld:true})
  play(resolution,360,1/60,1/20)
  assert.equal(resolution.scale,.58)
  play(resolution,1200,1/30)
  assert.equal(resolution.scale,1)
})

test('a new run starts a fresh timing window and ignores invalid intervals',()=>{
  const resolution=adaptiveResolution({mode:'auto',handheld:true})
  play(resolution,28,1/24)
  resolution.restart()
  assert.equal(play(resolution,100,0,-1,.3,NaN),0)
  assert.equal(play(resolution,28,1/24),0)
  assert.equal(play(resolution,28,1/24),1)
  resolution.restart()
  assert.equal(resolution.scale,.83)
})

test('desktop Ultra stays fixed and desktop Auto keeps its original thresholds',()=>{
  const ultra=adaptiveResolution({mode:'ultra',handheld:false})
  assert.equal(play(ultra,600,1/20),0)
  const auto=adaptiveResolution({mode:'auto',handheld:false})
  assert.equal(play(auto,35,1/30),1)
  assert.equal(auto.scale,.83)
  play(auto,660,1/60)
  assert.equal(auto.scale,1)
})

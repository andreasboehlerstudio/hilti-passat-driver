import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene} from 'three'
import {alignment} from '../src/road.js'
import {createRouteProps} from '../src/route-props.js'
import {stagesForMenu,routeLength} from '../src/route.js'
import {overpassAhead,region,sceneryAt,sampleRegion} from '../src/regions.js'

test('each menu destination has a separate lightweight in-game WebP capture',()=>{
  const images=new Set()
  for(const leg of stagesForMenu){
    const number=String(leg.index+1).padStart(2,'0')
    const bytes=readFileSync(new URL('../public/previews/'+number+'.webp',import.meta.url))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.ok(bytes.length>2000&&bytes.length<40000,leg.city)
    images.add(bytes.toString('base64'))
  }
  assert.equal(images.size,stagesForMenu.length)
})

test('fixed scenery, lighting and weather stay aligned through stage changes and laps',()=>{
  const types=new Set(),titles=new Set(),times=new Set()
  const scratch=sampleRegion(0)
  for(const leg of stagesForMenu){
    const style=region(leg.city)
    assert.equal(sceneryAt(leg.start),style)
    assert.equal(sceneryAt(leg.start+routeLength+leg.length-.01),style)
    assert.equal(sampleRegion(leg.start,scratch),scratch)
    assert.equal(scratch.bearing,style.bearing)
    assert.ok(scratch.light.equals(style.light))
    const end=leg.start+leg.length
    const a=sampleRegion(end-.001),b=sampleRegion(end)
    for(const k in a){
      if(typeof a[k]==='number')assert.ok(Math.abs(a[k]-b[k])<1e-6,leg.city+' '+k)
      else for(const color of ['r','g','b'])assert.ok(Math.abs(a[k][color]-b[k][color])<1e-6)
    }
    types.add(style.type)
    titles.add(style.title)
    times.add(style.time)
  }
  assert.equal(titles.size,stagesForMenu.length)
  assert.ok(types.size>=9&&times.size>=7)
})

test('overpasses and their shadows stay away from water crossings',()=>{
  for(let m=0;m<routeLength;m+=17){
    const z=overpassAhead(m)
    if(z>-1000)assert.equal(sceneryAt(m+z).waterRight,0)
  }
})

test('regional props stay within their instance buffers on desktop and compact profiles',()=>{
  for(const compact of [false,true]){
    const scene=new Scene()
    const draw=createRouteProps(scene,{compact})
    const batches=scene.children.filter(m=>m.isInstancedMesh)
    assert.ok(batches.length>0&&batches.length<=5)
    for(let distance=0;distance<routeLength+800;distance+=113){
      draw(alignment(distance),{tick:distance})
      for(const batch of batches){
        assert.ok(batch.count<=batch.instanceMatrix.count,'capacity at '+distance)
        assert.equal(batch.visible,batch.count>0)
      }
    }
  }
})

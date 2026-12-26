import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {routeAt,boardAt,routeLength,stagesForMenu} from '../src/route.js'
import {weatherAt} from '../src/weather.js'
import {forest} from '../src/trees.js'
import {alignment} from '../src/road.js'

test('all menu stages start on the correct road and lead to the next destination',()=>{
  assert.equal(stagesForMenu.length,44)
  let start=0,from='Breisgau'
  for(const [index,stage] of stagesForMenu.entries()){
    const {city,road,country,km,remaining:length,next}=routeAt(start)
    assert.deepEqual(stage,{index,from,city,start,road,country,km,length})
    start+=length
    from=city
    assert.equal(next,stagesForMenu[(index+1)%stagesForMenu.length].city)
    assert.equal(routeAt(start).city,next)
  }
  assert.equal(start,routeLength)
})

test('tour distances decrease and the final motorway reconnects to the first leg',()=>{
  let previous,seen=new Set()
  for(let m=0;m<routeLength;m+=13){
    const leg=routeAt(m)
    const board=boardAt(m)
    assert.equal(board.length,3)
    assert.ok(board.some(([city,km])=>city===leg.city&&km===leg.km))
    assert.ok(leg.km>=1&&leg.remaining>0&&leg.progress>=0&&leg.progress<1)
    if(previous?.city===leg.city)assert.ok(leg.km<=previous.km)
    else if(previous)assert.equal(previous.next,leg.city)
    previous=leg
    seen.add(leg.city)
  }
  for(const city of ['Bern','Paris','Wien','Berlin','Rom','Brüssel','München','Madrid'])assert.ok(seen.has(city))
  assert.equal(previous.next,routeAt(0).city)
  assert.deepEqual(routeAt(routeLength),{...routeAt(0),lap:2})
})

test('snow, rain and lingering wet roads enter and exit smoothly at driving speeds',()=>{
  let previous=weatherAt(0)
  assert.equal(previous.cloud,0)
  for(let m=2;m<29000;m+=2){
    const now=weatherAt(m)
    for(const k of ['rain','snow','wet','cloud']){
      assert.ok(now[k]>=0&&now[k]<=1)
      assert.ok(Math.abs(now[k]-previous[k])<.015)
    }
    assert.equal(now.rain*now.snow,0)
    previous=now
  }
  assert.equal(weatherAt(1200).rain,1)
  assert.ok(weatherAt(2080).wet>0&&weatherAt(2080).rain===0)
  assert.equal(weatherAt(3800).snow,1)
  assert.equal(weatherAt(1200,'clear').wet,0)
  assert.equal(weatherAt(0,'snow').snow,1)
  assert.equal(weatherAt(0,'rain').rain,1)
})

test('roadside trees retain their world-space base and height on approach in all profiles',()=>{
  const scene=new T.Scene()
  const profile={mode:'ultra',compact:false}
  const update=forest(scene,new T.Texture(),new T.Texture(),profile)
  const trees=scene.children.filter(m=>m.isInstancedMesh)
  const matrix=new T.Matrix4(),seen=new Map()
  assert.equal(trees.length,4)
  for(let m=0;m<=620;m+=5){
    const f=alignment(m)
    profile.mode=m<200?'ultra':m<450?'eco':'auto'
    profile.compact=profile.mode==='eco'
    scene.userData.weather=weatherAt(m,'snow')
    update(f)
    for(const [kind,batch] of trees.entries()){
      assert.ok(batch.count<=batch.instanceMatrix.count)
      for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,matrix)
        const e=matrix.elements,z=-e[14]
        const id=[kind,Math.round((z+m)*1000),Math.round((e[12]-f.x(z))*1000)].join('/')
        const y=e[13]-f.y(z)
        if(seen.has(id)){
          const [base,height]=seen.get(id)
          assert.ok(Math.abs(y-base)<.002)
          assert.equal(e[5],height)
        }else seen.set(id,[y,e[5]])
      }
    }
  }
  assert.ok(seen.size>200)
})

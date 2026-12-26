import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {stagesForMenu} from '../src/route.js'
import {citySubjects} from '../src/cities.js'

test('Each stage offers distinct 3D city artwork and a game preview',async()=>{
  const read=file=>readFile(new URL('../public/'+file,import.meta.url))
  const seen=new Set()
  assert.equal(stagesForMenu.length,44)
  assert.equal(citySubjects.length,stagesForMenu.length)
  for(const {city,index} of stagesForMenu){
    const id=String(index+1).padStart(2,'0')
    assert.ok(citySubjects[index].length,city)
    for(const dir of ['cities','previews']){
      const webp=await read(dir+'/'+id+'.webp')
      assert.equal(webp.toString('ascii',8,12),'WEBP')
      assert.ok(webp.length>3500,city)
      const data=webp.toString('base64')
      assert.ok(!seen.has(data),city)
      seen.add(data)
    }
  }
})

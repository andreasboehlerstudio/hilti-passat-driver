import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {stagesForMenu} from '../src/route.js'
import {citySubjects} from '../src/cities.js'

test('Each stage offers a distinct city photo, a credit and a playable route preview',async()=>{
  const read=file=>readFile(new URL('../public/'+file,import.meta.url))
  const credits=(await read('cities/credits.html')).toString()
  const photos=new Set()
  assert.equal(stagesForMenu.length,44)
  assert.equal(citySubjects.length,stagesForMenu.length)
  for(const {city,index} of stagesForMenu){
    const id=String(index+1).padStart(2,'0')
    const jpg=await read('cities/'+id+'.jpg')
    const webp=await read('previews/'+id+'.webp')
    assert.equal(jpg.readUInt16BE(),0xffd8)
    assert.equal(webp.toString('ascii',8,12),'WEBP')
    const entry=credits.split('<article id="city-'+(index+1)+'">')[1].split('</article>')[0]
    assert.ok(entry.includes(city)&&entry.includes(citySubjects[index]))
    assert.ok(entry.includes('src="'+id+'.jpg"'))
    assert.match(entry,/https:\/\/(creativecommons.org|artlibre.org)\//)
    const source=entry.match(/https:\/\/commons.wikimedia.org\/wiki\/File:[^"]+/)[0]
    assert.ok(!photos.has(source),city)
    photos.add(source)
  }
})

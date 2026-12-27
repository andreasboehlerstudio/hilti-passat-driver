import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scoreCard,savedCard} from '../src/share.js'
import {rankAt} from '../src/ranks.js'
import {HZ} from '../src/sim.js'

test('share data preserves the exact score and result without personal fields or input replay',()=>{
  const run={score:90071992547409931234n,tick:300*HZ-1,bestSpeed:415.9,overtakeCount:97,
    name:'Example',email:'private@example.invalid',inputs:[1,3],seed:722}
  const card=scoreCard(run)
  assert.deepEqual(card,{score:'90071992547409931234',tick:300*HZ-1,speed:416,passed:97})
  const restored=savedCard(JSON.stringify(card),run.score)
  assert.deepEqual(restored,card)
  assert.equal(rankAt(restored.tick).rank.level,6)
  assert.equal(rankAt(restored.tick).time,'4:59')
})

test('old, damaged or stale records do not borrow the current drive’s badge or time',()=>{
  const card={score:'25000',tick:10*HZ,speed:250,passed:4}
  for(const json of [null,'','{',JSON.stringify({score:card.score})]){
    assert.equal(savedCard(json,25000n),undefined)
  }
  assert.equal(savedCard(JSON.stringify(card),25001n),undefined)
  for(const data of [{tick:0},{tick:2.5},{speed:-3},{passed:null},{score:25000}]){
    assert.equal(savedCard(JSON.stringify({...card,...data}),25000n),undefined)
  }
})

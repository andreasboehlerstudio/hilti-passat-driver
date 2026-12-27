import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, step, GAS, BRAKE, FLASH } from '../src/sim.js'
import { getBoard, submitScore, buildReplay, pendingRun, subscribe } from '../src/leaderboard.js'

function run(seed, activeTicks, frequentChanges=false) {
  const state=createRun(seed)
  let prior=0
  const inputs=[]
  while(!state.crashed) {
    let mask=0
    if(state.tick<activeTicks){
      if(state.blocked)mask=BRAKE
      else if(!frequentChanges||state.tick%2)mask=GAS
      if(state.flashReady)mask|=FLASH
    }
    if(mask!==prior)inputs.push([state.tick,mask])
    prior=mask
    step(state,mask)
    assert.ok(state.tick<activeTicks+5000)
  }
  return buildReplay(seed,inputs,state)
}

test('replays use the same compact data as the server, including long drives',()=>{
  assert.equal(run(123,0),'HPD7.123.300.3962.')
  const long=run(719,6800,true)
  assert.ok(long.length>6000)
  assert.match(long,/^HPD7\.719\.\d+\.\d+\.[\w-]+$/)
})

test('HPD7 keeps the HPD2 six-bit encoding, including long tick deltas',()=>{
  const state={tick:300,score:42n}
  const replay=buildReplay(1,[[0,32],[1,63],[2,0],[128,32]],state)
  assert.equal(replay,'HPD7.1.300.42.IH9AoD8')
  for(const mask of [-1,64,1.5])assert.throws(()=>buildReplay(1,[[0,mask]],state),RangeError)
})

test('anonymous submission follows repeated server cursors, invalidates the board and excludes contact data', async t=>{
  const replay=run(123,1000)
  const name='Gas 42'
  let requests=0,reads=0
  const board=[{name,score:'9007199254740993'}]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.credentials,'omit')
    if(options.method==='GET'){
      reads++
      return Response.json(requests?board:[])
    }
    assert.deepEqual(JSON.parse(options.body),requests?{name,replay,cursor:'progress'}:{name,replay})
    return Response.json(++requests<3?{cursor:'progress'}:{rank:1,improved:true})
  })
  assert.deepEqual(await getBoard(),[])
  assert.deepEqual(await getBoard(),[])
  assert.equal(reads,1)
  assert.deepEqual(await submitScore(name,replay),{rank:1,improved:true})
  assert.equal(requests,3)
  assert.deepEqual(await getBoard(),board)
  await getBoard({force:true})
  assert.equal(reads,3)
})

test('only a bounded replay, never a shared card or score, can be offered for later submission',()=>{
  const replay=run(123,0)
  assert.deepEqual(pendingRun(replay),{replay,score:3962n})
  const early='HPD5.123.300.6142.'
  assert.deepEqual(pendingRun(early),{replay:early,score:6142n})
  for(const version of ['HPD1','HPD2','HPD3','HPD4','HPD6']){
    const previous=version+'.123.300.3962.'
    assert.deepEqual(pendingRun(previous),{replay:previous,score:3962n})
  }
  for(const candidate of [null,'','300','HPD8.123.300.3962.','HPD4.42.0.234.','HPD5.1.12.2./',replay+'x'.repeat(65536),
    {score:'3962',tick:300}, JSON.stringify({score:'3962'})]){
    assert.equal(pendingRun(candidate),null)
  }
  assert.equal(pendingRun('HPD4.123.300.90071992547409931234.').score,90071992547409931234n)
})

test('an older board request cannot overwrite the freshly published score',async t=>{
  let release,reads=0
  const outdated=new Promise(resolve=>{release=resolve})
  const current=[{name:'Timo 77',score:'3962',ticks:300}]
  t.mock.method(globalThis,'fetch',async(url,settings)=>{
    if(settings.method==='POST')return Response.json({rank:1,improved:true})
    if(++reads===1){await outdated;return Response.json([])}
    return Response.json(current)
  })
  const before=getBoard({force:true})
  await submitScore('Timo 77',run(123,0))
  const after=getBoard({force:true})
  assert.equal(reads,2)
  assert.deepEqual(await after,current)
  release()
  assert.deepEqual(await before,[])
  assert.deepEqual(await getBoard(),current)
  assert.equal(reads,2)
})

test('server refusal is never presented as a successful entry',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'Ungültige Fahrt'},{status:400}))
  await assert.rejects(submitScore('Test',run(123,0)),/Ungültige Fahrt/)
})

test('newsletter signup requires separate consent and never sends the score',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async(url,settings)=>{
    calls++
    assert.ok(url.endsWith('/subscribe'))
    assert.deepEqual(JSON.parse(settings.body),{email:'test@example.invalid',consent:true})
    return Response.json({accepted:true,deliveryEnabled:false})
  })
  await assert.rejects(subscribe('test@example.invalid',false))
  assert.equal((await subscribe('test@example.invalid',true)).accepted,true)
  assert.equal(calls,1)
})

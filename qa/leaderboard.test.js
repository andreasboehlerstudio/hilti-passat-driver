import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, step, GAS, BRAKE, FLASH } from '../src/sim.js'
import { getBoard, scoreLink } from '../src/leaderboard.js'
import { verifyReplay, rank, publish } from '../scripts/check-score.mjs'

function run(seed, activeTicks, frequentChanges = false) {
  const state = createRun(seed)
  let prior = 0
  const inputs = []
  while (!state.crashed) {
    let mask = 0
    if (state.tick < activeTicks) {
      if (state.blocked) mask = BRAKE
      else if (!frequentChanges || state.tick % 2) mask = GAS
      if (state.flashReady) mask |= FLASH
    }
    if (mask !== prior) inputs.push([state.tick, mask])
    prior = mask
    step(state, mask)
    assert.ok(state.tick < activeTicks + 5000)
  }
  const { url, copyText } = scoreLink(seed, inputs, state)
  const link = new URL(url)
  assert.equal(link.searchParams.get('title'), '[HPD] Highscore')
  const body = copyText ?? link.searchParams.get('body')
  assert.deepEqual(verifyReplay(body), {
    score: state.score.toString(),
    speed: Math.round(state.bestSpeed),
    distance: Math.round(state.distance),
  })
  return { body, copyText, link }
}

test('issue URLs replay a crash with and without controls and reject altered scores', () => {
  assert.equal(run(0, 0).copyText, null)
  const { body, copyText } = run(0xffffffff, 7200)
  assert.equal(copyText, null)
  const fields = body.split('.')
  fields[3] = '999999999'
  assert.equal(verifyReplay(fields.join('.')), null)
  assert.equal(verifyReplay(body.slice(0, -1) + '!'), null)
  assert.equal(verifyReplay('HPD1.20.9000000.1.'), null)
  assert.equal(verifyReplay('HPD1.20.1.0.'), null)
})

test('very long inputs use clipboard fallback and still validate', () => {
  const { copyText, link } = run(719, 6800, true)
  assert.ok(copyText.length > 6000)
  assert.equal(link.searchParams.has('body'), false)
})

test('one best per GitHub login, exact large scores, at most 30 places', () => {
  const board = Array.from({ length: 30 }, (_, i) => ({ name: 'User' + i, score: String(100 - i) }))
  assert.equal(rank(board, { name: 'user1', score: '90' }), board)
  assert.equal(rank(board, { name: 'guest', score: '3' }), board)
  const added = rank(board, { name: 'guest', score: '9007199254740992' })
  const better = rank(added, { name: 'USER1', score: '9007199254740993' })
  assert.equal(better.length, 30)
  assert.deepEqual(better.slice(0, 3).map(row => row.name), ['USER1', 'guest', 'User0'])
})

test('a concurrent score update is merged on retry, and reads are cached', async t => {
  let calls = 0
  let board = []
  const racer = { name: 'racer', score: '900', distance: 834, speed: 315 }
  const other = { ...racer, name: 'other', score: '950' }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++
    if (options.headers.Accept.includes('raw')) return Response.json(board)
    if (options.method === 'GET') {
      return Response.json({ content: Buffer.from(JSON.stringify(board)).toString('base64'), sha: String(calls) })
    }
    const data = JSON.parse(options.body)
    assert.equal(data.branch, 'scores')
    if (calls === 2) {
      board = [other]
      return new Response(null, { status: 409 })
    }
    assert.equal(data.sha, '3')
    board = JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'))
    return Response.json({})
  })
  assert.equal(await publish(racer), true)
  assert.deepEqual(board, [other, racer])
  assert.deepEqual(await getBoard(), board)
  assert.deepEqual(await getBoard(), board)
  assert.equal(calls, 5)
  await getBoard({ force: true })
  assert.equal(calls, 6)
})

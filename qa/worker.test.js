import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker from '../worker/index.js'
import { buildReplay } from '../src/leaderboard.js'
import { createRun, step, BLINK, FLASH, LEFT, RIGHT } from '../src/sim.js'

const origin = 'https://andreasboehlerstudio.github.io'
const endpoint = 'https://example.workers.dev/scores'
// Two complete HPD1 runs from the original browser input codec. The second covers paired traffic.
const short = 'HPD1.123.300.3962.'
const long = 'HPD1.123.4564.1149309.FCS0cyS0PCS0cyTIEbgEKIQJ9CIktCYk9CsktBAktDwktBsktBAkqBzYBCikC5QxJPQgJLQ8JLQFJPQgJLQbJLQbJLQQJLQQJKgimAQopAqUESS0PCS0BSS0GyS0GySgJg'

// Use the real schema and queries in an isolated SQLite database.
function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'))
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql)
      let params = []
      return {
        bind(...args) {
          params = args
          return this
        },
        first: () => stmt.get(...params),
        all: () => ({ results: stmt.all(...params) }),
        run: () => ({ meta: stmt.run(...params) }),
        execute() { return /^\s*SELECT\b/i.test(sql) ? this.all() : this.run() },
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const results = statements.map(stmt => stmt.execute())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
  const env = { DB }
  const headers = { origin, 'Content-Type': 'application/json' }
  const get = async () => (await worker.fetch(new Request(endpoint, { headers }), env)).json()
  const post = async (data, status = 200) => {
    const request = new Request(endpoint, { method: 'POST', headers, body: JSON.stringify(data) })
    const response = await worker.fetch(request, env)
    const result = await response.json()
    assert.equal(response.status, status, JSON.stringify(result))
    return result
  }
  return { db, env, get, post }
}

test('only the configured page and local dev origin can access the board', async t => {
  const { env } = fixture(t)
  const local = { origin: 'http://localhost:5187' }
  const ask = (url, headers) => worker.fetch(new Request(url, { method: 'OPTIONS', headers }), env)
  const response = await ask(endpoint, { origin })
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.equal((await ask(endpoint, local)).status, 403)
  assert.equal((await ask(endpoint, {})).status, 403)
  assert.equal((await ask('http://127.0.0.1:8787/scores', local)).status, 204)
})

test('invalid input, tampering and rate limits cannot alter the board', async t => {
  const { get, post, env } = fixture(t)
  for (const name of ['x', 'a@b.de', 'x'.repeat(19), '<img>']) await post({ name, replay: short }, 400)
  for (const replay of [short + 'gA', short.replace('3962', '9999'), 'HPD1.1.1.0.']) {
    await post({ name: 'Andy', replay }, 400)
  }
  for (const prefix of ['HPD0', 'HPD4', 'HPD03', 'HPD', 'HPD31', 'hpd3', 'HPD3 ', '']) {
    await post({ name: 'Andy', replay: prefix + short.slice(4) }, 400)
  }
  await post({ name: 'Andy', replay: 'x'.repeat(68000) }, 413)
  env.LIMITER = { limit: async () => ({ success: false }) }
  await post({ name: 'Andy', replay: short }, 429)
  assert.deepEqual(await get(), [])
})

test('replays restore paired cars and only publish a complete personal best', async t => {
  const { post, get, db } = fixture(t)
  const data = { name: 'Käptn. A_1', replay: long }
  let result = await post(data)
  assert.ok(result.cursor)
  const again = () => post({ ...data, cursor: result.cursor })
  await post({ ...data, cursor: result.cursor, name: 'Fake' }, 409)
  await post({ ...data, cursor: result.cursor, replay: short }, 409)
  await post({ ...data, cursor: result.cursor, replay: long.replace('HPD1', 'HPD2') }, 409)
  await Promise.all([again(), again()])
  assert.deepEqual(await get(), [])
  for (let i = 0; result.cursor && i < 30; i++) result = await again()
  assert.deepEqual(result, { rank: 1, improved: true })
  assert.deepEqual(await post({ name: 'KÄPTN. A_1', replay: short }), { rank: 1, improved: false })
  assert.deepEqual(await get(), [{ name: data.name, score: '1149309', distance: 8639, speed: 465 }])
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

test('HPD2 and HPD3 resume the same six-bit inputs under their own rules alongside HPD1', async t => {
  const { post, get, db } = fixture(t)
  await post({ name: 'Old', replay: short })
  // Recorded before changing difficulty (b21b8c4). Do not regenerate this
  // result with the active rules. It must also work for already-open tabs.
  const archived = 'HPD2.123.498.2370.IECCJUCQV0DBVECgEUA'
  const inputs = [[0, BLINK], [1, 0], [75, RIGHT], [76, 0], [250, FLASH], [251, 0],
    [420, LEFT], [421, 0], [455, BLINK], [456, 0]]
  const run = createRun(123)
  let index = 0, mask = 0
  while (!run.crashed && run.tick < 5000) {
    if (inputs[index]?.[0] === run.tick) mask = inputs[index++][1]
    step(run, mask)
  }
  assert.ok(run.crashed && run.tick > 480)
  const current = buildReplay(123, inputs, run)
  assert.equal(current.split('.')[0], 'HPD3')
  assert.equal(current.split('.')[4], archived.split('.')[4])
  assert.notEqual(current, archived.replace('HPD2', 'HPD3'))
  // A fresh submission with a relabelled HPD2 result must also fail once
  // the two simulations diverge, even without reusing an existing cursor.
  const relabelled = { name: 'Wrong', replay: archived.replace('HPD2', 'HPD3') }
  const { cursor } = await post(relabelled)
  await post({ ...relabelled, cursor }, 400)
  assert.equal((await get()).length, 1)
  for (const [name, replay, other] of [['Previous', archived, 'HPD3'], ['Current', current, 'HPD2']]) {
    const data = { name, replay }
    let result = await post(data)
    assert.ok(result.cursor)
    const saved = db.prepare('SELECT progress FROM replay_checks WHERE cursor = ?').get(result.cursor)
    const checkpoint = JSON.parse(saved.progress).run
    assert.ok(checkpoint.indicator)
    assert.ok(checkpoint.cars.some(car => car.flashed && car.flashLane === 1))
    await post({ name, cursor: result.cursor, replay: other + replay.slice(4) }, 409)
    for (let i = 0; result.cursor && i < 12; i++) result = await post({ ...data, cursor: result.cursor })
    assert.equal(result.improved, true)
  }
  const board = await get()
  assert.equal(board.find(entry => entry.name === 'Old').score, '3962')
  assert.deepEqual(board.find(entry => entry.name === 'Previous'),
    { name: 'Previous', score: '2370', distance: 509, speed: 237 })
  assert.equal(board.find(entry => entry.name === 'Current').score, String(run.score))
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

test('abandoned replays expire and a full board rejects lower scores', async t => {
  const { post, get, db } = fixture(t)
  const data = { name: 'Andy', replay: long }
  const { cursor } = await post(data)
  db.exec('UPDATE replay_checks SET expires = 0')
  await post({ ...data, cursor }, 409)
  const insert = db.prepare('INSERT INTO scores VALUES (?, ?, ?, 40, 200)')
  for (let i = 0; i < 30; i++) insert.run('p' + i, 'P' + i, String(9990 + i))
  assert.deepEqual(await post({ name: 'Andy', replay: short }), { rank: null, improved: false })
  assert.equal((await get())[0].score, '10019')
  assert.equal((await get()).length, 30)
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

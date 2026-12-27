import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker from '../worker/index.js'
import { buildReplay } from '../src/leaderboard.js'
import { createRun, step, BLINK, BRAKE, FLASH, GAS, HZ, LEFT, RIGHT } from '../src/sim.js'

const origin = 'https://andreasboehlerstudio.github.io'
const endpoint = 'https://example.workers.dev/scores'
// Two complete HPD1 runs from the original browser input codec. The second covers paired traffic.
const short = 'HPD1.123.300.3962.'
const long = 'HPD1.123.4564.1149309.FCS0cyS0PCS0cyTIEbgEKIQJ9CIktCYk9CsktBAktDwktBsktBAkqBzYBCikC5QxJPQgJLQ8JLQFJPQgJLQbJLQbJLQQJLQQJKgimAQopAqUESS0PCS0BSS0GyS0GySgJg'

// Use the real schema and queries in an isolated SQLite database.
function fixture(t, initialize) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  initialize?.(db)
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
  for (const prefix of ['HPD0', 'HPD8', 'HPD04', 'HPD', 'HPD41', 'hpd4', 'HPD4 ', '']) {
    await post({ name: 'Andy', replay: prefix + short.slice(4) }, 400)
  }
  await post({ name: 'Andy', replay: 'x'.repeat(68000) }, 413)
  env.LIMITER = { limit: async () => ({ success: false }) }
  await post({ name: 'Andy', replay: short }, 429)
  assert.deepEqual(await get(), [])
})

test('migrated scores keep unknown times until an actual improvement verifies the new time', async t => {
  const { get, post } = fixture(t, db => {
    db.exec(`CREATE TABLE scores (
      player TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, score TEXT NOT NULL,
      distance INTEGER NOT NULL, speed INTEGER NOT NULL
    );
    INSERT INTO scores VALUES ('archiv', 'Archiv', '3962', 297, 224);
    INSERT INTO scores VALUES ('andy', 'Andy', '123', 45, 205);`)
    db.exec(readFileSync(new URL('../worker/migrations/0001_score_ticks.sql', import.meta.url), 'utf8'))
  })
  const archive = { name: 'Archiv', score: '3962', distance: 297, speed: 224, ticks: null }
  const initial = [archive, { name: 'Andy', score: '123', distance: 45, speed: 205, ticks: null }]
  assert.deepEqual(await get(), initial)
  // Matching a score cannot fill in the missing time of another drive.
  assert.deepEqual(await post({ name: 'Archiv', replay: short }), { rank: 1, improved: false })
  for (const ticks of [299, 301]) {
    await post({ name: 'Andy', replay: short.replace('.300.', '.' + ticks + '.'), ticks: 300 }, 400)
  }
  assert.deepEqual(await get(), initial)
  // Neither forged metadata nor equal scores may change the leaderboard order.
  assert.deepEqual(await post({ name: 'Andy', replay: short, ticks: 99999 }), { rank: 2, improved: true })
  assert.deepEqual(await get(), [archive, { ...archive, name: 'Andy', ticks: 300 }])
})

test('replays restore paired cars and only publish a complete personal best', async t => {
  const { post, get, db } = fixture(t)
  const data = { name: 'Käptn. A_1', replay: long, ticks: 100 }
  await post({ name: data.name, replay: short })
  const previous = await get()
  assert.equal(previous[0].ticks, 300)
  let result = await post(data)
  assert.ok(result.cursor)
  const again = () => post({ ...data, cursor: result.cursor })
  await post({ ...data, cursor: result.cursor, name: 'Fake' }, 409)
  await post({ ...data, cursor: result.cursor, replay: short }, 409)
  await post({ ...data, cursor: result.cursor, replay: long.replace('HPD1', 'HPD2') }, 409)
  await Promise.all([again(), again()])
  assert.deepEqual(await get(), previous)
  for (let i = 0; result.cursor && i < 30; i++) result = await again()
  assert.deepEqual(result, { rank: 1, improved: true })
  assert.deepEqual(await post({ name: 'KÄPTN. A_1', replay: short }), { rank: 1, improved: false })
  assert.deepEqual(await get(), [{ name: data.name, score: '1149309', distance: 8639, speed: 465, ticks: 4564 }])
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

test('HPD2 through HPD7 resume the same six-bit inputs under their own rules alongside HPD1', async t => {
  const { post, get, db } = fixture(t)
  await post({ name: 'Old', replay: short })
  // Recordings made with earlier traffic and speed-camera rules.
  const hpd2 = 'HPD2.123.498.2370.IECCJUCQV0DBVECgEUA'
  const hpd3 = 'HPD3.123.2720.53887.IECCJUCQV0DBVECgEUA'
  const hpd4 = 'HPD4.123.2488.44197.IECCJUCQV0DBVECgEUA'
  const hpd5 = 'HPD5.123.2488.50317.IECCJUCQV0DBVECgEUA'
  const hpd6 = 'HPD6.123.2488.50607.IECCJUCQV0DBVECgEUA'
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
  assert.equal(current, hpd6.replace('HPD6', 'HPD7'))
  assert.equal(current.split('.')[4], hpd4.split('.')[4])
  assert.equal(current.split('.')[4], hpd2.split('.')[4])
  assert.equal(current.split('.')[4], hpd3.split('.')[4])
  // A fresh submission with a relabelled HPD2 result must also fail once
  // the two simulations diverge, even without reusing an existing cursor.
  const relabelled = { name: 'Wrong', replay: hpd2.replace('HPD2', 'HPD3') }
  const { cursor } = await post(relabelled)
  await post({ ...relabelled, cursor }, 400)
  assert.equal((await get()).length, 1)
  for (const [name, replay, other] of [
    ['Previous', hpd2, 'HPD3'], ['Original', hpd3, 'HPD4'],
    ['PreRadar', hpd4, 'HPD5'], ['Early', hpd5, 'HPD6'],
    ['Delayed', hpd6, 'HPD7'], ['Current', current, 'HPD6'],
  ]) {
    const data = { name, replay }
    let result = await post(data)
    assert.ok(result.cursor)
    const saved = db.prepare('SELECT progress FROM replay_checks WHERE cursor = ?').get(result.cursor)
    const checkpoint = JSON.parse(saved.progress).run
    if (replay === hpd5) assert.equal(checkpoint.radar.last.at, 210)
    if (replay === hpd6 || replay === current) assert.equal(checkpoint.radar.next, 1583)
    if ([hpd4, hpd5, hpd6, current].includes(replay)) assert.equal(checkpoint.highSpeed, replay === current)
    if (replay === hpd4) {
      // Checkpoints saved by the old worker have no radar state at all.
      db.prepare("UPDATE replay_checks SET progress=json_remove(progress,'$.run.radar') WHERE cursor=?").run(result.cursor)
    }
    assert.ok(checkpoint.indicator)
    assert.ok(checkpoint.cars.some(car => car.flashed && car.flashLane === 1))
    await post({ name, cursor: result.cursor, replay: other + replay.slice(4) }, 409)
    for (let i = 0; result.cursor && i < 12; i++) result = await post({ ...data, cursor: result.cursor })
    assert.equal(result.improved, true)
  }
  const board = await get()
  assert.deepEqual(board.find(entry => entry.name === 'Old'),
    { name: 'Old', score: '3962', distance: 297, speed: 224, ticks: 300 })
  assert.deepEqual(board.find(entry => entry.name === 'Previous'),
    { name: 'Previous', score: '2370', distance: 509, speed: 237, ticks: 498 })
  assert.deepEqual(board.find(entry => entry.name === 'Original'),
    { name: 'Original', score: '53887', distance: 3711, speed: 385, ticks: 2720 })
  assert.deepEqual(board.find(entry => entry.name === 'PreRadar'),
    { name: 'PreRadar', score: '44197', distance: 3342, speed: 393, ticks: 2488 })
  assert.deepEqual(board.find(entry => entry.name === 'Early'),
    { name: 'Early', score: '50317', distance: 3342, speed: 393, ticks: 2488 })
  assert.deepEqual(board.find(entry => entry.name === 'Delayed'),
    { name: 'Delayed', score: '50607', distance: 3342, speed: 393, ticks: 2488 })
  assert.deepEqual(board.find(entry => entry.name === 'Current'),
    { name: 'Current', score: String(run.score), distance: Math.round(run.distance), speed: Math.round(run.bestSpeed), ticks: run.tick })
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

test('only HPD5 credits the early camera and a timely flash doubles its bonus', async t => {
  const { post, get } = fixture(t)
  // Both HPD5 drives pass the camera at 218 km/h. A flash on tick 170 also
  // clears traffic, so compare each drive with its own HPD4 recording.
  for (const [name, replay] of [
    ['Old', 'HPD4.123.300.3962.'], ['Early', 'HPD5.123.300.6142.'], ['New', 'HPD6.123.300.3962.'],
    ['OldFlash', 'HPD4.123.855.20703.kFVA'], ['EarlyFlash', 'HPD5.123.855.25063.kFVA'],
    ['NewFlash', 'HPD6.123.855.20703.kFVA'],
  ]) {
    const { cursor } = await post({ name, replay })
    if (cursor) await post({ name, replay, cursor })
  }
  const scores = Object.fromEntries((await get()).map(row => [row.name, Number(row.score)]))
  assert.equal(scores.Early - scores.Old, 218 * 10)
  assert.equal(scores.EarlyFlash - scores.OldFlash, 218 * 20)
  assert.equal(scores.New, scores.Old)
  assert.equal(scores.NewFlash, scores.OldFlash)
  await post({ name: 'Wrong', replay: 'HPD6.123.300.6142.' }, 400)
  await post({ name: 'Wrong', replay: 'HPD4.123.300.6142.' }, 400)
  await post({ name: 'Wrong', replay: 'HPD5.123.300.3962.' }, 400)
})

test('HPD4–6 still verify the original full-throttle drive at 465 km/h', async t => {
  const { post, get, db } = fixture(t)
  // Same inputs recorded before the speed increase, with three different camera rules.
  const inputs = 'FESU3AFElIEBRJSBAkSUKESUS0SUWESUQkTUlgFE1DVElFlElD5E1EBElJsBRJRMRJRZRJRiRNQqRJQ9RNSXAUSUGESUE0SUOkQ'
  for (const [name, score] of [['HPD4', '1137822'], ['HPD5', '1180942'], ['HPD6', '1174322']]) {
    const replay = [name, 123, 4368, score, inputs].join('.')
    let result = await post({ name, replay })
    assert.ok(result.cursor)
    if (name === 'HPD6') {
      // A checkpoint written before HPD7 must resume at the original limits.
      db.prepare("UPDATE replay_checks SET progress=json_remove(progress,'$.run.highSpeed') WHERE cursor=?").run(result.cursor)
    }
    for (let i = 0; result.cursor && i < 12; i++) result = await post({ name, replay, cursor: result.cursor })
    assert.equal(result.improved, true)
    assert.deepEqual((await get()).find(row => row.name === name), { name, score, distance: 8458, speed: 465, ticks: 4368 })
  }
})

test('HPD7 verifies 500 km/h on automatic and 550 km/h on gas and rejects the old score', async t => {
  const { post, get } = fixture(t)
  for (const [name, pedal, speed] of [['Auto', 0, 500], ['Gas', GAS, 550]]) {
    const run = createRun(123), inputs = []
    let prior = 0
    while (!run.crashed && run.tick < 100 * HZ) {
      const mask = pedal | (run.flashReady ? FLASH : 0)
      if (mask !== prior) inputs.push([run.tick, mask])
      prior = mask
      step(run, mask)
    }
    assert.ok(run.crashed)
    assert.equal(run.bestSpeed, speed)
    const replay = buildReplay(123, inputs, run)
    assert.ok(replay.startsWith('HPD7.'))
    let result = await post({ name, replay })
    for (let i = 0; result.cursor && i < 14; i++) result = await post({ name, replay, cursor: result.cursor })
    assert.equal(result.improved, true)
    assert.deepEqual((await get()).find(row => row.name === name), {
      name, score: String(run.score), distance: Math.round(run.distance), speed, ticks: run.tick,
    })
    if (pedal === GAS) {
      const forged = { name: 'Wrong', replay: replay.replace('.' + run.score + '.', '.1174322.') }
      // The worker verifies at most eight seconds per request, then rejects the stale claim.
      for (let ticks = run.tick; ticks > 8 * HZ; ticks -= 8 * HZ) {
        forged.cursor = (await post(forged)).cursor
        assert.ok(forged.cursor)
      }
      await post(forged, 400)
      assert.equal((await get()).length, 2)
    }
  }
})

for (const [prefix, radar] of [['HPD5', 'early'], ['HPD6', true], ['HPD7', true]]) {
  test(prefix + ' reproduces a long client drive including late traffic on the worker', async t => {
    const { post, get } = fixture(t)
    const seed = 123
    const run = createRun(seed, radar, prefix === 'HPD7'), inputs = []
    const active = 200 * HZ
    let prior = 0
    while (!run.crashed && run.tick < active + 5000) {
      // Drive past three minutes, then release all controls until impact.
      let mask = 0
      if (run.tick < active) {
        mask = run.blocked || run.speed > 385 ? BRAKE : GAS
        if (run.flashReady) mask |= FLASH
      }
      if (mask !== prior) inputs.push([run.tick, mask])
      prior = mask
      step(run, mask)
    }
    assert.ok(run.crashed && run.tick > active)
    assert.ok(run.radar.photos > 1 && run.radar.replies > 0)
    assert.equal(run.score - BigInt(run.radar.points), 3370394n) // HPD4 with identical inputs.
    const replay = buildReplay(seed, inputs, run).replace(/^HPD7/, prefix)
    assert.ok(replay.startsWith(prefix + '.'))
    const name = 'Langstrecke'
    let result = await post({ name, replay })
    assert.ok(result.cursor)
    for (let i = 0; result.cursor && i < 50; i++) result = await post({ name, replay, cursor: result.cursor })
    assert.deepEqual(result, { rank: 1, improved: true })
    assert.deepEqual(await get(), [{
      name, score: String(run.score), distance: Math.round(run.distance), speed: Math.round(run.bestSpeed), ticks: run.tick,
    }])
  })
}

test('abandoned replays expire and a full board rejects lower scores', async t => {
  const { post, get, db } = fixture(t)
  const data = { name: 'Andy', replay: long }
  const { cursor } = await post(data)
  db.exec('UPDATE replay_checks SET expires = 0')
  await post({ ...data, cursor }, 409)
  const insert = db.prepare('INSERT INTO scores (player, name, score, distance, speed) VALUES (?, ?, ?, 40, 200)')
  for (let i = 0; i < 30; i++) insert.run('p' + i, 'P' + i, String(9990 + i))
  const previous = await get()
  assert.deepEqual(await post({ name: 'Andy', replay: short }), { rank: null, improved: false })
  assert.deepEqual(await get(), previous)
  assert.equal((await get())[0].score, '10019')
  assert.equal((await get()).length, 30)
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_checks').get().n, 0)
})

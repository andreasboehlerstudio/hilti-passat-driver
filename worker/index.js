import * as current from '../src/sim.js'
import * as hpd3 from './hpd3-sim.js'
import * as hpd2 from './hpd2-sim.js'
import * as legacy from './legacy-sim.js'

const { HZ } = current
// The full replay string is also bound to the checkpoint. A resumed run
// therefore keeps its original rules and input width across deployments.
const formats = {
  HPD1: { sim: legacy, radix: 32 },
  HPD2: { sim: hpd2, radix: 64 },
  HPD3: { sim: hpd3, radix: 64 },
  HPD4: { sim: current, radix: 64, radar: false, highSpeed: false },
  HPD5: { sim: current, radix: 64, radar: 'early', highSpeed: false },
  HPD6: { sim: current, radix: 64, radar: true, highSpeed: false },
  HPD7: { sim: current, radix: 64, radar: true, highSpeed: true },
}

const SITE = 'https://andreasboehlerstudio.github.io'
const LOCAL = ['http://localhost:5187', 'http://127.0.0.1:5187']
const MAX_BYTES = 66 * 1024
const MAX_TICKS = 24 * 3600 * HZ
const CHUNK = 8 * HZ
const ORDER = 'ORDER BY length(score) DESC, score DESC, rowid ASC'

class Invalid extends Error {
  constructor(status = 400, message = 'Die Fahrt konnte nicht bestätigt werden.') {
    super(message)
    this.status = status
  }
}

async function readBody(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) {
    throw new Invalid(415, 'Bitte sende JSON.')
  }
  if (!request.body) throw new Invalid()
  const decoder = new TextDecoder()
  let text = '', size = 0
  for await (const chunk of request.body) {
    size += chunk.length
    if (size > MAX_BYTES) throw new Invalid(413, 'Die Fahrt ist zu lang.')
    text += decoder.decode(chunk, { stream: true })
  }
  try {
    return JSON.parse(text + decoder.decode())
  } catch {
    throw new Invalid()
  }
}

function parseReplay(replay) {
  if (typeof replay !== 'string' || replay.length > 65536) throw new Invalid()
  const parts = /^(HPD[1-7])\.(\d{1,10})\.(\d{1,7})\.(\d{1,20})\.([\w-]*)$/.exec(replay)
  if (!parts) throw new Invalid()
  const [, version, seed, count, claim, payload] = parts
  const ticks = Number(count)
  if (Number(seed) > 0xffffffff || ticks < 1 || ticks > MAX_TICKS) throw new Invalid()
  try {
    const bytes = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
    return { ...formats[version], seed: Number(seed), ticks, claim, bytes }
  } catch {
    throw new Invalid()
  }
}

// Read one delta-encoded change at a time, retaining the next change between requests.
function nextChange(check, { bytes, ticks, radix }) {
  if (check.offset === bytes.length) {
    check.at = ticks
    return
  }
  const first = check.offset === 0
  let value = 0, factor = 1
  while (true) {
    if (check.offset === bytes.length || factor > MAX_TICKS * radix) throw new Invalid()
    const byte = bytes.charCodeAt(check.offset++)
    value += (byte & 127) * factor
    if (byte < 128) break
    factor *= 128
  }
  const delta = Math.floor(value / radix)
  if (!first && !delta) throw new Invalid()
  check.at += delta
  if (check.at >= ticks) throw new Invalid()
  check.next = value & (radix - 1)
}

function restore(progress) {
  const check = JSON.parse(progress)
  const { run } = check
  run.score = BigInt(run.score)
  // A queued neighbour must follow the actual car, not a JSON copy of it.
  for (const car of run.cars) {
    if (car.lead) car.lead = run.cars.find(other => other.id === car.lead.id)
  }
  return check
}

function advance(check, replay) {
  const { run } = check
  const stop = Math.min(run.tick + CHUNK, replay.ticks)
  while (run.tick < stop && !run.crashed) {
    if (run.tick === check.at) {
      check.mask = check.next
      nextChange(check, replay)
    }
    replay.sim.step(run, check.mask)
  }
}

function cleanup(db) {
  // Bound abandoned-session cleanup even after a burst of interrupted submissions.
  return db.prepare(`DELETE FROM replay_checks WHERE rowid IN
    (SELECT rowid FROM replay_checks WHERE expires <= unixepoch() LIMIT 16)`)
}

async function saveScore(db, name, run, cursor) {
  const player = name.toLowerCase()
  const score = String(run.score)
  // Decimal text keeps exact BigInt scores. Compare digit count before lexical order.
  const upsert = db.prepare(`INSERT INTO scores (player, name, score, distance, speed, ticks)
    SELECT ?, ?, ?, ?, ?, ? WHERE
      (SELECT count(*) FROM scores WHERE (length(score), score) >= (length(?), ?)) < 30
    ON CONFLICT(player) DO UPDATE SET
      name = excluded.name, score = excluded.score,
      distance = excluded.distance, speed = excluded.speed, ticks = excluded.ticks
    WHERE (length(excluded.score), excluded.score) > (length(scores.score), scores.score)`)
    .bind(player, name, score, Math.round(run.distance), Math.round(run.bestSpeed), run.tick, score, score)
  const [write, board] = await db.batch([
    upsert,
    db.prepare(`SELECT player FROM scores ${ORDER} LIMIT 30`),
    db.prepare(`DELETE FROM scores WHERE rowid IN (SELECT rowid FROM scores ${ORDER} LIMIT -1 OFFSET 30)`),
    cursor ? db.prepare('DELETE FROM replay_checks WHERE cursor = ?').bind(cursor) : cleanup(db),
  ])
  const position = board.results.findIndex(entry => entry.player === player)
  return { rank: position < 0 ? null : position + 1, improved: write.meta.changes > 0 }
}

async function submit(request, { DB, LIMITER }) {
  const body = await readBody(request)
  const { replay, cursor } = body ?? {}
  const name = typeof body?.name === 'string' ? body.name.normalize('NFC').trim() : ''
  if (!/^[\p{L}0-9._ -]{2,18}$/u.test(name)) {
    throw new Invalid(400, 'Wähle einen Spitznamen mit 2 bis 18 Zeichen.')
  }
  if (cursor != null && (typeof cursor !== 'string' || !/^[a-f0-9-]{36}$/.test(cursor))) {
    throw new Invalid()
  }
  if (!cursor && LIMITER) {
    const address = request.headers.get('CF-Connecting-IP') || 'local'
    const { success } = await LIMITER.limit({ key: 'submit:' + address })
    if (!success) throw new Invalid(429, 'Zu viele Versuche. Bitte warte eine Minute.')
  }
  const input = parseReplay(replay)
  let check
  if (cursor) {
    const row = await DB.prepare(`SELECT progress FROM replay_checks
      WHERE cursor = ? AND name = ? AND replay = ? AND expires > unixepoch()`)
      .bind(cursor, name, replay).first()
    if (!row) throw new Invalid(409, 'Prüfung abgelaufen. Bitte erneut einreichen.')
    check = restore(row.progress)
  } else {
    check = { run: input.sim.createRun(input.seed, input.radar, input.highSpeed), offset: 0, at: 0, mask: 0 }
    nextChange(check, input)
  }
  const { run } = check
  const start = run.tick
  advance(check, input)
  if (run.crashed || run.tick === input.ticks) {
    if (!run.crashed || run.tick !== input.ticks || String(run.score) !== input.claim) {
      if (cursor) await DB.prepare('DELETE FROM replay_checks WHERE cursor = ?').bind(cursor).run()
      throw new Invalid()
    }
    return saveScore(DB, name, run, cursor)
  }

  const progress = JSON.stringify(check, (key, value) => key === 'score' ? String(value) : value)
  if (cursor) {
    // Concurrent retries must never rewind a newer checkpoint.
    await DB.prepare(`UPDATE replay_checks SET progress = ?, tick = ?
      WHERE cursor = ? AND tick = ?`).bind(progress, run.tick, cursor, start).run()
    return { cursor }
  }
  const id = crypto.randomUUID()
  await DB.batch([
    cleanup(DB),
    DB.prepare(`INSERT INTO replay_checks (cursor, name, replay, progress, tick, expires)
      VALUES (?, ?, ?, ?, ?, unixepoch() + 900)`).bind(id, name, replay, progress, run.tick),
  ])
  return { cursor: id }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (origin !== SITE && !(local && LOCAL.includes(origin))) {
      return Response.json({ error: 'Ursprung nicht erlaubt.' }, { status: 403 })
    }
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    try {
      if (url.pathname !== '/scores') throw new Invalid(404, 'Unbekannter Pfad.')
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
      if (request.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT name, score, distance, speed, ticks FROM scores ${ORDER} LIMIT 30`).all()
        return Response.json(results, { headers })
      }
      if (request.method !== 'POST') throw new Invalid(405, 'Methode nicht erlaubt.')
      return Response.json(await submit(request, env), { headers })
    } catch (error) {
      if (error instanceof Invalid) {
        return Response.json({ error: error.message }, { status: error.status, headers })
      }
      console.error(JSON.stringify({ operation: 'scores', error: error.name }))
      return Response.json({ error: 'Rangliste vorübergehend nicht verfügbar.' }, { status: 503, headers })
    }
  },
}

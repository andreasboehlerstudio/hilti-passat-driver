import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { createRun, step, HZ } from '../src/sim.js'
import { REPOSITORY } from '../src/leaderboard.js'

const API = 'https://api.github.com/repos/' + REPOSITORY
const FILE = '/contents/board.json'

// Bound the work on a public runner independently of the in-game score.
const TICK_BUDGET = 24 * 60 * 60 * HZ

function unpack(text, ticks) {
  const bytes = Buffer.from(text, 'base64url')
  if (bytes.toString('base64url') !== text) return null
  const changes = []
  let tick = 0, value = 0, factor = 1
  for (const byte of bytes) {
    value += (byte & 127) * factor
    if (byte & 128) {
      factor *= 128
      if (factor > TICK_BUDGET * 32) return null
      continue
    }
    const delta = Math.floor(value / 32)
    if (changes.length && !delta) return null
    tick += delta
    if (tick >= ticks) return null
    changes.push([tick, value & 31])
    value = 0
    factor = 1
  }
  return factor === 1 ? changes : null
}

export function verifyReplay(body) {
  if (typeof body !== 'string' || body.length > 65536) return null
  const fields = /^HPD1\.(\d{1,10})\.(\d{1,7})\.(\d{1,20})\.([\w-]*)$/.exec(body.trim())
  if (!fields) return null
  const [, seed, count, claim, payload] = fields
  const ticks = Number(count)
  if (Number(seed) > 0xffffffff || ticks < 1 || ticks > TICK_BUDGET) return null
  const changes = unpack(payload, ticks)
  if (!changes) return null

  const state = createRun(Number(seed))
  let cursor = 0, mask = 0
  while (state.tick < ticks && !state.crashed) {
    if (changes[cursor]?.[0] === state.tick) mask = changes[cursor++][1]
    step(state, mask)
  }
  if (!state.crashed || state.tick !== ticks || state.score.toString() !== claim) return null
  return {
    score: state.score.toString(),
    distance: Math.round(state.distance),
    speed: Math.round(state.bestSpeed),
  }
}

export function rank(rows, entry) {
  const match = row => row.name.toLowerCase() === entry.name.toLowerCase()
  const prior = rows.find(match)
  if (prior && BigInt(prior.score) >= BigInt(entry.score)) return rows
  const updated = rows.filter(row => !match(row))
  const at = updated.findIndex(row => BigInt(row.score) < BigInt(entry.score))
  if (at === -1 && updated.length >= 30) return rows
  updated.splice(at === -1 ? updated.length : at, 0, entry)
  return updated.slice(0, 30)
}

async function request(path, method = 'GET', data) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + process.env.GH_TOKEN,
      'Content-Type': 'application/json',
    },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    const error = new Error('GitHub API ' + method + ' ' + path + ' HTTP ' + response.status)
    error.status = response.status
    throw error
  }
  return response.json()
}

export async function publish(entry) {
  for (let attempt = 0; ; attempt++) {
    const { content, sha } = await request(FILE + '?ref=scores')
    const rows = JSON.parse(Buffer.from(content, 'base64').toString('utf8'))
    const updated = rank(rows, entry)
    if (updated === rows) return false
    try {
      await request(FILE, 'PUT', {
        message: 'Highscores aktualisieren',
        branch: 'scores', sha,
        content: Buffer.from(JSON.stringify(updated, null, 2) + '\n').toString('base64'),
      })
      return true
    } catch (error) {
      // Another submission may have changed the file since our GET.
      if (attempt >= 5 || ![409, 422].includes(error.status)) throw error
      await delay(200 * 2 ** attempt + Math.random() * 200)
    }
  }
}

async function main() {
  const { issue } = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'))
  if (issue.title !== '[HPD] Highscore' || issue.user.type !== 'User') return
  const result = verifyReplay(issue.body)
  let body = 'Die Fahrt ließ sich nicht bestätigen. Bitte reiche den unveränderten Text aus dem Spiel ein.'
  if (result) {
    const changed = await publish({ name: issue.user.login, ...result })
    body = 'Fahrt bestätigt mit **' + BigInt(result.score).toLocaleString('de-DE') + ' Punkten**. '
    body += changed ? 'Die Top 30 wurden aktualisiert.' : 'Die Top 30 enthalten jeweils den besten Lauf pro Person.'
  }
  const path = '/issues/' + issue.number
  await request(path + '/comments', 'POST', { body })
  await request(path, 'PATCH', { state: 'closed' })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()

export const REPOSITORY = 'andreasboehlerstudio/hilti-passat-driver'
const API = 'https://api.github.com/repos/' + REPOSITORY
const NEW_ISSUE = 'https://github.com/' + REPOSITORY + '/issues/new'
const TITLE = '[HPD] Highscore'

// Each change packs five input bits and a variable-length tick delta.
// Most button releases take one byte. Pauses need no special handling.
function pack(inputs) {
  let bytes = ''
  let previous = 0
  for (const [tick, mask] of inputs) {
    let value = (tick - previous) * 32 + mask
    while (value >= 128) {
      bytes += String.fromCharCode((value & 127) | 128)
      value = Math.floor(value / 128)
    }
    bytes += String.fromCharCode(value)
    previous = tick
  }
  return btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function scoreLink(seed, inputs, state) {
  const body = ['HPD1', seed >>> 0, state.tick, state.score, pack(inputs)].join('.')
  const url = new URL(NEW_ISSUE)
  url.searchParams.set('title', TITLE)
  url.searchParams.set('body', body)
  if (url.href.length <= 6000) return { url: url.href, copyText: null }
  url.searchParams.delete('body')
  return { url: url.href, copyText: body }
}

let cache, pending
let fetchedAt = 0

async function loadBoard() {
  const response = await fetch(API + '/contents/board.json?ref=scores', {
    headers: { Accept: 'application/vnd.github.raw+json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('Rangliste nicht erreichbar (' + response.status + ')')
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error('Ungültige Rangliste')
  cache = rows.slice(0, 30)
  fetchedAt = Date.now()
  return cache
}

export async function getBoard({ force = false } = {}) {
  if (!force && cache && Date.now() - fetchedAt < 60000) return cache
  if (!pending) pending = loadBoard().finally(() => { pending = null })
  return pending
}

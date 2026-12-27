const API = import.meta.env?.DEV ? 'http://127.0.0.1:8787/scores' : 'https://hpd-rangliste.wardrobedraft-service.workers.dev/scores'

// HPD6 delays the first camera based on the seed. HPD2–6 share six-bit input masks
// and variable-length tick deltas.
// Most button releases take one byte. Pauses need no special handling.
function pack(inputs) {
  let bytes = ''
  let previous = 0
  for (const [tick, mask] of inputs) {
    if (!Number.isInteger(mask) || mask < 0 || mask >= 64) throw new RangeError('Ungültige Eingabemaske.')
    let value = (tick - previous) * 64 + mask
    while (value >= 128) {
      bytes += String.fromCharCode((value & 127) | 128)
      value = Math.floor(value / 128)
    }
    bytes += String.fromCharCode(value)
    previous = tick
  }
  return btoa(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function buildReplay(seed,inputs,state) {
  return ['HPD6', seed >>> 0, state.tick, state.score, pack(inputs)].join('.')
}

// A share card alone cannot prove a result. Only keep the last unsent run
// in the current tab. The server still replays every input before publishing.
export function pendingRun(replay) {
  if(typeof replay!=='string'||replay.length>65536)return null
  const match=/^HPD[1-6]\.\d{1,10}\.[1-9]\d{0,6}\.(\d{1,20})\.[\w-]*$/.exec(replay)
  return match?{replay,score:BigInt(match[1])}:null
}

let cache, pending, revision = 0
let fetchedAt = 0

async function request(body){
  const controller = new AbortController()
  const timer = setTimeout(()=>controller.abort(),12000)
  try {
    const response = await fetch(API, {
      method: body ? 'POST' : 'GET',
      headers: body ? {'Content-Type':'application/json'} : {},
      body: body && JSON.stringify(body),
      credentials:'omit',
      cache:'no-store',
      signal: controller.signal,
    })
    const data=await response.json()
    if(!response.ok)throw new Error(data.error||'Bitte später erneut versuchen.')
    return data
  } finally {
    clearTimeout(timer)
  }
}

async function loadBoard(version) {
  const rows = await request()
  if (!Array.isArray(rows)) throw new Error('Ungültige Rangliste')
  const list = rows.slice(0, 30)
  if (version === revision) {
    cache = list
    fetchedAt = Date.now()
  }
  return list
}

export async function getBoard({ force = false } = {}) {
  if (!force && cache && Date.now() - fetchedAt < 60000) return cache
  if (!pending) {
    const version = revision
    pending = loadBoard(version).finally(() => { if (version === revision) pending = null })
  }
  return pending
}

// The worker advances a bounded part of the run per request, keeping its
// progress server-side. Only explicitly named fields leave the browser.
export async function submitScore(name,replay,onProgress=()=>{}) {
  const ticks=Number(replay.split('.')[2])
  const limit=Math.ceil(ticks/480)+2
  let cursor
  for(let n=0;n<limit;n++) {
    const data=await request({name,replay,cursor})
    if(!data.cursor){
      if(typeof data.improved!=='boolean')break
      revision++
      pending=null
      cache=undefined
      return data
    }
    cursor=data.cursor
    onProgress(Math.min(99,Math.floor((n+1)*48000/ticks)))
  }
  throw new Error('Die Prüfung konnte nicht abgeschlossen werden.')
}

export async function subscribe(email,consent){
  if(consent!==true)throw new Error('Bestätigung erforderlich.')
  const base=import.meta.env?.DEV?'http://127.0.0.1:8788':'https://hpd-newsletter.wardrobedraft-service.workers.dev'
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),12000)
  try {
    const response=await fetch(base+'/subscribe',{
      method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',
      body:JSON.stringify({email,consent}),signal:controller.signal
    })
    const data=await response.json()
    if(!response.ok||!data.accepted)throw new Error('Anmeldung fehlgeschlagen.')
    return data
  }finally{clearTimeout(timer)}
}

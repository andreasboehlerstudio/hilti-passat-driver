import { FLASH, HZ, LANE_WIDTH } from './sim.js'

const normal = ['probe', 'blech', 'werkstatt', 'tor', 'pause', 'fahrt']
const best = ['rekord1', 'rekord2', 'rekord3', 'rekord4']
const traffic = [
  normal,
  ['stau1', 'stau2', 'stau3', 'stau4'],
  ['stau5', 'stau6', 'stau7', 'stau8'],
  ['stau9', 'stau10', 'stau11', 'stau12'],
]
const doubleFlash = ['blitz1', 'blitz2', 'blitz3', 'morse']
const repeatedFlash = ['blitz4', 'blitz5', 'blitz6', 'blitz7']
const voiceUrl = id => './voice/' + id + '.mp3?v=3'

// Choose from a single encounter. Never combine one driver's delay with
// another driver's signals, even after hundreds of kilometres on the road.
function response(level, flashes) {
  if (level === 3 && flashes >= 3) return repeatedFlash
  if (level === 2 && flashes >= 2) return doubleFlash
  return traffic[level]
}

export class DriverVoice {
  constructor(audio) {
    this.audio = audio
    this.enabled = true
    this.cache = new Map()
    this.unplayed = new Map()
    this.rankVisits = new Map()
    this.active = null
  }

  enable(on) {
    this.enabled = !!on
    if (!this.enabled) this.pause()
  }

  audible() {
    const { ctx, master, enabled } = this.audio
    const playable = ctx ? master && ctx.state !== 'closed' : typeof Audio === 'function'
    return this.enabled && enabled && playable && !globalThis.document?.hidden
  }

  start(run) {
    this.pause()
    this.run = run
    this.line = null
    this.tick = run.tick
    this.held = !!(run.previousSignals & FLASH)
    this.target = null
    this.peak = 0
    this.peakFlashes = 0
    this.observe(run)
  }

  // Snapshot before the next physics step. The game signals the nearest car
  // before moving the Passat and traffic. A responding car's reserved lane
  // can change long before it actually moves over the white line.
  observe(run) {
    let car = null
    if (run.x < LANE_WIDTH / 2) {
      for (const other of run.cars) {
        if (other.z > 0 && other.x < LANE_WIDTH / 2 && (!car || other.z < car.z)) car = other
      }
    }
    const closing = car ? (run.speed - car.speed) / 3.6 : 0
    const reach = Math.max(140, closing * (car?.boxed ? 3.3 : 3) + 8)
    const target = car && closing > 0 && car.z <= reach ? car.id : null
    if (target !== this.target) {
      this.target = target
      this.wait = 0
      this.flashes = 0
    }
    // A car may be in headlight range but still minutes away from causing
    // a delay. Use a short headway or about three seconds to catch it.
    this.close = target !== null && car.z <= Math.max(35, closing * 3.3 + 5)
  }

  // Called once after each simulation tick, including the final collision.
  // No downloads, audio, random numbers or simulation mutations while driving.
  update(run, mask) {
    if (this.run !== run || this.line || run.tick <= this.tick) return
    this.tick = run.tick
    const pressed = !!(mask & FLASH)
    if (this.target !== null) {
      if (this.close) this.wait++
      if (pressed && !this.held) this.flashes++
      const seconds = this.wait / HZ + this.flashes * .25
      const level = Math.min(3, Math.max(Math.floor(seconds), this.flashes >= 2 ? this.flashes : 0))
      if (level > this.peak || (level === this.peak && this.flashes > this.peakFlashes)) {
        this.peak = level
        this.peakFlashes = this.flashes
      }
    }
    this.held = pressed
    this.observe(run)
  }

  // The result screen owns playback. Its caption and replay always refer to
  // the exact same line, even with muted sound or a failed audio download.
  finish(run, record, rank) {
    if (!run || run !== this.run) return null
    if (this.line) return this.line
    let pool = record && !this.peak ? best : response(this.peak, this.peakFlashes)
    // The first two results at a grade get its two dedicated lines. On
    // repeated runs, keep occasional traffic reactions between promotions.
    if (rank) {
      const visits = (this.rankVisits.get(rank.level) || 0) + 1
      this.rankVisits.set(rank.level, visits)
      if (record || visits % 3 || !this.peak) pool = rank.lines
    }
    // Exhaust each pool before cycling, avoiding repeats across its boundary.
    let remaining = this.unplayed.get(pool)
    if (!remaining?.length) {
      remaining = pool.slice()
      this.unplayed.set(pool, remaining)
    }
    const choices = remaining.filter(id => id !== this.lastLine)
    this.line = choices[Math.floor(Math.random() * choices.length)]
    remaining.splice(remaining.indexOf(this.line), 1)
    this.lastLine = this.line
    this.replay()
    return this.line
  }

  pause() {
    const job = this.active
    if (!job) return
    this.active = null
    clearTimeout(job.timeout)
    job.controller.abort()
    if (job.media) {
      job.media.onended = job.media.onerror = null
      job.media.pause()
      job.media.removeAttribute('src')
      job.media.load()
    }
    if (job.source) {
      job.source.onended = null
      try { job.source.stop() } catch { /* already stopped */ }
      job.source.disconnect()
    }
  }

  async buffer(id, ctx, signal) {
    let buffer = this.cache.get(id)
    if (!buffer) {
      const response = await fetch(voiceUrl(id), { signal })
      if (!response.ok) throw new Error('Voice unavailable')
      buffer = await ctx.decodeAudioData(await response.arrayBuffer())
      if (signal.aborted) return
    }
    this.cache.delete(id)
    this.cache.set(id, buffer)
    if (this.cache.size > 5) this.cache.delete(this.cache.keys().next().value)
    return buffer
  }

  async replay() {
    if (!this.line || !this.audible()) return
    this.pause()
    const { ctx, master } = this.audio
    const job = { controller: new AbortController() }
    const stop = () => { if (this.active === job) this.pause() }
    this.active = job
    job.timeout = setTimeout(stop, 5000)
    try {
      // WebViews without Web Audio can still play MP3 via a media element.
      if (!ctx) {
        const media = job.media = new Audio(voiceUrl(this.line))
        media.volume = .78
        media.onerror = media.onended = stop
        await media.play()
        if (this.active === job) clearTimeout(job.timeout)
        return
      }
      const buffer = await this.buffer(this.line, ctx, job.controller.signal)
      if (this.active !== job) return
      if (!this.audible() || this.audio.ctx !== ctx) return stop()
      clearTimeout(job.timeout)
      const source = job.source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(master)
      source.onended = stop
      source.start()
    } catch {
      stop()
    }
  }
}

import { HZ } from './sim.js'
import { LANDMARK_LEAD, routeAt } from './route.js'

const intro = ['dienst', 'termin', 'morgen', 'fahrt']
const cruising = ['tank', 'koffer', 'dienst', 'fahrt']
const voiceUrl = id => './voice/' + id + '.mp3?v=2'
const indicator = ['blinker', 'hebel', 'links']
const slow = ['lahm', 'pause']
const accident = ['blech', 'tor', 'werkstatt', 'probe']

// Presentation only. Never consume the simulation's seeded random stream
// or put voice state into leaderboard replays.
export class DriverVoice {
  constructor(audio) {
    this.audio = audio
    this.enabled = true
    this.cache = new Map()
    this.recent = []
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

  start(run, stage) {
    this.pause()
    this.run = run
    this.finished = false
    this.offset = stage?.start ?? 0
    this.destination = run.distance + routeAt(this.offset + run.distance).remaining
    this.citySpoken = false
    this.singleFlashAt = null
    this.passed = new Set()
    this.passes = -1
    this.remember(run)
    this.cooldown()
    this.say(intro, .68)
  }

  // Read only transitions. An overtake remains in the traffic array for
  // several frames and the render loop can span multiple simulation ticks.
  remember(run) {
    this.tick = run.tick
    this.flash = run.flash
    this.blink = run.indicator
    this.slow = run.slow
    this.speed = run.speed
    if (run.overtakeCount === this.passes) return
    this.passes = run.overtakeCount
    const passed = run.cars.filter(c => c.passed)
    const fresh = passed.filter(c => !this.passed.has(c.id))
    this.passed = new Set(passed.map(c => c.id))
    return fresh.find(c => c.kind === 'formula' || c.kind === 'sport') || fresh.find(c => c.flashed)
  }

  cooldown() {
    const now = this.run.tick
    this.rareAt = now + 6 * HZ
    this.eventAt = now + 11 * HZ
    this.nextAt = now + (14 + Math.random() * 8) * HZ
  }

  update(run) {
    if (this.run !== run || this.finished || run.crashed) return
    const tick = run.tick
    const flashed = run.flash > Math.max(0, this.flash - (tick - this.tick) / 15) + .001
    // Give the driver a moment to react. A second tap in this window
    // turns a polite request into a pointed reminder, never two clips.
    const double = flashed && this.singleFlashAt !== null && tick <= this.singleFlashAt
    const blink = run.indicator && !this.blink
    const slowing = run.slow && !this.slow
    const speedBefore = this.speed
    const overtaken = this.remember(run)
    const remaining = this.destination - run.distance
    const arrived = remaining <= 0
    const approach = !this.citySpoken && remaining <= LANDMARK_LEAD + run.speed / 3.6 * 1.65
    if (arrived) {
      this.destination = run.distance + routeAt(this.offset + run.distance).remaining
      this.citySpoken = false
    }

    if (!this.audible()) return this.pause()
    if (this.active || tick < this.rareAt) return
    if (overtaken?.kind === 'formula') return this.say(['formel', 'boxen'])
    if (overtaken?.kind === 'sport') return this.say(['porsche', 'koffer'])
    if (approach) {
      this.citySpoken = !arrived
      return this.say(arrived || remaining <= LANDMARK_LEAD ? ['navi', 'stempel'] : ['stadt', 'parkplatz'])
    }
    if (tick < this.eventAt) return
    if (slowing) return this.say(slow)
    if (blink) return this.say(indicator)
    if (double) {
      this.singleFlashAt = null
      return this.say(['morse'])
    }
    if (flashed) {
      if (run.cars.some(c => c.z > 0 && c.z < 24 && Math.abs(run.x - c.x) < 1.9))
        return this.say(['tuev', 'licht'])
      this.singleFlashAt = tick + Math.round(.48 * HZ)
    }
    if (this.singleFlashAt !== null) {
      if (tick < this.singleFlashAt) return
      this.singleFlashAt = null
      if (!this.recent.includes('licht')) return this.say(['licht'])
    }
    if (overtaken?.flashed && !this.recent.includes('danke')) return this.say(['danke'])
    if (run.speed >= 400 && speedBefore < 400) return this.say(['flug'])
    if (run.speed >= 300 && speedBefore < 300) return this.say(['tempo'])
    if (tick < this.nextAt) return
    if (run.slow) return this.say(slow)
    const options = [...cruising]
    if (run.indicator) options.push(...indicator)
    if (run.speed >= 250) options.push('blitzer')
    if (run.speed >= 300) options.push('tempo')
    if (run.speed >= 400) options.push('flug')
    this.say(options)
  }

  finish(run) {
    if (this.run !== run || this.finished) return
    this.finished = true
    this.pause()
    this.say(accident, .7)
  }

  pause() {
    this.singleFlashAt = null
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
      this.audio.duck?.(false)
    }
  }

  notePlayed(id) {
    this.recent.push(id)
    if (this.recent.length > 6) this.recent.shift()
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

  async say(lines, delay = 0) {
    if (!this.audible() || this.active) return
    const fresh = lines.filter(id => !this.recent.includes(id))
    const pool = fresh.length ? fresh : lines.filter(id => id !== this.recent.at(-1))
    if (!pool.length) return
    const id = pool[Math.floor(Math.random() * pool.length)]
    this.singleFlashAt = null
    const { ctx, master } = this.audio
    const when = (ctx?.currentTime ?? 0) + delay
    const job = { controller: new AbortController() }
    this.active = job
    this.cooldown()
    // Never let a stalled download block later lines or comment on an old event.
    job.timeout = setTimeout(() => { if (this.active === job) this.pause() }, lines === intro ? 8000 : 3500)
    try {
      // WebViews without Web Audio can still play MP3 via a media element.
      if (!ctx) {
        const media = job.media = new Audio(voiceUrl(id))
        media.volume = .78
        media.onerror = () => { if (this.active === job) this.pause() }
        media.onended = () => {
          if (this.active !== job) return
          this.pause()
          this.cooldown()
          if (lines === intro) this.eventAt = this.rareAt
        }
        await media.play()
        if (this.active !== job) return
        clearTimeout(job.timeout)
        job.timeout = setTimeout(media.onerror, 5500)
        return this.notePlayed(id)
      }
      const buffer = await this.buffer(id, ctx, job.controller.signal)
      if (this.active !== job) return
      if (!this.audible() || this.audio.ctx !== ctx) return this.pause()
      clearTimeout(job.timeout)
      const source = job.source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(master)
      source.onended = () => {
        if (this.active !== job) return
        this.active = null
        source.disconnect()
        this.audio.duck?.(false)
        this.cooldown()
        if (lines === intro) this.eventAt = this.rareAt
      }
      this.audio.duck?.(true)
      source.start(Math.max(when, ctx.currentTime))
      this.notePlayed(id)
    } catch {
      // Silence an unavailable clip without affecting the game or its engine sound.
      if (this.active === job) this.pause()
    }
  }
}

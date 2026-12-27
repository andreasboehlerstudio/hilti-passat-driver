import { MAX_SPEED } from './sim.js'

// The last gearbox ratios are fictional to match the game's top speed.
const shiftAt = [151, 196, 252, 319, 393, 475, MAX_SPEED + 10]

function gain(ctx, level = 0) {
  const node = ctx.createGain()
  node.gain.value = level
  return node
}

function filter(ctx, type, hz, q = 0.7) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  return node
}

function fade(param, value, time, smoothing = 0.04) {
  param.setTargetAtTime(value, time, smoothing)
}

function panNode(ctx, pan = 0) {
  if (!ctx.createStereoPanner) return gain(ctx, 1)
  const stereo = ctx.createStereoPanner()
  stereo.pan.value = pan
  return stereo
}

// Four unequal exhaust pulses per 720° cycle. The firing order and its
// harmonics stay phase-locked as RPM changes, including during gear changes.
function motor(ctx, wave, destination) {
  const source = ctx.createOscillator()
  source.setPeriodicWave(wave)
  const level = gain(ctx)
  source.connect(level).connect(destination)
  source.start()
  return { source, level }
}

export class DriveAudio {
  enabled = false
  running = false
  transients = new Set()

  enable(enabled) {
    this.enabled = enabled
    if (enabled) {
      this.unlock()
    } else if (this.ctx) {
      this.silence()
      this.stopEffects()
      fade(this.master.gain, 0, this.ctx.currentTime, 0.008)
    }
  }

  // Invoked directly by a pointer/key event, before any async scene loads.
  unlock() {
    if (!this.enabled) return
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Context) return
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new Context()
        this.setup()
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
      fade(this.master.gain, 0.84, this.ctx.currentTime, 0.008)
    } catch {
      this.ctx?.close().catch(() => {})
      this.ctx = null
      this.enabled = false
    }
  }

  setup() {
    const ctx = this.ctx
    this.master = gain(ctx)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.knee.value = 6
    limiter.ratio.value = 8
    limiter.attack.value = 0.002
    limiter.release.value = 0.14
    this.master.connect(filter(ctx, 'highpass', 34)).connect(limiter).connect(ctx.destination)
    this.drive = gain(ctx)
    this.engineMix = gain(ctx, 1)
    this.drive.connect(this.engineMix).connect(this.master)

    this.noise = ctx.createBuffer(2, 4 * ctx.sampleRate, ctx.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const samples = this.noise.getChannelData(channel)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const road = ctx.createBufferSource()
    road.buffer = this.noise
    road.loop = true
    road.start()
    this.wind = this.noiseLayer(road, 'lowpass', 550, 0.68)
    this.tires = this.noiseLayer(road, 'bandpass', 1060, 0.88)
    this.shower = this.noiseLayer(road, 'bandpass', 4800, .54)
    this.turbo = this.noiseLayer(road, 'bandpass', 1350, 9)

    const harmonics = new Float32Array([
      0, .18, .54, .22, 1, .17, .32, .09, .47, .11, .13, .08, .3,
      .05, .09, .04, .18, .03, .065, .03, .12, .02, .04, .02, .065,
    ])
    const wave = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics)
    this.exhaust = filter(ctx, 'lowpass', 620, 0.85)
    this.exhaust.connect(this.drive)
    this.engine = motor(ctx, wave, this.exhaust)
    // Cycle-to-cycle fluctuations and intake turbulence under load.
    road.connect(filter(ctx, 'lowpass', 28)).connect(gain(ctx, 16)).connect(this.engine.source.frequency)
    const pulse = gain(ctx, 1)
    this.engine.source.connect(gain(ctx, 0.85)).connect(pulse.gain)
    road.connect(pulse)
    this.intake = this.noiseLayer(pulse, 'bandpass', 370, 1.05)

    // Fixed pool, one voice per nearby vehicle. No new nodes per frame.
    this.traffic = Array.from({ length: 4 }, (_, i) => {
      const stereo = panNode(ctx)
      stereo.connect(this.drive)
      const air = ctx.createBufferSource()
      air.buffer = this.noise
      air.loop = true
      air.start(0, i * 0.83 + 0.17)
      return {
        stereo, motor: motor(ctx, wave, stereo),
        wake: this.noiseLayer(air, 'bandpass', 750, 0.75, stereo),
      }
    })
  }

  noiseLayer(source, type, hz, q, bus = this.drive) {
    const band = filter(this.ctx, type, hz, q)
    const level = gain(this.ctx)
    source.connect(band).connect(level).connect(bus)
    return { band, level }
  }

  update(run, braking, gas, weather) {
    if (!this.enabled || !this.ctx || run.crashed) return
    const t = this.ctx.currentTime
    const speed = Math.min(1, run.speed / MAX_SPEED)
    const start = !this.running || run.tick < this.tick
    if (start) {
      this.stopEffects()
      this.running = true
      this.gear = shiftAt.findIndex(limit => limit > run.speed)
      if (this.gear < 0) this.gear = shiftAt.length - 1
      this.shiftTick = -100
      this.braking = braking
      this.previousSpeed = run.speed
      this.tick = run.tick
      fade(this.drive.gain, 1, t, 0.055)
      for (const voice of this.traffic) voice.id = null
    }
    // Downshift below the engagement point to avoid hunting at a boundary.
    const up = this.gear < shiftAt.length - 1 && run.speed >= shiftAt[this.gear]
    const down = this.gear > 0 && run.speed < shiftAt[this.gear - 1] - 12
    if (up || down) {
      this.gear += up ? 1 : -1
      this.shiftTick = run.tick
      this.burst(210, 78, 0.8, 0.128, 0.003)
    }
    if (up || (braking && !this.braking)) {
      this.burst(2460, 520, 0.22, 0.31, 0.012, 0.15)
    }
    const acceleration = (run.speed - this.previousSpeed) * 60 / Math.max(1, run.tick - this.tick)
    const fullLoad = gas ?? acceleration > 7
    this.braking = braking
    this.previousSpeed = run.speed
    this.tick = run.tick
    const shiftAge = run.tick - this.shiftTick
    const load = shiftAge < 8 ? 0.12 : braking ? 0.23 : fullLoad ? 1 : 0.66
    const rev = run.speed / shiftAt[this.gear]
    const frequency = 39 * rev
    if (start) this.engine.source.frequency.setValueAtTime(frequency, t)
    else fade(this.engine.source.frequency, frequency, t, shiftAge < 10 ? 0.047 : 0.08)
    fade(this.engine.level.gain, 0.064 + 0.17 * load, t, 0.025)
    fade(this.exhaust.frequency, 300 + 630 * load, t)
    fade(this.intake.band.frequency, 160 + 280 * rev, t)
    fade(this.intake.level.gain, 0.08 + 0.52 * load, t)
    fade(this.turbo.band.frequency, 650 + 920 * load * rev, t, 0.19)
    fade(this.turbo.level.gain, 0.14 * load * load, t, 0.13)
    fade(this.wind.band.frequency, 360 + 610 * speed, t, 0.1)
    fade(this.wind.level.gain, 0.14 + 0.46 * speed * speed, t, 0.1)
    const wet=weather?.wet||0
    fade(this.shower.level.gain, (weather?.rain||0)*(.105+.12*speed), t, .2)
    fade(this.tires.band.frequency, 680 + 660 * speed + wet*1830, t)
    fade(this.tires.level.gain, 0.085 + 0.092 * speed + wet*.15 + (braking ? 0.11 : 0), t)
    this.passBy(run, t)
  }

  passBy(run, t) {
    const nearby = run.cars.filter(c => Math.abs(c.z) < 48)
    for (const voice of this.traffic) {
      if (!nearby.some(c => c.id === voice.id)) voice.id = null
    }
    for (const car of nearby) {
      const voice = this.traffic.find(v => v.id === car.id) ?? this.traffic.find(v => !v.id)
      if (!voice) continue
      const x = car.x - run.x
      const d = Math.hypot(x, car.z, 3)
      const radial = (run.speed - car.speed) * car.z / (3.6 * d)
      const doppler = 343 / (343 - radial)
      const truck = car.kind === 'truck'
      const rpm = { truck: 15, car: 24, sport: 48, formula: 77 }[car.kind]
      const strength = Math.min(1, (truck ? 8 : 5) / d) ** 1.5
      const pan = Math.max(-0.88, Math.min(0.88, 1.3 * x / d))
      if (voice.stereo.pan) fade(voice.stereo.pan, pan, t, 0.026)
      fade(voice.motor.source.frequency, rpm * doppler, t, 0.023)
      fade(voice.motor.level.gain, strength * (rpm > 30 ? 0.25 : 0.15), t, 0.027)
      fade(voice.wake.band.frequency, (truck ? 510 : 930) * doppler, t, 0.031)
      fade(voice.wake.level.gain, strength * (truck ? 1.25 : 0.87), t, 0.034)
      voice.id = car.id
    }
    for (const voice of this.traffic) {
      if (voice.id) continue
      fade(voice.motor.level.gain, 0, t)
      fade(voice.wake.level.gain, 0, t)
    }
  }

  // One-shot mechanical sounds share a stereo noise buffer. A pitched
  // impact uses a damped oscillator for the initial chassis resonance.
  burst(from, to, level, duration, attack, pan = 0, delay = 0, bus = this.drive, pitched = false) {
    const ctx = this.ctx
    const t = ctx.currentTime + delay
    const source = pitched ? ctx.createOscillator() : ctx.createBufferSource()
    const tone = pitched ? source : filter(ctx, 'bandpass', from, 0.87)
    if (!pitched) {
      source.buffer = this.noise
      source.connect(tone)
    }
    tone.frequency.setValueAtTime(from, t)
    tone.frequency.exponentialRampToValueAtTime(to, t + duration)
    const envelope = gain(ctx)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(level, t + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    tone.connect(envelope).connect(panNode(ctx, pan)).connect(bus)
    this.transients.add(source)
    source.onended = () => {
      this.transients.delete(source)
      source.disconnect()
    }
    if (pitched) source.start(t)
    else source.start(t, Math.random() * 2)
    source.stop(t + duration)
  }

  stopEffects() {
    for (const source of this.transients) source.stop()
    this.transients.clear()
  }

  click() {
    if (!this.enabled || !this.ctx) return
    this.unlock()
    this.burst(3700, 870, 1.04, 0.044, 0.001, -0.24)
    this.burst(810, 360, 1.45, 0.065, 0.002, -0.24, 0.006)
    this.burst(2680, 980, 0.68, 0.046, 0.001, -0.21, 0.106)
  }

  shutter() {
    if (!this.enabled || !this.ctx) return
    this.burst(5400, 1700, 1.28, .056, .001, -.47)
    this.burst(1570, 310, 1.56, .123, .003, -.39, .012)
    this.burst(4100, 680, .91, .073, .002, -.51, .157)
  }

  duck(active) {
    if (this.engineMix) fade(this.engineMix.gain, active ? .36 : 1, this.ctx.currentTime, active ? .045 : .23)
  }

  setIndicator(lit) {
    if (!!lit === !!this.indicatorLit) return
    this.indicatorLit = !!lit
    if (!this.enabled || !this.ctx) return
    this.burst(lit ? 2950 : 1920, lit ? 910 : 580, .94, .064, .001, -.26)
    this.burst(lit ? 1030 : 710, lit ? 465 : 339, .68, .054, .001, -.26, .008)
  }

  menuClick() {
    if (!this.enabled || !this.ctx) return
    this.burst(1950, 430, 0.68, 0.067, 0.002, 0, 0, this.master)
  }

  silence() {
    this.indicatorLit = false
    this.running = false
    if (this.ctx) fade(this.drive.gain, 0, this.ctx.currentTime, 0.012)
  }

  crash() {
    this.silence()
    if (!this.enabled || !this.ctx) return
    this.stopEffects()
    this.burst(102, 32, 0.64, 0.54, 0.005, 0, 0, this.master, true)
    this.burst(510, 66, 3.5, 0.71, 0.004, 0, 0, this.master)
    this.burst(2500, 340, 1.12, 0.43, 0.002, -0.28, 0.016, this.master)
    this.burst(1300, 190, 1.47, 0.52, 0.009, 0.33, 0.083, this.master)
    for (let i = 0; i < 7; i++) {
      this.burst(5600 + 300 * i, 1300, 0.39 / (1 + i * 0.35), 0.29, 0.002,
        Math.random() - 0.5, 0.047 + i * i * 0.014, this.master)
    }
  }
}


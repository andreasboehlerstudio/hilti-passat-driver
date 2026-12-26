// The gearbox extends into fictional ratios to keep the engine in its
// operating range even at the highest speeds.
const shiftAt = [151, 196, 252, 319, 393, 475]

function filter(ctx, type, hz, q = 0.7) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  return node
}

function volume(ctx, level) {
  const node = ctx.createGain()
  node.gain.value = level
  return node
}

export class DriveAudio {
  enable(enabled) {
    if (enabled && !this.ctx) {
      if (!globalThis.AudioContext) return
      this.ctx = new AudioContext()
      this.setup()
    }
    if (!this.ctx) return
    this.enabled = enabled
    if (enabled) this.ctx.resume().catch(() => {})
    else this.silence()
    this.master.gain.setTargetAtTime(enabled ? 0.62 : 0, this.ctx.currentTime, 0.015)
  }

  setup() {
    const ctx = this.ctx
    this.master = volume(ctx, 0)
    this.master.connect(ctx.destination)
    this.drive = volume(ctx, 0)
    this.drive.connect(this.master)

    this.noise = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const samples = this.noise.getChannelData(channel)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const road = ctx.createBufferSource()
    road.buffer = this.noise
    road.loop = true
    this.wind = filter(ctx, 'lowpass', 620)
    this.tires = filter(ctx, 'bandpass', 1400, 0.95)
    this.airLevel = volume(ctx, 0)
    this.tireLevel = volume(ctx, 0)
    road.connect(this.wind).connect(this.airLevel).connect(this.drive)
    road.connect(this.tires).connect(this.tireLevel).connect(this.drive)

    // Dominant second harmonic = two combustion pulses per crank revolution.
    const harmonics = new Float32Array([0, .24, 1, .12, .48, .08, .27, .05, .14, .04, .11, .03, .06])
    this.engine = ctx.createOscillator()
    this.engine.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics))
    this.engineLevel = volume(ctx, 0)
    this.engine.connect(this.engineLevel).connect(this.drive)
    const flutter = filter(ctx, 'lowpass', 22)
    road.connect(flutter).connect(volume(ctx, 38)).connect(this.engine.frequency)
    road.start()
    this.engine.start()
  }

  update(run, braking) {
    if (!this.enabled || run.crashed) return
    const t = this.ctx.currentTime
    const speed = run.speed / 465
    const gear = shiftAt.findIndex(limit => limit > run.speed)
    if (!this.running || run.tick < this.tick) {
      this.running = true
      this.gear = gear
      this.shiftTick = -100
      this.passed = run.overtakeCount
      this.engine.frequency.value = 96 * run.speed / shiftAt[gear]
      this.drive.gain.setTargetAtTime(1, t, 0.08)
    }
    if (gear > this.gear) this.shiftTick = run.tick
    this.gear = gear
    this.tick = run.tick
    const shifting = run.tick - this.shiftTick < 8
    const load = braking || shifting ? 0.35 : 1
    this.engine.frequency.setTargetAtTime(96 * run.speed / shiftAt[gear], t, 0.061)
    this.engineLevel.gain.setTargetAtTime((0.085 + speed * 0.041) * load, t, 0.033)
    this.wind.frequency.setTargetAtTime(365 + 730 * speed, t, 0.1)
    this.airLevel.gain.setTargetAtTime(0.13 + 0.42 * speed * speed, t, 0.1)
    this.tireLevel.gain.setTargetAtTime(braking ? 0.19 : 0.051 + 0.042 * speed, t, 0.044)

    if (run.overtakeCount > this.passed) this.burst(1100, 170, 0.49, 0.42, 0.062, 0.54)
    this.passed = run.overtakeCount
  }

  // Short filtered transients share the road-noise sample. Only the collision
  // bypasses the driving bus so that a pause immediately fades passing traffic.
  burst(startHz, endHz, level, duration, attack, pan = 0, bus = this.drive) {
    const ctx = this.ctx
    const t = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = this.noise
    const band = filter(ctx, 'bandpass', startHz, 0.85)
    band.frequency.exponentialRampToValueAtTime(endHz, t + duration)
    const envelope = volume(ctx, 0)
    envelope.gain.linearRampToValueAtTime(level, t + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    source.connect(band).connect(envelope).connect(stereo).connect(bus)
    source.start(t, Math.random() * 2)
    source.stop(t + duration)
  }

  click() {
    if (this.enabled) this.burst(3600, 740, 0.26, 0.052, 0.002)
  }

  silence() {
    this.running = false
    if (this.ctx) this.drive.gain.setTargetAtTime(0, this.ctx.currentTime, 0.016)
  }

  crash() {
    this.silence()
    if (!this.enabled) return
    this.burst(210, 47, 2.6, 0.76, 0.012, 0, this.master)
    this.burst(2850, 250, 0.66, 0.56, 0.006, -0.15, this.master)
    this.burst(6600, 1600, 0.21, 0.87, 0.068, 0.23, this.master)
  }
}

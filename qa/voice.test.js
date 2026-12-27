import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { DriverVoice } from '../src/voice.js'
import { createRun, FLASH, HZ, LANE_WIDTH, step } from '../src/sim.js'

const lines = JSON.parse(readFileSync(new URL('../scripts/lines.json', import.meta.url)))
const settle = () => new Promise(resolve => setImmediate(resolve))

test.beforeEach(t => { t.mock.method(Math, 'random', () => 0) })

function setup(t) {
  const sources = [], requests = []
  const ctx = {
    state: 'running',
    async decodeAudioData(id) { return { id } },
    createBufferSource() {
      const source = {
        connect(out) { assert.equal(out, audio.master) },
        disconnect() { this.disconnected = true },
        start() { this.played = true },
        stop() { this.stopped = true },
      }
      sources.push(source)
      return source
    },
  }
  const audio = { enabled: true, ctx, master: {} }
  const voice = new DriverVoice(audio)
  t.after(() => voice.pause())
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    requests.push({ url, signal })
    return { ok: true, arrayBuffer: async () => url.split('/').at(-1).split('.')[0] }
  })
  return { voice, sources, requests, audio }
}

// A fixed close approach for testing exact tick boundaries and lane changes.
function approach(voice, car = {}, player = {}) {
  const run = createRun(41)
  const leading = { id: 1, x: 0, speed: 144, z: 24, ...car }
  Object.assign(run, { cars: [leading], ...player })
  voice.start(run)
  const ticks = (count, mask = 0) => {
    for (let n = 0; n < count; n++) {
      run.tick++
      voice.update(run, mask)
    }
  }
  const flash = () => { ticks(1, FLASH); ticks(1) }
  return { run, leading, ticks, flash }
}

test('no speech, download or effect on the simulation up to and including a crash', async t => {
  const { voice, sources, requests } = setup(t)
  const run = createRun(42), reference = createRun(42)
  voice.start(run)
  for (let tick = 0; tick < HZ * 10 && !run.crashed; tick++) {
    step(run, 0)
    voice.update(run, 0)
    step(reference, 0)
  }
  assert.ok(run.crashed)
  assert.deepEqual(run, reference)
  await voice.replay()
  assert.equal(requests.length, 0)
  assert.equal(sources.length, 0)
  assert.equal(voice.finish(run, true), 'stau9')
  assert.equal(voice.finish(run, false), 'stau9')
  await settle()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, './voice/stau9.mp3?v=3')
  assert.equal(sources.length, 1)
  assert.equal(sources[0].buffer.id, 'stau9')
  sources[0].onended()
  assert.equal(voice.active, null)
  await voice.replay()
  assert.equal(requests.length, 1)
  assert.equal(sources[1].buffer.id, 'stau9')
})

test('one continuous delay escalates after one, two and three seconds, including the last tick', t => {
  for (const [seconds,expected] of [[1,'stau1'], [2,'stau5'], [3,'stau9']]) {
    const voice = new DriverVoice({ enabled: false })
    const { run, ticks } = approach(voice)
    ticks(HZ * seconds - 1)
    assert.equal(voice.peak, seconds - 1)
    run.crashed = true
    ticks(1)
    assert.equal(voice.finish(run, false), expected)
    assert.equal(voice.peak, seconds)
  }
})

test('distinct light pulses count while the same car moves over, a held key only counts once', () => {
  for (const [pulses,expected] of [[1,'probe'], [2,'blitz1'], [3,'blitz4']]) {
    const voice = new DriverVoice({ enabled: false })
    const run = createRun(17)
    voice.start(run)
    for (let tick = 0; tick < HZ; tick++) {
      const mask = tick === 4 && pulses >= 2 || tick === 9 && pulses >= 3 ? 0 : FLASH
      step(run, mask)
      voice.update(run, mask)
    }
    assert.equal(voice.peakFlashes, pulses)
    assert.equal(voice.finish(run, false), expected)
  }
})

test('signals and waiting never carry over to another vehicle or an interrupted encounter', () => {
  const voice = new DriverVoice({ enabled: false })
  const { run, leading, ticks, flash } = approach(voice)
  flash()
  ticks(30)
  leading.id++
  ticks(1)
  flash()
  ticks(30)
  run.x = LANE_WIDTH
  ticks(5)
  run.x = 0
  ticks(1)
  flash()
  ticks(30)
  assert.equal(voice.finish(run, true), 'rekord1')
})

test('only the nearest slower car in the left lane and in range counts', () => {
  for (const [car, player] of [
    [{z: -10}, {}], [{z: 180}, {}], [{speed: 220}, {}],
    [{x: LANE_WIDTH}, {}], [{x: LANE_WIDTH}, {x: LANE_WIDTH}],
    [{}, {x: LANE_WIDTH}], [{}, {cars: []}],
    [{}, {cars: [{z: 60, x: 0, speed: 110, id: 1}, {z: 20, x: 0, speed: 220, id: 2}]}],
  ]) {
    const voice = new DriverVoice({enabled: false})
    const { run, ticks, flash } = approach(voice, car, player)
    flash()
    flash()
    flash()
    ticks(5 * HZ)
    assert.equal(voice.peakFlashes, 0)
    assert.equal(voice.finish(run, false), 'probe')
  }
})

test('the peak survives a clear road, never leaks into the next score, and muted captions can be replayed', async t => {
  const { voice, requests, sources } = setup(t)
  voice.enable(false)
  const { run, ticks, flash } = approach(voice)
  flash()
  flash()
  flash()
  run.cars = []
  ticks(10 * HZ)
  assert.equal(voice.finish(run, true), 'blitz4')
  assert.equal(requests.length, 0)
  voice.enable(true)
  await voice.replay()
  assert.equal(sources[0].buffer.id, 'blitz4')
  const second = createRun(17)
  voice.start(second)
  assert.ok(sources[0].stopped && sources[0].disconnected)
  assert.equal(voice.finish(run, false), null)
  assert.equal(voice.finish(second, true), 'rekord1')
  await settle()
  voice.enable(false)
  assert.ok(sources[1].stopped)
})

test('pausing cancels a late decode and a failed recording leaves the score usable', async t => {
  const { voice, requests, sources, audio } = setup(t)
  let resume
  audio.ctx.decodeAudioData = () => new Promise(resolve => { resume = resolve })
  const { run } = approach(voice)
  const line = voice.finish(run, true)
  await settle()
  voice.pause()
  assert.ok(requests[0].signal.aborted)
  resume({})
  await settle()
  assert.equal(sources.length, 0)
  audio.ctx.decodeAudioData = async () => { throw new Error('unreadable') }
  await voice.replay()
  assert.equal(voice.active, null)
  assert.equal(voice.line, line)
  audio.enabled = false
  await voice.replay()
  assert.equal(requests.length, 2)
})

test('native MP3 fallback stays silent in play and is stopped when leaving results', async t => {
  const { audio, voice } = setup(t)
  audio.ctx = undefined
  const played = []
  class NativeAudio {
    constructor(url) { this.url = url }
    async play() { played.push(this) }
    pause() { this.paused = true }
    removeAttribute() {}
    load() {}
  }
  const original = globalThis.Audio
  globalThis.Audio = NativeAudio
  t.after(() => {
    if (original) globalThis.Audio = original
    else delete globalThis.Audio
  })
  const { run, ticks } = approach(voice)
  ticks(HZ)
  assert.equal(played.length, 0)
  voice.finish(run, false)
  await settle()
  assert.equal(played[0].url, './voice/stau1.mp3?v=3')
  played[0].onended()
  assert.equal(voice.active, null)
  await voice.replay()
  voice.pause()
  assert.equal(played[1].paused, true)
  assert.equal(voice.active, null)
})

test('each score category rotates lines with matching text and recordings', () => {
  const ids = new Set()
  for (const [seconds, flashes, record, size] of [
    [0,0,false,6], [0,0,true,4], [1,0,false,4], [2,0,false,4],
    [3,0,false,4], [0,2,false,4], [0,3,false,4],
  ]) {
    const voice = new DriverVoice({enabled: false})
    for (let i = 0; i < size; i++) {
      const { run, ticks, flash } = approach(voice)
      ticks(seconds * HZ)
      for (let n = 0; n < flashes; n++) flash()
      const id = voice.finish(run, record)
      assert.ok(lines[id], id)
      assert.ok(!ids.has(id), id)
      ids.add(id)
    }
  }
  for (const id of ids) assert.ok(statSync(new URL('../public/voice/' + id + '.mp3', import.meta.url)).size > 1024)
})

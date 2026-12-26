import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { DriverVoice } from '../src/voice.js'
import { createRun, HZ } from '../src/sim.js'
import { stagesForMenu } from '../src/route.js'

const lines = JSON.parse(readFileSync(new URL('../scripts/lines.json', import.meta.url)))
const settle = () => new Promise(resolve => setImmediate(resolve))

function setup(t) {
  const sources = [], requests = [], duck = []
  const ctx = {
    currentTime: 5, state: 'running',
    async decodeAudioData(id) { return { id } },
    createBufferSource() {
      const source = {
        connect(out) { assert.equal(out, audio.master) },
        disconnect() { this.disconnected = true },
        start(when) { this.when = when },
        stop() { this.stopped = true },
      }
      sources.push(source)
      return source
    },
  }
  const audio = { enabled: true, ctx, master: {}, duck: on => duck.push(on) }
  const voice = new DriverVoice(audio)
  t.after(() => voice.pause())
  t.mock.method(Math, 'random', () => 0)
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    requests.push({ url, signal })
    return { ok: true, arrayBuffer: async () => url.split('/').at(-1).split('.')[0] }
  })
  const run = createRun(41)
  const say = async (seconds, patch = {}) => {
    run.tick += Math.round(seconds * HZ)
    Object.assign(run, patch)
    voice.update(run)
    await settle()
  }
  const end = () => sources.at(-1).onended()
  const heard = () => sources.map(s => s.buffer.id)
  return { voice, run, sources, requests, duck, audio, say, end, heard }
}

test('speech is lazy, does not mutate physics and leaves quiet intervals between lines', async t => {
  const { voice, run, sources, requests, duck, say, end } = setup(t)
  assert.equal(requests.length, 0)
  const start = structuredClone(run)
  voice.start(run, stagesForMenu[0])
  await settle()
  assert.deepEqual(run, start)
  assert.equal(requests.length, 1)
  assert.equal(sources[0].when, 5.68)
  assert.deepEqual(duck, [true])
  await say(8, { flash: 1, indicator: true })
  assert.equal(sources.length, 1)
  end()
  assert.deepEqual(duck, [true, false])
  await say(13.9, { flash: 0 })
  assert.equal(sources.length, 1)
  await say(8.1)
  assert.equal(sources.length, 2)
  assert.notEqual(sources[0].buffer.id, sources[1].buffer.id)
})

test('only actual overtakes trigger exotic lines, and city cues follow the selected leg', async t => {
  const { voice, run, end, say, heard } = setup(t)
  const stage = stagesForMenu.find(s => s.city === 'Berlin')
  voice.start(run, stage)
  await settle()
  end()
  const car = run.cars[0]
  car.kind = 'formula'
  await say(7)
  assert.equal(heard().length, 1)
  car.passed = true
  await say(.5, { overtakeCount: 1 })
  assert.equal(heard().at(-1), 'formel')
  end()
  await say(7)
  assert.equal(heard().length, 2)
  Object.assign(run.cars[1], { kind: 'sport', passed: true })
  await say(.5, { overtakeCount: 2 })
  assert.equal(heard().at(-1), 'porsche')
  end()
  await say(7, { distance: stage.length - 140 })
  assert.equal(heard().at(-1), 'stadt')
  end()
  await say(7, { distance: stage.length + 2 })
  assert.equal(heard().length, 4)
})

test('driver reacts to lights, indicator, low speed and a new speed threshold', async t => {
  const { voice, run, say, end, heard } = setup(t)
  voice.start(run, stagesForMenu[0])
  await settle()
  end()
  await say(12, { flash: 1 })
  await say(.5, { flash: 0 })
  end()
  await say(12, { flash: 0, indicator: true })
  end()
  await say(12, { speed: 160, slow: true })
  end()
  await say(12, { speed: 303, slow: false })
  assert.deepEqual(heard(), ['dienst', 'licht', 'blinker', 'lahm', 'tempo'])
})

test('a crash interrupts speech once, a restart cancels the crash clip and avoids repeats', async t => {
  const { voice, run, sources, audio, duck, heard } = setup(t)
  const stage = stagesForMenu[0]
  voice.start(run, stage)
  await settle()
  audio.ctx.currentTime = 8
  run.crashed = true
  voice.finish(run)
  voice.finish(run)
  await settle()
  assert.ok(sources[0].stopped && sources[0].disconnected)
  assert.equal(sources.length, 2)
  assert.equal(sources[1].when, 8.7)
  voice.start(createRun(42), stage)
  await settle()
  assert.ok(sources[1].stopped)
  assert.deepEqual(heard(), ['dienst', 'blech', 'termin'])
  voice.enable(false)
  assert.ok(sources[2].stopped)
  assert.deepEqual(duck, [true, false, true, false, true, false])
})

test('mute, late decodes, missing recordings and pause cannot leave an active voice', async t => {
  const { voice, run, requests, sources, audio, duck } = setup(t)
  const stage = stagesForMenu[2]
  voice.enable(false)
  voice.start(run, stage)
  assert.equal(requests.length, 0)
  voice.enable(true)
  let resume
  audio.ctx.decodeAudioData = () => new Promise(resolve => { resume = resolve })
  voice.start(run, stage)
  await settle()
  voice.pause()
  assert.ok(requests[0].signal.aborted)
  resume({})
  await settle()
  assert.equal(sources.length, 0)
  audio.ctx.decodeAudioData = async () => { throw new Error('unreadable') }
  voice.start(run, stage)
  await settle()
  assert.equal(voice.active, null)
  assert.deepEqual(duck, [])
  audio.enabled = false
  voice.finish(run)
  assert.equal(requests.length, 2)
})

test('all 29 recordings are present and decoded clips use a bounded cache', async t => {
  const { voice, run, requests, end } = setup(t)
  assert.equal(Object.keys(lines).length, 29)
  voice.start(run, stagesForMenu[0])
  await settle()
  end()
  for (const id of Object.keys(lines)) {
    assert.ok(statSync(new URL('../public/voice/' + id + '.mp3', import.meta.url)).size > 1024)
    if (id === 'dienst') continue
    await voice.say([id])
    end()
    assert.ok(voice.cache.size <= 5)
  }
  const n = requests.length
  await voice.say(['werkstatt'])
  end()
  assert.equal(requests.length, n)
  await voice.say(['dienst'])
  assert.equal(requests.length, n + 1)
})

test('native MP3 playback works without Web Audio and stops on mute', async t => {
  const { audio, voice, run } = setup(t)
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
  voice.start(run, stagesForMenu[0])
  await settle()
  assert.equal(played[0].url, './voice/dienst.mp3?v=2')
  played[0].onended()
  assert.equal(voice.active, null)
  voice.finish(run)
  voice.enable(false)
  await settle()
  assert.equal(played[1].paused, true)
  assert.equal(voice.active, null)
})

test('a quick double flash gets the reminder only, and pausing clears pending comments', async t => {
  const { voice, run, end, say, heard } = setup(t)
  voice.start(run, stagesForMenu[0])
  await settle()
  end()
  await say(7, { flash: 1 })
  assert.deepEqual(heard(), ['dienst'])
  await say(.25, { flash: 1 })
  assert.deepEqual(heard(), ['dienst', 'morse'])
  end()
  await say(12, { flash: 0 })
  await say(.2, { flash: 1 })
  voice.pause()
  await say(.6, { flash: 0 })
  assert.deepEqual(heard(), ['dienst', 'morse'])
})

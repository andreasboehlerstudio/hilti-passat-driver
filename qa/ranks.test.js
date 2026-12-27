import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, statSync} from 'node:fs'
import {HZ, createRun} from '../src/sim.js'
import {rankAt, ranks} from '../src/ranks.js'
import {DriverVoice} from '../src/voice.js'

test('grades use whole seconds of active driving, with no gaps or wraparound', () => {
  const limits = [0, 10, 30, 60, 90, 120, 180, 300]
  assert.deepEqual(ranks.map(r => r.seconds), limits)
  for (const [level, seconds] of limits.entries()) {
    const tick = seconds * HZ
    const {rank, next, remaining, time, progress} = rankAt(tick)
    assert.equal(rank.level, level)
    assert.equal(time, ['0:00','0:10','0:30','1:00','1:30','2:00','3:00','5:00'][level])
    assert.equal(remaining, next ? next.seconds - seconds : 0)
    assert.equal(progress, next ? 0 : 1)
    if (!level) continue
    const prior = rankAt(tick - 1)
    assert.equal(prior.next, rank)
    assert.equal(prior.rank.level, level - 1)
    assert.equal(prior.remaining, 1)
    assert.ok(prior.progress < 1)
  }
  assert.equal(rankAt(7200 * HZ).rank.title, 'HILTI-Legende')
})

test('each result has two distinct local voice clips and replay keeps the chosen caption', () => {
  const lines = JSON.parse(readFileSync(new URL('../scripts/lines.json', import.meta.url)))
  const voice = new DriverVoice({enabled: false})
  const ids = new Set()
  for (const rank of ranks) {
    for (let visit = 0; visit < 2; visit++) {
      const run = createRun(41)
      voice.start(run)
      voice.peak = 3
      const id = voice.finish(run, !!visit, rank)
      assert.ok(rank.lines.includes(id))
      assert.equal(voice.finish(run, false, rank), id)
      assert.ok(lines[id].length > 10)
      assert.ok(statSync(new URL('../public/voice/' + id + '.mp3', import.meta.url)).size > 1024)
      ids.add(id)
    }
    const third = createRun(41)
    voice.start(third)
    voice.peak = 3
    assert.match(voice.finish(third, false, rank), /^stau/)
    assert.equal(voice.active, null)
  }
  assert.equal(ids.size, 16)
})

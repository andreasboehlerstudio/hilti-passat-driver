// node scripts/check-difficulty.mjs [seedCount=81] [seconds=300] [brakeMs=900] [--auto]
import * as old from '../worker/hpd3-sim.js'
import * as current from '../src/sim.js'

const auto = process.argv.includes('--auto')
const [count = 81, limit = 300, brakeMs = 900] = process.argv.slice(2).filter(t => t !== '--auto').map(Number)
if (![count, limit, brakeMs].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Expected positive integer arguments')
const seeds = Array.from({length: count}, (_, i) => Math.imul(i + 1, 0x9e3779b1) >>> 0)

// Fixed hypothetical reaction times, not measurements of real players.
// Only visible HUD signals drive the controls. Never read opponents, RNG or future steps.
function sample({HZ, createRun, step, BRAKE, GAS, FLASH}, seed, delayMs) {
  const run = createRun(seed)
  const ticks = ms => Math.max(1, Math.round(ms * HZ / 1000))
  const delay = ticks(delayMs)
  const pulse = ticks(brakeMs)
  let flashAt = Infinity, brakeAt = Infinity, releaseAt = 0, taps = 0, brakes = 0
  // Diagnostics only, never consulted by the controller.
  let lastExotic = -Infinity
  while (!run.crashed && run.tick < limit * HZ) {
    const t = run.tick
    if (run.flashReady && flashAt === Infinity) flashAt = t + delay
    if (run.blocked && brakeAt === Infinity && t >= releaseAt) brakeAt = t + delay
    // A warning starts one short press. A persistent warning is re-evaluated
    // after release and requires the same delay for a second press.
    if (t === brakeAt) {
      releaseAt = t + pulse
      brakeAt = Infinity
      brakes++
    }
    let input = t < releaseAt ? BRAKE : auto ? 0 : GAS
    if (t === flashAt) {
      input |= FLASH
      flashAt = Infinity
      taps++
      const target = run.cars.find(c => c.id === run.flashTarget)
      if (target?.kind === 'sport' || target?.kind === 'formula') lastExotic = t
    }
    step(run, input)
  }
  const crash = run.crashed, time = run.tick / HZ
  return {time, score: Number(run.score), taps, brakes, crash, afterExotic: crash && run.tick - lastExotic <= 4 * HZ}
}

function median(values) {
  values.sort((a, b) => a - b)
  const i = values.length >> 1
  return values.length % 2 ? values[i] : (values[i - 1] + values[i]) / 2
}

console.log(`${count} matched seeds, horizon ${limit}s, ${auto ? 'auto acceleration' : 'full gas'}, brake ${brakeMs}ms. Score at crash or horizon. > means median not observed.`)
const results = []
for (const [label, delay] of [['casual', 900], ['advanced', 550], ['fast', 300]]) {
  for (const [version, sim] of [['HPD3', old], ['current', current]]) {
    const runs = seeds.map(seed => sample(sim, seed, delay))
    const med = key => median(runs.map(r => r[key]))
    const censored = runs.filter(r => !r.crash).length
    const row = {label, delay, version, median_s: censored * 2 >= count ? '>' + limit : med('time').toFixed(1),
      median_score: med('score'), flashes: med('taps'), brakes: med('brakes')}
    if (limit >= 30) {
      const early = runs.filter(r => r.crash && r.time < 30)
      row.crash_lt30 = early.length
      row.within4s_exotic_flash = early.filter(r => r.afterExotic).length
    }
    for (const at of new Set([60, 120, 180, 300, limit].filter(n => n <= limit)))
      row['alive_' + at + 's'] = runs.filter(r => !r.crash || r.time > at).length
    results.push(row)
  }
}
console.table(results)

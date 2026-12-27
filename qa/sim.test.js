import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, step, trafficPressure, LEFT, RIGHT, GAS, BRAKE, FLASH, HZ, LANE_WIDTH } from '../src/sim.js'

function advance(s, ticks, mask = 0) {
  for (let i = 0; i < ticks; i++) step(s, mask)
}

test('automatic acceleration settles at 500, full throttle reaches 550, brakes win', () => {
  const s = createRun(123)
  // Isolate the drivetrain from the driver's reaction to other vehicles.
  const drive = (seconds, mask) => {
    for (let i = 0; i < seconds * HZ; i++) {
      s.cars.length = 0
      step(s, mask)
    }
  }
  drive(62, 0)
  assert.equal(s.speed, 500)
  drive(6, GAS)
  assert.equal(s.speed, 550)
  drive(26, 0)
  assert.equal(s.speed, 500)
  drive(1, BRAKE | GAS)
  assert.ok(Math.abs(s.speed - 444) < .001)
  assert.equal(s.bestSpeed, 550)
})

test('high closing speeds warn even if the adjacent lane is currently empty', () => {
  const s = createRun(123)
  const car = s.cars.find(c => c.id === s.flashTarget)
  s.cars = [car]
  s.speed = 550
  car.z = 220
  step(s, GAS)
  assert.equal(s.blocked, false)
  car.z = 120
  step(s, GAS)
  assert.equal(s.flashReady, true)
  assert.equal(s.blocked, true)
})

test('a missed blocker ends a run and freezes its final score', () => {
  const s = createRun(123)
  advance(s, 6 * HZ)
  assert.equal(s.crashed, true)
  assert.ok(Math.abs(s.tick - 5 * HZ) <= 1)
  const result = structuredClone(s)
  step(s, GAS | FLASH)
  assert.deepEqual(s, result)
})

test('the first driver signals immediately and moves gradually', () => {
  const s = createRun(123)
  const car = s.cars.find(c => c.id === s.flashTarget)
  step(s, FLASH)
  assert.equal(car.blink, true)
  assert.equal(car.x, 0)
  advance(s, 40)
  assert.ok(car.x > 0 && car.x < LANE_WIDTH)
  step(s, FLASH)
  assert.equal(s.flash, 1)
  advance(s, 5 * HZ)
  assert.equal(car.x, LANE_WIDTH)
  assert.equal(car.blink, false)
  assert.equal(car.passed, true)
  assert.equal(s.crashed, false)
  assert.equal(s.combo, 2)
})

test('a middle-lane overtake gives no points and moving back resumes scoring', () => {
  const s = createRun(41)
  advance(s, 3 * HZ)
  const score = s.score
  const count = s.overtakeCount
  step(s, RIGHT)
  advance(s, 3 * HZ)
  assert.equal(s.crashed, false)
  assert.equal(s.x, LANE_WIDTH)
  assert.ok(s.overtakeCount > count)
  assert.equal(s.score, score)
  step(s, LEFT)
  advance(s, 24)
  assert.equal(s.x, 0)
  assert.ok(s.score > score)
})

test('low speeds suspend scoring for two seconds before the penalty', () => {
  const s = createRun(42)
  advance(s, HZ)
  while (s.slowTicks === 0) step(s, BRAKE)
  const score = s.score
  advance(s, 2 * HZ - 1, BRAKE)
  assert.equal(s.score, score)
  assert.equal(s.slow, false)
  advance(s, HZ, BRAKE)
  assert.equal(s.score, score - 600n)
  assert.equal(s.slow, true)
  advance(s, 2 * HZ, BRAKE)
  assert.equal(s.score, 0n)
})

test('long runs can clear traffic, encounter both exotics and replay exactly', () => {
  for (const seed of [0, 123, 0xffffffff]) {
    const s = createRun(seed)
    const inputs = new Uint8Array(120 * HZ)
    const passed = new Set()
    for (let i = 0; i < inputs.length; i++) {
      inputs[i] = (s.blocked ? BRAKE : GAS) | (s.flashReady && i % 30 === 0 ? FLASH : 0)
      step(s, inputs[i])
      for (const car of s.cars) {
        if (car.kind === 'sport') assert.ok(s.bestSpeed >= 300)
        if (car.kind === 'formula') assert.ok(s.bestSpeed >= 350)
        if (car.passed) passed.add(car.kind)
      }
    }
    assert.equal(s.crashed, false)
    assert.equal(s.tick, inputs.length)
    assert.equal(passed.size, 4)
    assert.ok(s.score > 1000000n)
    const replay = createRun(seed)
    for (const mask of inputs) step(replay, mask)
    assert.deepEqual(replay, s)
  }
})

test('with an occupied middle lane, flashing alone at full speed is too late', () => {
  const s = createRun(123)
  let waited = false
  for (let i = 0; i < 100 * HZ && !s.crashed; i++) {
    step(s, GAS | (s.flashReady ? FLASH : 0))
    if (i < 15 * HZ) assert.equal(s.blocked, false)
    if (s.waiting) waited = true
  }
  assert.ok(waited && s.crashed)
})

test('new gaps depend on driving time alone and stop shrinking after three minutes', () => {
  function gap(seconds, distance) {
    const s = createRun(123)
    s.distance = distance
    s.tick = seconds * HZ - 1
    s.cars = s.cars.filter(c => c.z < 300)
    const next = s.nextId
    step(s, 0)
    return s.cars.find(c => c.id === next).z
  }
  assert.equal(gap(1, 0), gap(10, 2000))
  assert.equal(gap(120, 5000), gap(120, 12000))
  assert.ok(gap(30, 1000) > gap(120, 5000))
  assert.ok(gap(120, 5000) > gap(180, 15000))
  assert.equal(gap(180, 15000), gap(720, 60000))
})

test('increasing density leaves room to react and bounds the traffic pool', () => {
  for (const seed of [0, 123, 0xffffffff]) {
    const s = createRun(seed)
    const totals = [0, 0, 0, 0, 0]
    for (let i = 0; i < 300 * HZ; i++) {
      // In late traffic, regulate speed as well as reacting to the warning.
      const speed = s.blocked || s.speed > 405 ? BRAKE : GAS
      step(s, speed | (s.flashReady && i % 12 === 0 ? FLASH : 0))
      if (s.tick < 30 * HZ) assert.ok(!s.cars.some(c => c.boxed))
      assert.ok(s.cars.length <= 20)
      totals[Math.floor(i / (60 * HZ))] += s.cars.length
    }
    assert.equal(s.crashed, false)
    assert.ok(totals[1] > totals[0] && totals[2] > totals[1])
    assert.ok(totals[4] > 1.3 * totals[0])
    assert.ok(s.overtakeCount > 500)
  }
})

test('pressure rises continuously at the same pace on every route', () => {
  const values = [0, 10, 30, 60, 90, 120, 180, 300].map(t => trafficPressure(t * HZ))
  assert.deepEqual(values, [0, 0, .16, .5, .75, .9, 1, 1])
  for (let t = 10 * HZ; t < 180 * HZ; t++) {
    const delta = trafficPressure(t + 1) - trafficPressure(t)
    assert.ok(delta > 0 && delta < .001)
  }
})

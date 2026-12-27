import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, step, FLASH, BLINK, LEFT, RIGHT, HZ, LANE_WIDTH } from '../src/sim.js'

function setup(lane, rows, seed = 12) {
  const s = createRun(seed)
  s.lane = lane
  s.x = s.steerFrom = lane * LANE_WIDTH
  s.cars = rows.map(([lane, z, speed = 127, kind = 'car'], i) => ({
    ...s.cars.find(c => c.kind === kind), id: i + 1,
    lane, z, speed, cruise: speed, x: lane * LANE_WIDTH,
  }))
  return s
}

function advance(s, ticks, mask = 0) {
  for (let i = 0; i < ticks; i++) step(s, mask)
}

test('one flash reaches only the nearest driver in the current physical lane', () => {
  for (const lane of [0, 1, 2]) {
    const s = setup(lane, [[lane, 130], [0, 52], [1, 88], [2, 117], [lane, -27]])
    step(s, 0)
    assert.equal(s.flashTarget, lane + 2)
    step(s, FLASH)
    assert.deepEqual(s.cars.filter(c => c.blink).map(c => c.id), [lane + 2])
    assert.deepEqual(s.cars.filter(c => c.flashed).map(c => c.id), [lane + 2])
  }
})

test('holding the lights across a lane change never catches a different driver', () => {
  for (const delay of [0, 7, 17]) {
    const s = setup(0, [[0, 127], [1, 54], [2, 89]])
    if (delay) {
      step(s, RIGHT)
      advance(s, delay - 1)
    }
    const lane = Math.round(s.x / LANE_WIDTH)
    step(s, delay ? FLASH : RIGHT | FLASH)
    advance(s, 25, FLASH)
    assert.equal(s.x, LANE_WIDTH)
    assert.deepEqual(s.cars.filter(c => c.flashed).map(c => c.id), [lane + 1])
    assert.equal(s.flash, 0)
  }
  const empty = setup(0, [[1, 78], [2, 122]])
  step(empty, FLASH | RIGHT)
  advance(empty, 30, FLASH)
  assert.ok(!empty.cars.some(c => c.flashed))
  step(empty, 0)
  step(empty, FLASH)
  assert.deepEqual(empty.cars.filter(c => c.flashed).map(c => c.id), [1])
})

test('cars and trucks move in the available direction without off-lane points or chains', () => {
  for (const lane of [1, 2]) {
    const s = setup(lane, [[lane, 103, 114,lane === 2 ? 'truck' : 'car']])
    const car = s.cars[0]
    step(s, FLASH)
    if (lane === 2) assert.equal(car.direction, -1)
    assert.equal(car.direction, car.lane - lane)
    advance(s, 5 * HZ)
    assert.equal(s.crashed, false)
    assert.equal(car.x, LANE_WIDTH * car.lane)
    assert.equal(car.passed, true)
    assert.equal(s.score, 0n)
    assert.equal(s.combo, 1)
    assert.equal(s.lastGain, 0)
  }
  // An off-lane flash cannot earn a combo by steering back before passing.
  const s = setup(1, [[1, 100]])
  const car = s.cars[0]
  step(s, FLASH)
  advance(s, 80)
  step(s, LEFT)
  advance(s, 4 * HZ)
  assert.equal(s.crashed, false)
  assert.equal(car.passed, true)
  assert.equal(s.combo, 1)
})

test('middle-lane drivers prefer the right, but occasionally move left if safe', () => {
  let left = 0
  for (let seed = 0; seed < 10000; seed++) {
    const s = setup(1, [[1, 125]], seed)
    step(s, FLASH)
    if (s.cars[0].direction === -1) left++
  }
  assert.ok(left >= 480 && left <= 520, String(left))
})

test('a truck on the right makes a driver wait for a gap without rerolling', () => {
  const s = setup(1, [[1, 125], [2, 124, 95, 'truck']])
  const [car, truck] = s.cars
  step(s, 0)
  assert.ok(s.blocked)
  step(s, FLASH)
  assert.ok(car.pending)
  for (let i = 0; i < 180; i++) {
    step(s, i % 2 ? FLASH : 0)
    if (car.blink) assert.equal(car.direction, 1)
    if (car.z - truck.z < 16) assert.equal(car.x, LANE_WIDTH)
    assert.equal(truck.blink, false)
  }
  assert.equal(car.x, 2 * LANE_WIDTH)
  assert.equal(s.crashed, false)
})

test('a closing gap and an occupied truck slot prevent an unsafe merge', () => {
  const s = setup(2, [[2, 113, 95, 'truck'], [1, 78, 215]])
  const [truck, car] = s.cars
  step(s, FLASH)
  assert.equal(truck.pending, true)
  assert.equal(car.blink, false)
  for (let i = 0; i < 180; i++) {
    step(s, 0)
    const close = Math.abs(car.z - truck.z) < (car.length + truck.length) / 2
    if (close) assert.equal(truck.x, 2 * LANE_WIDTH)
  }
  assert.equal(truck.x, LANE_WIDTH)
  assert.equal(car.x, LANE_WIDTH)
  assert.equal(s.crashed, false)
})

test('two converging drivers cannot claim the same opening in the middle', () => {
  const s = setup(0, [[0, 125], [2, 125]])
  const [left, right] = s.cars
  step(s, FLASH)
  step(s, RIGHT)
  step(s, RIGHT)
  advance(s, 38)
  step(s, FLASH)
  assert.equal(left.lane, 1)
  assert.equal(right.pending, true)
  for (let i = 0; i < 250; i++) {
    step(s, 0)
    if (Math.abs(left.x - right.x) < (left.width + right.width) / 2) {
      assert.ok(Math.abs(left.z - right.z) >= (left.length + right.length) / 2 + 5.99)
    }
  }
  assert.equal(s.crashed, false)
  assert.equal(right.x, LANE_WIDTH)
})

test('continuously indicating left takes 1.4 seconds in range and earns no flash bonus', () => {
  const s = setup(0, [[0, 106]])
  const car = s.cars[0]
  advance(s, 83, BLINK)
  assert.equal(s.indicator, true)
  assert.equal(car.blink, false)
  step(s, BLINK)
  assert.equal(car.blink, true)
  assert.equal(car.flashed, false)
  assert.equal(s.flash, 0)
  advance(s, 4 * HZ)
  assert.equal(s.combo, 1)
  assert.equal(s.lastGain, 500)
  assert.equal(s.crashed, false)
  assert.equal(car.passed, true)
})

test('the indicator waits for a gap, can be toggled off and cancels on leaving the left lane', () => {
  const s = setup(0, [[0, 127], [1, 127]])
  step(s, BLINK)
  advance(s, 90)
  assert.ok(!s.cars.some(c => c.blink))
  step(s, BLINK)
  assert.equal(s.indicator, false)
  step(s, 0)
  step(s, BLINK)
  assert.equal(s.indicator, true)
  step(s, RIGHT)
  assert.equal(s.indicator, false)
  advance(s, 25)
  step(s, BLINK)
  assert.equal(s.indicator, false)
  const t = setup(0, [[0, 120]])
  step(t, BLINK)
  step(t, FLASH)
  assert.equal(t.cars[0].flashed, true)
  assert.equal(t.cars[0].blink, true)
})

test('signal always starts lit, cycles and cancels on departure',()=>{
  const s = setup(0, [])
  advance(s, 27)
  step(s, BLINK)
  assert.equal(s.indicatorPhase, 0)
  advance(s, 39)
  assert.equal(s.indicatorPhase, 39)
  step(s, 0)
  assert.equal(s.indicatorPhase, 0)
  step(s, RIGHT)
  assert.equal(s.indicatorPhase, -1)
})

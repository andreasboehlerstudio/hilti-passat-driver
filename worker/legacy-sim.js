// Frozen HPD1 rules for older browser sessions and in-flight replay checks.
// Do not use for new runs or import into the browser bundle.
// The client and the leaderboard replay exactly one input mask per 60 Hz tick.
export const LEFT = 1, RIGHT = 2, GAS = 4, BRAKE = 8, FLASH = 16
export const HZ = 60
export const LANE_WIDTH = 3.75
export const MIN_SCORE_SPEED = 180
const KMH_PER_METRE_PER_TICK = 3.6 * HZ
const SIZES = {
  car: [1.86, 4.6],
  truck: [2.55, 16.4],
  sport: [2, 4.7],
  formula: [2, 5.4],
}

function random(s) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0
  return s.rng / 4294967296
}

function addCar(s, lane, z, speed, kind = 'car') {
  const [width, length] = SIZES[kind]
  const car = {
    id: s.nextId++, lane, z, speed, kind, width, length,
    x: lane * LANE_WIDTH, cruise: speed, blink: false,
    reaction: 11 + Math.floor(random(s) * 13), merge: 0,
    flashed: false, tight: false, passed: false,
  }
  s.cars.push(car)
  return car
}

export function createRun(seed) {
  const s = {
    rng: seed >>> 0, tick: 0, speed: 204, bestSpeed: 204,
    lane: 0, x: 0, steerFrom: 0, steerStart: 0, steerTicks: 1,
    distance: 0, score: 0n, fraction: 0, combo: 1, offTicks: 0,
    overtakeCount: 0, crashed: false, onLeft: true, slow: false, slowTicks: 0,
    flash: 0, flashTarget: null, flashReady: false, lastGain: 0, gainTick: -600,
    cars: [], nextId: 1, nextExotic: 0, lastExotic: null,
    blocked: false, waiting: false, nextPair: 0,
  }
  addCar(s, 1, 17, 119)
  addCar(s, 2, 40, 90, 'truck')
  addCar(s, 0, 125, 127.2)
  addCar(s, 2, 154, 104)
  addCar(s, 1, 225, 125)
  addCar(s, 2, 270, 93, 'truck')
  addCar(s, 0, 319, 153)
  addCar(s, 2, 407, 105)
  addCar(s, 1, 423, 129)
  selectTarget(s)
  return s
}

function smooth(t) {
  return t * t * (3 - 2 * t)
}

function drive(s, mask) {
  if (mask & BRAKE) s.speed = Math.max(105, s.speed - 56 / HZ)
  else if (mask & GAS) s.speed = Math.min(465, s.speed + 10 / HZ)
  else if (s.speed < 438) s.speed = Math.min(438, s.speed + 4 / HZ)
  else s.speed = Math.max(438, s.speed - 2 / HZ)
  s.bestSpeed = Math.max(s.bestSpeed, s.speed)
  s.distance += s.speed / KMH_PER_METRE_PER_TICK

  const delta = Number(!!(mask & RIGHT)) - Number(!!(mask & LEFT))
  const lane = Math.max(0, Math.min(2, s.lane + delta))
  if (lane !== s.lane) {
    s.lane = lane
    s.steerFrom = s.x
    s.steerStart = s.tick - 1
    s.steerTicks = Math.max(5, Math.round(24 * Math.abs(lane - s.x / LANE_WIDTH)))
  }
  const t = Math.min(1, (s.tick - s.steerStart) / s.steerTicks)
  s.x = s.steerFrom + (s.lane * LANE_WIDTH - s.steerFrom) * smooth(t)
  s.onLeft = s.lane === 0 && s.x < 0.7
}

function selectTarget(s) {
  // Give the same response window at motorway and absurd speeds.
  const target = s.cars.find(c => c.lane === 0 && c.z > 0)
  const closing = target ? (s.speed - target.speed) / 3.6 : 0
  const reach = target?.boxed ? 3.3 : 3
  s.flashReady = !!target && target.z <= Math.max(140, closing * reach + 8)
  s.flashTarget = s.flashReady ? target.id : null
  // Stop asking for brake input as soon as the driver can clear our path
  // safely, even if the player immediately accelerates again.
  s.waiting = s.cars.some(c => {
    if (!c.boxed || !c.blink || c.z < 0 || c.x >= 1.8) return false
    const time = (c.reaction + 27 - c.merge) / HZ
    const approach = (s.speed - c.speed + 5 * time) * time / 3.6
    return c.z < approach + 10
  })
  s.blocked = s.waiting || (s.flashReady && !!target.boxed)
}

function lights(s, mask) {
  s.flash = Math.max(0, s.flash - 1 / 15)
  if (!(mask & FLASH)) return
  s.flash = 1
  const target = s.cars.find(c => c.id === s.flashTarget)
  if (!target) return
  target.blink = true
  target.lane = 1
  target.flashed = true
  target.tight = target.z < (s.speed - target.speed) / 3.6 * 1.45 + 5
}

function spawn(s, fast, right) {
  if (!right || right.z < 360) {
    const truck = random(s) < 0.42
    const z = (right?.z ?? 350) + 82 + random(s) * 65
    addCar(s, 2, z, truck ? 88 : 95 + random(s) * 26, truck ? 'truck' : 'car')
  }
  if (fast && fast.z >= 370) return
  const exotic = s.speed >= 300 && s.distance >= s.nextExotic
  if (exotic) {
    // Leave room ahead for the faster car to keep its speed.
    if (fast && fast.z > 205) return
    const formula = s.speed >= 350 && s.lastExotic !== 'formula'
    s.lastExotic = formula ? 'formula' : 'sport'
    s.nextExotic = s.distance + 1300 + random(s) * 500
    addCar(s, 0, 435, (formula ? 253 : 210) + random(s) * 30, s.lastExotic)
    return
  }
  const difficulty = Math.min(1, s.distance / 7500)
  if (s.tick > 15 * HZ && s.distance >= s.nextPair && fast?.lane !== 0) {
    // A car just ahead in the middle must let the left driver pull clear.
    // Keep both members in one slot in the longitudinal traffic stream.
    const z = (fast?.z ?? 350) + 115
    const lead = addCar(s, 0, z, 139 + random(s) * 18)
    lead.boxed = true
    lead.reaction = 180
    const neighbour = addCar(s, 1, z + 2, lead.speed)
    neighbour.lead = lead
    s.nextPair = s.distance + 1900 + random(s) * 950
    return
  }
  const lane = fast?.lane === 0 && random(s) < 0.68 ? 1 : 0
  const z = (fast?.z ?? 350) + 93 + random(s) * 52 - difficulty * 28
  addCar(s, lane, z, (lane === 0 ? 136 : 112) + random(s) * 31)
}

function moveCar(s, car, ahead) {
  if (car.blink) {
    car.merge++
    const t = Math.max(0, Math.min(1, (car.merge - car.reaction) / 54))
    car.x = LANE_WIDTH * smooth(t)
    if (t === 1) car.blink = false
  }
  // Left and middle share a following distance, reserving a merge slot
  // beside each blocker. The right-hand truck stream moves independently.
  car.speed = car.cruise
  if (ahead) {
    const gap = ahead.z - car.z - (car.length + ahead.length) / 2
    const spare = Math.max(0, gap - (ahead.boxed ? 65 : 24))
    car.speed = Math.min(car.cruise, ahead.speed + spare * 2.4)
  }
  if (car.passed) car.speed = Math.min(car.speed, s.speed)
  car.z += (car.speed - s.speed) / KMH_PER_METRE_PER_TICK
}

function score(s, passes) {
  s.slowTicks = s.speed < MIN_SCORE_SPEED ? s.slowTicks + 1 : 0
  s.slow = s.slowTicks > HZ * 2
  s.offTicks = s.onLeft ? 0 : s.offTicks + 1
  if (s.offTicks > HZ || s.slow) s.combo = 1
  if (s.slow) {
    s.score = s.score > 10n ? s.score - 10n : 0n
    return
  }
  if (!s.onLeft || s.slowTicks) return
  s.fraction += s.speed / KMH_PER_METRE_PER_TICK * 10 * s.combo
  const points = Math.floor(s.fraction)
  s.fraction -= points
  s.score += BigInt(points)
  for (const car of passes) {
    if (car.flashed) s.combo = Math.min(8, s.combo + 1)
    const base = car.kind === 'formula' ? 10000 : car.kind === 'sport' ? 5000 : 500
    s.lastGain = (base + (car.tight ? 2000 : 0)) * s.combo
    s.gainTick = s.tick
    s.score += BigInt(s.lastGain)
  }
}

export function step(s, mask) {
  if (s.crashed) return s
  s.tick++
  drive(s, mask)
  lights(s, mask)
  let fast = null, right = null
  const passes = []
  for (let i = s.cars.length - 1; i >= 0; i--) {
    const car = s.cars[i]
    if (car.lead) continue
    moveCar(s, car, car.lane === 2 ? right : fast)
    if (car.lane === 2) right = car
    else fast = car
  }
  let frontFast = null, frontRight = null
  for (const car of s.cars) {
    if (car.lead) {
      const { lead } = car
      car.z = lead.z + 2 - Math.min(18, lead.merge * 0.09)
      car.speed = lead.speed - (lead.merge > 0 && lead.merge <= 200 ? 19.44 : 0)
    } else if (car.lane === 2) frontRight = car
    else frontFast = car
    const halfLength = (4.92 + car.length) * 0.48
    if (Math.abs(car.z) < halfLength && Math.abs(car.x - s.x) < (1.85 + car.width) * 0.46) {
      s.crashed = true
      return s
    }
    if (!car.passed && car.z <= -halfLength) {
      car.passed = true
      s.overtakeCount++
      passes.push(car)
    }
  }
  score(s, passes)
  s.cars = s.cars.filter(c => {
    const { z } = c.lead ?? c
    return z >= -45 && z <= 600
  })
  spawn(s, frontFast, frontRight)
  selectTarget(s)
  return s
}

// The client and the leaderboard replay exactly one input mask per 60 Hz tick.
export const LEFT = 1, RIGHT = 2, GAS = 4, BRAKE = 8, FLASH = 16, BLINK = 32
export const HZ = 60
export const LANE_WIDTH = 3.75
export const MIN_SCORE_SPEED = 180
export const AUTO_SPEED = 500
export const MAX_SPEED = 550
export const RADAR_WINDOW = 60
// Absolute metres from the start. Identical on every route, independent of traffic RNG.
const RADAR_GAPS = [960, 1240, 1050, 1390, 840]
const KMH_PER_METRE_PER_TICK = 3.6 * HZ
const BLINK_DELAY = Math.round(HZ * 1.4)
const CHANGE_TICKS = 54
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
    direction: 0, pending: false, change: 0, flashLane: -1,
    flashed: false, tight: false, passed: false,
  }
  s.cars.push(car)
  return car
}

// Give the driver a quiet start. The replay seed places the first camera
// independently of the map and traffic stream. HPD5 keeps its original post.
export function createRun(seed, radar = true, highSpeed = true) {
  const firstCamera = radar === 'early' ? 210 : 1460 + (seed >>> 0) % 521
  const s = {
    highSpeed, rng: seed >>> 0, tick: 0, speed: 204, bestSpeed: 204,
    lane: 0, x: 0, steerFrom: 0, steerStart: 0, steerTicks: 1,
    radar: radar ? { next: firstCamera, photos: 0, replies: 0, points: 0, armed: false, last: null, best: null } : null,
    distance: 0, score: 0n, fraction: 0, combo: 1, offTicks: 0,
    overtakeCount: 0, crashed: false, onLeft: true, slow: false, slowTicks: 0,
    flash: 0, flashTarget: null, flashReady: false, lastGain: 0, gainTick: -600,
    indicator: false, indicatorPhase: -1, indicatorTarget: null, indicatorTicks: 0, previousSignals: 0,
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
  // Replays up to HPD6, including stored checkpoints without a flag, keep the old limits.
  const cruise = s.highSpeed ? AUTO_SPEED : 438
  if (mask & BRAKE) s.speed = Math.max(105, s.speed - 56 / HZ)
  else if (mask & GAS) s.speed = Math.min(s.highSpeed ? MAX_SPEED : 465, s.speed + 10 / HZ)
  else if (s.speed < cruise) s.speed = Math.min(cruise, s.speed + (s.tick < 30 * HZ ? 4 : 6) / HZ)
  else s.speed = Math.max(cruise, s.speed - 2 / HZ)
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

// Use the physical lane at the instant of the input, not a lane the
// player has requested but has yet to reach. Only the nearest car can see it.
const physicalLane = car => Math.round(car.x / LANE_WIDTH)
function targetAhead(s) {
  const lane = physicalLane(s)
  let target = null
  for (const car of s.cars) {
    if (car.z > 0 && physicalLane(car) === lane && (!target || car.z < target.z)) target = car
  }
  if (!target || target.blink) return null
  const closing = (s.speed - target.speed) / 3.6
  const reach = target.boxed ? 3.3 : 3
  return target.z <= Math.max(140, closing * reach + 8) ? target : null
}

// A committed lane change owns both lanes until it has physically finished.
// Waiting drivers still occupy their original lane and have no reservation.
function occupies(car, lane) {
  return car.lane === lane || (car.blink && !car.pending && car.lane - car.direction === lane)
}

function openGap(s, car, lane, reaction = car.reaction) {
  const seconds = (reaction + CHANGE_TICKS) / HZ
  const half = car.length / 2
  if (physicalLane(s) === lane && Math.abs(car.z) < half + 6) return false
  for (const other of s.cars) {
    if (car === other || !occupies(other, lane)) continue
    const dz = other.z - car.z
    const gap = Math.abs(dz) - half - other.length / 2
    const closing = Math.sign(dz) * (car.speed - other.speed) / 3.6
    if (gap < 6 + Math.max(0, closing * seconds)) return false
  }
  return true
}

function selectTarget(s) {
  const target = targetAhead(s)
  s.flashReady = !!target
  s.flashTarget = target?.id ?? null
  const lane = physicalLane(s)
  s.waiting = s.cars.some(car => {
    if (!car.blink || car.z <= 0 || physicalLane(car) !== lane) return false
    const time = (Math.max(0, car.reaction - car.merge) + CHANGE_TICKS / 2 - car.change) / HZ
    const approach = (s.speed - car.speed + 5 * time) * time / 3.6
    return car.z < approach + (car.pending ? 28 : 10) ||
      (car.pending && !car.boxed && car.z < Math.max(50, (s.speed - car.speed) / 2))
  })
  // Above the old top speed a free adjacent lane alone is no guarantee
  // of a safe pass. Include the driver's reaction and half a second for input.
  const shortApproach = target && s.speed > 465 && s.highSpeed &&
    target.z < 6 + (s.speed - target.speed) / 3.6 * ((target.reaction + CHANGE_TICKS / 2) / HZ + .55)
  s.blocked = s.waiting || (!!target && (target.boxed || shortApproach ||
    !openGap(s, target, lane === 1 ? 2 : 1)))
}

function reserve(s, car) {
  const next = car.lane + car.direction
  if (!openGap(s, car, next, Math.max(0, car.reaction - car.merge))) return
  car.lane = next
  car.pending = false
}

function signal(s, car, flash) {
  const lane = car.lane
  car.direction = lane === 2 ? -1 : 1
  // Decide once per driver. A busy right lane means waiting for a gap,
  // not automatically cutting left or rolling again on every flash.
  if (lane === 1 && random(s) < .05 && openGap(s, car, 0)) {
    car.direction = -1
  }
  car.blink = true
  car.pending = true
  car.merge = flash ? 0 : car.reaction
  car.change = 0
  car.flashed = flash
  car.flashLane = flash ? lane : -1
  car.tight = flash && lane === 0 && car.z < (s.speed - car.speed) / 3.6 * 1.45 + 5
  reserve(s, car)
}

function lights(s, mask, target) {
  const pressed = mask & ~s.previousSignals
  s.previousSignals = mask & (FLASH | BLINK)
  s.flash = Math.max(0, s.flash - 1 / 15)
  if (pressed & FLASH) {
    s.flash = 1
    if (target) signal(s, target, true)
  }
  if (!s.onLeft) s.indicator = false
  else if (pressed & BLINK) s.indicator = !s.indicator
  s.indicatorPhase = s.indicator ? (s.indicatorPhase + 1) % 40 : -1
  if (!s.indicator || !target || target.blink || target.lane !== 0) {
    s.indicatorTarget = null
    s.indicatorTicks = 0
    return
  }
  if (s.indicatorTarget !== target.id) {
    s.indicatorTarget = target.id
    s.indicatorTicks = 0
  }
  if (++s.indicatorTicks >= BLINK_DELAY && openGap(s, target, 1, 0)) signal(s, target, false)
}

// Ramp through six phases, including a ten-second warm-up.
// Only active simulation time matters, never the chosen route or frame rate.
export function trafficPressure(tick) {
  const t = tick / HZ
  if (t <= 10) return 0
  if (t <= 30) return (t - 10) * .008
  if (t <= 60) return .16 + (t - 30) * (.34 / 30)
  if (t <= 90) return .5 + (t - 60) / 120
  if (t <= 120) return .75 + (t - 90) / 200
  if (t <= 180) return .9 + (t - 120) / 600
  return 1
}

// Leave room in the mobile pool for a truck and a two-car block.
function spawn(s, fast, right) {
  if (s.cars.length >= 18) return
  const pressure = trafficPressure(s.tick)
  if (!right || right.z < 360) {
    const truck = random(s) < .36 + .20 * pressure
    const z = (right?.z ?? 350) + (82 - 42 * pressure) + random(s) * (65 - 35 * pressure)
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
  if (s.tick >= 30 * HZ && s.distance >= s.nextPair && fast?.lane !== 0) {
    // The pair is initially side by side. Only the targeted driver
    // attempts to pull clear, and still has to wait for a real opening.
    // Don't hide the pair behind a rapidly closing sports car.
    if (s.cars.some(c => occupies(c, 0) && c.kind !== 'car' && c.z > 130)) return
    const z = (fast?.z ?? 350) + 190
    const lead = addCar(s, 0, z, 139 + random(s) * 18)
    lead.boxed = true
    // Early pairs can be cleared with a quick flash. Later pairs need
    // both a signal and enough braking distance before the gap opens.
    lead.reaction = Math.round(131 + 98 * pressure)
    addCar(s, 1, z + 2, lead.speed)
    s.nextPair = s.distance + 1700 - 850 * pressure + random(s) * (860 - 380 * pressure)
    return
  }
  // A fast exotic runs down the next vehicle very quickly. Give beginners
  // a clear view of that vehicle before asking for a second flash.
  const behindExotic = (fast?.kind === 'sport' || fast?.kind === 'formula') && s.tick < 60 * HZ
  const lane = fast?.lane === 0 && (behindExotic || random(s) < .68 - .12 * pressure) ? 1 : 0
  // Leave a response window once the pair has actually cleared the lane.
  const front = fast?.z ?? 350
  const behindPair = s.cars.some(c => c.boxed && c.z > front - 25)
  const z = front + (93 - 42 * pressure) + random(s) * (52 - 26 * pressure) + (behindPair ? 95 : behindExotic ? 114 : 0)
  addCar(s, lane, z, (lane === 0 ? 136 : 112) + random(s) * 31)
}

function moveTraffic(s) {
  // Process requests serially so two simultaneous arrivals cannot reserve
  // the same gap. The seeded ordering is identical in a leaderboard replay.
  for (const car of s.cars) {
    if (!car.blink) continue
    car.merge++
    if (car.pending) reserve(s, car)
    if (car.pending || car.merge <= car.reaction) continue
    const t = ++car.change / CHANGE_TICKS
    car.x = LANE_WIDTH * (car.lane - car.direction * (1 - smooth(t)))
    if (t >= 1) {
      car.blink = false
      car.direction = 0
      car.boxed = false
    }
  }

  // A driver who is still looking for a slot can pull ahead of a side-by-
  // side neighbour. Follow both lanes during the move, including trucks.
  const next = [null, null, null]
  for (let i = s.cars.length - 1; i >= 0; i--) {
    const car = s.cars[i]
    car.speed = car.cruise + (car.pending ? 18 : 0)
    if (car.pending && !car.boxed) {
      // Match a slower vehicle far enough ahead to tuck in behind it.
      const lead = next[car.lane + car.direction]
      if (lead && lead.z - car.z < 35 && lead.z - car.z >= (car.length + lead.length) / 2 + 6) {
        car.speed = Math.min(car.speed, lead.speed)
      }
    }
    if (car.passed) car.speed = Math.min(car.speed, s.speed)
    for (let lane = 0; lane < 3; lane++) {
      if (!occupies(car, lane)) continue
      const ahead = next[lane]
      if (ahead) {
        const gap = ahead.z - car.z - (car.length + ahead.length) / 2
        car.speed = Math.min(car.speed, ahead.speed + Math.max(0, gap - 12) * 2.4)
      }
      next[lane] = car
    }
  }
  for (const car of s.cars) car.z += (car.speed - s.speed) / KMH_PER_METRE_PER_TICK
}

function byDistance(a, b) {
  return a.z - b.z || a.id - b.id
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
    if (car.flashed && car.flashLane === 0) s.combo = Math.min(8, s.combo + 1)
    const base = car.kind === 'formula' ? 10000 : car.kind === 'sport' ? 5000 : 500
    s.lastGain = (base + (car.tight ? 2000 : 0)) * s.combo
    s.gainTick = s.tick
    s.score += BigInt(s.lastGain)
  }
}

function photograph(s) {
  const r = s.radar
  if (!r || s.distance < r.next) return
  const eligible = s.onLeft && s.speed >= MIN_SCORE_SPEED
  const reply = eligible && r.armed
  const speed = Math.round(s.speed)
  const points = eligible ? speed * (reply ? 20 : 10) : 0
  r.last = { tick: s.tick, at: r.next, speed, points, reply, offLane: !s.onLeft }
  if (!r.best || points > r.best.points || (points === r.best.points && speed > r.best.speed)) r.best = r.last
  r.next += RADAR_GAPS[r.photos % RADAR_GAPS.length]
  r.photos++
  if (reply) r.replies++
  r.armed = false
  r.points += points
  s.score += BigInt(points)
}

export function step(s, mask) {
  if (s.crashed) return s
  s.tick++
  const target = targetAhead(s)
  // Evaluate the press at the position displayed when the input arrived.
  if (s.radar && s.onLeft && (mask & FLASH) && !(s.previousSignals & FLASH)
      && s.radar.next - s.distance <= RADAR_WINDOW) s.radar.armed = true
  drive(s, mask)
  lights(s, mask, target)
  s.cars.sort(byDistance)
  moveTraffic(s)
  const passes = []
  let frontFast = null, frontRight = null
  for (const car of s.cars) {
    if (occupies(car, 2) && (!frontRight || car.z > frontRight.z)) frontRight = car
    if ((occupies(car, 0) || occupies(car, 1)) && (!frontFast || car.z > frontFast.z)) frontFast = car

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
  photograph(s)
  s.cars = s.cars.filter(c => c.z >= -45 && c.z <= 600)
  spawn(s, frontFast, frontRight)
  selectTarget(s)
  return s
}

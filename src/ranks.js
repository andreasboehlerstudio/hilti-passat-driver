import { HZ } from './sim.js'

// Times are active driving seconds. Pauses never advance the physics clock.
export const ranks = [
  [0, 'Probefahrt'],
  [10, 'Praktikant'],
  [30, 'Junior-Vertriebler'],
  [60, 'Außendienstmitarbeiter'],
  [90, 'Gebietsverkaufsleiter'],
  [120, 'Regionalleiter'],
  [180, 'Geschäftsführer der linken Spur'],
  [300, 'HILTI-Legende'],
].map(([seconds, title], level) => ({
  seconds, title, level, lines: ['rang' + level, 'rang' + level + 'b'],
}))

export function rankAt(tick) {
  const seconds = Math.floor(tick / HZ)
  let level = 0
  while (ranks[level + 1]?.seconds <= seconds) level++
  const rank = ranks[level]
  const next = ranks[level + 1]
  const remaining = next ? next.seconds - seconds : 0
  const progress = next ? (seconds - rank.seconds) / (next.seconds - rank.seconds) : 1
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return { rank, next, remaining, progress, time }
}

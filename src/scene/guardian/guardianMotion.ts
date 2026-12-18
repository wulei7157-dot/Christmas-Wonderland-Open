export const STAR_TAP_WINDOW = 1100
export const GUARDIAN_ARRIVAL_SECONDS = 3.32

export type Position = readonly [number, number, number]

interface GiftDimensions {
  x: number
  z: number
  w: number
  h: number
  d: number
}

export function guardianPerch(gifts: GiftDimensions[]): Position {
  const volume = (gift: GiftDimensions) => gift.w * gift.h * gift.d
  const largest = gifts.reduce((previous, current) => volume(current) > volume(previous) ? current : previous)
  return [largest.x - 0.13, 0.015 + largest.h + 0.24, largest.z + largest.d * 0.34]
}

export function createStarSequence() {
  let count = 0
  let latest = -Infinity
  let unlocked = false

  return {
    get pendingTaps() { return unlocked ? 0 : count },
    tap(now: number) {
      if (unlocked) return false
      count = now - latest > STAR_TAP_WINDOW ? 1 : count + 1
      latest = now
      unlocked = count === 3
      return unlocked
    },
    interrupt() { count = 0; latest = -Infinity },
    retry() { unlocked = false; count = 0; latest = -Infinity },
  }
}

function ramp(value: number) {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

function bezier(t: number, start: number, p1: number, p2: number, end: number) {
  const u = 1 - t
  return u ** 3 * start + 3 * u ** 2 * t * p1 + 3 * u * t ** 2 * p2 + t ** 3 * end
}

export function guardianPose(time: number, perch: Position, starHeight: number) {
  const t = ramp((time - 0.36) / (GUARDIAN_ARRIVAL_SECONDS - 0.36))
  const grow = ramp((time - 0.34) / 0.88)
  const flash = time < 0.75 ? Math.sin(Math.PI * Math.max(0, time) / 0.75) ** 0.72 : 0
  return {
    x: bezier(t, 0.10, 4.25, 1.65, perch[0]),
    y: bezier(t, starHeight - 0.70, 3.74, 0.90, perch[1]),
    z: bezier(t, 0.23, 3.28, 3.64, perch[2]),
    height: 0.20 + 1.53 * grow,
    opacity: ramp((time - 0.35) / 0.48),
    lean: 0.15 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI),
    depthBias: 0.095 * ramp((t - 0.64) / 0.36),
    flash,
  }
}

interface GuardianIdlePose {
  lift: number
  scale: number
  tilt: number
}

export function writeGuardianIdlePose(pose: GuardianIdlePose, time: number) {
  const ease = ramp(time / 1.2)
  const phase = time * Math.PI * 2
  pose.lift = ease * (0.025 * Math.sin(phase / 5.6) + 0.005 * Math.sin(phase / 9.3))
  pose.scale = 1 + ease * 0.0055 * Math.sin(phase / 4.4 - 0.45)
  pose.tilt = ease * (0.0075 * Math.sin(phase / 6.8 + 0.52) + 0.0015 * Math.sin(phase / 9.2))
}

export function createGuardianBlink(random = Math.random) {
  const duration = 0.18
  let next = 2.05 + random() * 1.6

  return (time: number) => {
    if (time < next) return 0
    if (time >= next + duration) {
      next = time + 3.1 + random() * 3.4
      return 0
    }
    const progress = (time - next) / duration
    return ramp(progress / 0.38) * (1 - ramp((progress - 0.38) / 0.62))
  }
}

export const openingTimeline = {
  launch: 500,
  arrival: 1800,
  settle: 2300,
  focusPeak: 2250,
  lampsStart: 2120,
  lampsEnd: 3920,
  auroraStart: 3530,
  sceneReady: 4180,
  finish: 4920,
} as const

type OpeningSoundBeat = {
  at: number
  cue: 'openingFlight' | 'openingArrival' | 'openingLamp' | 'ambience'
  semitones?: number
}
export type OpeningSoundPlayer = (beat: OpeningSoundBeat) => void

const { launch, arrival, lampsStart, lampsEnd, auroraStart } = openingTimeline
const lampBeat = (portion: number, semitones: number): OpeningSoundBeat => ({
  at: lampsStart + (lampsEnd - lampsStart) * portion,
  cue: 'openingLamp',
  semitones,
})
const soundBeats: readonly OpeningSoundBeat[] = [
  { at: launch, cue: 'openingFlight' },
  { at: arrival, cue: 'openingArrival' },
  lampBeat(0.16, 0),
  lampBeat(0.38, 2),
  lampBeat(0.59, 4),
  { at: auroraStart, cue: 'ambience' },
  lampBeat(0.87, 7),
]

export function advanceOpeningSound(elapsed: number, next: number, play: OpeningSoundPlayer) {
  while (next < soundBeats.length && soundBeats[next].at <= elapsed) {
    const beat = soundBeats[next++]
    if (beat.cue === 'ambience' || elapsed - beat.at < 180) play(beat)
  }
  return next
}

export interface ScreenPoint { x: number; y: number }
export type TopperProjection = () => ScreenPoint | null
type JourneyPath = readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint]

export const clampUnit = (value: number) => Math.max(0, Math.min(1, value))

export function easeUnit(value: number) {
  const t = clampUnit(value)
  return t * t * (3 - 2 * t)
}

export function journeyPath(source: ScreenPoint, target: ScreenPoint, width: number, height: number): JourneyPath {
  const dx = target.x - source.x, dy = target.y - source.y
  const distance = Math.hypot(dx, dy)
  const perpendicular = distance > 1 ? { x: -dy / distance, y: dx / distance } : { x: 1, y: 0 }
  const bend = Math.min(width * 0.19, 149, 48 + distance * 0.27)
  const control = (along: number, across: number) => ({
    x: Math.max(0, Math.min(width, source.x + dx * along + perpendicular.x * bend * across)),
    y: Math.max(0, Math.min(height, source.y + dy * along + perpendicular.y * bend * across)),
  })
  return [source, control(0.27, 1), control(0.70, 0.74), target]
}

export function flightPoint([start, first, second, end]: JourneyPath, elapsed: number): ScreenPoint {
  const t = easeUnit((elapsed - openingTimeline.launch) / (openingTimeline.arrival - openingTimeline.launch))
  const u = 1 - t
  const a = u ** 3, b = 3 * u * u * t, c = 3 * u * t * t, d = t ** 3
  return {
    x: a * start.x + b * first.x + c * second.x + d * end.x,
    y: a * start.y + b * first.y + c * second.y + d * end.y,
  }
}

export function arrivalGlow(elapsed: number) {
  const sinceArrival = elapsed - openingTimeline.arrival
  const duration = openingTimeline.settle - openingTimeline.arrival
  return easeUnit(sinceArrival / 95) * (1 - easeUnit((sinceArrival - 100) / (duration - 100)))
}

const normal = {
  active: false,
  topper: 1,
  pulse: 0,
  spiral: 1,
  ambient: 1,
  warm: 1,
  lantern: 1,
  aurora: 1,
  motes: 1,
  focus: 0,
}

export type AwakeningFrame = typeof normal

export function awakeningFrame(elapsed: number | null, frame: AwakeningFrame = { ...normal }) {
  if (elapsed === null) {
    if (frame.active) Object.assign(frame, normal)
    return frame
  }
  const { arrival, focusPeak, lampsStart, lampsEnd, sceneReady } = openingTimeline
  const fade = (from: number, to: number) => easeUnit((elapsed - from) / (to - from))
  frame.active = true
  frame.topper = fade(arrival, arrival + 420)
  frame.pulse = arrivalGlow(elapsed)
  frame.spiral = fade(lampsStart, lampsEnd)
  frame.ambient = 0.58 + 0.42 * fade(3070, sceneReady)
  frame.warm = 0.015 + 0.985 * easeUnit(frame.spiral * 0.9 + frame.topper * 0.1)
  frame.lantern = fade(3410, 3980)
  frame.aurora = fade(auroraStart, sceneReady)
  frame.motes = fade(3650, 4160)
  frame.focus = fade(arrival, focusPeak) * (1 - fade(focusPeak, sceneReady))
  return frame
}

export const LAMP_RAMP = 0.09
export const LAMP_DARK = 0.012
export const LAMP_CREST = 2.25

export function lampOrder(index: number, count: number) {
  return (1 - index / Math.max(1, count - 1)) * (1 - LAMP_RAMP)
}

export function lampGain(progress: number, order: number) {
  if (progress === 1) return 1
  const lit = easeUnit((progress - order) / LAMP_RAMP)
  return LAMP_DARK + (1 - LAMP_DARK) * lit + LAMP_CREST * lit * lit * (1 - lit)
}

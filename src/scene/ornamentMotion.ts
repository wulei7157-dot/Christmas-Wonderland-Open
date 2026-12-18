import { Euler } from 'three'
import type { InstancedBufferAttribute, Matrix4 } from 'three'

const turn = Math.PI * 2
const tilt = new Euler()

export function swingProfile(index: number, maxTilt: number) {
  return {
    phase: (index * 2.39996) % turn,
    speed: 0.67 + ((index * 0.618) % 1) * 0.58,
    amplitude: maxTilt * (0.65 + ((index * 0.414) % 1) * 0.35),
  }
}

export function hangingSwing(profile: ReturnType<typeof swingProfile>, time: number) {
  const phase = time * profile.speed + profile.phase
  return time < 0 ? tilt.set(0, 0, 0) : tilt.set(Math.sin(phase) * profile.amplitude, 0, Math.sin(phase * 0.79 + 0.9) * profile.amplitude * 0.55)
}

export function writeHangingRotation(output: Matrix4, rest: Matrix4, pivot: number, x: number, z: number) {
  output.makeRotationFromEuler(tilt.set(x, 0, z))

  // Offset the rotated Y axis so the attachment point stays fixed.
  const axis = output.elements
  output.setPosition(-axis[4] * pivot, (1 - axis[5]) * pivot, -axis[6] * pivot)
  return output.premultiply(rest)
}

export function writeHangingMatrix(output: Matrix4, rest: Matrix4, pivot: number, profile: ReturnType<typeof swingProfile>, time: number) {
  if (time < 0) return output.copy(rest)
  const swing = hangingSwing(profile, time)
  return writeHangingRotation(output, rest, pivot, swing.x, swing.z)
}

export function garlandBrightness(time: number, phase: number, speed: number) {
  return time < 0 ? 1 : 0.95 + 0.05 * Math.sin(phase + speed * time)
}

export function ornamentGlint(time: number, index: number) {
  const interval = 12.5 + index * 2.7
  const sinceGlint = (time - 1.8 - index * 2.45) % interval
  const duration = 0.42
  return sinceGlint > 0 && sinceGlint < duration ? Math.sin(sinceGlint / duration * Math.PI) ** 3 : 0
}

export function updateStarColors(colors: InstancedBufferAttribute, time: number) {
  let changed = false
  for (let i = 0; i < colors.count; i++) {
    const value = Math.fround(1 + 0.52 * ornamentGlint(time, i))
    if (colors.getX(i) === value && colors.getY(i) === value && colors.getZ(i) === value) continue
    colors.setXYZ(i, value, value, value)
    changed = true
  }
  if (changed) colors.needsUpdate = true
}

export interface OrnamentMotion {
  reduceMotion: boolean
  animationTime: { readonly current: number }
}

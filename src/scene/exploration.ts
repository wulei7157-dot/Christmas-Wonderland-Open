type GroundPoint = { x: number; z: number }

export function joystick(dx: number, dy: number): [number, number] {
  const length = Math.hypot(dx, dy)
  if (length <= 10) return [0, 0]
  const gain = Math.min(1, (length - 10) / 38) / length
  return [dx * gain, -dy * gain]
}

// Integrate exponential acceleration over the whole frame, including key release.
export function walk(p: GroundPoint, v: GroundPoint, right: number, forward: number, yaw: number, dt: number) {
  const speed = 3.6 / Math.max(1, Math.hypot(right, forward))
  const x = (right * Math.cos(yaw) - forward * Math.sin(yaw)) * speed
  const z = (-right * Math.sin(yaw) - forward * Math.cos(yaw)) * speed
  const blend = 1 - Math.exp(-12 * dt)
  let dx = x * dt + (v.x - x) * blend / 12
  let dz = z * dt + (v.z - z) * blend / 12
  v.x += (x - v.x) * blend
  v.z += (z - v.z) * blend
  if (Math.hypot(v.x, v.z) < .001) v.x = v.z = 0

  // Fade only the outward component so the visitor can slide along the edge.
  if (dx > 0) dx *= Math.min(1, 4.5 - p.x)
  if (dz < 0) dz *= Math.min(1, 6.5 + p.z)
  const radius = Math.hypot(p.x, p.z)
  const outward = dx * p.x + dz * p.z
  if (radius > 6.7 && outward > 0) {
    const slow = (radius - 6.7) * outward / (radius * radius)
    dx -= slow * p.x
    dz -= slow * p.z
  }
  // With the minimum orbit radius of 10.61, leave room for the central tree.
  const scale = Math.max(1, Math.hypot(p.x + dx, p.z + dz) / 7.7)
  p.x = (p.x + dx) / scale
  p.z = (p.z + dz) / scale
}

// Conservative camera clearance around the sleigh, snowman and benches.
export function eyeFloor(x: number, z: number) {
  return Math.max(.92,
    2.3 - Math.max(0, Math.hypot(x + 3.9, z - 8.53) - 1.65),
    1.95 - Math.max(0, Math.hypot(x + 6.59, z - 2.79) - .75),
    1.35 - Math.max(0, Math.hypot(x + 6.38, z - 7.25) - 1.3),
    1.35 - Math.max(0, Math.hypot(x - 3.33, z - 1.26) - 1.3))
}

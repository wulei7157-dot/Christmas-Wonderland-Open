export const secretGift = { x: -7.37, z: -2.18, w: .39, h: .31, d: .35, angle: .42 }

export const secretClaws = [
  { x: -2.86, z: .35, heading: -2.12, strength: .76 },
  { x: -3.30, z: .01, heading: -1.89, strength: .82 },
  { x: -3.94, z: -.05, heading: -2.04, strength: .69 },
  { x: -4.52, z: -.52, heading: -1.71, strength: .87 },
  { x: -5.18, z: -.53, heading: -1.85, strength: .78 },
  { x: -5.79, z: -.99, heading: -2.07, strength: .91 },
  { x: -6.46, z: -1.24, heading: -1.96, strength: .74 },
  { x: -6.95, z: -1.79, heading: -2.16, strength: .83 },
]

export function withinSecretReach(eye: { x: number; y: number; z: number }, ground: number) {
  // The camera trails the exploration center at the existing orbit distance.
  return Math.hypot(eye.x - secretGift.x, eye.y - ground, eye.z - secretGift.z) < 13.8
}

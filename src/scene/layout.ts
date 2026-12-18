export const TAU = Math.PI * 2
export const CROWN_Y = 5.53

export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296
  }
}

export function branchRadius(height: number) {
  const t = Math.min(1, Math.max(0, (height - 1.04) / (CROWN_Y - 1.04)))
  const skirt = 0.79 + 0.21 * Math.min(1, Math.max(0, (height - 0.63) / 0.6))
  return 2.05 * skirt * (1 - t) ** 0.85 + 0.025
}

export function garlandPoint(progress: number) {
  const angle = 0.15 + progress * TAU * 6.35
  const y = 0.91 + progress * 4.39 + Math.sin(angle * 1.8) * 0.045
  const radius = branchRadius(y) - 0.005 + Math.sin(angle * 2.6) * 0.057
  return { angle, y, radius, x: Math.cos(angle) * radius, z: Math.sin(angle) * radius }
}

export function bulbLayout(count: number) {
  const random = seededRandom(2781)
  return Array.from({ length: count }, (_, index) => {
    const location = garlandPoint((index + 0.12 + random() * 0.76) / count)
    return { ...location, size: 0.017 + random() ** 1.3 * 0.019, tint: random() }
  })
}

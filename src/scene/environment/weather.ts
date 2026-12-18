export type EnvironmentMotion = { compact: boolean; animationTime: { readonly current: number } }

export const snowLayers = [
  { size: [0.043, 0.077], speed: [1.02, 1.65], strength: [0.22, 0.39], radius: [4.1, 8.9] },
  { size: [0.023, 0.051], speed: [0.34, 0.78], strength: [0.34, 0.72], radius: [3.0, 18.7] },
  { size: [0.013, 0.031], speed: [0.11, 0.27], strength: [0.20, 0.44], radius: [20.0, 44.0] },
] as const

export function snowBudget(compact: boolean) {
  return compact ? [10, 164, 44] as const : [18, 307, 92] as const
}

export function gustStrength(time: number) {
  if (time < 14) return 0
  const progress = ((time - 14) % 39) / 4.6
  return progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) ** 2 : 0
}

export function meteorDelay(first: boolean, chance: number) {
  return first ? 13 + chance * 11 : 33 + chance * 31
}

function smooth(progress: number) {
  const t = Math.min(1, Math.max(0, progress))
  return t * t * (3 - 2 * t)
}

export function meteorVisibility(progress: number) {
  return smooth(progress / 0.13) * (1 - smooth((progress - 0.48) / 0.52))
}

export type ScreenBounds = { left: number; right: number; top: number; bottom: number }

export function meteorHasClearance(x0: number, y0: number, x1: number, y1: number, margin: number, areas: readonly ScreenBounds[]) {
  const left = Math.min(x0, x1) - margin
  const right = Math.max(x0, x1) + margin
  const top = Math.min(y0, y1) - margin
  const bottom = Math.max(y0, y1) + margin
  return areas.every((area) => right < area.left || left > area.right || bottom < area.top || top > area.bottom)
}

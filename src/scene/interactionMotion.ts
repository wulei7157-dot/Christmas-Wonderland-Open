interface Tap {
  pointer: number
  x: number
  y: number
  target: string
  tolerance: number
}

export function createTapTracker() {
  const pointers = new Set<number>()
  let tap: Tap | null = null

  function move(pointer: number, x: number, y: number) {
    if (!tap || tap.pointer !== pointer) return false
    if ((x - tap.x) ** 2 + (y - tap.y) ** 2 <= tap.tolerance ** 2) return true
    tap = null
    return false
  }

  function cancel(pointer: number) {
    pointers.delete(pointer)
    if (tap?.pointer === pointer) tap = null
  }

  return {
    begin(pointer: number, x: number, y: number, target: string | null, touch: boolean) {
      pointers.add(pointer)
      tap = pointers.size === 1 && target ? { pointer, x, y, target, tolerance: touch ? 10 : 6 } : null
    },
    move,
    end(pointer: number, x: number, y: number, target: string | null) {
      const clicked = move(pointer, x, y) && tap?.target === target ? target : null
      cancel(pointer)
      return clicked
    },
    cancel,
    reset() { pointers.clear(); tap = null },
  }
}

function ramp(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export const GIFT_REVEAL_SECONDS = 1.32
export const GIFT_CLOSE_SECONDS = 0.56

export function giftPose(time: number) {
  return {
    shake: 0.092 * Math.sin(time * 42) * (1 - ramp(time / 0.3)),
    lid: 1.93 * ramp((time - 0.23) / 0.77),
    light: ramp((time - 0.37) / 0.52),
    burst: Math.min(1, Math.max(0, (time - 0.47) / 0.85)),
  }
}

export function bellDisplacement(time: number, initial: number, amplitude: number, index: number) {
  if (time >= 2.85) return 0
  const phase = time * (10.4 + (index % 4) * 0.66)
  const decay = Math.exp(-2.45 * time) * (1 - ramp((time - 2.35) / 0.5))
  return (initial * Math.cos(phase) + amplitude * Math.sin(phase)) * decay
}

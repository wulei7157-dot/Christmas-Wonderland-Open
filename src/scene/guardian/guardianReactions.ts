type Reaction = 'greeting' | 'surprised' | 'happy'
type SceneReaction = { kind: 'surprised' } | { kind: 'happy'; giftIndex: number }

export function createGuardianReactionEvents() {
  const listeners = new Set<(event: SceneReaction) => void>()
  return {
    emit(event: SceneReaction) {
      for (const listener of listeners) listener(event)
    },
    subscribe(listener: (event: SceneReaction) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export type GuardianReactionEvents = ReturnType<typeof createGuardianReactionEvents>

const reactions = {
  greeting: { duration: 0.64, peak: 0.18, lift: 0.051, scale: 0.034, tilt: -0.029, glow: 0.25 },
  surprised: { duration: 0.72, peak: 0.11, lift: 0.086, scale: -0.016, tilt: 0.073, glow: -0.52 },
  happy: { duration: 1.05, peak: 0.24, lift: 0.113, scale: 0.022, tilt: 0.068, glow: 0.49 },
} as const

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export function createGuardianReactionPlayer() {
  const neutral = { lift: 0, scale: 1, tilt: 0, glow: 0 }
  const pose = { ...neutral }
  const previous = { ...neutral }
  let active: Reaction | null = null
  let elapsed = 0
  let direction = 1

  function reset() {
    if (active) {
      active = null
      Object.assign(pose, neutral)
    }
    return pose
  }

  return {
    pose,
    reset,
    trigger(kind: Reaction, tiltDirection = 1) {
      if (active === kind) return false
      Object.assign(previous, pose)
      active = kind
      elapsed = 0
      direction = tiltDirection
      return true
    },
    advance(delta: number) {
      if (!active) return pose
      elapsed += delta
      const beat = reactions[active]
      if (elapsed >= beat.duration) return reset()

      const pulse = smooth(elapsed / beat.peak) * (1 - smooth((elapsed - beat.peak) / (beat.duration - beat.peak)))
      const blend = smooth(elapsed / 0.12)
      const remaining = 1 - blend
      pose.lift = previous.lift * remaining + beat.lift * pulse * blend
      pose.scale = previous.scale * remaining + (1 + beat.scale * pulse) * blend
      pose.tilt = previous.tilt * remaining + beat.tilt * direction * pulse * blend
      pose.glow = previous.glow * remaining + beat.glow * pulse * blend
      return pose
    },
  }
}

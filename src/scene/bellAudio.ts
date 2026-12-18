const modes = [
  { hz: 810, level: 0.137, decay: 0.39, phase: 0.04 },
  { hz: 1219, level: 0.119, decay: 0.32, phase: 0.28 },
  { hz: 1637, level: 0.069, decay: 0.25, phase: 0.67 },
  { hz: 2028, level: 0.079, decay: 0.21, phase: 1.04 },
  { hz: 2583, level: 0.039, decay: 0.115, phase: 0.18 },
  { hz: 3524, level: 0.025, decay: 0.059, phase: 0.8 },
  { hz: 1644, level: 0.022, decay: 0.27, phase: 1.85 },
]

const pitches = [1, 1.115, 0.945, 1.25, 0.89, 1.055, 1.18]

export function synthesizeBell(sampleRate: number) {
  const buffer = new Float32Array(Math.ceil(1.42 * sampleRate))
  for (const mode of modes) {
    if (mode.hz >= sampleRate * 0.47) continue
    const step = Math.PI * 2 * mode.hz / sampleRate
    const damping = Math.exp(-1 / (sampleRate * mode.decay))
    let level = mode.level
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] += Math.sin(i * step + mode.phase) * level
      level *= damping
    }
  }
  const roomDelay = Math.round(sampleRate * 0.022)
  for (let i = buffer.length - 1; i >= 0; i--) {
    const t = i / sampleRate
    const attack = 1 - Math.exp(-t / 0.0018)
    const tail = Math.min(1, (buffer.length - 1 - i) / (sampleRate * 0.24))
    const reflection = i > roomDelay ? buffer[i - roomDelay] * 0.086 : 0
    buffer[i] = (buffer[i] + reflection) * attack * tail
  }
  return buffer
}

export function bellPlaybackRate(index: number) { return pitches[index % pitches.length] }

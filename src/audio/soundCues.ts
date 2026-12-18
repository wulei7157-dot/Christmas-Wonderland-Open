interface CueRecipe {
  seconds: number
  attack?: number
  decay?: number
  notes: readonly (readonly [start: number, midi: number, level: number, endMidi?: number])[]
}

const cues = {
  gift: { seconds: 0.96, notes: [[0, 72, 0.22], [0.096, 76, 0.18], [0.183, 79, 0.16], [0.29, 84, 0.095]] },
  arrival: { seconds: 1.31, notes: [[0, 69, 0.12], [0.092, 76, 0.18], [0.195, 81, 0.16], [0.32, 83, 0.12], [0.432, 88, 0.08]] },
  greeting: { seconds: 0.43, notes: [[0, 81, 0.16], [0.09, 86, 0.127]] },
  openingStart: { seconds: 0.38, attack: 0.013, decay: 9.1, notes: [[0, 78, 0.18], [0.064, 86, 0.095]] },
  openingFlight: { seconds: 0.74, attack: 0.093, decay: 4.6, notes: [[0, 74, 0.14, 81], [0.12, 81, 0.064, 86]] },
  openingArrival: { seconds: 0.88, attack: 0.024, decay: 4.8, notes: [[0, 74, 0.25], [0.016, 81, 0.115], [0.034, 90, 0.038]] },
  openingLamp: { seconds: 0.50, attack: 0.012, decay: 8.2, notes: [[0, 74, 0.16]] },
} as const satisfies Record<string, CueRecipe>

export type SoundCue = keyof typeof cues
export type OpeningCue = Extract<SoundCue, `opening${string}`>

// Mix in the original order. If playback wins the race it consumes only the remaining notes.
export function prepareCue(context: AudioContext, name: SoundCue) {
  const { seconds, notes, attack: attackSeconds = name === 'greeting' ? 0.011 : 0.016,
    decay = name === 'greeting' ? 10.4 : 5.9 }: CueRecipe = cues[name]
  const rate = context.sampleRate
  let buffer: AudioBuffer | undefined
  let next = 0
  function mixNext() {
    if (next >= notes.length) return
    buffer ??= context.createBuffer(2, Math.ceil(seconds * rate), rate)
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
    const index = next++
    const [start, midi, level, endMidi = midi] = notes[index]
    const position = Math.round(start * rate)
    const phase = Math.PI * 2 * 440 * 2 ** ((midi - 69) / 12) / rate
    const sweep = (2 ** ((endMidi - midi) / 12) - 1) / (2 * (seconds - start))
    const pan = index % 2 ? 0.56 : 0.69
    const reflection = Math.round((0.051 + index * 0.006) * rate)
    for (let i = 0; i < left.length - position; i++) {
      const time = i / rate
      const attack = Math.min(1, time / attackSeconds)
      const fade = Math.min(1, (left.length - position - i) / (rate * 0.15))
      const sustain = Math.exp(-time * decay)
      const angle = phase * i * (1 + sweep * time)
      const overtone = Math.sin(angle * 2.013) * 0.19 * Math.exp(-time * 13.0)
      const sample = (Math.sin(angle) * sustain + overtone) * level * attack * attack * fade
      left[position + i] += sample * pan
      right[position + i] += sample * (1.2 - pan)
      const echo = position + i + reflection
      if (echo < left.length) {
        const tail = Math.min(1, (left.length - echo) / (rate * 0.1))
        left[echo] += sample * 0.12 * tail
        right[echo] += sample * 0.15 * tail
      }
    }
  }
  return {
    steps: notes.map(() => mixNext),
    finish() {
      while (next < notes.length) mixNext()
      return buffer!
    },
  }
}

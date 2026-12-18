import { mkdir, writeFile } from 'node:fs/promises'

const directory = new URL('../src/audio/assets/', import.meta.url)
const sampleRate = 24000
const tau = Math.PI * 2

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function stereo(seconds) {
  const frames = Math.round(seconds * sampleRate)
  return [new Float32Array(frames), new Float32Array(frames)]
}

function encodeWave(channels, peakTarget) {
  const frames = channels[0].length
  let peak = 0
  for (const channel of channels) for (const value of channel) peak = Math.max(peak, Math.abs(value))
  const bytes = frames * 4
  const wave = Buffer.alloc(44 + bytes)
  wave.write('RIFF', 0)
  wave.writeUInt32LE(36 + bytes, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(2, 22)
  wave.writeUInt32LE(sampleRate, 24)
  wave.writeUInt32LE(sampleRate * 4, 28)
  wave.writeUInt16LE(4, 32)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(bytes, 40)
  const gain = peakTarget / peak * 32767
  for (let i = 0; i < frames; i++) {
    wave.writeInt16LE(Math.round(channels[0][i] * gain), 44 + i * 4)
    wave.writeInt16LE(Math.round(channels[1][i] * gain), 46 + i * 4)
  }
  return wave
}

// Quiet Snowfall, an original sixteen-bar instrumental. Offsets are beats, pitches are MIDI notes.
const score = [
  [[50, 57, 64, 66], [[0.44, 81], [1.36, 78], [2.74, 76], [3.31, 74]]],
  [[49, 57, 64, 69], [[0.28, 76], [1.43, 73], [3.15, 76]]],
  [[47, 54, 62, 69], [[0.56, 79], [1.55, 78], [2.41, 74]]],
  [[43, 55, 62, 66], [[0.40, 71], [1.31, 74], [2.57, 78], [3.38, 76]]],
  [[52, 59, 62, 67], [[0.14, 74], [1.75, 79], [2.72, 76]]],
  [[42, 57, 62, 66], [[0.40, 78], [1.71, 74], [3.06, 69]]],
  [[43, 55, 62, 69], [[0.27, 71], [1.33, 76], [2.50, 74], [3.34, 71]]],
  [[45, 57, 64, 73], [[0.52, 73], [1.97, 69]]],
  [[50, 57, 61, 66], [[0.40, 78], [1.18, 81], [2.47, 85], [3.46, 83]]],
  [[54, 57, 61, 64], [[0.27, 81], [1.53, 78], [2.63, 76]]],
  [[43, 55, 62, 69], [[0.54, 79], [1.61, 81], [2.89, 74]]],
  [[47, 54, 62, 69], [[0.42, 78], [1.61, 76], [2.59, 74], [3.32, 71]]],
  [[52, 59, 62, 67], [[0.34, 76], [1.36, 79], [2.63, 78], [3.36, 76]]],
  [[45, 57, 62, 67], [[0.38, 74], [1.56, 71], [2.76, 69]]],
  [[50, 57, 64, 66], [[0.34, 74], [1.58, 78], [2.73, 76]]],
  [[45, 57, 61, 64], [[0.42, 73], [1.75, 71], [2.57, 69]]],
]

function renderMusic() {
  const beat = 60 / 67
  const dry = stereo(score.length * 4 * beat)
  const length = dry[0].length
  const random = randomSequence(45312)

  function note(when, midi, level, lead) {
    const start = Math.round((when + (random() - 0.5) * 0.028) * sampleRate)
    const hz = 440 * 2 ** ((midi - 69) / 12)
    const pan = Math.max(-0.32, Math.min(0.32, (midi - 64) * 0.013 + (random() - 0.5) * 0.14))
    const left = Math.sqrt((1 - pan) * 0.5), right = Math.sqrt((1 + pan) * 0.5)
    const gain = level * (0.91 + random() * 0.17)
    const modes = lead
      ? [[1, 1, 0.97], [2.002, 0.21, 0.33], [3.006, 0.069, 0.17], [4.18, 0.065, 0.12], [6.43, 0.023, 0.072]]
      : [[1, 1, 1.40], [2.001, 0.23, 0.49], [3.003, 0.065, 0.19], [4.011, 0.033, 0.10]]
    const duration = Math.round((lead ? 3.4 : 4.1) * sampleRate)
    for (const [ratio, weight, decay] of modes) {
      if (hz * ratio > sampleRate * 0.45) continue
      const step = tau * hz * ratio / sampleRate
      const damping = Math.exp(-1 / (decay * sampleRate))
      let amplitude = gain * weight
      for (let i = 0; i < duration; i++) {
        const rise = Math.min(1, i / (lead ? 240 : 480))
        const release = Math.min(1, (duration - i) / (sampleRate * 0.58))
        const detuned = Math.sin(step * i * (lead ? 1.0014 : 1.00065))
        const sample = (Math.sin(step * i) + detuned * 0.15) * amplitude * rise * rise * release
        const index = (start + i + length) % length
        dry[0][index] += sample * left
        dry[1][index] += sample * right
        amplitude *= damping
      }
    }
  }

  for (let bar = 0; bar < score.length; bar++) {
    const [chord, melody] = score[bar]
    const time = bar * 4 * beat
    note(time + beat * 0.012, chord[0], 0.42, false)
    note(time + beat * 0.53, chord[1], 0.19, false)
    note(time + beat * 1.17, chord[2], 0.22, false)
    note(time + beat * 2.12, chord[3], 0.18, false)
    if (bar % 4 !== 3) note(time + beat * 3.21, chord[2], 0.128, false)
    for (const [index, [offset, midi]] of melody.entries()) {
      const level = (index === 0 ? 0.62 : index === 3 ? 0.44 : 0.53) * (bar >= 8 && bar < 13 ? 1.04 : 1)
      note(time + offset * beat, midi, level, true)
    }
  }

  const room = dry.map((channel) => channel.slice())
  const taps = [0.037, 0.069, 0.109, 0.151, 0.213, 0.289, 0.367, 0.465, 0.573, 0.681]
  for (const [tap, lag] of taps.entries()) {
    const shift = Math.round(lag * sampleRate)
    const gain = 0.095 * Math.exp(-lag * 2.35) * (tap % 4 === 1 ? -0.76 : 1)
    for (let channel = 0; channel < 2; channel++) {
      const input = dry[tap % 3 === 0 ? channel : 1 - channel]
      const offset = shift + channel * (24 + tap * 7)
      let soft = 0
      for (let i = -128; i < length; i++) {
        soft += 0.24 * (input[(i - offset + length) % length] - soft)
        if (i >= 0) room[channel][i] += gain * soft
      }
    }
  }
  return encodeWave(room, 0.48)
}

function renderWind() {
  const wind = stereo(28)
  const length = wind[0].length
  const random = randomSequence(897341)
  const grains = [new Float32Array(length), new Float32Array(length)]
  for (let i = 0; i < length; i++) {
    grains[0][i] = random() * 2 - 1
    grains[1][i] = random() * 2 - 1
  }
  let low = 0, mid = 0, high = 0, side = 0
  for (let i = -sampleRate; i < length; i++) {
    const index = (i + length) % length
    const sample = grains[0][index]
    low += 0.015 * (sample - low)
    mid += 0.070 * (sample - mid)
    high += 0.145 * (sample - high)
    side += 0.042 * (grains[1][index] - side)
    const angle = tau * index / length
    const ebb = 0.73 + 0.12 * Math.sin(angle * 2 + 0.2) + 0.083 * Math.sin(angle * 3 - 0.83) + 0.05 * Math.cos(angle * 7)
    const breeze = (mid - low + (high - mid) * (0.19 + 0.12 * Math.sin(angle * 3))) * ebb
    if (i >= 0) {
      wind[0][i] = breeze + side * 0.17
      wind[1][i] = breeze - side * 0.17
    }
  }
  return encodeWave(wind, 0.20)
}

await mkdir(directory, { recursive: true })
await writeFile(new URL('quiet-snowfall.wav', directory), renderMusic())
await writeFile(new URL('winter-breeze.wav', directory), renderWind())

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { defaultSoundSettings, readSoundSettings, writeSoundSettings } from '../src/audio/soundSettings.ts'

test('sound preferences keep ambience off on first load and recover from corrupt storage', () => {
  assert.deepEqual(defaultSoundSettings, { music: false, wind: false, effects: true, volume: 0.8, muted: false })
  assert.deepEqual(readSoundSettings({ getItem: () => '{not-json' }), defaultSoundSettings)
  assert.deepEqual(readSoundSettings({ getItem: () => '{"music":"true","wind":true,"volume":9,"muted":true}' }), {
    ...defaultSoundSettings, wind: true, volume: 1, muted: true,
  })
})

test('sound settings round-trip and tolerate unavailable storage', () => {
  let value = null
  const storage = { getItem: () => value, setItem: (_, data) => { value = data } }
  const settings = { music: true, wind: true, effects: false, volume: 0.36, muted: true }
  writeSoundSettings(storage, settings)
  assert.deepEqual(readSoundSettings(storage), settings)
  assert.doesNotThrow(() => writeSoundSettings({ setItem: () => { throw new Error('private browsing') } }, settings))
})

for (const [file, minimumSeconds] of [['quiet-snowfall.wav', 50], ['winter-breeze.wav', 20]]) {
  test(`${file} is a quiet, seamless local PCM loop`, async () => {
    const wave = await readFile(new URL(`../src/audio/assets/${file}`, import.meta.url))
    assert.equal(wave.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wave.toString('ascii', 8, 12), 'WAVE')
    assert.equal(wave.readUInt16LE(22), 2)
    const frames = (wave.length - 44) / 4
    assert.ok(frames / wave.readUInt32LE(24) >= minimumSeconds)
    for (const channel of [0, 2]) {
      assert.ok(Math.abs(wave.readInt16LE(44 + channel) - wave.readInt16LE(wave.length - 4 + channel)) < 1000)
    }
    let peak = 0, energy = 0
    for (let offset = 44; offset < wave.length; offset += 8) {
      const sample = wave.readInt16LE(offset) / 32768
      peak = Math.max(peak, Math.abs(sample))
      energy += sample ** 2
    }
    assert.ok(peak > 0.08 && peak < 0.65)
    assert.ok(Math.sqrt(energy / Math.ceil(frames / 2)) > 0.017)
  })
}

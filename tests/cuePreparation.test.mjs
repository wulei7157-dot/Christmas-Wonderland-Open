import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareCue } from '../src/audio/soundCues.ts'

test('a cue requested mid-warmup finishes once and later idle work cannot remix it', () => {
  for (const [name, sample] of [['gift', 0.010306483], ['arrival', 0.009740826], ['greeting', -0.002091241]]) {
    let allocations = 0
    const context = {
      sampleRate: 48000,
      createBuffer(count, size) {
        allocations++
        const channels = Array.from({length: count}, () => new Float32Array(size))
        return { getChannelData: channel => channels[channel] }
      },
    }
    const cue = prepareCue(context, name)
    assert.equal(allocations, 0)
    cue.steps[0]()
    const buffer = cue.finish()
    const expected = buffer.getChannelData(0).slice()
    assert.ok(Math.abs(expected[16001] - sample) < 1e-7)
    for (const step of cue.steps) step()
    assert.equal(cue.finish(), buffer)
    assert.equal(allocations, 1)
    assert.deepEqual(buffer.getChannelData(0), expected)
  }
})

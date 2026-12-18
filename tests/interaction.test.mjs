import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createTapTracker, giftPose, bellDisplacement } from '../src/scene/interactionMotion.ts'
import { synthesizeBell } from '../src/scene/bellAudio.ts'

test('pickable presses tolerate jitter but a drag back to the start is still a drag', () => {
  const tracker = createTapTracker()
  tracker.begin(1, 10, 20, 'gift', false)
  assert.equal(tracker.move(1, 13, 20), true)
  assert.equal(tracker.end(1, 13, 20, 'gift'), 'gift')
  tracker.begin(1, 10, 20, 'bell', false)
  assert.equal(tracker.move(1, 90, 20), false)
  assert.equal(tracker.end(1, 10, 20, 'bell'), null)
  tracker.begin(1, 10, 20, 'bell', false)
  assert.equal(tracker.end(1, 10, 20, 'gift'), null)
})

test('a second finger or cancellation cannot activate an object', () => {
  const tracker = createTapTracker()
  tracker.begin(1, 10, 20, 'gift', true)
  tracker.begin(2, 12, 22, null, true)
  assert.equal(tracker.end(2, 12, 22, null), null)
  assert.equal(tracker.end(1, 10, 20, 'gift'), null)
  tracker.begin(3, 1, 1, 'gift', true)
  tracker.cancel(3)
  assert.equal(tracker.end(3, 1, 1, 'gift'), null)
})

test('gift starts closed, opens before it glows, and releases a finite burst', () => {
  assert.equal(giftPose(0).lid, 0)
  assert.ok(Math.abs(giftPose(0.12).shake) > 0)
  assert.ok(giftPose(0.35).lid > 0)
  assert.equal(giftPose(0.35).light, 0)
  assert.ok(giftPose(0.85).light > 0.7)
  assert.equal(giftPose(2).burst, 1)
})

test('bell retriggers at the previous angle and settles back to its mount', () => {
  assert.equal(bellDisplacement(0, 0.1, 0.28, 0), 0.1)
  const displaced = bellDisplacement(0.16, 0, 0.3, 0)
  assert.ok(Math.abs(displaced) > 0.05)
  assert.equal(bellDisplacement(0, displaced, 0.3, 2), displaced)
  assert.ok(Math.abs(bellDisplacement(3, 0.1, 0.28, 0)) < 0.001)
})

test('the synthesized bell has a clear bounded strike and a fading tail', () => {
  const rate = 24_000
  const samples = synthesizeBell(rate)
  const rms = (start, end) => Math.sqrt(samples.slice(start * rate, end * rate).reduce((sum, sample) => sum + sample * sample, 0) / ((end - start) * rate))
  assert.equal(samples[0], 0)
  assert.ok(samples.every((value) => Number.isFinite(value) && Math.abs(value) < 0.65))
  assert.ok(rms(0.02, 0.10) > 0.04)
  assert.ok(rms(0.02, 0.10) > 8 * rms(1.2, 1.3))
  assert.ok(Math.abs(samples.at(-1)) < 0.0001)
})

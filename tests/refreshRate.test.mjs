import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceOpeningSound, openingTimeline } from '../src/openingTimeline.ts'
import { giftPose, bellDisplacement } from '../src/scene/interactionMotion.ts'
import { garlandBrightness } from '../src/scene/ornamentMotion.ts'
import { guardianPose } from '../src/scene/guardian/guardianMotion.ts'
import { createGuardianReactionPlayer } from '../src/scene/guardian/guardianReactions.ts'

function sample(hz) {
  const beats = [], samples = []
  const reaction = createGuardianReactionPlayer()
  reaction.trigger('happy')
  let cursor = 0, elapsed = 0
  for (let frame = 1; elapsed * 1000 < openingTimeline.finish; frame++) {
    elapsed += 1 / hz
    cursor = advanceOpeningSound(elapsed * 1000, cursor, beat => beats.push(beat))
    const pose = reaction.advance(1 / hz)
    if (frame % (hz / 10) === 0) {
      samples.push([pose.lift, giftPose(elapsed).lid, bellDisplacement(elapsed, 0, 0.3, 1),
        garlandBrightness(elapsed, 0.7, 1), guardianPose(elapsed, [1, 0, 2], 6).height])
    }
  }
  assert.ok(elapsed * 1000 < openingTimeline.finish + 1000 / hz)
  return { beats, samples }
}

test('60, 90 and 120 Hz time steps preserve opening cues and motion at equal wall times', () => {
  const baseline = sample(60)
  assert.ok(baseline.beats.length > 0)
  for (const hz of [90, 120]) {
    const { beats, samples } = sample(hz)
    assert.deepEqual(beats, baseline.beats)
    assert.equal(samples.length, baseline.samples.length)
    samples.forEach((pose, i) => pose.forEach((value, j) => {
      assert.ok(Math.abs(value - baseline.samples[i][j]) < 1e-7, `${hz} Hz at sample ${i}, channel ${j}`)
    }))
  }
})

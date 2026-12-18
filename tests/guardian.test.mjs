import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGuardianBlink, createStarSequence, guardianPerch, guardianPose, GUARDIAN_ARRIVAL_SECONDS, STAR_TAP_WINDOW, writeGuardianIdlePose } from '../src/scene/guardian/guardianMotion.ts'
import { gifts } from '../src/scene/giftLayout.ts'

test('the star unlocks once on the third consecutive timely tap', () => {
  const taps = createStarSequence()
  assert.equal(taps.tap(0), false)
  assert.equal(taps.tap(200), false)
  assert.equal(taps.tap(490), true)
  assert.equal(taps.tap(620), false)
  taps.interrupt()
  assert.equal(taps.tap(820), false)
})

test('a pause and an intervening scene gesture reset the combination', () => {
  const taps = createStarSequence()
  taps.tap(0)
  taps.tap(40)
  assert.equal(taps.tap(60 + STAR_TAP_WINDOW), false)
  taps.tap(100 + STAR_TAP_WINDOW)
  taps.interrupt()
  assert.equal(taps.tap(130 + STAR_TAP_WINDOW), false)
  assert.equal(taps.tap(175 + STAR_TAP_WINDOW), false)
  assert.equal(taps.tap(230 + STAR_TAP_WINDOW), true)
})

test('the star flashes before the guardian sweeps forward and reaches the gift', () => {
  const perch = guardianPerch(gifts)
  assert.ok(perch[1] > gifts[0].h && Math.abs(perch[0] - gifts[0].x) < gifts[0].w / 2)
  assert.ok(Math.abs(perch[2] - gifts[0].z) < gifts[0].d / 2)
  const flash = guardianPose(0.18, perch, 5.86)
  assert.ok(flash.flash > 0.6 && flash.opacity === 0)
  const arc = guardianPose(1.5, perch, 5.86)
  assert.ok(arc.x > 0.5 && arc.z > 1.5 && arc.opacity > 0.8)
  const rest = guardianPose(GUARDIAN_ARRIVAL_SECONDS, perch, 5.86)
  assert.deepEqual([rest.x, rest.y, rest.z], perch)
  assert.equal(rest.flash, 0)
  assert.equal(rest.opacity, 1)
})

test('the idle blink starts open, closes briefly and returns to open', () => {
  const blink = createGuardianBlink(() => 0.5)
  const samples = Array.from({ length: 440 }, (_, i) => blink(i / 100))
  assert.equal(samples[0], 0)
  assert.ok(Math.max(...samples) > 0.95)
  assert.ok(samples.filter(Boolean).length < 29)
  assert.equal(samples.at(-1), 0)
})

test('the idle pose eases in from the landing pose and stays close to the perch', () => {
  const pose = {}
  writeGuardianIdlePose(pose, 0)
  assert.deepEqual(pose, { lift: 0, scale: 1, tilt: 0 })
  writeGuardianIdlePose(pose, 1 / 120)
  assert.ok(Math.abs(pose.lift) < 0.0001 && Math.abs(pose.tilt) < 0.0001)
  const rows = Array.from({ length: 1201 }, (_, index) => {
    writeGuardianIdlePose(pose, index / 60)
    return { ...pose }
  })
  const lifts = rows.map(({ lift }) => lift)
  const scales = rows.map(({ scale }) => scale)
  const tilts = rows.map(({ tilt }) => tilt)
  assert.ok(Math.max(...lifts) > 0.023 && Math.min(...lifts) < -0.023)
  assert.ok(lifts.every((lift) => Math.abs(lift) <= 0.03))
  assert.ok(Math.max(...scales) > 1.004 && Math.min(...scales) < 0.996)
  assert.ok(scales.every((scale) => Math.abs(scale - 1) <= 0.006))
  assert.ok(Math.max(...tilts) > 0.006 && Math.min(...tilts) < -0.006)
  assert.ok(tilts.every((tilt) => Math.abs(tilt) < 0.0095))
})

test('consecutive blinks have different intervals and a skipped frame leaves the eyes open', () => {
  const choices = [0.2, 0.92, 0.25]
  const blink = createGuardianBlink(() => choices.shift() ?? 0.5)
  const closes = []
  let wasClosing = false
  for (let frame = 0; frame < 1600; frame++) {
    const time = frame / 100
    const closing = blink(time) > 0.85
    if (closing && !wasClosing) closes.push(time)
    wasClosing = closing
  }
  assert.ok(closes.length >= 3)
  assert.ok(Math.abs((closes[1] - closes[0]) - (closes[2] - closes[1])) > 0.9)
  assert.equal(blink(90), 0)
  assert.equal(blink(90.5), 0)
})

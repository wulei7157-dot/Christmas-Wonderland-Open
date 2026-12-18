import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openingTimeline, journeyPath, flightPoint, arrivalGlow, awakeningFrame, lampGain, lampOrder, advanceOpeningSound } from '../src/openingTimeline.ts'

test('the journey starts at the prologue light and lands exactly on the projected topper', () => {
  const { launch, arrival } = openingTimeline
  for (const [width, height, source, target] of [
    [1440, 900, { x: 720, y: 296 }, { x: 949, y: 101 }],
    [390, 844, { x: 195, y: 310 }, { x: 195, y: 224 }],
    [844, 390, { x: 422, y: 112 }, { x: 560, y: 41 }],
    [320, 568, { x: 160, y: 165 }, { x: 42, y: 23 }],
  ]) {
    const path = journeyPath(source, target, width, height)
    assert.deepEqual(flightPoint(path, launch - 10), source)
    assert.deepEqual(flightPoint(path, arrival), target)
    const halfway = flightPoint(path, (launch + arrival) / 2)
    assert.ok(Math.hypot(halfway.x - (source.x + target.x) / 2, halfway.y - (source.y + target.y) / 2) > 20)
    for (let t = launch; t < arrival; t += 16) {
      const { x, y } = flightPoint(path, t)
      assert.ok(x >= 0 && x <= width && y >= 0 && y <= height)
    }
  }
})

test('the topper pulse starts at landing and clears before the controls return', () => {
  const { launch, arrival, settle, finish } = openingTimeline
  assert.ok(launch < arrival && arrival < settle && settle < finish)
  assert.equal(arrivalGlow(arrival - 1), 0)
  assert.ok(arrivalGlow(arrival + 105) > 0.8)
  assert.ok(arrivalGlow(arrival + 300) < arrivalGlow(arrival + 105))
  assert.equal(arrivalGlow(settle), 0)
})

test('awakening lights the spiral from the highest bulb and keeps the bulbs behind the front lit', () => {
  const { arrival, lampsStart, lampsEnd } = openingTimeline
  const top = lampOrder(171, 172), middle = lampOrder(86, 172), bottom = lampOrder(0, 172)
  assert.equal(awakeningFrame(arrival - 1).topper, 0)
  assert.equal(awakeningFrame(arrival).spiral, 0)
  assert.ok(awakeningFrame(arrival + 230).topper > 0.5)
  const during = awakeningFrame(lampsStart + (lampsEnd - lampsStart) * 0.52).spiral
  assert.equal(lampGain(during, top), 1)
  assert.ok(lampGain(during, middle) > 0.25)
  assert.ok(lampGain(during, bottom) < 0.03)
  assert.ok(lampGain(top + 0.063, top) > 1)
  assert.equal(lampGain(awakeningFrame(lampsEnd).spiral, bottom), 1)
})

test('the camera focuses after landing and all channels return to their existing values', () => {
  const { arrival, focusPeak, lampsEnd, sceneReady, finish } = openingTimeline
  const normal = awakeningFrame(null)
  assert.equal(awakeningFrame(arrival - 1).focus, 0)
  assert.equal(awakeningFrame(focusPeak).focus, 1)
  assert.ok(awakeningFrame(lampsEnd).focus < 0.15)
  assert.equal(awakeningFrame(focusPeak).lantern, 0)
  assert.equal(awakeningFrame(focusPeak).aurora, 0)
  assert.ok(awakeningFrame(lampsEnd).lantern > awakeningFrame(lampsEnd).aurora)
  assert.deepEqual(awakeningFrame(sceneReady), { ...normal, active: true })
  assert.deepEqual(awakeningFrame(finish), { ...normal, active: true })
})

test('opening audio crosses each visual cue once and drops expired one-shots after a long frame', () => {
  const heard = []
  const record = (beat) => heard.push(beat)
  const { launch, arrival, lampsStart, lampsEnd, auroraStart, finish } = openingTimeline
  let next = 0
  for (let frame = 0; frame <= finish; frame += 12) next = advanceOpeningSound(frame, next, record)
  assert.deepEqual(heard.map(({ cue }) => cue), ['openingFlight', 'openingArrival', 'openingLamp', 'openingLamp', 'openingLamp', 'ambience', 'openingLamp'])
  assert.equal(heard[0].at, launch)
  assert.equal(heard[1].at, arrival)
  assert.equal(heard.find(({ cue }) => cue === 'ambience').at, auroraStart)
  assert.ok(heard.filter(({ cue }) => cue === 'openingLamp').every(({ at }) => at > lampsStart && at < lampsEnd))
  heard.length = 0
  advanceOpeningSound(finish - 50, 0, record)
  assert.deepEqual(heard.map(({ cue }) => cue), ['ambience'])
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { branchRadius, bulbLayout, seededRandom } from '../src/scene/layout.ts'
import { cameraFraming, LOOK_HEIGHT, MIN_POLAR, polarLimit, presetAngles, shortestAzimuth } from '../src/scene/framing.ts'
import { garlandBrightness, ornamentGlint, swingProfile, writeHangingMatrix } from '../src/scene/ornamentMotion.ts'

test('the pine has a full lower skirt and a narrow crown', () => {
  assert.ok(branchRadius(1.25) > 1.75)
  assert.ok(branchRadius(3.4) < branchRadius(2.2))
  assert.ok(branchRadius(5.35) < 0.25)
})

test('the seeded spiral is continuous, varied, and follows the pine', () => {
  const bulbs = bulbLayout(140)
  assert.deepEqual(bulbs, bulbLayout(140))
  assert.equal(bulbs.length, 140)
  assert.ok(bulbs.at(-1).angle - bulbs[0].angle > Math.PI * 10)
  assert.ok(new Set(bulbs.map((bulb) => bulb.size)).size > 100)
  for (const [index, bulb] of bulbs.entries()) {
    assert.ok(Math.abs(bulb.radius - branchRadius(bulb.y)) < 0.25)
    if (index) assert.ok(bulb.y > bulbs[index - 1].y)
  }
  const next = seededRandom(42)
  for (let index = 0; index < 100; index++) {
    const sample = next()
    assert.ok(sample >= 0 && sample < 1)
  }
})

test('the responsive camera leaves space for type and keeps the whole tree in frame', () => {
  const desktop = cameraFraming(1440, 900)
  const phone = cameraFraming(390, 844)
  assert.ok(desktop.offsetX > 0.1 && desktop.offsetX < 0.2)
  assert.equal(phone.offsetX, 0)
  assert.ok(phone.offsetY > 0 && phone.offsetY < 0.2)
  assert.ok(phone.distance > desktop.distance)
  for (const frame of [desktop, phone, cameraFraming(320, 568)]) {
    assert.ok(frame.minDistance < frame.distance)
    assert.ok(frame.maxDistance > frame.distance)
  }
})

test('preset angles preserve the front and transition across the azimuth seam by the short route', () => {
  const front = presetAngles('Front')
  assert.deepEqual(front, { theta: 0.145, phi: 1.435 })
  assert.equal(presetAngles('Left').theta, front.theta - Math.PI / 2)
  assert.equal(presetAngles('Back').theta, front.theta + Math.PI)
  assert.equal(presetAngles('Right').theta, front.theta + Math.PI / 2)
  assert.ok(presetAngles('Top').phi >= MIN_POLAR && presetAngles('Top').phi < 0.28)
  assert.ok(Math.abs(shortestAzimuth(Math.PI - 0.05, -Math.PI + 0.05) - (Math.PI + 0.05)) < 1e-10)
  for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) {
    const { maxDistance } = cameraFraming(width, height)
    const maxPolar = polarLimit(maxDistance)
    assert.ok(maxPolar > Math.PI / 2 && maxPolar < Math.PI)
    assert.ok(LOOK_HEIGHT + maxDistance * Math.cos(maxPolar) >= 0.91)
  }
})

test('ornaments sway about a fixed attachment and keep different, restrained timing', () => {
  const rest = new Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(1, 3, 2)
  const swing = new Matrix4()
  const motion = swingProfile(12, 0.10)
  const pivot = new Vector3(0, 1.01, 0)
  const origin = pivot.clone().applyMatrix4(rest)
  assert.notDeepEqual(motion, swingProfile(13, 0.10))
  assert.ok(swingProfile(12, 0.052).amplitude < motion.amplitude)
  writeHangingMatrix(swing, rest, pivot.y, motion, 1.4)
  assert.ok(pivot.clone().applyMatrix4(swing).distanceTo(origin) < 1e-10)
  const center = new Vector3().setFromMatrixPosition(swing)
  assert.ok(center.distanceTo(new Vector3().setFromMatrixPosition(rest)) > 0.0001)
  assert.ok(center.distanceTo(new Vector3().setFromMatrixPosition(rest)) < 0.016)
})

test('lamp breathing is staggered and decorative glints are brief', () => {
  const lampA = garlandBrightness(1.4, 0, 0.8)
  const lampB = garlandBrightness(1.4, Math.PI, 0.8)
  assert.notEqual(lampA, lampB)
  assert.ok(lampA >= 0.9 && lampA <= 1 && lampB >= 0.9 && lampB <= 1)
  const samples = Array.from({ length: 1_200 }, (_, index) => ornamentGlint(index / 100, 0))
  assert.ok(samples.filter((value) => value > 0).length < 60)
  assert.ok(Math.max(...samples) > 0.9)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { trailSection, trailLamps, forestX } from '../src/scene/environment/snowTerrain.ts'

test('the winding trail stays west of the gifts and opens into a forest clearing', () => {
  assert.ok(trailSection(-3).x < trailSection(-7).x)
  assert.ok(trailSection(-12).x < trailSection(-7).x)
  for (let z = 2; z >= -25; z -= .1) {
    const { x, width } = trailSection(z)
    assert.ok(width > .65 && Math.hypot(x,z) - width > 2.5)
    assert.ok(Math.abs(x - trailSection(z-.1).x) < .17)
  }
  assert.ok(trailLamps.length >= 6 && trailLamps.length <= 8)
  for (const lamp of trailLamps) {
    const { x, width } = trailSection(lamp.z)
    assert.ok(Math.abs(lamp.x-x) > width)
  }
  assert.equal(forestX(7,-24),7)
  assert.ok(Math.abs(forestX(-12,-26)+12) >= 5)
})

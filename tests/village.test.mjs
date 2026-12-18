import test from 'node:test'
import assert from 'node:assert/strict'
import { village, buildVillage } from '../src/scene/environment/village.ts'
import { snowHeight, trailSection } from '../src/scene/environment/snowTerrain.ts'

test('the village frames the trail without obstructing the entrance', () => {
  assert.ok(village.length >= 6 && village.length <= 10)
  assert.equal(village.filter(h => h.kind === 'clock').length, 1)
  assert.ok(new Set(village.map(h => h.kind)).size >= 4)
  for (const [i, house] of village.entries()) {
    for (const other of village.slice(i+1)) {
      assert.ok(Math.hypot(house.x-other.x,house.z-other.z) > 2.8)
    }
    for (let z=-22; z>=-25; z-=.25) {
      assert.ok(Math.hypot(house.x-trailSection(z).x,house.z-z) > 2)
    }
  }
})

test('village uses a bounded static batch and a cheaper distant draw range', () => {
  const { geometry, farCount, motes } = buildVillage(snowHeight)
  const vertices = geometry.attributes.position
  assert.ok(farCount > 0 && farCount < vertices.count)
  assert.ok(vertices.count / 3 < 15000)
  assert.ok(vertices.array.every(Number.isFinite))
  assert.ok(motes.attributes.position.count < 100)
  geometry.dispose()
  motes.dispose()
})

test('compact snow eaves reduce triangles without moving village lights or smoke', () => {
  const full = buildVillage(snowHeight)
  const compact = buildVillage(snowHeight,true)
  assert.ok(compact.farCount < full.farCount)
  for (const name of ['position','effect']) {
    assert.deepEqual(compact.motes.attributes[name].array,full.motes.attributes[name].array)
  }
  for (const {geometry,motes} of [compact,full]) {
    assert.ok(geometry.attributes.paint.array.every(Number.isFinite))
    geometry.dispose()
    motes.dispose()
  }
})

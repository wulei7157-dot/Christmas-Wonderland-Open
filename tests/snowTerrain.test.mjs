import assert from 'node:assert/strict'
import { test } from 'node:test'
import { snowHeight, snowClaws, trailSection } from '../src/scene/environment/snowTerrain.ts'
import { village } from '../src/scene/environment/village.ts'
import { gifts } from '../src/scene/giftLayout.ts'

test('the clearing holds the gifts flat and blends into shallow snowbanks', () => {
  assert.equal(snowHeight(0, 0), -0.018)
  for (const { x, z, w, d } of gifts) {
    assert.equal(snowHeight(x, z), -0.018)
    for (const dx of [-w / 2, w / 2]) for (const dz of [-d / 2, d / 2]) assert.equal(snowHeight(x + dx, z + dz), -0.018)
  }
  const heights = []
  for (let x = -48; x <= 48; x += 0.5) {
    for (let z = -48; z <= 48; z += 0.5) heights.push(snowHeight(x, z))
  }
  assert.ok(Math.max(...heights) > 1.5 && Math.max(...heights) < 4)
  assert.ok(Math.min(...heights) > -0.36)
})

test('the small claw trail approaches the largest gift on a curve and fades into the snow', () => {
  const largest = gifts[0]
  assert.equal(snowClaws.length, 7)
  assert.ok(snowClaws[0].z - largest.z > 1.7)
  const last = snowClaws.at(-1)
  assert.ok(Math.hypot(last.x - largest.x, last.z - largest.z) < 0.8)
  assert.ok(last.strength < 0.24)
  const headings = new Set()
  for (const [index, print] of snowClaws.entries()) {
    headings.add(print.heading)
    const dx = print.x - largest.x, dz = print.z - largest.z
    const cos = Math.cos(largest.angle), sin = Math.sin(largest.angle)
    assert.ok(Math.abs(dx * cos - dz * sin) > largest.w / 2 + 0.08 || Math.abs(dx * sin + dz * cos) > largest.d / 2 + 0.08)
    assert.ok(print.strength > 0 && print.strength <= 1)
    if (index === 0) continue
    const previous = snowClaws[index - 1]
    assert.ok(print.z < previous.z && print.x > previous.x)
    assert.ok(print.strength <= previous.strength)
    assert.ok(Math.hypot(print.x - previous.x, print.z - previous.z) < 0.63)
  }
  assert.ok(headings.size >= 4)
})

test('the village rises gently along the trail with level building pads', () => {
  let previous = snowHeight(trailSection(0).x,0)
  for (let z=-.1; z>=-25; z-=.1) {
    const y = snowHeight(trailSection(z).x,z)
    assert.ok(Math.abs(y-previous) < .027, String(z))
    previous = y
  }
  assert.ok(previous > .65)
  for (const {x,z} of village) {
    for (const dx of [-1.3,0,1.3]) for (const dz of [-1.3,0,1.3]) {
      assert.ok(Math.abs(snowHeight(x+dx,z+dz) - snowHeight(x,z)) < .09)
    }
  }
})

test('objects follow the rendered snow triangles and root drifts stay local', async () => {
  const { snowSurface } = await import('../src/scene/environment/snowTerrain.ts')
  for (const compact of [false,true]) {
    const field = snowSurface(compact, [{x: 11, z: 6, height: 6.1}])
    assert.ok(field.height(11,6) > snowHeight(11,6)+.08)
    assert.equal(field.height(0,0),-.018)
    const {axis, heights} = field
    const n = axis.length
    for (let i=1; i<n-1; i++) {
      const x = (axis[i]+axis[i+1])/2, z = (axis[i-1]+axis[i])/2
      const expected = (heights[i*n+i]+heights[(i-1)*n+i+1])/2
      assert.ok(Math.abs(field.height(x,z)-expected) < 1e-6)
    }
  }
})

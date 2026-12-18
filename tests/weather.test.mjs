import assert from 'node:assert/strict'
import { test } from 'node:test'
import { snowLayers, snowBudget, gustStrength, meteorDelay, meteorVisibility, meteorHasClearance } from '../src/scene/environment/weather.ts'

test('snow size and speed step down by depth, with a smaller compact budget', () => {
  const [near, middle, far] = snowLayers
  assert.ok(near.size[0] > middle.size[0] && middle.size[0] > far.size[0])
  assert.ok(near.speed[0] > middle.speed[1] && middle.speed[0] > far.speed[1])
  assert.ok(snowBudget(false).reduce((a, b) => a + b, 0) <= 425)
  assert.ok(snowBudget(true).every((count, index) => count < snowBudget(false)[index]))
})

test('the wind occasionally rises and returns to its baseline', () => {
  const samples = Array.from({ length: 400 }, (_, at) => gustStrength(at / 10))
  assert.equal(samples[0], 0)
  assert.ok(samples.every((value) => value >= 0 && value <= 1))
  assert.ok(Math.max(...samples) > 0.95)
  assert.ok(samples.filter((value) => value > 0.1).length < 46)
  assert.equal(samples.at(-1), 0)
})

test('meteors have a short, smooth flash and variable quiet intervals', () => {
  assert.ok(meteorDelay(true, 0) >= 12 && meteorDelay(true, 0.99) <= 26)
  assert.ok(meteorDelay(false, 0) >= 30 && meteorDelay(false, 0.99) > 58)
  assert.ok(meteorDelay(false, 0.2) !== meteorDelay(false, 0.7))
  assert.equal(meteorVisibility(0), 0)
  assert.ok(meteorVisibility(0.3) > 0.8)
  assert.equal(meteorVisibility(1), 0)
  assert.equal(meteorVisibility(1.2), 0)
})

test('meteor clearance includes the full streak and its margins around the tree and title', () => {
  const areas = [{ left: 260, right: 460, top: 72, bottom: 340 }, { left: 12, right: 168, top: 105, bottom: 182 }]
  assert.ok(meteorHasClearance(60, 32, 240, 57, 9, areas))
  assert.equal(meteorHasClearance(170, 120, 237, 151, 9, areas), false)
  assert.equal(meteorHasClearance(163, 47, 265, 69, 9, areas), false)
  assert.equal(meteorHasClearance(302, 42, 189, 94, 9, areas), false)
})

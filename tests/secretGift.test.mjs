import assert from 'node:assert/strict'
import test from 'node:test'
import { secretGift, secretClaws, withinSecretReach } from '../src/scene/secretGiftLayout.ts'
import { secretGiftCopy } from '../src/secretGiftCopy.ts'
import { forestLayout } from '../src/scene/environment/forestLayout.ts'
import { seededRandom } from '../src/scene/layout.ts'
import { forestX } from '../src/scene/environment/snowTerrain.ts'

test('clues run from the clearing to a pine within the exploration boundary', () => {
  assert.ok(secretClaws.length >= 6 && secretClaws.length <= 9)
  assert.ok(Math.hypot(secretClaws[0].x, secretClaws[0].z) < 3.5)
  const last = secretClaws.at(-1)
  assert.ok(Math.hypot(last.x-secretGift.x,last.z-secretGift.z) < .8)
  assert.ok(Math.hypot(secretGift.x,secretGift.z) < 7.7)
  const trees = forestLayout(false,seededRandom,forestX)
  assert.ok(trees.some(tree => tree.kind === 'young' && Math.hypot(tree.x-secretGift.x,tree.z-secretGift.z) < 1.4))
  assert.ok(!withinSecretReach({x:2,y:5,z:14},0))
  assert.ok(withinSecretReach({x:secretGift.x+1,y:2,z:secretGift.z},0))
})

test('the ninth gift contains a greeting in all three locales', () => {
  assert.deepEqual(Object.keys(secretGiftCopy), ['en', 'zh-CN', 'zh-HK'])
  for (const gift of Object.values(secretGiftCopy)) {
    assert.deepEqual(Object.keys(gift), ['title','surprise','message','whisper'])
    assert.ok(gift.title && gift.surprise && gift.message.length === 2 && gift.whisper)
  }
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readImmersiveView, writeImmersiveView } from '../src/immersiveView.ts'

test('immersive viewing is opt-in and remembers explicit choices', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }
  assert.equal(readImmersiveView(storage), false)
  writeImmersiveView(true, storage)
  assert.equal(readImmersiveView(storage), true)
  writeImmersiveView(false, storage)
  assert.equal(readImmersiveView(storage), false)
})

test('immersive viewing remains available when preference storage is blocked', () => {
  const storage = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  assert.equal(readImmersiveView(storage), false)
  assert.doesNotThrow(() => writeImmersiveView(true, storage))
})

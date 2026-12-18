import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prologueKey, hasCompletedPrologue, rememberPrologue } from '../src/prologueSession.ts'

test('the prologue completion flag is scoped to the supplied session', () => {
  const data = new Map()
  const session = { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }
  assert.equal(hasCompletedPrologue(session), false)
  rememberPrologue(session)
  assert.equal(hasCompletedPrologue(session), true)
  assert.equal(hasCompletedPrologue({ getItem: () => null }), false)
  data.set(prologueKey, 'invalid')
  assert.equal(hasCompletedPrologue(session), false)
})

test('blocked session storage does not prevent opening the scene', () => {
  const blocked = { getItem() { throw new Error() }, setItem() { throw new Error() } }
  assert.equal(hasCompletedPrologue(blocked), false)
  assert.doesNotThrow(() => rememberPrologue(blocked))
})

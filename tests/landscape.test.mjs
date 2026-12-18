import assert from 'node:assert/strict'
import test from 'node:test'
import { needsLandscapeGuide, rememberLandscapeGuide } from '../src/landscapeSession.ts'

test('only a fresh portrait touch visit needs guidance', () => {
  const store = new Map()
  const session = { getItem: key => store.get(key), setItem: (key,v) => store.set(key,v) }
  assert.equal(needsLandscapeGuide(false,session),false)
  assert.equal(needsLandscapeGuide(true,session),true)
  rememberLandscapeGuide(session)
  assert.equal(needsLandscapeGuide(true,session),false)
  assert.equal(store.has('wonderland.prologue.v1'),false)
})

test('portrait visitors can proceed when session storage is blocked', () => {
  const blocked = () => { throw Error('storage blocked') }
  assert.equal(needsLandscapeGuide(true,{getItem:blocked}),true)
  assert.doesNotThrow(() => rememberLandscapeGuide({setItem:blocked}))
})

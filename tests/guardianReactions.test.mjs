import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGuardianReactionPlayer, createGuardianReactionEvents } from '../src/scene/guardian/guardianReactions.ts'

const resting = { lift: 0, scale: 1, tilt: 0, glow: 0 }

test('greeting, surprise and celebration have distinct bounded poses and then return to idle', () => {
  const player = createGuardianReactionPlayer()
  const greeting = { ...player.advance(0) }
  assert.deepEqual(greeting, resting)
  player.trigger('greeting')
  player.advance(0.18)
  assert.ok(player.pose.scale > 1.025 && player.pose.lift > 0 && player.pose.lift < 0.07)
  assert.deepEqual(player.advance(1.2), resting)

  player.trigger('surprised')
  player.advance(0.19)
  assert.ok(player.pose.tilt > 0.04 && player.pose.lift > 0.045 && player.pose.glow < 0)
  assert.deepEqual(player.advance(1.2), resting)

  for (const direction of [-1, 1]) {
    player.trigger('happy', direction)
    player.advance(0.25)
    assert.ok(player.pose.tilt * direction > 0.03 && player.pose.lift > 0.09 && player.pose.glow > 0.3)
    assert.deepEqual(player.advance(1.2), resting)
  }
})

test('repeated bells finish normally and a different reaction starts from the visible pose', () => {
  const player = createGuardianReactionPlayer()
  player.trigger('surprised')
  player.advance(0.21)
  const first = { ...player.pose }
  assert.equal(player.trigger('surprised'), false)
  assert.deepEqual(player.advance(0), first)
  assert.equal(player.trigger('happy', -1), true)
  assert.deepEqual(player.advance(0), first)
  assert.ok(player.advance(0.24).tilt < -0.04)
  player.reset()
  assert.deepEqual(player.advance(0.2), resting)
})

test('scene events only reach listeners while the guardian is subscribed', () => {
  const events = createGuardianReactionEvents()
  const heard = []
  events.emit({ kind: 'surprised' })
  const unsubscribe = events.subscribe((event) => heard.push(event))
  events.emit({ kind: 'happy', giftIndex: 4 })
  unsubscribe()
  events.emit({ kind: 'surprised' })
  assert.deepEqual(heard, [{ kind: 'happy', giftIndex: 4 }])
})

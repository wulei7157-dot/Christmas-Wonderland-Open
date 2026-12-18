import test from 'node:test'
import assert from 'node:assert/strict'
import { walk, joystick, eyeFloor } from '../src/scene/exploration.ts'

function simulate(hz, seconds, right, forward, yaw = 0) {
  const pose = { x:0, z:0 }, velocity = { x:0, z:0 }
  for (let i=0;i<hz*seconds;i++) walk(pose, velocity, right, forward, yaw, 1/hz)
  return pose
}
test('walk follows view yaw, normalizes diagonals and integrates at different refresh rates', () => {
  const front = simulate(60,1,0,1)
  assert.ok(front.z < -2 && front.x === 0)
  for (const hz of [30,90,120,144]) {
    const side = simulate(hz,1,0,1,Math.PI/2)
    assert.ok(Math.abs(side.x-front.z)<.001)
    const diagonal = simulate(hz,1,1,1)
    assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.z)+front.z)<.001)
  }
})
test('soft edge allows return, reserves tree clearance and reaches trail and plaza', () => {
  for (const [x,z] of [[-5,-5],[-3,7],[4,0],[0,-8]]) {
    const p = simulate(60,8,x,-z)
    assert.ok(Math.hypot(p.x,p.z)<=7.701)
    if (x<0) assert.ok(Math.hypot(p.x-x,p.z-z)<1)
    const before = Math.hypot(p.x,p.z)
    walk(p,{x:0,z:0},-x,z,0,1/30)
    assert.ok(Math.hypot(p.x,p.z)<before)
  }
  assert.ok(eyeFloor(-3.9,8.53)>1.6)
  assert.ok(eyeFloor(-6.59,2.79)>1.3)
})
test('stick has a dead zone, proportional travel and capped speed', () => {
  assert.deepEqual(joystick(2,0),[0,0])
  const [x,y] = joystick(0,-26)
  assert.ok(x===0 && y>0 && y<1)
  assert.ok(Math.abs(Math.hypot(...joystick(90,90))-1) < 1e-12)
})

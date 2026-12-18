import test from 'node:test'
import assert from 'node:assert/strict'
import * as snow from '../src/scene/environment/snowTerrain.ts'

test('the clearing connects to the path and leaves the tree on its open rim', () => {
  assert.ok(Math.abs(snow.festivalEdge(0,0)) < .48)
  assert.ok(snow.festivalEdge(-1,3.5) < -2.5)
  for (const [x,z] of [[-3.39,2],[-2.8,2.55],[-2,3]]) {
    assert.ok(snow.festivalEdge(x,z) < 0)
    assert.equal(snow.festivalDrift(x,z),0)
  }
  for (const {x,z} of [...snow.festivalLights,snow.snowman]) {
    assert.ok(Math.abs(snow.festivalEdge(x,z)) < .85)
    assert.ok(Math.hypot(x,z) > 3)
  }
})

test('the enlarged clearing gains mostly forward space and leaves room between ornaments', () => {
  // Previous footprint measured at 0.01-unit intervals before expansion.
  let area = 0, front = 0
  for (let i=-200; i<120; i++) for (let j=-40; j<240; j++) {
    const z = (j+.5)/20
    if (snow.festivalEdge((i+.5)/20,z) >= 0) continue
    area += .0025
    if (z > 3.5) front += .0025
  }
  assert.ok(area > 73.8424*1.2 && area < 73.8424*1.3, String(area))
  assert.ok(front > 58 && snow.festivalEdge(-6,6) < 0)
  const props = [snow.snowman,...snow.festivalLights]
  for (const [i,p] of props.entries()) for (const q of props.slice(i+1)) {
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z) > 2)
  }
})

test('low banks follow the rim continuously but leave the trail and gifts open', () => {
  let peak = 0
  for (let x=-10; x<5; x+=.1) for (let z=-1; z<12; z+=.1) {
    const y = snow.festivalDrift(x,z)
    if (Math.hypot(x,z) < 2.85 || z < .5) assert.equal(y,0)
    if (z > 3.8 && Math.abs(snow.festivalEdge(x,z)) < .12) assert.ok(y > .08)
    peak = Math.max(peak,y)
  }
  assert.ok(peak > .34 && peak < .55)
})

test('only the traditional snowman occupies the outer left edge', async () => {
  const { buildSnowman } = await import('../src/scene/environment/festival.ts')
  let peak = 0, faces = 0
  buildSnowman(snow.snowman, () => 0, shape => {
    const p = shape.attributes.position
    faces += (shape.index?.count ?? p.count)/3
    for (let i=0; i<p.count; i++) {
      assert.ok(p.getX(i) < -6 && Number.isFinite(p.getZ(i)))
      peak = Math.max(peak,p.getY(i))
    }
    shape.dispose()
  })
  assert.ok(peak > 1 && peak < 1.8)
  assert.ok(faces < 4000)
})

test('bench faces into the clearing and has four grounded feet on both grids', async () => {
  const { buildBench } = await import('../src/scene/environment/festival.ts')
  assert.equal(snow.festivalBenches.length,2)
  for (const pose of snow.festivalBenches) {
    assert.ok(Math.abs(snow.festivalEdge(pose.x,pose.z)) < 1)
    assert.ok(snow.festivalEdge(pose.x+Math.sin(pose.yaw),pose.z+Math.cos(pose.yaw)) < -.9)
    for (const compact of [false,true]) {
      const {height} = snow.snowSurface(compact, [])
      let faces = 0, feet = 0
      buildBench(pose,height,shape => {
        const p = shape.attributes.position
        faces += (shape.index?.count ?? p.count)/3
        let clearance = Infinity
        for (let i=0;i<p.count;i++) {
          clearance = Math.min(clearance,p.getY(i)-height(p.getX(i),p.getZ(i)))
        }
        if (clearance <= 0) feet++
        assert.ok(clearance > -.18)
        shape.dispose()
      })
      assert.equal(feet,4)
      assert.ok(faces < 1000)
    }
  }
})

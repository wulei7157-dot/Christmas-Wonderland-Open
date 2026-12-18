import test from 'node:test'
import assert from 'node:assert/strict'
import { snowSurface, festivalBenches, snowman } from '../src/scene/environment/snowTerrain.ts'
import { prepareSleighBed, buildSleigh, parcels, sleigh, toField } from '../src/scene/environment/sleigh.ts'

test('cargo is supported behind the seat with no overlapping parcels', () => {
  assert.ok(parcels.length >= 6 && parcels.length <= 10)
  for (const [i,p] of parcels.entries()) {
    assert.ok(p.x-p.w/2 >= .13 && p.x+p.w/2 <= 1.27 && Math.abs(p.z)+p.d/2 <= .58)
    assert.ok(p.y === .52 || parcels.some(q => Math.abs(q.y+q.h-p.y)<1e-6 &&
      Math.abs(q.x-p.x)<q.w/2 && Math.abs(q.z-p.z)<q.d/2))
    for (const q of parcels.slice(i+1)) {
      assert.ok(Math.abs(p.x-q.x) >= (p.w+q.w)/2 || Math.abs(p.z-q.z) >= (p.d+q.d)/2 ||
        p.y+p.h <= q.y+1e-6 || q.y+q.h <= p.y+1e-6)
    }
  }
})

test('both runners touch the actual snow grid without encroaching on the tree or furniture', () => {
  for (const compact of [false,true]) {
    const field = snowSurface(compact,[])
    const {height} = field
    const before = height(0,0)
    prepareSleighBed(field)
    assert.equal(height(0,0),before)
    for (let x=-1.2;x<1.32;x+=.05) {
      const a = height(...toField(x,.562)), b = height(...toField(x,-.562))
      assert.ok(Math.abs(a-b)<.025, String(a-b))
    }
    const mesh = buildSleigh(height)
    const {position,normal,color,finish} = mesh.attributes
    for (const attr of [position,normal,color,finish]) assert.ok(attr.array.every(Number.isFinite))
    assert.ok((mesh.index?.count ?? position.count)/3 < 16000)
    const feet = [new Set(),new Set()]
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i), z = position.getZ(i)
      const [wx,wz] = toField(x,z)
      assert.ok(Math.hypot(wx,wz)>2.9)
      for (const p of [snowman,...festivalBenches]) assert.ok(Math.hypot(wx-p.x,wz-p.z)>.73)
      const y = position.getY(i)*sleigh.scale-height(wx,wz)
      assert.ok(y > -.05)
      if (y < .014 && Math.abs(z) > .46) feet[Number(z>0)].add(Math.round(x*4))
    }
    assert.ok(feet.every(set=>set.size>=10))
    mesh.computeBoundingBox()
    const {min,max} = mesh.boundingBox
    assert.ok(max.x-min.x > 2.9 && max.x-min.x < 3.2 && max.z-min.z < 1.55)
    mesh.dispose()
  }
})

test('sleigh stays past the tree-facing bench on the end away from the trail', () => {
  const bench = festivalBenches[0]
  const dx = sleigh.x-bench.x, dz = sleigh.z-bench.z
  const along = -dx*Math.cos(bench.yaw)+dz*Math.sin(bench.yaw)
  assert.ok(along > 1.9 && along < 3 && dz > 0)
  assert.ok(Math.abs(dx*Math.sin(bench.yaw)+dz*Math.cos(bench.yaw)) < 1.1)
})

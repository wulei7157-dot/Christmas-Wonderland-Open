import test from 'node:test'
import assert from 'node:assert/strict'
import { mountainRange, ridgeNoise } from '../src/scene/environment/mountains.ts'

test('both mountain rings blend exposed rock and snow with repeatable fine detail', () => {
  const mesh = mountainRange()
  const {position, drift} = mesh.attributes
  assert.equal(drift.count, position.count)
  assert.ok(drift.array.every(Number.isFinite))
  const coverage = [new Set(), new Set()]
  for (let i=0; i<drift.count; i++) {
    if (position.getY(i)<5) continue
    const layer = drift.getZ(i)
    assert.equal(layer, Number(Math.hypot(position.getX(i),position.getZ(i))>66))
    const depth = drift.getX(i)
    coverage[layer].add(depth<-.08 ? 'rock' : depth>.12 ? 'snow' : 'transition')
  }
  assert.ok(coverage.every(band => band.size===3))
  const a = ridgeNoise(), b = ridgeNoise()
  assert.deepEqual(a.image.data,b.image.data)
  assert.ok(new Set(a.image.data).size > 128)
  a.dispose()
  b.dispose()
  mesh.dispose()
})

test('two continuous ridges encircle the clearing within the sky and mesh budget', () => {
  const mesh = mountainRange()
  const {position, color} = mesh.attributes
  assert.ok(mesh.index.count / 3 < 13000)
  assert.ok(color.array.every(Number.isFinite))
  const sectors = Array.from({length: 72}, () => new Set())
  const edges = new Map()
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), y = position.getY(i)
    const radius = Math.hypot(x,z)
    assert.ok(radius > 44 && Math.hypot(radius,y) < 86)
    const sector = Math.floor((Math.atan2(z,x)+Math.PI)*36/Math.PI)%72
    if (y > 7) sectors[sector].add(radius > 66 ? 'outer' : 'inner')
  }
  assert.ok(sectors.every(s => s.size === 2))
  const indices = mesh.index.array
  for (let i=0; i<indices.length; i++) {
    const a = indices[i], b = indices[i%3 === 2 ? i-2 : i+1]
    const key = Math.min(a,b)*position.count+Math.max(a,b)
    edges.set(key, (edges.get(key) ?? 0)+1)
  }
  for (const [key,count] of edges) {
    if (count === 1) assert.ok(position.getY(key%position.count) < 0)
    else assert.equal(count,2)
  }
  mesh.dispose()
})

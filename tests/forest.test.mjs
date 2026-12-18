import test from 'node:test'
import assert from 'node:assert/strict'
import { seededRandom } from '../src/scene/layout.ts'
import { forestX, trailSection } from '../src/scene/environment/snowTerrain.ts'
import { forestLayout } from '../src/scene/environment/forestLayout.ts'
import { forestGeometry } from '../src/scene/environment/forestGeometry.ts'

const layout = compact => forestLayout(compact, seededRandom, forestX)

test('compact groves thin the same seeded forest without moving surviving trees', () => {
  const all = layout(false), compact = layout(true)
  assert.deepEqual(all, layout(false))
  assert.ok(compact.length < all.length)
  for (const tree of compact) assert.deepEqual(tree, all.find(t => t.x === tree.x && t.z === tree.z))
  for (const kind of ['spruce', 'pine', 'young', 'bare', 'shrub']) {
    assert.ok(compact.some(tree => tree.kind === kind))
  }
})

test('forest leaves the path, village and front approach open', () => {
  for (const {x,z,height} of layout(false)) {
    assert.ok(Math.hypot(x,z) > 3)
    if (z >= -25 && z <= 2) {
      const trail = trailSection(z)
      assert.ok(Math.abs(x - trail.x) > trail.width + .48, [x,z].join())
    }
    assert.ok(z >= -20 || z <= -37 || x <= -21 || x >= -5)
    if (height > 2 && z < -4 && z > -26) {
      const slope = (2-x)/(14-z)
      assert.ok(slope < .19 || slope > .55, [x,z].join())
    }
  }
})

test('finite indexed forest models stay within the previous forest triangle budget', () => {
  for (const compact of [false,true]) {
    const models = new Map()
    let faces = 0
    for (const {kind} of layout(compact)) {
      if (!models.has(kind)) {
        const model = forestGeometry(kind, seededRandom)
        const {position,color} = model.attributes
        assert.ok(position.count > 0 && position.count === color.count)
        assert.ok(position.array.every(Number.isFinite) && color.array.every(Number.isFinite))
        assert.ok(model.index.array.every(i => i < position.count))
        models.set(kind, model.index.count / 3)
        model.dispose()
      }
      faces += models.get(kind)
    }
    assert.ok(models.get('nearPine') > models.get('pine') && models.get('pine') > models.get('far'))
    assert.ok(faces < (compact ? 192000 : 260000), String(faces))
  }
})

test('trail shrubs keep a low canopy with exposed evergreen leaves', () => {
  const shrub = forestGeometry('shrub', seededRandom)
  shrub.computeBoundingBox()
  assert.ok(shrub.boundingBox.max.y <= .8)
  const color = shrub.attributes.color
  assert.ok(Array.from({length: color.count}, (_,i) => i).some(i =>
    color.getY(i) > 2 * color.getX(i) && color.getZ(i) < 1.35 * color.getY(i)))
  assert.ok(shrub.index.count / 3 <= 1104)
  shrub.dispose()
})

test('young pines fill out the upper crown on all sides within the existing budget', () => {
  const pine = forestGeometry('young', seededRandom)
  const p = pine.attributes.position
  const reach = Array(8).fill(0)
  for (let i=0; i<p.count; i++) {
    if (p.getY(i) < .68 || p.getY(i) > .84) continue
    const x = p.getX(i), z = p.getZ(i)
    const sector = Math.floor((Math.atan2(z,x) + Math.PI)*4/Math.PI) % 8
    reach[sector] = Math.max(reach[sector], Math.hypot(x,z))
  }
  assert.ok(reach.every(radius => radius > .2), String(reach))
  assert.ok(pine.index.count / 3 <= 722)
  pine.dispose()
})

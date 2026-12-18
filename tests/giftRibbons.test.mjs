import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, Color, Group, Matrix4, Vector3 } from 'three'
import { gifts } from '../src/scene/giftLayout.ts'
import { createGiftRibbons } from '../src/scene/giftRibbons.ts'

function setup() {
  const geometry = new BoxGeometry()
  const batch = createGiftRibbons(gifts, geometry, geometry, geometry)
  return {batch, geometry}
}

test('all 64 ribbon parts resolve to the original gift and its linear ribbon color', () => {
  const {batch, geometry} = setup()
  assert.deepEqual(batch.meshes.map(mesh => mesh.count), [48, 8, 8])
  for (const mesh of batch.meshes) {
    for (let i = 0; i < mesh.count; i++) {
      const gift = gifts[Math.floor(i / (mesh.count / gifts.length))]
      assert.equal(mesh.userData.giftIds[i], gift.giftId)
      const color = new Color()
      mesh.getColorAt(i, color)
      assert.ok(color.toArray().every((v, j) => Math.abs(v - new Color(gift.ribbon).toArray()[j]) < 1e-6))
    }
  }
  batch.dispose()
  geometry.dispose()
})

test('hinge motion updates only the active lid, with no repeating uploads at rest', () => {
  const {batch, geometry} = setup()
  const index = 5
  const {w,h,d,x,z,angle} = gifts[index]
  const root = new Group(), lid = new Group()
  root.add(lid)
  root.position.set(x,0.015,z)
  root.rotation.y = angle
  const height = Math.min(0.084,h*0.18)
  lid.position.set(0,h-height,-d/2)
  const sync = () => batch.sync(index, root, lid)
  sync()
  const versions = () => batch.meshes.map(mesh => mesh.instanceMatrix.version)
  const initial = versions()
  for (let i=0; i<60; i++) sync()
  assert.deepEqual(versions(), initial)
  const [bands,bows] = batch.meshes
  const rest = bands.instanceMatrix.array.slice()
  lid.rotation.x = -1.2
  sync()
  assert.deepEqual(bands.instanceMatrix.updateRanges, [{start:(index*6+4)*16,count:32}])
  assert.deepEqual(bands.instanceMatrix.array.slice(0,(index*6+4)*16), rest.slice(0,(index*6+4)*16))
  const expected = lid.localToWorld(new Vector3(0,height+0.018,d/2))
  const matrix = new Matrix4()
  bows.getMatrixAt(index,matrix)
  assert.ok(new Vector3().setFromMatrixPosition(matrix).distanceTo(expected) < 1e-6)
  assert.ok(Math.abs(new Vector3().setFromMatrixScale(matrix).x - (w+0.45)) < 1e-6)
  lid.rotation.x = 0
  sync()
  assert.deepEqual(bands.instanceMatrix.array,rest)
  batch.dispose()
  geometry.dispose()
})

test('all ribbons follow the same paper root and hinge through shake, lift and close', () => {
  const {batch, geometry} = setup()
  const [bands, bows, knots] = batch.meshes
  const matrix = new Matrix4()
  const origin = new Vector3()
  function check(mesh, index, parent, x, y, z) {
    mesh.getMatrixAt(index, matrix)
    const expected = parent.localToWorld(new Vector3(x,y,z))
    assert.ok(origin.setFromMatrixPosition(matrix).distanceTo(expected) < 1e-6)
  }
  for (const [i, {x,z,h,d,w,angle}] of gifts.entries()) {
    const root = new Group(), lid = new Group()
    root.add(lid)
    const height = Math.min(0.084, h*0.18)
    const rim = h - height
    lid.position.set(0,rim,-d/2)
    for (const [lift, rise, shake] of [[0,0,0],[0,0.047,0.08],[1.93,0,0],[0.4,0,0],[0,0,0]]) {
      root.position.set(x,0.015+rise,z)
      root.rotation.y = angle+shake
      lid.rotation.x = -lift
      batch.sync(i,root,lid)
      for (const [j, side] of [-1,1].entries()) {
        check(bands,6*i+j*2,root,0,rim/2,side*(d/2+0.001))
        check(bands,6*i+j*2+1,root,side*(w/2+0.001),rim/2,0)
      }
      check(bands,6*i+4,lid,0,height/2,d/2)
      check(bands,6*i+5,lid,0,height/2,d/2)
      check(bows,i,lid,0,height+0.018,d/2)
      check(knots,i,lid,0,height+0.039,d/2)
    }
  }
  batch.dispose()
  geometry.dispose()
})

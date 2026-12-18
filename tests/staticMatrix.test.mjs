import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedBufferAttribute, Vector3 } from 'three'
import { syncStaticMatrix } from '../src/scene/environment/staticMatrix.ts'
import { ornamentGlint, updateStarColors } from '../src/scene/ornamentMotion.ts'

test('static local poses follow parent motion and explicit layout changes', () => {
  const parent = new Group()
  const child = new Group()
  parent.add(child)
  child.position.x = 3
  syncStaticMatrix(child)
  assert.equal(child.matrixAutoUpdate, false)
  parent.position.y = 5
  parent.updateMatrixWorld()
  assert.deepEqual(child.getWorldPosition(new Vector3()).toArray(), [3,5,0])
  child.position.x = 4
  child.rotation.y = 1
  child.scale.setScalar(2)
  syncStaticMatrix(child)
  parent.updateMatrixWorld()
  assert.deepEqual(child.getWorldPosition(new Vector3()).toArray(), [4,5,0])
  assert.ok(child.matrix.equals(child.matrix.clone().compose(child.position, child.quaternion, child.scale)))
})

test('star colors upload only on Float32 changes including glint end and reduced motion', () => {
  const colors = new InstancedBufferAttribute(new Float32Array(12).fill(1), 3)
  for (const time of [-1,0,1,1.800001,1.95,1.95,2.01,2.3,4.46,-1,-1]) {
    const expected = Float32Array.from(colors.array, (_,i) => 1 + 0.52 * ornamentGlint(time, Math.floor(i/3)))
    const version = colors.version + Number(expected.some((v,i) => v !== colors.array[i]))
    updateStarColors(colors,time)
    assert.deepEqual(colors.array, expected)
    assert.equal(colors.version, version)
  }
})

import { Matrix4, Object3D, Vector3 } from 'three'
import type { ColorRepresentation, InstancedMesh } from 'three'
import { Color } from 'three'

export interface Instance {
  matrix: Matrix4
  color?: ColorRepresentation
}

export function writeInstances(mesh: InstancedMesh, instances: Instance[]) {
  const color = new Color()
  instances.forEach((instance, index) => {
    mesh.setMatrixAt(index, instance.matrix)
    if (instance.color !== undefined) mesh.setColorAt(index, color.set(instance.color))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
}

const yAxis = new Vector3(0, 1, 0)

export function orientAlong(object: Object3D, position: Vector3, direction: Vector3, width: number, length: number) {
  object.position.copy(position)
  object.quaternion.setFromUnitVectors(yAxis, direction)
  object.scale.set(width, length, width)
  object.updateMatrix()
  return object.matrix.clone()
}

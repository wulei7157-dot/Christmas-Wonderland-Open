import type { Object3D } from 'three'

// Opt in via R3F onUpdate only for declarative poses. Parent transforms still propagate.
export function syncStaticMatrix(object: Object3D) {
  object.updateMatrix()
  object.matrixAutoUpdate = false
}

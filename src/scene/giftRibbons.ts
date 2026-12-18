import { Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, MeshPhysicalMaterial, Sphere, Vector3 } from 'three'
import type { BufferGeometry, Group } from 'three'
import type { gifts } from './giftLayout'

function part(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
  return new Matrix4().makeRotationY(yaw).scale(new Vector3(w, h, d)).setPosition(x, y, z)
}

export function createGiftRibbons(layout: typeof gifts, band: BufferGeometry, bow: BufferGeometry, knot: BufferGeometry) {
  const satin = new MeshPhysicalMaterial({ metalness: 0.42, roughness: 0.38, sheen: 0.65, side: DoubleSide })
  // One conservative bound also covers the open lids, without a bounds scan per animation frame.
  const radius = Math.max(...layout.map(g => Math.hypot(g.x, g.z) + g.w + g.d + g.h + 0.5))
  function batch(name: string, geometry: BufferGeometry, stride: number) {
    const mesh = new InstancedMesh(geometry, satin, layout.length * stride)
    mesh.name = name
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.boundingSphere = new Sphere(new Vector3(), radius)
    mesh.userData.giftIds = Array.from({ length: mesh.count }, (_, i) => {
      const gift = layout[Math.floor(i / stride)]
      mesh.setColorAt(i, new Color(gift.ribbon))
      return gift.giftId
    })
    return mesh
  }
  const bands = batch('Gift ribbons', band, 6)
  const bows = batch('Gift bows', bow, 1)
  const knots = batch('Gift knots', knot, 1)
  const meshes = [bands, bows, knots]
  const slots = layout.map(({ w, d, h }) => {
    const height = Math.min(0.084, h * 0.18)
    const rim = h - height
    const width = 0.057 + w * 0.034
    const size = w + 0.45
    return {
      height, rim,
      sides: [-1, 1].flatMap(side => [
        part(0, rim / 2, side * (d / 2 + 0.001), width, rim, 0.006),
        part(side * (w / 2 + 0.001), rim / 2, 0, 0.006, rim, width),
      ]),
      lengthwise: part(0, height / 2, d / 2, width, height + 0.012, d + 0.008),
      crosswise: part(0, height / 2, d / 2, w + 0.008, height + 0.012, width),
      bow: part(0, height + 0.018, d / 2, size, size, size, 0.42),
      knot: part(0, height + 0.039, d / 2, 0.045, 0.029, 0.043),
      y: NaN, yaw: NaN, lift: NaN,
    }
  })
  const hinge = new Matrix4()
  const matrix = new Matrix4()
  function dirty(mesh: InstancedMesh, start: number, count: number, initial: boolean) {
    if (!initial) mesh.instanceMatrix.addUpdateRange(start * 16, count * 16)
    mesh.instanceMatrix.needsUpdate = true
  }

  // The paper meshes remain the individual pick targets. Ribbon slots never move between gifts.
  function sync(index: number, root: Group, lid: Group) {
    const slot = slots[index]
    const initial = Number.isNaN(slot.y)
    const moved = root.position.y !== slot.y || root.rotation.y !== slot.yaw
    if (!moved && lid.rotation.x === slot.lift) return
    const base = index * 6
    if (moved) {
      root.updateMatrix()
      for (let i = 0; i < slot.sides.length; i++) {
        bands.setMatrixAt(base + i, matrix.multiplyMatrices(root.matrix, slot.sides[i]))
      }
    }
    lid.updateMatrix()
    hinge.multiplyMatrices(root.matrix, lid.matrix)
    bands.setMatrixAt(base + 4, matrix.multiplyMatrices(hinge, slot.lengthwise))
    bands.setMatrixAt(base + 5, matrix.multiplyMatrices(hinge, slot.crosswise))
    bows.setMatrixAt(index, matrix.multiplyMatrices(hinge, slot.bow))
    knots.setMatrixAt(index, matrix.multiplyMatrices(hinge, slot.knot))
    dirty(bands, moved ? base : base + 4, moved ? 6 : 2, initial)
    dirty(bows, index, 1, initial)
    dirty(knots, index, 1, initial)
    slot.y = root.position.y
    slot.yaw = root.rotation.y
    slot.lift = lid.rotation.x
  }

  return { meshes, slots, sync, dispose() {
    for (const mesh of meshes) mesh.dispose()
    satin.dispose()
  } }
}

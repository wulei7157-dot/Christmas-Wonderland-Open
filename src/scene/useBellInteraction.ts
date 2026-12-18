import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Color, DynamicDrawUsage, Matrix4, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import { writeInstances } from './instances'
import type { Instance } from './instances'
import { bellDisplacement } from './interactionMotion'
import { hangingSwing, writeHangingRotation } from './ornamentMotion'
import type { OrnamentMotion, swingProfile } from './ornamentMotion'
import type { ScenePicker } from './ScenePicking'

interface Bell extends Instance { swing: ReturnType<typeof swingProfile> }
interface Strike { start: number; x: number; z: number }

function impulse(index: number) { return 0.25 + (index % 4) * 0.034 }

export function useBellInteraction(mesh: RefObject<InstancedMesh | null>, clappers: RefObject<InstancedMesh | null>, bells: Bell[], picker: ScenePicker, motion: OrnamentMotion, onRingBell: (index: number) => void) {
  const { invalidate } = useThree()
  const scratch = useMemo(() => ({ matrix: new Matrix4(), color: new Color(), center: new Vector3(), root: new Vector3() }), [])
  const strikes = useRef<(Strike | undefined)[]>([])
  const hover = useRef<number | null>(null)
  const last = useRef({ time: Number.NaN, hover: -1 })
  const { reduceMotion, animationTime } = motion

  useLayoutEffect(() => {
    for (const ref of [mesh, clappers]) {
      ref.current!.instanceMatrix.setUsage(DynamicDrawUsage)
      writeInstances(ref.current!, bells)
      ref.current!.boundingSphere!.radius += 0.115
    }
    for (let index = 0; index < bells.length; index++) mesh.current!.setColorAt(index, scratch.color.setScalar(1))
    mesh.current!.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.current!.instanceColor!.needsUpdate = true
  }, [bells, clappers, mesh, scratch])

  useEffect(() => picker.register(mesh.current!, {
    kind: 'bell',
    count: bells.length,
    hover(index) { hover.current = index },
    accepts(hit, camera) {
      const object = mesh.current!
      object.getMatrixAt(hit.instanceId!, scratch.matrix)
      scratch.center.setFromMatrixPosition(scratch.matrix).applyMatrix4(object.matrixWorld)
      scratch.root.setFromMatrixPosition(object.matrixWorld)
      const dx = scratch.center.x - scratch.root.x
      const dz = scratch.center.z - scratch.root.z
      const vx = camera.position.x - scratch.center.x
      const vz = camera.position.z - scratch.center.z
      // Reject bells on the far side of the crown when the ray crosses the tree.
      return camera.position.y - scratch.center.y > Math.hypot(vx, vz) * 1.3 || dx * vx + dz * vz > -0.12 * Math.hypot(dx, dz) * Math.hypot(vx, vz)
    },
    activate(index) {
      const time = animationTime.current
      const previous = strikes.current[index]
      const resting = hangingSwing(bells[index].swing, reduceMotion ? -1 : time)
      strikes.current[index] = previous ? {
        start: time,
        x: bellDisplacement(time - previous.start, previous.x, impulse(index), index),
        z: bellDisplacement(time - previous.start, previous.z, impulse(index) * 0.24, index),
      } : { start: time, x: resting.x, z: resting.z }
      onRingBell(index)
      invalidate()
    },
  }), [animationTime, bells, invalidate, mesh, onRingBell, picker, reduceMotion, scratch])

  useFrame(() => {
    const time = reduceMotion ? -1 : animationTime.current
    const hovered = hover.current ?? -1
    if (last.current.time === time && last.current.hover === hovered) return
    last.current.time = time
    last.current.hover = hovered
    const { matrix, color } = scratch
    bells.forEach((bell, index) => {
      const strike = strikes.current[index]
      let x = 0
      let z = 0
      if (time >= 0) {
        if (strike) {
          x = bellDisplacement(time - strike.start, strike.x, impulse(index), index)
          z = bellDisplacement(time - strike.start, strike.z, impulse(index) * 0.24, index)
        } else {
          const resting = hangingSwing(bell.swing, time)
          x = resting.x
          z = resting.z
        }
      }
      writeHangingRotation(matrix, bell.matrix, 0.9, x, z)
      mesh.current!.setMatrixAt(index, matrix)
      clappers.current!.setMatrixAt(index, matrix)
      mesh.current!.setColorAt(index, color.setScalar(1 + (hovered === index ? 0.31 : 0) + Math.abs(x) * 0.34))
    })
    mesh.current!.instanceMatrix.needsUpdate = true
    clappers.current!.instanceMatrix.needsUpdate = true
    mesh.current!.instanceColor!.needsUpdate = true
  })
}

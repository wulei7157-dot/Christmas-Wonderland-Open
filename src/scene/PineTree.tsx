import { useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide } from 'three'
import type { InstancedMesh } from 'three'
import { writeInstances } from './instances'
import { growPine, needleSpray } from './treeGeometry'

export default function PineTree() {
  const pine = useMemo(growPine, [])
  const geometry = useMemo(needleSpray, [])
  const needles = useRef<InstancedMesh>(null)
  const branches = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    writeInstances(needles.current!, pine.needles)
    writeInstances(branches.current!, pine.wood)
    return () => geometry.dispose()
  }, [geometry, pine])

  return (
    <group>
      <mesh position={[0, 2.64, 0]} castShadow>
        <cylinderGeometry args={[0.036, 0.162, 5.28, 10]} />
        <meshStandardMaterial color="#4b3328" roughness={0.95} />
      </mesh>
      <instancedMesh ref={branches} args={[undefined, undefined, pine.wood.length]}>
        <cylinderGeometry args={[0.43, 1, 1, 5]} />
        <meshStandardMaterial color="#303329" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={needles} args={[geometry, undefined, pine.needles.length]} castShadow>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.78} metalness={0.02} />
      </instancedMesh>
    </group>
  )
}

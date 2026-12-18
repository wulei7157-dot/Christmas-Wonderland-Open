import { syncStaticMatrix } from './staticMatrix'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, MeshBasicMaterial, Object3D } from 'three'
import type { InstancedMesh, WebGLProgramParametersWithUniforms } from 'three'
import { writeInstances } from '../instances'
import type { Instance } from '../instances'
import { seededRandom } from '../layout'
import type { GroundHeight } from './snowTerrain'
import type { forestLayout } from './forestLayout'
import type { ForestKind } from './forestLayout'
import { forestGeometry } from './forestGeometry'

type ForestShader = (shader: WebGLProgramParametersWithUniforms) => void

type Trees = ReturnType<typeof forestLayout>

function batches(trees: Trees, snowHeight: GroundHeight) {
  const groups = new Map<ForestKind, Instance[]>()
  const tree = new Object3D()
  const cold = new Color('#98b4df'), warm = new Color('#ffeac9')
  for (const {kind,x,z,width,height,yaw,lean,tint} of trees) {
    tree.position.set(x, snowHeight(x,z), z)
    tree.rotation.set(lean*.55,yaw,lean)
    tree.scale.set(width,height,width*(.86+.25*tint))
    tree.updateMatrix()
    const color = cold.clone().lerp(warm,tint).multiplyScalar(.74+.34*tint)
    const group = groups.get(kind) ?? []
    group.push({matrix: tree.matrix.clone(),color})
    groups.set(kind,group)
  }
  return Array.from(groups)
}

function ForestBatch({kind, trees, material}: {kind: ForestKind; trees: Instance[]; material: MeshBasicMaterial}) {
  const mesh = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => forestGeometry(kind, seededRandom), [kind])
  useLayoutEffect(() => writeInstances(mesh.current!, trees), [geometry, trees])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <instancedMesh onUpdate={syncStaticMatrix} name={`forest ${kind}`} ref={mesh} args={[geometry, material, trees.length]} />
}

export function WinterForest({ trees, snowHeight, applyFog }: { trees: Trees; snowHeight: GroundHeight; applyFog: ForestShader }) {
  const groups = useMemo(() => batches(trees, snowHeight), [trees, snowHeight])
  const material = useMemo(() => {
    const foliage = new MeshBasicMaterial({vertexColors: true, side: DoubleSide})
    foliage.onBeforeCompile = shader => {
      applyFog(shader)
      // Keep the orbit clear on the camera side, retaining the whole grove overhead.
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
        #include <project_vertex>
        vec3 foot = (modelMatrix * instanceMatrix[3]).xyz;
        vec2 direction = normalize(vec2(viewMatrix[0].z, viewMatrix[2].z) + vec2(.0001));
        float forward = dot(foot.xz, direction);
        float lateral = abs(dot(foot.xz, vec2(-direction.y, direction.x)));
        // Only withdraw trees in the sightline between the lens and clearing.
        // The transition takes place outside the usual horizontal field of view.
        float orbit = smoothstep(4., 7., forward) * (1. - smoothstep(8., 11., lateral));
        float height = length(instanceMatrix[1].xyz);
        float clearance = orbit * smoothstep(.8, 1.2, height) * (1. - smoothstep(9., 14., cameraPosition.y));
        if (clearance >= 1.) gl_Position = vec4(2., 2., 2., 1.);
        else gl_Position += projectionMatrix * viewMatrix * vec4(0., -clearance * height * 1.2, 0., 0.);
      `)
    }
    return foliage
  }, [applyFog])
  useEffect(() => () => material.dispose(), [material])
  return <>{groups.map(([kind, trees]) =>
    <ForestBatch key={kind} kind={kind} trees={trees} material={material} />
  )}</>
}

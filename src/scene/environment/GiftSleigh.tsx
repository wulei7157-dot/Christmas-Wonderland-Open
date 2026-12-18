import { syncStaticMatrix } from './staticMatrix'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type { WebGLProgramParametersWithUniforms } from 'three'
import type { AwakeningFrame } from '../../openingTimeline'
import type { GroundHeight } from './snowTerrain'
import { buildSleigh, sleigh } from './sleigh'

export function GiftSleigh({height,awakening}: {height: GroundHeight; awakening: AwakeningFrame}) {
  const geometry = useMemo(() => buildSleigh(height),[height])
  useEffect(() => () => geometry.dispose(),[geometry])
  const light = useMemo(() => ({value: 1}),[])
  useFrame(() => { light.value = awakening.lantern })
  const shade = useMemo(() => (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.lampStrength = light
    shader.vertexShader = 'attribute float finish; varying float surfaceKind;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n surfaceKind = finish;')
    shader.fragmentShader = 'uniform float lampStrength; varying float surfaceKind;\n' +
      shader.fragmentShader
        .replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          if(abs(surfaceKind-1.) < .5) metalnessFactor = .38;
        `)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          if(abs(surfaceKind-1.) < .5) roughnessFactor = .38;
          if(abs(surfaceKind-2.) < .5) roughnessFactor = .94;
        `)
        .replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          if(surfaceKind > 2.5) totalEmissiveRadiance = vec3(5.,1.72,.24)*lampStrength;
        `)
  },[light])
  return (
    <mesh onUpdate={syncStaticMatrix} name="Christmas gift sleigh" geometry={geometry} position={[sleigh.x,0,sleigh.z]}
      rotation={[0,sleigh.yaw,0]} scale={sleigh.scale}>
      <meshStandardMaterial vertexColors roughness={.64} metalness={.06} onBeforeCompile={shade} />
    </mesh>
  )
}

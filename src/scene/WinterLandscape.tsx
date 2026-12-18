import { syncStaticMatrix } from './environment/staticMatrix'
import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import type { GroundHeight } from './environment/snowTerrain'
import { useFrame } from '@react-three/fiber'
import { BackSide, BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { ShaderMaterial } from 'three'
import { seededRandom, TAU } from './layout'
import { auroraShader } from './environment/aurora'
import { atmosphericFog, horizonHazeShader } from './environment/fog'
import { SnowClearing } from './environment/SnowClearing'
import { forestX, snowSurface } from './environment/snowTerrain'
import { forestLayout } from './environment/forestLayout'
import { prepareSleighBed } from './environment/sleigh'
import { mountainRange, ridgeNoise, shadeRidges } from './environment/mountains'
import { WinterForest } from './environment/WinterForest'
import { NordicVillage } from './environment/NordicVillage'
import type { EnvironmentMotion } from './environment/weather'
import type { AwakeningFrame } from '../openingTimeline'

const skyVertex = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position - cameraPosition;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const skyFragment = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 floorColor;
  uniform float auroraAwake;
  varying vec3 vDirection;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), u.x), u.y);
  }
  ${auroraShader}
  ${horizonHazeShader}
  void main() {
    vec3 ray = normalize(vDirection);
    float y = ray.y;
    float haze = exp(-max(0.0, y) * 4.8);
    vec3 air = mix(zenith, horizon, haze * 0.81);
    float clouds = noise(ray.xz * 4.2 + vec2(y * 2.0, y * 16.0))
      * (0.4 + noise(ray.xz * 10.0 + vec2(y, y * 22.0)) * 0.6);
    float bands = exp(-abs(y - 0.11) * 9.0);
    air += vec3(0.02, 0.031, 0.052) * clouds * bands;
    air += auroraLight(ray) * auroraAwake + horizonHaze(ray);
    air = mix(floorColor, air, smoothstep(-0.065, 0.095, y));
    gl_FragColor = vec4(air, 1.0);
    #include <colorspace_fragment>
  }
`

function winterStars() {
  const random = seededRandom(1092)
  const positions: number[] = []
  for (let index = 0; index < 118; index++) {
    const angle = random() * TAU
    const altitude = 0.095 + random() * 0.77
    positions.push(62 * Math.sin(angle) * Math.cos(altitude), 62 * Math.sin(altitude), 62 * Math.cos(angle) * Math.cos(altitude))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return geometry
}

export default function WinterLandscape({ compact, animationTime, awakening, secretVisible, children }: EnvironmentMotion & {
  awakening: AwakeningFrame
  secretVisible: boolean
  children: (height: GroundHeight) => ReactNode
}) {
  const sky = useRef<ShaderMaterial>(null)
  const skyUniforms = useMemo(() => ({
    zenith: { value: new Color('#060b19') },
    horizon: { value: new Color('#304768') },
    floorColor: { value: new Color('#182d47') },
    auroraSeconds: { value: 0 },
    auroraDetail: { value: 0 },
    auroraAwake: { value: 1 },
  }), [])
  const mistClock = useMemo(() => ({ value: 0 }), [])
  const applyFog = useMemo(() => atmosphericFog(mistClock), [mistClock])
  const trees = useMemo(() => forestLayout(compact, seededRandom, forestX), [compact])
  const surface = useMemo(() => {
    const field = snowSurface(compact, trees)
    prepareSleighBed(field)
    return field
  }, [compact, trees])
  const stars = useMemo(winterStars, [])
  const mountains = useMemo(mountainRange, [])
  const ridgeMap = useMemo(ridgeNoise, [])
  useEffect(() => () => {
    mountains.dispose()
    ridgeMap.dispose()
  }, [mountains, ridgeMap])

  useFrame(() => {
    const uniforms = sky.current!.uniforms
    uniforms.auroraSeconds.value = animationTime.current
    uniforms.auroraDetail.value = compact ? 0 : 1
    uniforms.auroraAwake.value = awakening.aurora
    mistClock.value = animationTime.current
  })

  useEffect(() => () => stars.dispose(), [stars])

  return (
    <>
      <fog attach="fog" args={['#182d47', 16.5, 56]} />
      <mesh onUpdate={syncStaticMatrix}>
        <sphereGeometry args={[88, 30, 18]} />
        <shaderMaterial ref={sky} side={BackSide} uniforms={skyUniforms} vertexShader={skyVertex} fragmentShader={skyFragment} depthWrite={false} />
      </mesh>
      <points onUpdate={syncStaticMatrix} geometry={stars}>
        <pointsMaterial color="#d5e5fe" size={1.3} sizeAttenuation={false} opacity={0.55} transparent depthWrite={false} fog={false} />
      </points>
      <mesh onUpdate={syncStaticMatrix} geometry={mountains} name="Snow ridges">
        <meshBasicMaterial vertexColors onBeforeCompile={shader => {
          applyFog(shader)
          shadeRidges(shader, ridgeMap)
          // The forest reaches full fog at 56. Compress the mountain range
          // into the same haze ramp, using radial distance across wide views.
          shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `
            #include <fog_vertex>
            #ifdef USE_FOG
              vFogDepth = 11. + length(mvPosition.xyz) * .36;
            #endif
          `)
        }} customProgramCacheKey={() => 'ridge-haze'} />
      </mesh>
      <WinterForest trees={trees} snowHeight={surface.height} applyFog={applyFog} />
      <NordicVillage snowHeight={surface.height} compact={compact} animationTime={animationTime} awakening={awakening} />
      <SnowClearing surface={surface} trees={trees} compact={compact} applyFog={applyFog} awakening={awakening} secretVisible={secretVisible} />
      {children(surface.height)}
    </>
  )
}

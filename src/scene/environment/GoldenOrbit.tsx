import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute } from 'three'
import type { ShaderMaterial } from 'three'
import { branchRadius, seededRandom, TAU } from '../layout'
import type { EnvironmentMotion } from './weather'
import type { AwakeningFrame } from '../../openingTimeline'

const vertex = /* glsl */ `
  attribute vec3 spark;
  uniform float orbitSeconds;
  uniform float pixels;
  uniform float starY;
  varying float vLight;
  varying float vTint;
  varying float vGlint;
  void main() {
    float t = orbitSeconds;
    float phaseDrift = sin(t * (0.38 + spark.y * 0.26) + position.x * 1.9) * 0.39;
    float angle = position.x + t * 0.29 + phaseDrift;
    float altitude = position.y + 0.23 * sin(t * 0.73 + position.x * 1.2) + 0.13 * cos(angle * 1.8);
    float radius = position.z + 0.17 * sin(angle * 1.7 + position.y);
    float phase = fract((t + spark.y * 3.5 - 8.0) / 24.0);
    float climb = smoothstep(0.0, 0.17, phase) * (1.0 - smoothstep(0.17, 0.26, phase));
    float rises = step(0.83, spark.z);
    float gather = climb * rises;
    altitude = mix(altitude, starY - 0.065 + spark.y * 0.12, gather);
    radius = mix(radius, 0.16 + spark.y * 0.23, gather);
    angle += gather * 1.62;
    vec4 view = modelViewMatrix * vec4(cos(angle) * radius, altitude, sin(angle) * radius, 1.0);
    gl_Position = projectionMatrix * view;
    float twinkle = pow(max(0.0, cos(t * (0.74 + spark.y * 0.29) + position.x * 3.28)), 34.0) * step(0.69, spark.y);
    gl_PointSize = clamp((1.0 + twinkle * 0.37) * spark.x * pixels * projectionMatrix[1][1] / -view.z, 3.0, 16.0);
    float breath = 0.70 + 0.30 * sin(t * 0.93 + position.x * 2.8);
    float settle = smoothstep(0.14, 0.17, phase) * (1.0 - smoothstep(0.25, 0.34, phase));
    vLight = (breath * (0.66 + 0.15 * spark.y) + 0.14 * gather + twinkle * 0.25) * (1.0 - rises * settle * 0.88);
    vTint = spark.z;
    vGlint = twinkle;
  }
`

const fragment = /* glsl */ `
  uniform float motesAwake;
  varying float vLight;
  varying float vTint;
  varying float vGlint;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    float core = exp(-13.0 * r * r);
    float aura = exp(-3.8 * r * r) * 0.44;
    vec2 axes = abs(p);
    float glint = max(exp(-axes.x * 28.0 - axes.y * 3.8), exp(-axes.y * 28.0 - axes.x * 4.8)) * vGlint;
    vec3 champagne = mix(vec3(0.98, 0.43, 0.08), vec3(0.99, 0.92, 0.74), pow(vTint, 1.9));
    gl_FragColor = vec4(champagne, min(1.0, vLight * (core + aura + glint * 0.64)) * (1.0 - smoothstep(0.62, 1.0, r)) * motesAwake);
    #include <colorspace_fragment>
  }
`

function createLights(compact: boolean) {
  const random = seededRandom(51856)
  const placements: number[] = []
  const sparks: number[] = []
  const count = compact ? 12 : 22
  for (let index = 0; index < count; index++) {
    const progress = (index + 0.12 + random() * 0.74) / count
    const y = 0.86 + progress * 4.53
    placements.push(progress * TAU * 2.58 + random() * 0.88, y, branchRadius(y) + 0.64 + random() * 0.60)
    sparks.push(0.025 + random() ** 1.6 * 0.053, random(), random())
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(placements, 3))
    .setAttribute('spark', new Float32BufferAttribute(sparks, 3))
}

export default function GoldenOrbit({ compact, animationTime, starHeight, awakening }: EnvironmentMotion & { starHeight: number; awakening: AwakeningFrame }) {
  const material = useRef<ShaderMaterial>(null)
  const geometry = useMemo(() => createLights(compact), [compact])
  const uniforms = useMemo(() => ({
    orbitSeconds: { value: 0 }, pixels: { value: 1 }, starY: { value: starHeight }, motesAwake: { value: 1 },
  }), [starHeight])
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(({ gl, size }) => {
    const channels = material.current!.uniforms
    channels.orbitSeconds.value = animationTime.current
    channels.pixels.value = size.height * gl.getPixelRatio()
    channels.motesAwake.value = awakening.motes
  })

  return (
    <points name="Champagne motes" geometry={geometry} renderOrder={3} frustumCulled={false}>
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </points>
  )
}

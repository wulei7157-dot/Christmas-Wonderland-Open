import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three'
import type { ShaderMaterial } from 'three'
import { seededRandom, TAU } from './layout'
import { gustStrength, snowBudget, snowLayers } from './environment/weather'
import type { EnvironmentMotion } from './environment/weather'

const vertex = /* glsl */ `
  attribute vec4 flake;
  attribute float layer;
  uniform float pixels;
  uniform float pixelRatio;
  uniform float snowSeconds;
  uniform float gust;
  varying float vOpacity;
  varying float vLayer;
  void main() {
    float seconds = snowSeconds;
    float wind = sin(seconds * 0.18) + 0.46 * sin(seconds * 0.32 + 0.72);
    float sway = sin(flake.w + seconds * 0.54);
    vec4 view;
    float fade;
    if (layer < 0.5) {
      float depth = position.z;
      float fall = fract(position.y - seconds * flake.y / 6.2 - (cameraPosition.y - 5.0) * 0.027 / depth);
      float orbit = dot(cameraPosition.xz, vec2(0.77, 0.64)) * 0.24 / depth;
      float horizontal = fract(position.x + orbit + (sway * 0.083 + wind * 0.09 + gust * 0.26) / depth) * 2.52 - 1.26;
      vec2 lens = vec2(horizontal, fall * 2.51 - 1.255);
      view = vec4((lens.x + projectionMatrix[2][0]) * depth / projectionMatrix[0][0],
        (lens.y + projectionMatrix[2][1]) * depth / projectionMatrix[1][1], -depth, 1.0);
      fade = 1.0;
    } else {
      float ceiling = layer > 1.5 ? 12.8 : 10.8;
      float height = mod(position.y * ceiling - seconds * flake.y, ceiling);
      vec2 drift = vec2(wind * 0.43 + gust * (0.74 + 0.25 * sway) + sway * 0.43,
        cos(flake.w - seconds * 0.31) * 0.32 - sin(seconds * 0.13) * 0.21 + gust * 0.39);
      vec2 radial = vec2(cos(position.x), sin(position.x)) * position.z;
      view = modelViewMatrix * vec4(radial.x + drift.x, height, radial.y + drift.y, 1.0);
      fade = smoothstep(0.05, 0.58, height) * (1.0 - smoothstep(ceiling - 0.9, ceiling, height));
      fade *= 1.0 - smoothstep(30.0, 65.0, -view.z);
    }
    gl_Position = projectionMatrix * view;
    float diameter = flake.x * pixels * projectionMatrix[1][1] / max(0.1, -view.z);
    float maxSize = layer < 0.5 ? 23.0 : (layer < 1.5 ? 8.0 : 3.1);
    gl_PointSize = clamp(diameter, 1.0, maxSize * pixelRatio);
    vOpacity = flake.z * fade * smoothstep(0.35, 2.9, -view.z) * (1.0 + gust * 0.16);
    vLayer = layer;
  }
`
const fragment = /* glsl */ `
  varying float vOpacity;
  varying float vLayer;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float fill = 1.0 - smoothstep(0.45, 1.0, r);
    float shape = exp(-3.4 * r * r) * fill;
    if (vLayer > 0.5 && vLayer < 1.5) shape = mix(shape, 1.0 - smoothstep(0.23, 0.65, r), 0.64);
    vec3 frost = vLayer > 1.5 ? vec3(0.62, 0.78, 0.98) : vec3(0.77, 0.87, 1.0);
    gl_FragColor = vec4(frost, shape * vOpacity);
    #include <colorspace_fragment>
  }
`

function createSnow(compact: boolean) {
  const random = seededRandom(5503)
  const choose = ([low, high]: readonly [number, number]) => MathUtils.lerp(low, high, random())
  const positions: number[] = []
  const flakes: number[] = []
  const layers: number[] = []

  snowBudget(compact).forEach((count, layer) => {
    const profile = snowLayers[layer]
    for (let index = 0; index < count; index++) {
      positions.push(layer === 0 ? random() : random() * TAU, random(), choose(profile.radius))
      flakes.push(choose(profile.size), choose(profile.speed), choose(profile.strength), random() * TAU)
      layers.push(layer)
    }
  })

  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('flake', new Float32BufferAttribute(flakes, 4))
    .setAttribute('layer', new Float32BufferAttribute(layers, 1))
}

export default function Snowfall({ compact, animationTime }: EnvironmentMotion) {
  const material = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({
    pixels: { value: 1 }, pixelRatio: { value: 1 }, snowSeconds: { value: 0 }, gust: { value: 0 },
  }), [])
  const geometry = useMemo(() => createSnow(compact), [compact])

  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ gl, size }) => {
    const channels = material.current!.uniforms
    const ratio = gl.getPixelRatio()
    channels.pixels.value = size.height * ratio
    channels.pixelRatio.value = ratio
    channels.snowSeconds.value = animationTime.current
    channels.gust.value = gustStrength(animationTime.current)
  })

  return (
    <points name="Layered snowfall" geometry={geometry} frustumCulled={false} renderOrder={4}>
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} toneMapped={false} />
    </points>
  )
}

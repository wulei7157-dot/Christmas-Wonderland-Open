import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { ShaderMaterial } from 'three'
import type { OrnamentMotion } from './ornamentMotion'
import { LAMP_CREST, LAMP_DARK, LAMP_RAMP, lampOrder } from '../openingTimeline'
import type { AwakeningFrame } from '../openingTimeline'

export interface GlowSource {
  position: [number, number, number]
  radius: number
  color: string
  opacity: number
  phase: number
  speed: number
}

const vertex = /* glsl */ `
  attribute float radius;
  attribute vec3 tint;
  attribute float opacity;
  attribute float phase;
  attribute float speed;
  attribute float revealOrder;
  uniform float scale;
  uniform float time;
  uniform float glowGain;
  uniform float spiralProgress;
  varying vec3 vTint;
  varying float vOpacity;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(radius * scale * projectionMatrix[1][1] / -view.z, 2.0, 166.0);
    vTint = tint;
    float lit = smoothstep(revealOrder, revealOrder + ${LAMP_RAMP}, spiralProgress);
    float reveal = mix(${LAMP_DARK}, 1.0, lit) + ${LAMP_CREST} * lit * lit * (1.0 - lit);
    vOpacity = opacity * (0.91 + 0.09 * sin(phase + time * speed)) * reveal * glowGain;
  }
`
const fragment = /* glsl */ `
  varying vec3 vTint;
  varying float vOpacity;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float glow = exp(-4.8 * r) * (1.0 - smoothstep(0.42, 1.0, r));
    gl_FragColor = vec4(vTint, glow * vOpacity);
    #include <colorspace_fragment>
  }
`

export default function Glow({ sources, reduceMotion, animationTime, awakening, kind }: {
  sources: GlowSource[]
  awakening: AwakeningFrame
  kind: 'spiral' | 'topper'
} & OrnamentMotion) {
  const shader = useRef<ShaderMaterial>(null)
  const gl = useThree((state) => state.gl)
  const height = useThree((state) => state.size.height)
  const uniforms = useMemo(() => ({
    scale: { value: 1 }, time: { value: 0 }, glowGain: { value: 1 }, spiralProgress: { value: 1 },
  }), [])
  const geometry = useMemo(() => {
    const buffer = new BufferGeometry()
    buffer.setAttribute('position', new Float32BufferAttribute(sources.flatMap((light) => light.position), 3))
    buffer.setAttribute('radius', new Float32BufferAttribute(sources.map((light) => light.radius), 1))
    buffer.setAttribute('tint', new Float32BufferAttribute(sources.flatMap((light) => new Color(light.color).toArray()), 3))
    buffer.setAttribute('opacity', new Float32BufferAttribute(sources.map((light) => light.opacity), 1))
    buffer.setAttribute('phase', new Float32BufferAttribute(sources.map((light) => light.phase), 1))
    buffer.setAttribute('speed', new Float32BufferAttribute(sources.map((light) => light.speed), 1))
    buffer.setAttribute('revealOrder', new Float32BufferAttribute(sources.map((_, i) => lampOrder(i, sources.length)), 1))
    return buffer
  }, [sources])

  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(() => {
    const channels = shader.current!.uniforms
    channels.scale.value = height * gl.getPixelRatio()
    channels.time.value = reduceMotion ? 0 : animationTime.current
    channels.glowGain.value = kind === 'topper' ? awakening.topper : 1
    channels.spiralProgress.value = kind === 'spiral' ? awakening.spiral : 1
  })

  return (
    <points geometry={geometry} renderOrder={3} frustumCulled={false}>
      <shaderMaterial
        ref={shader}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </points>
  )
}

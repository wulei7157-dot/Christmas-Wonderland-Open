import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute } from 'three'
import type { Group, ShaderMaterial } from 'three'
import { seededRandom, TAU } from '../layout'
import { guardianPose } from './guardianMotion'
import type { Position } from './guardianMotion'

export interface GuardianClock {
  flight: number
  idle: number
  landed: boolean
}

const vertex = /* glsl */ `
  attribute vec3 tint;
  attribute float strength;
  attribute float radius;
  attribute float flare;
  uniform float pixels;
  varying vec3 vTint;
  varying float vStrength;
  varying float vFlare;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(radius * pixels * projectionMatrix[1][1] / -view.z, 1.0, 180.0);
    vTint = tint;
    vStrength = strength;
    vFlare = flare;
  }
`

const fragment = /* glsl */ `
  varying vec3 vTint;
  varying float vStrength;
  varying float vFlare;
  void main() {
    vec2 point = (gl_PointCoord - 0.5) * 2.0;
    float r = length(point);
    float glow = exp(-4.7 * r * r) * (1.0 - smoothstep(0.58, 1.0, r));
    float rays = exp(-26.0 * min(abs(point.x), abs(point.y)) - 4.8 * r);
    gl_FragColor = vec4(vTint, vStrength * (glow * (0.53 + 0.47 * vFlare) + rays * vFlare * 0.57));
    #include <colorspace_fragment>
  }
`

const sparkleCount = 24

function createParticles() {
  const random = seededRandom(21031)
  const seeds = Array.from({ length: sparkleCount }, () => ({
    angle: random() * TAU,
    radius: 0.27 + random() * 1.03,
    lift: 0.13 + random() * 0.72,
    delay: random() * 0.42,
    size: 0.014 + random() * 0.024,
  }))
  const tint = new Float32BufferAttribute(seeds.flatMap((_, index) => new Color(index % 3 === 0 ? '#d4b5ff' : '#ffd490').toArray()), 3)
  const position = new Float32BufferAttribute(new Float32Array(sparkleCount * 3), 3).setUsage(DynamicDrawUsage)
  const strength = new Float32BufferAttribute(new Float32Array(sparkleCount), 1).setUsage(DynamicDrawUsage)
  const radius = new Float32BufferAttribute(new Float32Array(sparkleCount), 1).setUsage(DynamicDrawUsage)
  const flare = new Float32BufferAttribute(seeds.map((_, index) => index === 0 ? 0 : 1), 1)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', position).setAttribute('tint', tint)
  geometry.setAttribute('strength', strength).setAttribute('radius', radius).setAttribute('flare', flare)
  return { geometry, position, strength, radius, seeds }
}

export function GuardianMagic({ clock, anchor, starHeight, perch }: { clock: RefObject<GuardianClock>; anchor: RefObject<Group | null>; starHeight: number; perch: Position }) {
  const { size, viewport } = useThree()
  const material = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ pixels: { value: 0 } }), [])
  const particles = useMemo(createParticles, [])
  useEffect(() => () => particles.geometry.dispose(), [particles])

  useFrame(() => {
    const { flight, landed, idle } = clock.current
    const { geometry, position, strength, radius, seeds } = particles
    material.current!.uniforms.pixels.value = size.height * viewport.dpr

    if (landed) {
      const sprite = anchor.current!.position
      geometry.setDrawRange(1, 4)
      for (let index = 1; index <= 4; index++) {
        const seed = seeds[index]
        const phase = ((idle + index * 1.19) % 5.3) / 0.95
        const angle = seed.angle + phase * 0.55
        position.setXYZ(index, sprite.x + Math.cos(angle) * 0.80, sprite.y + 0.26 + seed.lift * 0.85 + phase * 0.17, sprite.z + Math.sin(angle) * 0.33)
        strength.setX(index, phase < 1 ? Math.sin(phase * Math.PI) ** 2 * 0.66 : 0)
        radius.setX(index, seed.size * 0.94)
      }
    } else {
      geometry.setDrawRange(0, sparkleCount)
      const flash = guardianPose(flight, perch, starHeight).flash
      position.setXYZ(0, 0, starHeight, 0.13)
      strength.setX(0, 0.94 * flash)
      radius.setX(0, 0.72 + 0.29 * flash)
      for (let index = 1; index < sparkleCount; index++) {
        const seed = seeds[index]
        const trail = index >= 16
        const elapsed = flight - seed.delay - (trail ? 0.38 : 0.03)
        const progress = Math.min(1, Math.max(0, elapsed / (trail ? 2.22 : 1.16)))
        const path = trail ? guardianPose(flight - seed.delay - 0.28, perch, starHeight) : null
        const distance = trail ? 0.24 + progress * 0.35 : progress * seed.radius
        position.setXYZ(index, (path?.x ?? 0) + Math.cos(seed.angle) * distance,
          (path ? path.y + 0.34 : starHeight) + progress * seed.lift - progress ** 2 * 0.66,
          (path?.z ?? 0.12) + Math.sin(seed.angle) * distance)
        strength.setX(index, Math.sin(progress * Math.PI) ** 1.4 * (trail ? 0.69 : 0.97))
        radius.setX(index, seed.size)
      }
    }

    position.needsUpdate = true
    strength.needsUpdate = true
    radius.needsUpdate = true
  })

  return (
    <points name="Guardian magic" geometry={particles.geometry} frustumCulled={false} renderOrder={4}>
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </points>
  )
}

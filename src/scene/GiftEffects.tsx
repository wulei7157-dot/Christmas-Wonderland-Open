import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, DataTexture, DynamicDrawUsage, Float32BufferAttribute, LinearFilter, RGBAFormat } from 'three'
import type { Group, MeshBasicMaterial, Points, PointsMaterial, SpriteMaterial } from 'three'
import { gifts } from './giftLayout'
import { useWarmGroup } from './useWarmGroup'
import type { GiftSession } from './Gifts'
import { seededRandom, TAU } from './layout'

function effectResources() {
  const random = seededRandom(7452)
  const motes = Array.from({ length: 18 }, () => ({ angle: random() * TAU, drift: 0.44 + random() * 0.46, lift: 0.64 + random() * 0.77, delay: random() * 0.33 }))
  const positions = new Float32BufferAttribute(new Float32Array(motes.length * 3), 3).setUsage(DynamicDrawUsage)
  const geometry = new BufferGeometry().setAttribute('position', positions)
  const side = 48
  const pixels = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const radius = Math.hypot((x + 0.5) / side * 2 - 1, (y + 0.5) / side * 2 - 1)
      const offset = (y * side + x) * 4
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 255
      pixels[offset + 3] = Math.round(255 * Math.exp(-4.6 * radius ** 2) * Math.max(0, 1 - radius ** 2))
    }
  }
  const texture = new DataTexture(pixels, side, side, RGBAFormat)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return { geometry, positions, motes, texture }
}

export function GiftEffects({ session, reduceMotion, location }: {
  session: RefObject<GiftSession | null>
  reduceMotion: boolean
  location?: { x: number; z: number; y: number; w: number; h: number; d: number }
}) {
  const group = useRef<Group>(null)
  const light = useRef<SpriteMaterial>(null)
  const floor = useRef<MeshBasicMaterial>(null)
  const points = useRef<Points>(null)
  const spark = useRef<PointsMaterial>(null)
  const { geometry, positions, motes, texture } = useMemo(effectResources, [])
  useWarmGroup(group, texture)

  useEffect(() => () => { geometry.dispose(); texture.dispose() }, [geometry, texture])

  useFrame(() => {
    const gift = session.current
    group.current!.visible = Boolean(gift && gift.pose.light > 0)
    if (!gift || gift.pose.light <= 0) return
    const { x, z, w, h, d } = location ?? gifts[gift.index]
    group.current!.position.set(x, (location?.y ?? 0.015) + h * 0.57, z)
    group.current!.scale.set(w, 1, d)
    light.current!.opacity = 0.72 * gift.pose.light
    floor.current!.opacity = 0.85 * gift.pose.light

    const progress = gift.pose.burst
    const burst = !reduceMotion && gift.phase === 'opening' && progress > 0 && progress < 1
    points.current!.visible = burst
    if (!burst) return
    spark.current!.opacity = Math.min(1, progress * 9) * (1 - progress ** 1.8)
    motes.forEach((mote, index) => {
      const t = Math.max(0, progress - mote.delay)
      const radius = 0.055 + t * mote.drift * 0.53
      positions.setXYZ(index, Math.cos(mote.angle) * radius, 0.26 + mote.lift * (1 - (1 - t) ** 2), Math.sin(mote.angle + t) * radius)
    })
    positions.needsUpdate = true
  })

  return (
    <group ref={group} name="Gift reveal light and particles" visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.11, 0]}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshBasicMaterial ref={floor} map={texture} color="#ffc16f" transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      <sprite position={[0, 0.20, 0]} scale={[1.54, 1.02, 1]}>
        <spriteMaterial ref={light} map={texture} color="#ffd28b" transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </sprite>
      <points ref={points} name="Gift sparks" geometry={geometry} frustumCulled={false}>
        <pointsMaterial ref={spark} map={texture} color="#ffdb94" size={0.086} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </points>
    </group>
  )
}

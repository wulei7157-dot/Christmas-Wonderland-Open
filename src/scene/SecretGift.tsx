import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AdditiveBlending, DoubleSide, Float32BufferAttribute } from 'three'
import type { BufferGeometry, Group, Mesh, Points } from 'three'
import { GiftEffects } from './GiftEffects'
import type { GiftSession } from './Gifts'
import { GIFT_CLOSE_SECONDS, GIFT_REVEAL_SECONDS, giftPose } from './interactionMotion'
import { secretGift, withinSecretReach } from './secretGiftLayout'
import type { ScenePicker } from './ScenePicking'

const { x, z, w, h, d, angle } = secretGift
const cap = .055
const rim = h - cap
const paw = [[0,0,.025,.017],[-.024,.024,.01,.013],[0,.034,.01,.015],[.024,.024,.01,.013]]

export function SecretGift({ ground, reduceMotion, picker, resources, prepareSound, playSound, reveal }: {
  ground: number
  reduceMotion: boolean
  picker: ScenePicker
  resources: Record<'box' | 'shell' | 'band' | 'bow' | 'knot', BufferGeometry>
  prepareSound: () => void
  playSound: () => void
  reveal: (dismiss: () => void) => void
}) {
  const root = useRef<Group>(null)
  const body = useRef<Mesh>(null)
  const lid = useRef<Group>(null)
  const dust = useRef<Points>(null)
  const session = useRef<GiftSession | null>(null)
  const { camera, invalidate } = useThree()
  const location = useMemo(() => ({ ...secretGift, y: ground + .006 }), [ground])
  const positions = useMemo(() => new Float32BufferAttribute([
    -.24,.29,.10, .22,.41,.05, -.14,.56,-.18, .08,.63,.13, .26,.22,-.13, -.27,.48,-.06,
  ], 3), [])

  const activate = useCallback(() => {
    if (session.current || !withinSecretReach(camera.position, ground)) return
    prepareSound()
    session.current = { index: 0, phase: 'opening', elapsed: 0, pose: giftPose(0) }
    invalidate()
  }, [camera, ground, invalidate, prepareSound])

  useEffect(() => picker.register(body.current!, {
    kind: 'secretGift', count: 1, hover() {},
    accepts: (_hit, eye) => !session.current && withinSecretReach(eye.position, ground),
    activate,
  }), [picker, activate, ground])

  useFrame(({ clock }, delta) => {
    const gift = session.current
    const near = withinSecretReach(camera.position, ground)
    dust.current!.visible = near && !gift
    if (!reduceMotion && near) dust.current!.position.y = Math.sin(clock.elapsedTime * 2.2) * .036
    if (!gift || gift.phase === 'open') return
    gift.elapsed += delta
    if (gift.phase === 'closing') {
      const t = reduceMotion ? 1 : Math.min(1, gift.elapsed / GIFT_CLOSE_SECONDS)
      gift.pose = giftPose(GIFT_REVEAL_SECONDS * (1 - t))
      if (t === 1) session.current = null
    } else {
      const previousLight = gift.pose.light
      gift.pose = giftPose(reduceMotion ? GIFT_REVEAL_SECONDS : gift.elapsed)
      if (!previousLight && gift.pose.light) playSound()
      if (reduceMotion || gift.elapsed >= GIFT_REVEAL_SECONDS) {
        gift.phase = 'open'
        reveal(() => {
          if (session.current !== gift) return
          gift.phase = 'closing'
          gift.elapsed = 0
          invalidate()
        })
      }
    }
    root.current!.rotation.y = angle + (reduceMotion ? 0 : gift.pose.shake * .72)
    lid.current!.rotation.x = -gift.pose.lid
    if (session.current && gift.phase !== 'open') invalidate()
  }, -1)

  return <>
    <group ref={root} name="Hidden pearl gift" position={[x, location.y, z]} rotation={[0, angle, 0]}>
      <mesh ref={body} geometry={resources.shell} position={[0, rim / 2, 0]} scale={[w, rim, d]}>
        <meshPhysicalMaterial color="#f5edf6" roughness={.54} metalness={.14} clearcoat={.2} />
      </mesh>
      <mesh geometry={resources.band} position={[-.115, rim / 2, 0]} scale={[.058, rim, d + .006]}>
        <meshStandardMaterial color="#bca0ed" roughness={.46} metalness={.19} />
      </mesh>
      <group position={[.052, .118, d / 2 + .002]}>
        {paw.map(([px,py,sx,sy], i) => <mesh key={i} geometry={resources.knot} position={[px,py,0]} scale={[sx,sy,.006]}>
          <meshStandardMaterial color="#d4d9ef" roughness={.42} metalness={.56} />
        </mesh>)}
      </group>
      <group ref={lid} position={[0, rim, -d / 2]} name="Hidden gift hinged lid">
        <mesh geometry={resources.box} position={[0,cap / 2,d / 2]} scale={[w + .009,cap,d + .009]}>
          <meshPhysicalMaterial color="#f5edf6" roughness={.54} metalness={.14} clearcoat={.2} />
        </mesh>
        <mesh geometry={resources.band} position={[-.115,cap + .002,d / 2]} scale={[.058,.008,d + .015]}>
          <meshStandardMaterial color="#bca0ed" roughness={.46} metalness={.19} />
        </mesh>
        <mesh geometry={resources.band} position={[0,cap + .002,d / 2]} scale={[w + .015,.008,.058]}>
          <meshStandardMaterial color="#bca0ed" roughness={.46} metalness={.19} />
        </mesh>
        <mesh geometry={resources.bow} position={[0,cap + .01,d / 2]} scale={.72} rotation={[0,.42,0]}>
          <meshStandardMaterial color="#c8adf4" side={DoubleSide} metalness={.31} roughness={.45} />
        </mesh>
      </group>
      <points ref={dust} name="Nearby gift stardust" visible={false}>
        <bufferGeometry><primitive attach="attributes-position" object={positions} /></bufferGeometry>
        <pointsMaterial color="#ffd596" size={.027} opacity={.68} transparent depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
    <GiftEffects session={session} reduceMotion={reduceMotion} location={location} />
  </>
}

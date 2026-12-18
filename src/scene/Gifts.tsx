import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, MeshPhysicalMaterial, SphereGeometry, Vector3 } from 'three'
import type { Group, Mesh } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { GiftBlessing } from '../blessings'
import { GiftEffects } from './GiftEffects'
import { gifts } from './giftLayout'
import { createGiftRibbons } from './giftRibbons'
import { GIFT_CLOSE_SECONDS, GIFT_REVEAL_SECONDS, giftPose } from './interactionMotion'
import type { ScenePicker } from './ScenePicking'
import { SecretGift } from './SecretGift'

export interface GiftSession {
  index: number
  phase: 'opening' | 'open' | 'closing'
  elapsed: number
  pose: ReturnType<typeof giftPose>
}

function satinBow() {
  const positions: number[] = []
  const sample = (t: number, side: number, edge: number) => {
    const flare = Math.sin(t * Math.PI)
    return new Vector3(
      side * flare * 0.145,
      Math.sin(t * Math.PI * 2) * 0.063 + flare * 0.067,
      edge * (0.017 + flare * 0.022) + (t - 0.5) * side * 0.038,
    ).toArray()
  }
  for (const side of [-1, 1]) {
    for (let step = 0; step < 18; step++) {
      const t = step / 18
      const next = (step + 1) / 18
      const a = sample(t, side, -1)
      const b = sample(t, side, 1)
      const c = sample(next, side, -1)
      const d = sample(next, side, 1)
      positions.push(...a, ...b, ...d, ...a, ...d, ...c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

function createResources() {
  const walls = [
    new BoxGeometry(1, 1, 0.045).translate(0, 0, 0.4775),
    new BoxGeometry(1, 1, 0.045).translate(0, 0, -0.4775),
    new BoxGeometry(0.045, 1, 0.91).translate(0.4775, 0, 0),
    new BoxGeometry(0.045, 1, 0.91).translate(-0.4775, 0, 0),
    new BoxGeometry(0.91, 0.09, 0.91).translate(0, -0.455, 0),
  ]
  const shell = mergeGeometries(walls)!
  walls.forEach((wall) => wall.dispose())
  const band = new BoxGeometry(1, 1, 1)
  const knot = new SphereGeometry(1, 10, 8)
  const bow = satinBow()
  return {
    box: new RoundedBoxGeometry(1, 1, 1, 2, 0.035),
    shell,
    band, knot, bow,
    ribbons: createGiftRibbons(gifts, band, bow, knot),
    papers: gifts.map(({ paper }) => new MeshPhysicalMaterial({ color: paper, roughness: 0.67, metalness: 0.14, clearcoat: 0.16, emissive: '#d8955a', emissiveIntensity: 0 })),
  }
}

interface BoxProps {
  index: number
  resources: ReturnType<typeof createResources>
  session: RefObject<GiftSession | null>
  picker: ScenePicker
  reduceMotion: boolean
  activate: (index: number) => void
}

function GiftBox({ index, resources, session, picker, reduceMotion, activate }: BoxProps) {
  const { x, z, w, h, d, angle } = gifts[index]
  const { height: lidHeight, rim } = resources.ribbons.slots[index]
  const paper = resources.papers[index]
  const root = useRef<Group>(null)
  const lid = useRef<Group>(null)
  const lidPaper = useRef<Mesh>(null)
  const shell = useRef<Mesh>(null)
  const body = useRef<Mesh>(null)
  const hovered = useRef(false)
  const hoverAmount = useRef(0)
  const wasActive = useRef(false)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    resources.ribbons.sync(index, root.current!, lid.current!)
  }, [resources, index])

  useEffect(() => picker.register(body.current!, {
    kind: 'gift',
    count: 1,
    hover(value) { hovered.current = value !== null },
    activate() { activate(index) },
  }), [activate, index, picker])

  useFrame((_, delta) => {
    const current = session.current
    const active = current?.index === index ? current : null
    const target = hovered.current && !current ? 1 : 0
    const previous = hoverAmount.current
    if (!active && !wasActive.current && previous === target) return
    const eased = reduceMotion ? target : previous + (target - previous) * (1 - Math.exp(-12 * delta))
    hoverAmount.current = Math.abs(eased - target) < 0.002 ? target : eased
    const amount = hoverAmount.current
    root.current!.position.y = 0.015 + (reduceMotion ? 0 : amount * 0.047)
    root.current!.rotation.y = angle + (active?.phase === 'opening' && !reduceMotion ? active.pose.shake : 0)
    const lift = active?.pose.lid ?? 0
    lid.current!.rotation.x = -lift
    body.current!.visible = lift < 0.012
    shell.current!.visible = lift >= 0.012
    lidPaper.current!.visible = lift >= 0.012
    paper.emissiveIntensity = amount * 0.23
    resources.ribbons.sync(index, root.current!, lid.current!)
    wasActive.current = Boolean(active)
    if (amount !== target) invalidate()
  })

  return (
    <group ref={root} name={`Gift ${index + 1}`} position={[x, 0.015, z]} rotation={[0, angle, 0]}>
      <mesh ref={body} geometry={resources.box} material={paper} position={[0, h * 0.5, 0]} scale={[w, h, d]} castShadow receiveShadow />
      <mesh ref={shell} visible={false} geometry={resources.shell} material={paper} position={[0, rim * 0.5, 0]} scale={[w, rim, d]} castShadow receiveShadow />
      <group ref={lid} position={[0, rim, -d * 0.5]}>
        <mesh ref={lidPaper} visible={false} geometry={resources.box} material={paper} position={[0, lidHeight * 0.5, d * 0.5]} scale={[w, lidHeight, d]} castShadow />
      </group>
    </group>
  )
}

interface Props {
  picker: ScenePicker
  reduceMotion: boolean
  onReveal: (blessing: GiftBlessing) => void
  onOpen: (index: number) => void
  prepareSound: () => void
  secret?: { ground: number; reveal: (dismiss: () => void) => void; playSound: () => void }
}

export default function Gifts({ picker, reduceMotion, onReveal, onOpen, prepareSound, secret }: Props) {
  const resources = useMemo(createResources, [])
  const session = useRef<GiftSession | null>(null)
  const { invalidate, gl } = useThree()

  const activate = useCallback((index: number) => {
    if (session.current) return
    prepareSound()
    session.current = { index, phase: 'opening', elapsed: 0, pose: giftPose(0) }
    invalidate()
  }, [invalidate, prepareSound])

  useEffect(() => () => {
    for (const geometry of [resources.box, resources.shell, resources.band, resources.knot, resources.bow]) geometry.dispose()
    resources.ribbons.dispose()
    for (const material of resources.papers) material.dispose()
  }, [resources])

  useFrame((_, delta) => {
    const gift = session.current
    if (!gift || gift.phase === 'open') return
    gift.elapsed += delta
    if (gift.phase === 'closing') {
      const progress = reduceMotion ? 1 : Math.min(1, gift.elapsed / GIFT_CLOSE_SECONDS)
      gift.pose = giftPose(GIFT_REVEAL_SECONDS * (1 - progress))
      if (progress === 1) { session.current = null; gl.shadowMap.needsUpdate = true }
      return
    }

    const previousLight = gift.pose.light
    gift.pose = giftPose(reduceMotion ? GIFT_REVEAL_SECONDS : gift.elapsed)
    if (previousLight === 0 && gift.pose.light > 0) onOpen(gift.index)
    if (reduceMotion || gift.elapsed >= GIFT_REVEAL_SECONDS) {
      gift.phase = 'open'
      gl.shadowMap.needsUpdate = true
      onReveal({ giftId: gifts[gift.index].giftId, dismiss: () => {
        if (session.current !== gift) return
        gift.phase = 'closing'
        gift.elapsed = 0
        invalidate()
      } })
    }
  }, -1)

  return (
    <>
      {gifts.map(({ giftId }, index) => <GiftBox key={giftId} index={index} resources={resources} session={session} picker={picker} reduceMotion={reduceMotion} activate={activate} />)}
      {resources.ribbons.meshes.map(mesh => <primitive key={mesh.uuid} object={mesh} />)}
      <GiftEffects session={session} reduceMotion={reduceMotion} />
      {secret && <SecretGift {...secret} resources={resources} reduceMotion={reduceMotion} picker={picker} prepareSound={prepareSound} />}
    </>
  )
}

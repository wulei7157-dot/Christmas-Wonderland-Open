import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, LatheGeometry, Matrix4, Object3D, Vector2 } from 'three'
import type { InstancedMesh, Mesh, ShaderMaterial, Texture } from 'three'
import Glow from './Glow'
import { ORB_SCALE, OrbInterior, glassFragment, glassVertex } from './GuardianOrb'
import type { OrbFeedback } from './GuardianOrb'
import type { GlowSource } from './Glow'
import { writeInstances } from './instances'
import type { Instance } from './instances'
import { branchRadius, seededRandom, TAU } from './layout'
import { updateStarColors, swingProfile, writeHangingMatrix } from './ornamentMotion'
import type { OrnamentMotion } from './ornamentMotion'
import type { ScenePicker } from './ScenePicking'
import { useBellInteraction } from './useBellInteraction'
import type { AwakeningFrame } from '../openingTimeline'

export const STAR_HEIGHT = 5.86
const capHeight = 1.01
const starGlow: GlowSource[] = [
  { position: [0, STAR_HEIGHT, 0], radius: 0.98 * ORB_SCALE, color: '#fff4d6', opacity: 0.21, phase: 0, speed: 0 },
  { position: [0, STAR_HEIGHT, 0], radius: 1.78 * ORB_SCALE, color: '#f2e5b6', opacity: 0.29, phase: 0, speed: 0 },
]

interface HangingInstance extends Instance {
  swing: ReturnType<typeof swingProfile>
}

function facetedStar() {
  const outline = Array.from({ length: 10 }, (_, index) => {
    const angle = Math.PI * 0.5 + index * Math.PI * 0.2
    const radius = index % 2 ? 0.43 : 1
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })
  const positions: number[] = []
  const colors: number[] = []
  for (let index = 0; index < outline.length; index++) {
    const [ax, ay] = outline[index]
    const [bx, by] = outline[(index + 1) % outline.length]
    const a = [ax, ay, 0.05]
    const b = [bx, by, 0.05]
    const c = [ax, ay, -0.05]
    const d = [bx, by, -0.05]
    positions.push(0, 0, 0.36, ...a, ...b, 0, 0, -0.36, ...d, ...c, ...a, ...c, ...d, ...a, ...d, ...b)
    const shade = index % 2 === 0 ? 1 : 0.66
    for (const factor of [shade, shade, shade, shade, shade, shade, 0.52, 0.52, 0.52, 0.52, 0.52, 0.52]) {
      colors.push(factor, factor, factor)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function placeOrnaments() {
  const random = seededRandom(13671)
  const object = new Object3D()
  const balls: HangingInstance[] = []
  const caps: Instance[] = []
  const bells: HangingInstance[] = []
  const stars: Instance[] = []
  const colors = ['#e8ba69', '#e7c48e', '#a9cce2', '#793447', '#dab181', '#9bb8c2']

  for (let index = 0; index < 70; index++) {
    const t = (index + 0.23 + random() * 0.54) / 70
    const y = 0.96 + t ** 1.28 * 4.18
    const angle = index * 2.39996 + (random() - 0.5) * 0.67
    const radius = branchRadius(y) + (random() - 0.35) * 0.14
    const size = (0.058 + random() * 0.082) * (1.09 - t * 0.22)
    object.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
    object.rotation.set((random() - 0.5) * 0.48, angle + Math.PI * 0.5, (random() - 0.5) * 0.55)
    object.scale.set(size, size, size)
    object.updateMatrix()

    if (index % 11 === 2) {
      object.scale.multiplyScalar(1.28)
      object.updateMatrix()
      bells.push({ matrix: object.matrix.clone(), swing: swingProfile(index, 0.052) })
    } else if (index % 15 === 5) {
      object.scale.multiplyScalar(1.2)
      object.updateMatrix()
      stars.push({ matrix: object.matrix.clone(), color: '#ffffff' })
    } else {
      const color = colors[index % colors.length]
      balls.push({ matrix: object.matrix.clone(), color, swing: swingProfile(index, 0.10) })
      object.translateY(size * capHeight)
      object.updateMatrix()
      caps.push({ matrix: object.matrix.clone() })
    }
  }
  return { balls, caps, bells, stars }
}

interface Props extends OrnamentMotion {
  sprite: () => Promise<Texture>
  guardianOpacity: RefObject<number>
  orb: RefObject<OrbFeedback>
  picker: ScenePicker
  onStarTap: () => void
  onRingBell: (index: number) => void
  starFlash: RefObject<number>
  topperMesh: RefObject<Mesh | null>
  awakening: AwakeningFrame
}

export default function Ornaments({ orb, sprite, guardianOpacity, reduceMotion, animationTime, picker, onStarTap, onRingBell, starFlash, topperMesh, awakening }: Props) {
  const balls = useRef<InstancedMesh>(null)
  const caps = useRef<InstancedMesh>(null)
  const bells = useRef<InstancedMesh>(null)
  const clappers = useRef<InstancedMesh>(null)
  const stars = useRef<InstancedMesh>(null)
  const topper = useRef<ShaderMaterial>(null)
  const previousTime = useRef(Number.NaN)
  const animated = useMemo(() => ({
    matrix: new Matrix4(),
    capOffset: new Matrix4().makeTranslation(0, capHeight, 0),
  }), [])
  const arrangement = useMemo(placeOrnaments, [])
  useBellInteraction(bells, clappers, arrangement.bells, picker, { reduceMotion, animationTime }, onRingBell)
  const star = useMemo(facetedStar, [])
  const glass = useMemo(() => ({ emissive: { value: new Color('#c97321') }, gain: { value: 1 } }), [])
  const bell = useMemo(() => new LatheGeometry([
    [0.0, 0.9], [0.34, 0.86], [0.48, 0.54], [0.57, 0.05], [0.69, -0.43],
    [0.91, -0.65], [0.91, -0.77], [0.77, -0.77], [0.65, -0.48], [0.48, 0.05],
    [0.38, 0.48], [0.26, 0.74], [0.0, 0.77],
  ].map(([x, y]) => new Vector2(x, y)), 18, 0, TAU), [])

  useLayoutEffect(() => {
    for (const ref of [balls, caps]) ref.current!.instanceMatrix.setUsage(DynamicDrawUsage)
    writeInstances(balls.current!, arrangement.balls)
    writeInstances(caps.current!, arrangement.caps)
    writeInstances(stars.current!, arrangement.stars)
    stars.current!.instanceColor!.setUsage(DynamicDrawUsage)
    balls.current!.boundingSphere!.radius += 0.04
  }, [arrangement])
  useEffect(() => () => { star.dispose(); bell.dispose() }, [star, bell])
  useEffect(() => picker.register(topperMesh.current!, {
    kind: 'star',
    count: 1,
    hover() {},
    activate: onStarTap,
  }), [onStarTap, picker, topperMesh])

  useFrame(() => {
    const time = reduceMotion ? -1 : animationTime.current
    const { gain, emissive } = topper.current!.uniforms
    gain.value = awakening.topper
    const flash = awakening.active ? awakening.pulse * 0.79 : starFlash.current * 1.74
    emissive.value.setHex(0xc97321).multiplyScalar(0.29 * awakening.topper + flash)
    if (previousTime.current === time) return
    previousTime.current = time

    const { matrix, capOffset } = animated
    arrangement.balls.forEach((ball, index) => {
      writeHangingMatrix(matrix, ball.matrix, capHeight, ball.swing, time)
      balls.current!.setMatrixAt(index, matrix)
      caps.current!.setMatrixAt(index, matrix.multiply(capOffset))
    })
    for (const ref of [balls, caps]) ref.current!.instanceMatrix.needsUpdate = true

    updateStarColors(stars.current!.instanceColor!, time)
  })

  return (
    <>
      <instancedMesh ref={balls} args={[undefined, undefined, arrangement.balls.length]}>
        <sphereGeometry args={[1, 22, 14]} />
        <meshPhysicalMaterial roughness={0.185} metalness={0.66} clearcoat={0.99} clearcoatRoughness={0.065} envMapIntensity={1.37} />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, arrangement.caps.length]}>
        <cylinderGeometry args={[0.26, 0.33, 0.35, 10]} />
        <meshStandardMaterial color="#c9a36b" roughness={0.37} metalness={0.77} />
      </instancedMesh>
      <instancedMesh ref={bells} args={[bell, undefined, arrangement.bells.length]}>
        <meshStandardMaterial color="#e5b564" roughness={0.25} metalness={0.73} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={clappers} args={[undefined, undefined, arrangement.bells.length]}>
        <sphereGeometry onUpdate={(geometry) => geometry.translate(0, -0.75, 0)} args={[0.22, 9, 6]} />
        <meshStandardMaterial color="#af8357" roughness={0.37} metalness={0.71} />
      </instancedMesh>
      <instancedMesh ref={stars} args={[star, undefined, arrangement.stars.length]}>
        <meshStandardMaterial color="#f9c779" roughness={0.22} metalness={0.64} />
      </instancedMesh>
      <mesh ref={topperMesh} name="Stardust Guardian Orb" position={[0, STAR_HEIGHT, 0]} renderOrder={6}>
        <icosahedronGeometry args={[0.35 * ORB_SCALE, 1]} />
        <shaderMaterial ref={topper} uniforms={glass} vertexShader={glassVertex} fragmentShader={glassFragment}
          transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <OrbInterior orb={orb} sprite={sprite} height={STAR_HEIGHT} awakening={awakening}
        guardianOpacity={guardianOpacity} reduceMotion={reduceMotion} animationTime={animationTime} />
      <mesh position={[0, STAR_HEIGHT - 0.4175, 0]}>
        <cylinderGeometry args={[0.038, 0.045, 0.275, 9]} />
        <meshStandardMaterial color="#a97943" metalness={0.66} roughness={0.49} />
      </mesh>
      <Glow sources={starGlow} reduceMotion={reduceMotion} animationTime={animationTime} awakening={awakening} kind="topper" />
    </>
  )
}

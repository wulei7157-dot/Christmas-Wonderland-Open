import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CatmullRomCurve3, Color, DynamicDrawUsage, Object3D, TubeGeometry, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import Glow from './Glow'
import type { GlowSource } from './Glow'
import { writeInstances } from './instances'
import { bulbLayout, garlandPoint } from './layout'
import { garlandBrightness } from './ornamentMotion'
import type { OrnamentMotion } from './ornamentMotion'
import { lampGain, lampOrder } from '../openingTimeline'
import type { AwakeningFrame } from '../openingTimeline'

const lampColors = ['#ffca79', '#ffe4ad', '#ffb762', '#fff0ce']

export default function Garland({ reduceMotion, animationTime, awakening }: OrnamentMotion & { awakening: AwakeningFrame }) {
  const mesh = useRef<InstancedMesh>(null)
  const previousTime = useRef(Number.NaN)
  const previousSpiral = useRef(Number.NaN)
  const lightColor = useMemo(() => new Color(), [])
  const { wire, lamps, glows } = useMemo(() => {
    const steps = Array.from({ length: 220 }, (_, index) => {
      const point = garlandPoint(index / 219)
      return new Vector3(point.x, point.y, point.z)
    })
    const wire = new TubeGeometry(new CatmullRomCurve3(steps), 420, 0.005, 3, false)
    const object = new Object3D()
    const glows: GlowSource[] = []
    const lamps = bulbLayout(172).map((lamp) => {
      const color = lampColors[Math.floor(lamp.tint * lampColors.length)]
      const phase = lamp.angle + lamp.tint * 8
      const speed = 0.74 + lamp.tint * 0.27
      object.position.set(lamp.x, lamp.y, lamp.z)
      object.scale.set(lamp.size, lamp.size * 1.42, lamp.size)
      object.rotation.set(0.22, lamp.angle, Math.cos(lamp.angle) * 0.15)
      object.updateMatrix()
      glows.push({
        position: [lamp.x, lamp.y, lamp.z],
        radius: 0.088 + lamp.size * 3.4,
        color,
        opacity: 0.48 + lamp.tint * 0.53,
        phase,
        speed,
      })
      return { matrix: object.matrix.clone(), color: new Color(color), phase, speed }
    })
    return { wire, lamps, glows }
  }, [])

  useLayoutEffect(() => {
    writeInstances(mesh.current!, lamps)
    mesh.current!.instanceColor!.setUsage(DynamicDrawUsage)
  }, [lamps])
  useEffect(() => () => wire.dispose(), [wire])
  useFrame(() => {
    const time = reduceMotion ? -1 : animationTime.current
    const spiral = awakening.spiral
    if (previousTime.current === time && previousSpiral.current === spiral) return
    previousTime.current = time
    previousSpiral.current = spiral
    const bulbs = mesh.current!
    lamps.forEach(({ color, phase, speed }, index) => {
      const gain = lampGain(spiral, lampOrder(index, lamps.length))
      lightColor.copy(color).multiplyScalar(garlandBrightness(time, phase, speed) * gain)
      bulbs.setColorAt(index, lightColor)
    })
    bulbs.instanceColor!.needsUpdate = true
  })

  return (
    <>
      <mesh geometry={wire}>
        <meshStandardMaterial color="#233d32" roughness={0.74} metalness={0.18} />
      </mesh>
      <instancedMesh ref={mesh} args={[undefined, undefined, lamps.length]}>
        <sphereGeometry args={[1, 9, 7]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <Glow sources={glows} reduceMotion={reduceMotion} animationTime={animationTime} awakening={awakening} kind="spiral" />
    </>
  )
}

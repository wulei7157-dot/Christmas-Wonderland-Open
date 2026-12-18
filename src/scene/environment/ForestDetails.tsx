import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Color, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three'
import type { BufferGeometry, MeshBasicMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { seededRandom, TAU } from '../layout'
import { type GroundHeight, snowLantern } from './snowTerrain'
import type { AwakeningFrame } from '../../openingTimeline'

const coldGlass = new Color('#292e3d')
const warmGlass = new Color('#e9b572')

function woodlandDetails(snowHeight: GroundHeight) {
  const parts: BufferGeometry[] = []
  const random = seededRandom(14302)
  const lanternY = snowHeight(snowLantern.x, snowLantern.z)

  function paint(geometry: BufferGeometry, tint: string) {
    const color = new Color(tint)
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    const data = new Float32Array(mesh.getAttribute('position').count * 3)
    for (let index = 0; index < data.length; index += 3) color.toArray(data, index)
    mesh.setAttribute('color', new Float32BufferAttribute(data, 3))
    parts.push(mesh)
    if (mesh !== geometry) geometry.dispose()
  }

  const yAxis = new Vector3(0, 1, 0)
  function twig(from: Vector3, to: Vector3, width: number, tint: string) {
    const direction = to.clone().sub(from)
    const orient = new Quaternion().setFromUnitVectors(yAxis, direction.clone().normalize())
    const stick = new CylinderGeometry(width * 0.36, width, direction.length(), 5)
    stick.applyMatrix4(new Matrix4().makeRotationFromQuaternion(orient)).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    paint(stick, tint)
  }

  const post = new Vector3(snowLantern.x, lanternY, snowLantern.z)
  const bronze = '#4f413a'
  function lanternRing(top: number, base: number, size: number, y: number) {
    paint(new CylinderGeometry(top, base, size, 6).translate(post.x, post.y + y, post.z), bronze)
  }
  lanternRing(0.148, 0.187, 0.072, 0.048)
  lanternRing(0.157, 0.176, 0.034, 0.105)
  lanternRing(0.174, 0.166, 0.032, 0.371)
  lanternRing(0.069, 0.186, 0.102, 0.432)
  lanternRing(0.063, 0.074, 0.037, 0.498)
  for (let index = 0; index < 6; index++) {
    const angle = index * TAU / 6
    const dx = Math.sin(angle) * 0.145, dz = Math.cos(angle) * 0.145
    twig(new Vector3(post.x + dx * 1.07, post.y + 0.11, post.z + dz * 1.07),
      new Vector3(post.x + dx, post.y + 0.365, post.z + dz), 0.013, '#524941')
  }
  paint(new TorusGeometry(0.047, 0.010, 5, 12).rotateY(-0.19).translate(post.x, post.y + 0.542, post.z), bronze)
  const panes = new CylinderGeometry(0.141, 0.149, 0.251, 6).translate(post.x, post.y + snowLantern.flameHeight, post.z)

  const stump = { x: 7.05, z: -2.72, y: snowHeight(7.05, -2.72) }
  paint(new CylinderGeometry(0.169, 0.236, 0.256, 7).translate(stump.x, stump.y + 0.075, stump.z), '#46444a')
  paint(new IcosahedronGeometry(1, 1).scale(0.186, 0.066, 0.173).translate(stump.x - 0.018, stump.y + 0.218, stump.z), '#8d9db2')
  twig(new Vector3(stump.x, stump.y + 0.025, stump.z), new Vector3(stump.x + 0.32, stump.y - 0.008, stump.z + 0.12), 0.073, '#434652')

  for (const [x, z, height] of [[-6.3, 0.38, 0.27], [-8.17, -2.46, 0.41], [8.74, -4.8, 0.32], [5.96, 3.75, 0.24], [-7.7, -9.6, 0.35]]) {
    const ground = snowHeight(x, z)
    const root = new Vector3(x, ground - 0.036, z)
    for (let i = 0; i < 4; i++) {
      const angle = i * TAU / 4 + random() * 1.5
      const reach = height * (0.43 + 0.62 * random())
      const tip = new Vector3(x + Math.sin(angle) * reach, ground + height * (0.54 + random() * 0.35), z + Math.cos(angle) * reach)
      twig(root, tip, 0.014 + random() * 0.011, '#3e4c5d')
      const fork = root.clone().lerp(tip, 0.59)
      twig(fork, new Vector3(tip.x + Math.cos(angle) * height * 0.29, tip.y + height * 0.12, tip.z - Math.sin(angle) * height * 0.29), 0.009, '#596679')
      if (i % 2 === 0) paint(new IcosahedronGeometry(1).scale(0.09, 0.034, 0.064)
        .rotateY(angle).translate(fork.x, fork.y + 0.017, fork.z), '#8a9aaf')
    }
  }

  const details = mergeGeometries(parts)
  parts.forEach((geometry) => geometry.dispose())
  return { details, panes }
}

export function ForestDetails({ snowHeight, awakening }: { snowHeight: GroundHeight; awakening: AwakeningFrame }) {
  const { details, panes } = useMemo(() => woodlandDetails(snowHeight), [snowHeight])
  const glass = useRef<MeshBasicMaterial>(null)
  useFrame(() => { glass.current!.color.copy(coldGlass).lerp(warmGlass, awakening.lantern) })
  useEffect(() => () => {
    details.dispose()
    panes.dispose()
  }, [details, panes])

  return (
    <>
      <mesh name="Lantern frame, snow stump and winter brush" geometry={details}>
        <meshStandardMaterial vertexColors roughness={0.82} />
      </mesh>
      <mesh name="Warm lantern panes" geometry={panes}>
        <meshBasicMaterial ref={glass} color={warmGlass} fog />
      </mesh>
    </>
  )
}

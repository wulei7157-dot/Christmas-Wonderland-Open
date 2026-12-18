import { useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { BoxGeometry, Mesh, MeshBasicMaterial, PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { STAR_HEIGHT } from './Ornaments'
import type { AmbientLight, DirectionalLight, HemisphereLight, PointLight } from 'three'
import { easeUnit } from '../openingTimeline'
import type { AwakeningFrame } from '../openingTimeline'

export default function Lighting({ compact, awakening }: { compact: boolean; awakening: AwakeningFrame }) {
  const { gl, scene } = useThree()
  const ambient = useRef<AmbientLight>(null)
  const sky = useRef<HemisphereLight>(null)
  const key = useRef<DirectionalLight>(null)
  const moon = useRef<DirectionalLight>(null)
  const base = useRef<PointLight>(null)
  const branches = useRef<PointLight>(null)
  const top = useRef<PointLight>(null)
  const rim = useRef<PointLight>(null)
  const wasOpening = useRef(false)

  useLayoutEffect(() => {
    const studio = new RoomEnvironment()
    const box = new BoxGeometry(3.5, 7, 0.08)
    const card = new MeshBasicMaterial({ color: '#b9d6ff' })
    const fill = new Mesh(box, card)
    fill.position.set(4, 4.1, 3)
    fill.rotation.y = -0.72
    studio.add(fill)
    const generator = new PMREMGenerator(gl)
    const reflection = generator.fromScene(studio, 0.045, 0.1, 50)
    scene.environment = reflection.texture
    scene.environmentIntensity = 0.43
    studio.dispose()
    generator.dispose()
    gl.shadowMap.needsUpdate = true
    return () => {
      scene.environment = null
      reflection.dispose()
    }
  }, [gl, scene, compact])

  useFrame(() => {
    if (!awakening.active && !wasOpening.current) return
    wasOpening.current = awakening.active
    const { ambient: cool, spiral, topper, warm } = awakening
    ambient.current!.intensity = 0.16 * cool
    sky.current!.intensity = 0.65 * cool
    moon.current!.intensity = 1.95 * cool
    rim.current!.intensity = 5.5 * cool
    scene.environmentIntensity = 0.43 * cool
    key.current!.intensity = 1.78 * warm
    base.current!.intensity = 10 * (0.015 + 0.985 * easeUnit((spiral - 0.44) / 0.56))
    branches.current!.intensity = 4.7 * Math.max(warm, topper * 0.18)
    branches.current!.position.y = spiral === 1 ? 3.46 : 3.46 + Math.sin(Math.PI * spiral) * (5.2 - 4.24 * spiral - 3.46)
    top.current!.intensity = 2.7 * topper
  })

  return (
    <>
      <ambientLight ref={ambient} color="#a3b6db" intensity={0.16} />
      <hemisphereLight ref={sky} color="#a9c9f6" groundColor="#263829" intensity={0.65} />
      <directionalLight
        ref={key}
        position={[-4.5, 7.7, 5.5]}
        color="#ffe2b1"
        intensity={1.78}
        castShadow
        shadow-mapSize={compact ? [1024, 1024] : [1536, 1536]}
        shadow-camera-left={-4.8}
        shadow-camera-right={4.8}
        shadow-camera-top={6.2}
        shadow-camera-bottom={-3.8}
        shadow-camera-near={0.4}
        shadow-camera-far={18}
        shadow-normalBias={0.037}
        shadow-radius={3.5}
      />
      <directionalLight ref={moon} position={[4.8, 5.2, -3.7]} color="#92b6ff" intensity={1.95} />
      <pointLight ref={base} position={[0.15, 1.15, 2.9]} color="#ffca89" intensity={10} distance={6.5} decay={2} />
      <pointLight ref={branches} position={[-0.2, 3.46, 2.16]} color="#ffd0a0" intensity={4.7} distance={4.4} decay={2} />
      <pointLight ref={top} position={[0.02, STAR_HEIGHT - 0.07, 0.24]} color="#ffc174" intensity={2.7} distance={3} decay={2} />
      <pointLight ref={rim} position={[2.5, 1.6, 0.3]} color="#a2c9ff" intensity={5.5} distance={6} decay={2} />
    </>
  )
}

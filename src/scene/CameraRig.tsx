import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import type { ComponentRef, RefObject } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Spherical, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import { cameraFraming, LOOK_HEIGHT, MIN_POLAR, polarLimit, PRESET_SECONDS, presetAngles, shortestAzimuth } from './framing'
import type { CameraPreset } from './framing'
import type { AwakeningFrame } from '../openingTimeline'
import { eyeFloor, walk } from './exploration'
import { festivalDrift, snowHeight } from './environment/snowTerrain'

export interface CameraActions {
  move: (right: number, forward: number, stop?: boolean) => void
  setView: (preset: CameraPreset) => void
  handleKey: (key: string) => boolean
}

interface CameraTransition {
  center: Vector3
  destination: Vector3
  start: Spherical
  end: Spherical
  duration: number
  elapsed: number
}

const dampingAt60Hz = 0.09

interface CameraRigProps {
  actions: RefObject<CameraActions | null>
  reduceMotion: boolean
  opening: boolean
  awakening: AwakeningFrame
  onViewChange: (preset: CameraPreset | null) => void
}

export default function CameraRig({ actions, reduceMotion, opening, awakening, onViewChange }: CameraRigProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera: activeCamera, size, invalidate } = useThree()
  const camera = activeCamera as PerspectiveCamera
  const frame = useMemo(() => cameraFraming(size.width, size.height), [size.width, size.height])
  const maxPolar = polarLimit(frame.maxDistance)
  const target = useMemo(() => new Vector3(0, LOOK_HEIGHT, 0), [])
  const origin = useMemo(() => {
    const { theta, phi } = presetAngles('Front')
    return new Spherical(frame.distance, phi, theta)
  }, [frame.distance])
  const transition = useRef<CameraTransition | null>(null)
  const sample = useMemo(() => new Spherical(), [])
  const previousOpening = useRef(opening)
  const previousFocus = useRef(0)
  const input = useRef({ right: 0, forward: 0, x: 0, z: 0 })
  const lastEye = useMemo(() => new Vector3(), [])

  const frameFront = useCallback((focus: number) => {
    const orbit = controls.current!
    orbit.target.copy(target)
    orbit.target.y += 0.64 * focus
    camera.position.setFromSpherical(origin).multiplyScalar(1 - 0.13 * focus).add(orbit.target)
    orbit.update()
    previousFocus.current = focus
  }, [camera, origin, target])

  useLayoutEffect(() => {
    camera.setViewOffset(size.width, size.height, -size.width * frame.offsetX, -size.height * frame.offsetY, size.width, size.height)
    frameFront(awakening.focus)
    transition.current = null
    onViewChange('Front')
    invalidate()
  }, [awakening, camera, size.width, size.height, frame, frameFront, invalidate, onViewChange])

  useLayoutEffect(() => {
    if (previousOpening.current === opening) return
    previousOpening.current = opening
    const orbit = controls.current!
    const damping = orbit.enableDamping
    orbit.enableDamping = false
    orbit.update()
    frameFront(0)
    orbit.enableDamping = damping
    transition.current = null
    onViewChange('Front')
    invalidate()
  }, [opening, frameFront, invalidate, onViewChange])

  useLayoutEffect(() => {
    if (opening) return

    function move(right: number, forward: number, stop = false) {
      const intent = input.current
      if (right || forward) {
        transition.current = null
        onViewChange(null)
      }
      intent.right = right
      intent.forward = forward
      if (stop) intent.x = intent.z = 0
      invalidate()
    }

    function moveTo(destination: Spherical, duration: number, reset = false) {
      const orbit = controls.current!
      move(0, 0, true)
      const center = orbit.target.clone()
      const endCenter = reset ? target : center
      const start = new Spherical().setFromVector3(camera.position.clone().sub(center))
      const damping = orbit.enableDamping
      // Clear drag inertia without moving the visible starting position.
      orbit.enableDamping = false
      orbit.update()
      orbit.target.copy(reduceMotion ? endCenter : center)
      camera.position.setFromSpherical(reduceMotion ? destination : start).add(orbit.target)
      orbit.update()
      orbit.enableDamping = damping
      if (reduceMotion) {
        transition.current = null
      } else {
        destination.theta = shortestAzimuth(start.theta, destination.theta)
        transition.current = { start, end: destination, duration, elapsed: 0, center, destination: endCenter }
      }
      invalidate()
    }

    function setView(preset: CameraPreset) {
      const { theta, phi } = presetAngles(preset)
      onViewChange(preset)
      moveTo(new Spherical(frame.distance, phi, theta), PRESET_SECONDS, true)
    }

    actions.current = {
      move,
      setView,
      handleKey: (key) => {
        const position = transition.current?.end.clone() ?? new Spherical().setFromVector3(camera.position.clone().sub(controls.current!.target))
        switch (key) {
          case 'Home': setView('Front'); return true
          case 'ArrowLeft': position.theta += 0.16; break
          case 'ArrowRight': position.theta -= 0.16; break
          case 'ArrowUp': position.phi -= 0.09; break
          case 'ArrowDown': position.phi += 0.09; break
          case '+': case '=': position.radius *= 0.92; break
          case '-': position.radius *= 1.09; break
          default: return false
        }
        position.phi = MathUtils.clamp(position.phi, MIN_POLAR, maxPolar)
        position.radius = MathUtils.clamp(position.radius, frame.minDistance, frame.maxDistance)
        onViewChange(null)
        moveTo(position, 0.18)
        return true
      },
    }
    return () => { actions.current = null; move(0, 0, true) }
  }, [actions, camera, frame, invalidate, maxPolar, onViewChange, opening, reduceMotion, target])

  useFrame((_, delta) => {
    if (controls.current) controls.current.dampingFactor = 1 - (1 - dampingAt60Hz) ** (delta * 60)
  }, -2)

  useFrame(() => {
    if (opening && awakening.focus !== previousFocus.current) frameFront(awakening.focus)
  }, -1.5)

  useFrame((_, delta) => {
    const motion = transition.current
    if (!motion || !controls.current) return
    motion.elapsed += delta
    const progress = reduceMotion ? 1 : Math.min(1, motion.elapsed / motion.duration)
    const eased = progress * progress * (3 - 2 * progress)
    sample.set(
      MathUtils.lerp(motion.start.radius, motion.end.radius, eased),
      MathUtils.lerp(motion.start.phi, motion.end.phi, eased),
      MathUtils.lerp(motion.start.theta, motion.end.theta, eased),
    )
    controls.current.target.lerpVectors(motion.center, motion.destination, eased)
    camera.position.setFromSpherical(sample).add(controls.current.target)
    controls.current.update()
    if (progress === 1) transition.current = null
    else invalidate()
  })

  useFrame((_, delta) => {
    const orbit = controls.current
    if (!orbit || opening) return
    const center = orbit.target
    const v = input.current
    if (v.right || v.forward || v.x || v.z) {
      const { x, z } = center
      walk(center, v, v.right, v.forward, orbit.getAzimuthalAngle(), Math.min(delta, .08))
      camera.position.x += center.x - x
      camera.position.z += center.z - z
      camera.updateMatrixWorld()
      invalidate()
    }
    if ((!center.x && !center.z) || lastEye.equals(camera.position)) return
    const { x, z } = camera.position
    const terrain = snowHeight(x, z) + festivalDrift(x, z)
    const floor = Math.max(terrain + .65, eyeFloor(x, z),
      Math.min(7, (-z - 19) * 1.6) - Math.max(0, Math.abs(x + 12) - 8))
    if (camera.position.y < floor) {
      camera.position.y = floor
      camera.lookAt(center)
      camera.updateMatrixWorld()
    }
    lastEye.copy(camera.position)
  })

  return (
    <OrbitControls
      ref={controls}
      target={target}
      enabled={!opening}
      enablePan={false}
      enableDamping={!reduceMotion && !opening}
      dampingFactor={dampingAt60Hz}
      rotateSpeed={0.53}
      zoomSpeed={0.65}
      minDistance={frame.minDistance}
      maxDistance={frame.maxDistance}
      minPolarAngle={MIN_POLAR}
      maxPolarAngle={maxPolar}
      onStart={() => {
        transition.current = null
        onViewChange(null)
      }}
    />
  )
}

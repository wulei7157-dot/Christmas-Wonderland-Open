import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { Mesh } from 'three'
import CameraRig from './CameraRig'
import type { CameraActions } from './CameraRig'
import { FOV } from './framing'
import type { CameraPreset } from './framing'
import Garland from './Garland'
import Gifts from './Gifts'
import Lighting from './Lighting'
import Ornaments, { STAR_HEIGHT } from './Ornaments'
import PineTree from './PineTree'
import Snowfall from './Snowfall'
import WinterLandscape from './WinterLandscape'
import { secretGift } from './secretGiftLayout'
import { createScenePicker, ScenePicking } from './ScenePicking'
import type { ObjectActions } from './ScenePicking'
import type { GiftBlessing, GuardianMessage } from '../blessings'
import type { Soundscape } from '../audio/Soundscape'
import { createGuardianAssets, DragonGuardian } from './guardian/DragonGuardian'
import { idleQueue } from '../idleQueue'
import { createStarSequence } from './guardian/guardianMotion'
import { createGuardianReactionEvents } from './guardian/guardianReactions'
import GoldenOrbit from './environment/GoldenOrbit'
import Meteor from './environment/Meteor'
import { awakeningFrame } from '../openingTimeline'
import type { TopperProjection } from '../openingTimeline'

interface Props {
  actions: RefObject<CameraActions | null>
  objectActions: RefObject<ObjectActions | null>
  projectTopper: RefObject<TopperProjection | null>
  openingClock: RefObject<number | null>
  soundscape: Soundscape
  covered: boolean
  opening: boolean
  reduceMotion: boolean
  onViewChange: (preset: CameraPreset | null) => void
  onReady: () => void
  onFailure: () => void
  onReveal: (blessing: GiftBlessing) => void
  onSecretGift: (dismiss: () => void) => void
  onGuardianMessage: (reason: GuardianMessage) => void
}

function WinterScene({ actions, objectActions, projectTopper, openingClock, opening, soundscape, reduceMotion, onViewChange, onReady, onFailure, onReveal, onGuardianMessage, onSecretGift }: Props) {
  const canvas = useThree((state) => state.gl.domElement)
  const camera = useThree((state) => state.camera)
  const compact = useThree((state) => state.size.width < 760)
  const compactEnvironment = useThree((state) => state.size.width < 760 || state.size.height < 560)
  const animationTime = useRef(0)
  const starFlash = useRef(0)
  const topperMesh = useRef<Mesh>(null)
  const [awakening] = useState(() => awakeningFrame(openingClock.current))
  const [guardianActive, setGuardianActive] = useState(false)
  const [secretUnlocked, setSecretUnlocked] = useState(false)
  const guardianOpacity = useRef(0)
  const orb = useRef({ tap: 0, tappedAt: -Infinity, landedAt: Infinity })
  const revealGuardian = useCallback((reason: GuardianMessage) => {
    if (reason === 'arrival') {
      orb.current.landedAt = performance.now()
      setSecretUnlocked(true)
    }
    onGuardianMessage(reason)
  }, [onGuardianMessage])
  const guardianAssets = useMemo(createGuardianAssets, [])
  const picker = useMemo(createScenePicker, [])
  const sequence = useMemo(createStarSequence, [])
  const reactionEvents = useMemo(createGuardianReactionEvents, [])
  const ringBell = useCallback((index: number) => {
    soundscape.playBell(index)
    reactionEvents.emit({ kind: 'surprised' })
  }, [reactionEvents, soundscape])
  const prepareEffects = useCallback(() => soundscape.prepareEffects(), [soundscape])
  const playSecretGift = useCallback(() => soundscape.playCue('gift'), [soundscape])
  const shareGiftOpening = useCallback((giftIndex: number) => {
    soundscape.playCue('gift')
    reactionEvents.emit({ kind: 'happy', giftIndex })
  }, [reactionEvents, soundscape])
  const playGuardianArrival = useCallback(() => soundscape.playCue('arrival'), [soundscape])
  const playGuardianGreeting = useCallback(() => {
    soundscape.prepareEffects()
    soundscape.playCue('greeting')
  }, [soundscape])
  const tapStar = useCallback(() => {
    const now = performance.now()
    const summoned = sequence.tap(now)
    orb.current.tap = sequence.pendingTaps
    orb.current.tappedAt = now
    if (summoned) {
      prepareEffects()
      setGuardianActive(true)
    }
  }, [prepareEffects, sequence])
  const retryGuardian = useCallback(() => {
    sequence.retry()
    setGuardianActive(false)
  }, [sequence])
  useFrame(() => { awakeningFrame(openingClock.current, awakening) }, -3)
  useFrame((_, delta) => {
    if (!reduceMotion) animationTime.current += delta
  }, -2)

  useLayoutEffect(() => {
    const point = new Vector3()
    projectTopper.current = () => {
      if (!topperMesh.current) return null
      const bounds = canvas.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return null
      camera.updateMatrixWorld()
      topperMesh.current.getWorldPosition(point).project(camera)
      if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1) return null
      return { x: bounds.left + (point.x + 1) * bounds.width / 2, y: bounds.top + (1 - point.y) * bounds.height / 2 }
    }
    return () => { projectTopper.current = null }
  }, [camera, canvas, projectTopper])

  useEffect(() => {
    let cancel: (() => void) | undefined
    const ready = requestAnimationFrame(() => {
      onReady()
      soundscape.onSceneReady()
      const connection = (navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string }
      }).connection
      if (connection?.saveData || connection?.effectiveType?.includes('2g')) return
      const windFirst = soundscape.settings.wind && !soundscape.settings.music
      cancel = idleQueue([
        () => soundscape.preload(windFirst ? 'wind' : 'music'),
        guardianAssets.sprite,
        guardianAssets.blink,
        () => soundscape.preload(windFirst ? 'music' : 'wind'),
      ])
    })
    const handleLoss = (event: Event) => {
      event.preventDefault()
      onFailure()
    }
    canvas.addEventListener('webglcontextlost', handleLoss)
    return () => {
      cancelAnimationFrame(ready)
      cancel?.()
      guardianAssets.dispose()
      canvas.removeEventListener('webglcontextlost', handleLoss)
    }
  }, [canvas, guardianAssets, onReady, onFailure, soundscape])

  return (
    <>
      <CameraRig actions={actions} reduceMotion={reduceMotion} opening={opening} awakening={awakening} onViewChange={onViewChange} />
      <ScenePicking picker={picker} actions={objectActions} interruptStar={sequence.interrupt} />
      <WinterLandscape compact={compactEnvironment} animationTime={animationTime} awakening={awakening} secretVisible={secretUnlocked && !opening}>
        {height => <Gifts picker={picker} reduceMotion={reduceMotion} onReveal={onReveal} onOpen={shareGiftOpening} prepareSound={prepareEffects}
          secret={secretUnlocked && !opening ? { ground: height(secretGift.x, secretGift.z), reveal: onSecretGift, playSound: playSecretGift } : undefined} />}
      </WinterLandscape>
      <group name="Christmas tree">
        <PineTree />
        <Ornaments orb={orb} sprite={guardianAssets.orb} guardianOpacity={guardianOpacity} reduceMotion={reduceMotion} animationTime={animationTime} picker={picker} onStarTap={tapStar}
          onRingBell={ringBell} starFlash={starFlash} topperMesh={topperMesh} awakening={awakening} />
        <Garland reduceMotion={reduceMotion} animationTime={animationTime} awakening={awakening} />
      </group>
      {guardianActive && <group visible={!opening}>
        <DragonGuardian assets={guardianAssets} guardianOpacity={guardianOpacity} picker={picker} reactionEvents={reactionEvents} starHeight={STAR_HEIGHT} starFlash={starFlash} reduceMotion={reduceMotion}
          onReveal={revealGuardian} onArrivalSound={playGuardianArrival} onGreetingSound={playGuardianGreeting} onLoadFailure={retryGuardian} />
      </group>}
      <Lighting compact={compact} awakening={awakening} />
      <Snowfall compact={compactEnvironment} animationTime={animationTime} />
      <GoldenOrbit compact={compactEnvironment} animationTime={animationTime} starHeight={STAR_HEIGHT} awakening={awakening} />
      {!reduceMotion && <Meteor animationTime={animationTime} />}
    </>
  )
}

export default function WinterCanvas(props: Props) {
  return (
    <Canvas
      dpr={[1, 1.45]}
      camera={{ fov: FOV, near: 0.15, far: 120 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      shadows="percentage"
      frameloop={props.reduceMotion || props.covered ? 'demand' : 'always'}
      onCreated={({ gl }) => { gl.shadowMap.autoUpdate = false }}
    >
      <WinterScene {...props} />
    </Canvas>
  )
}

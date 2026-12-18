import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import type { CameraActions } from './scene/CameraRig'
import Exploration from './Exploration'
import { CAMERA_PRESETS } from './scene/framing'
import type { CameraPreset } from './scene/framing'
import BlessingCard from './BlessingCard'
import type { GiftBlessing, GuardianMessage, SceneBlessing } from './blessings'
import { readLocale, translations, writeLocale } from './i18n'
import type { Locale } from './i18n'
import { LanguageControl } from './LanguageControl'
import type { ObjectActions } from './scene/ScenePicking'
import { AudioControls } from './audio/AudioControls'
import type { AudioActions } from './audio/AudioControls'
import { Soundscape } from './audio/Soundscape'
import { readSoundSettings } from './audio/soundSettings'
import { Prologue } from './Prologue'
import type { ProloguePhase } from './Prologue'
import { hasCompletedPrologue, rememberPrologue } from './prologueSession'
import { openingTimeline } from './openingTimeline'
import type { OpeningSoundPlayer, TopperProjection } from './openingTimeline'
import { readImmersiveView, writeImmersiveView } from './immersiveView'
import { LandscapeGuide } from './LandscapeGuide'
import { needsLandscapeGuide, rememberLandscapeGuide } from './landscapeSession'

const WinterCanvas = lazy(() => import('./scene/WinterCanvas'))

function subscribeToMotion(onChange: () => void) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  preference.addEventListener('change', onChange)
  return () => preference.removeEventListener('change', onChange)
}

function readMotionPreference() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function App() {
  const [soundscape] = useState(() => new Soundscape(readSoundSettings()))
  const [locale, setLocale] = useState(readLocale)
  const copy = translations[locale]
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [immersive, setImmersive] = useState(readImmersiveView)
  const [phase, setPhase] = useState<ProloguePhase>(() => hasCompletedPrologue() ? 'entered' : 'waiting')
  // This decision belongs to entry only. A resize must never replace a live world.
  const [guide, setGuide] = useState(() => phase === 'waiting' &&
    needsLandscapeGuide(window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches))
  const dismissGuide = useCallback(() => {
    rememberLandscapeGuide()
    setGuide(false)
  }, [])
  const entered = phase === 'entered'
  const [showWalkHint, setShowWalkHint] = useState(!entered)
  useEffect(() => {
    if (!entered || !showWalkHint || status !== 'ready') return
    const timer = window.setTimeout(() => setShowWalkHint(false), 5000)
    return () => window.clearTimeout(timer)
  }, [entered, showWalkHint, status])
  const showScene = entered || phase === 'revealing'
  const showSceneChrome = !immersive || status !== 'ready'
  const [activeView, setActiveView] = useState<CameraPreset | null>('Front')
  const [messages, setMessages] = useState<SceneBlessing[]>([])
  const blessing = messages[0]
  const actions = useRef<CameraActions | null>(null)
  const objectActions = useRef<ObjectActions | null>(null)
  const projectTopper = useRef<TopperProjection | null>(null)
  const openingClock = useRef<number | null>(entered ? null : 0)
  const scene = useRef<HTMLElement>(null)
  const recovery = useRef<HTMLElement>(null)
  const audio = useRef<AudioActions>(null)
  const replay = useRef(false)
  const completedAnimation = useRef(false)
  const focusOnEntry = useRef(false)
  const reduceMotion = useSyncExternalStore(subscribeToMotion, readMotionPreference)
  const onReady = useCallback(() => setStatus('ready'), [])
  const onFailure = useCallback(() => { setMessages([]); setStatus('unavailable') }, [])
  const enterScene = useCallback((animated = false) => {
    openingClock.current = null
    soundscape.stopOpeningSounds()
    soundscape.revealOpeningAmbience(0.12)
    completedAnimation.current = animated
    rememberPrologue()
    setPhase('entered')
  }, [soundscape])
  const finishOpening = useCallback(() => enterScene(true), [enterScene])
  const playOpeningBeat = useCallback<OpeningSoundPlayer>(({ cue, semitones }) => {
    if (cue === 'ambience') soundscape.revealOpeningAmbience()
    else soundscape.playOpeningCue(cue, semitones)
  }, [soundscape])
  const showGiftBlessing = useCallback((gift: GiftBlessing) => setMessages((queue) => [...queue, { ...gift, kind: 'gift' }]), [])
  const showSecretGift = useCallback((dismiss: () => void) => setMessages((queue) => [...queue, { kind: 'secretGift', dismiss }]), [])
  const showGuardianBlessing = useCallback((reason: GuardianMessage) => {
    const greeting = reason === 'greeting' ? Math.random() : undefined
    setMessages((queue) => queue.some((entry) => entry.kind === 'guardian') ? queue : [...queue, { kind: 'guardian', greeting }])
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => {
    if (status === 'loading') return
    if (phase === 'preparing' && status === 'ready' && !reduceMotion) setPhase('revealing')
    else if (phase === 'preparing' || phase === 'skipping' || (phase === 'revealing' && (reduceMotion || status === 'unavailable'))) enterScene()
  }, [enterScene, phase, reduceMotion, status])

  useEffect(() => {
    if (!entered || !focusOnEntry.current) return
    focusOnEntry.current = false
    if (document.activeElement?.closest('.scene-settings')) return
    if (status === 'ready') scene.current?.focus({ preventScroll: true })
    else recovery.current?.focus({ preventScroll: true })
  }, [entered, status])

  function startPrologue(skip = false) {
    const bypass = skip || reduceMotion || status === 'unavailable'
    if (phase === 'waiting') {
      focusOnEntry.current = true
      if (!bypass) {
        soundscape.holdOpeningAmbience()
        soundscape.prepareEffects()
        soundscape.playOpeningCue('openingStart')
      }
      audio.current?.playSavedAmbience()
    }
    if (bypass) {
      if (status === 'loading') {
        soundscape.stopOpeningSounds()
        setPhase('skipping')
      } else enterScene()
    } else {
      setPhase(status === 'loading' ? 'preparing' : 'revealing')
    }
  }

  function replayPrologue() {
    setShowWalkHint(false)
    soundscape.holdOpeningAmbience()
    replay.current = true
    openingClock.current = 0
    setPhase('waiting')
  }

  function selectLanguage(language: Locale) {
    setLocale(language)
    writeLocale(language)
  }

  function toggleImmersive() {
    const next = !immersive
    setImmersive(next)
    writeImmersiveView(next)
  }

  useEffect(() => {
    const syncVisibility = () => soundscape.setHidden(document.hidden)
    const leave = () => soundscape.setHidden(true)
    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    window.addEventListener('pagehide', leave)
    window.addEventListener('pageshow', syncVisibility)
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('pageshow', syncVisibility)
      soundscape.dispose()
    }
  }, [soundscape])

  function handleViewKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'g' || key === 'b') {
      if (!event.repeat) objectActions.current?.activateNext(key === 'g' ? 'gift' : 'bell')
      event.preventDefault()
    } else if (event.shiftKey && (key === 's' || key === 'd')) {
      if (!event.repeat) objectActions.current?.activateNext(key === 's' ? 'star' : 'guardian')
      event.preventDefault()
    } else if (actions.current?.handleKey(event.key)) {
      event.preventDefault()
    }
  }

  if (guide) return (
    <LandscapeGuide copy={copy} locale={locale} select={selectLanguage} dismiss={dismissGuide} reduceMotion={reduceMotion} />
  )

  return (
    <main className="wonderland" data-view={activeView ?? undefined} data-blessing-open={entered ? blessing?.kind : undefined}
      data-prologue-reveal={phase === 'revealing' ? '' : undefined}
      style={{
        '--journey-launch': `${openingTimeline.launch}ms`,
        '--journey-flight': `${openingTimeline.arrival - openingTimeline.launch}ms`,
        '--scene-ready': `${openingTimeline.sceneReady}ms`,
      } as CSSProperties}>
      <section
        className="scene"
        ref={scene}
        aria-label={copy.scene}
        aria-describedby={entered && status === 'ready' ? (showSceneChrome ? 'view-help' : 'view-shortcuts') : undefined}
        inert={!entered}
        tabIndex={entered && status === 'ready' ? 0 : undefined}
        onKeyDown={handleViewKeys}
      >
        {status !== 'unavailable' && (
          <SceneBoundary onFailure={onFailure}>
            <Suspense fallback={null}>
              <WinterCanvas actions={actions} objectActions={objectActions} projectTopper={projectTopper} openingClock={openingClock}
                soundscape={soundscape} opening={!entered} covered={!showScene} reduceMotion={reduceMotion} onViewChange={setActiveView}
                onReady={onReady} onFailure={onFailure} onReveal={showGiftBlessing} onGuardianMessage={showGuardianBlessing} onSecretGift={showSecretGift} />
            </Suspense>
          </SceneBoundary>
        )}
      </section>

      {entered && status === 'ready' && !blessing && <Exploration actions={actions} />}
      {entered && status === 'ready' && showWalkHint && !blessing && !immersive &&
        <div className="walk-hint" role="status">
          <span><kbd>WASD</kbd> {copy.view.walk}</span>
          <span>{copy.view.stick}</span>
        </div>}
      {entered && !showSceneChrome && <p className="sr-only" id="view-shortcuts">{copy.view.keys}</p>}
      {showScene && showSceneChrome && <header className="greeting" aria-hidden={!entered}>
        <div className="greeting-ornament" aria-hidden="true"><i /></div>
        <h1><span>{copy.title[0]}</span>{copy.title[1] && <> <span>{copy.title[1]}</span></>}</h1>
        <p>{copy.subtitle}</p>
      </header>}

      <div className="scene-settings">
        {entered && status === 'ready' && (
          <button className="immersive-toggle" type="button" aria-label={copy.view.immersive} aria-pressed={immersive}
            title={immersive ? copy.view.exitImmersive : copy.view.immersive} onClick={toggleImmersive}>
            <svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" strokeWidth="1.45" fill="none"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={immersive ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5' : 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5'} />
            </svg>
          </button>
        )}
        <LanguageControl locale={locale} label={copy.language} select={selectLanguage} />
        <AudioControls ref={audio} soundscape={soundscape} copy={copy.sound} />
      </div>

      {entered && status === 'loading' && <p className="scene-status" role="status">{copy.loading}</p>}
      {showScene && status === 'unavailable' && (
        <aside ref={recovery} className="scene-status scene-status--unavailable" role="status" tabIndex={-1} inert={!entered}>
          <strong>{copy.unavailable}</strong>
          <p>{copy.recovery}</p>
        </aside>
      )}

      {showScene && showSceneChrome && status === 'ready' && (
        <footer className="view-tools" inert={!entered} aria-hidden={!entered}>
          <p id="view-help">
            <span className="object-hint">{copy.view.objects}</span>
            <span className="view-hint--pointer"><span>{copy.view.orbit}</span><i /><span>{copy.view.scroll}</span></span>
            <span className="view-hint--touch"><span>{copy.view.orbit}</span><i /><span>{copy.view.pinch}</span></span>
            <span className="sr-only">{copy.view.keys}</span>
          </p>
          <div className="camera-presets" role="group" aria-label={copy.view.label}>
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={activeView === preset}
                aria-description={preset === 'Front' ? copy.view.reset : undefined}
                onClick={() => actions.current?.setView(preset)}
              >
                {copy.view.presets[preset]}
              </button>
            ))}
          </div>
        </footer>
      )}
      {entered && showSceneChrome && <button className="prologue-replay" type="button" data-entry-animation={completedAnimation.current || undefined}
        aria-label={copy.prologue.replay} title={copy.prologue.replay} onClick={replayPrologue}>
        <span>{copy.prologue.replay}</span>
        <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" strokeWidth="1.45" fill="none"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5v5h5M4.5 10a8 8 0 1 1 .9 7" />
        </svg>
      </button>}
      {!entered && <Prologue phase={phase} copy={copy.prologue} loading={copy.loading} replay={replay.current}
        projectTopper={projectTopper} openingClock={openingClock} onAudioBeat={playOpeningBeat} onFinish={finishOpening}
        onStart={() => startPrologue()} onSkip={() => startPrologue(true)} />}
      {entered && blessing && <BlessingCard key={blessing.kind === 'gift' ? blessing.giftId : blessing.kind} scene={scene} blessing={blessing}
        copy={copy} locale={locale} selectLanguage={selectLanguage} close={() => {
        if (blessing.kind !== 'guardian') blessing.dismiss()
        setMessages((queue) => queue.slice(1))
      }} />}
    </main>
  )
}

import { bellPlaybackRate, synthesizeBell } from '../scene/bellAudio'
import { prepareCue } from './soundCues'
import type { OpeningCue, SoundCue } from './soundCues'
import type { SoundSettings } from './soundSettings'
import { idleQueue } from '../idleQueue'
import musicUrl from './assets/quiet-snowfall.flac?url'
import windUrl from './assets/winter-breeze.flac?url'

type LoopName = 'music' | 'wind'
type Voice = { source: AudioBufferSourceNode; gain: GainNode }
interface LoopVoice extends Voice { start: number; timer?: number }
interface Track {
  url: string
  level: number
  offset: number
  bytes?: Promise<ArrayBuffer>
  load?: Promise<AudioBuffer>
  voice?: LoopVoice
}
type EffectLane = { voice?: Voice; last: number; ticket: number }

function ramp(gain: AudioParam, target: number, now: number, smoothing: number) {
  gain.cancelScheduledValues(now)
  gain.setTargetAtTime(target, now, smoothing)
}

export class Soundscape {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private resuming: Promise<boolean> | null = null
  private downloads: AbortController | null = null
  private ambienceArmed = false
  private openingAmbienceHeld = false
  private hidden = false
  private bell?: AudioBuffer
  private cancelWarmup?: () => void
  private sceneReady = false
  private cues: Partial<Record<SoundCue, ReturnType<typeof prepareCue>>> = {}
  private bellLane: EffectLane = { last: -Infinity, ticket: 0 }
  private cueLane: EffectLane = { last: -Infinity, ticket: 0 }
  private openingLane: EffectLane = { last: -Infinity, ticket: 0 }
  private tracks: Record<LoopName, Track> = {
    music: { url: musicUrl, level: 0.64, offset: 0 },
    wind: { url: windUrl, level: 0.38, offset: 0 },
  }

  constructor(private preferences: SoundSettings) {}

  get settings() { return this.preferences }

  private get audible() { return !this.hidden && !this.preferences.muted && this.preferences.volume > 0 }
  private get effectsAudible() { return this.audible && this.preferences.effects }

  private ensureRunning() {
    if (this.resuming) return this.resuming
    try {
      if (!this.context) {
        if (typeof AudioContext === 'undefined') return Promise.resolve(false)
        const context = new AudioContext()
        this.context = context
        this.master = context.createGain()
        this.master.gain.value = this.preferences.muted ? 0 : this.preferences.volume
        this.master.connect(context.destination)
      }
      const context = this.context
      if (context.state === 'running') return Promise.resolve(true)
      const attempt = context.resume().then(() => this.context === context && context.state === 'running', () => false)
        .finally(() => { if (this.resuming === attempt) this.resuming = null })
      this.resuming = attempt
      return attempt
    } catch { return Promise.resolve(false) }
  }

  applySettings(settings: SoundSettings) {
    this.preferences = settings
    if (this.master && this.context) ramp(this.master.gain, settings.muted ? 0 : settings.volume, this.context.currentTime, 0.028)
    if (!this.effectsAudible) this.stopEffects()
    void this.syncAmbience()
  }

  prepareEffects() {
    if (!this.effectsAudible) return
    void this.ensureRunning()
    this.warmEffects()
  }

  onSceneReady() {
    this.sceneReady = true
    this.warmEffects()
  }

  private warmEffects() {
    const context = this.context
    if (!this.sceneReady || !context || this.cancelWarmup || !this.effectsAudible) return
    const names: SoundCue[] = ['gift', 'arrival', 'greeting']
    if (this.openingAmbienceHeld) names.unshift('openingFlight', 'openingArrival', 'openingLamp')
    this.cancelWarmup = idleQueue([
      ...names.flatMap(name => {
        const cue = this.cues[name] ??= prepareCue(context, name)
        return cue.steps.map(step => () => { if (this.effectsAudible) step() })
      }),
      () => { if (this.effectsAudible) this.bellBuffer(context) },
    ])
  }

  async enableAmbience() {
    if (!this.audible) return true
    if (!await this.ensureRunning()) return false
    this.ambienceArmed = true
    return this.syncAmbience()
  }

  holdOpeningAmbience() {
    if (this.openingAmbienceHeld) return
    this.openingAmbienceHeld = true
    void this.syncAmbience()
  }

  revealOpeningAmbience(smoothing = 0.36) {
    if (!this.openingAmbienceHeld) return
    this.openingAmbienceHeld = false
    void this.syncAmbience(smoothing)
  }

  stopOpeningSounds() {
    this.stopLane(this.openingLane)
  }

  setHidden(hidden: boolean) {
    if (this.hidden === hidden) return
    this.hidden = hidden
    if (hidden) this.stopEffects()
    if (!hidden && this.ambienceArmed && this.context && this.audible && (this.preferences.music || this.preferences.wind)) {
      void this.ensureRunning().then(() => this.syncAmbience())
    } else void this.syncAmbience()
  }

  private wantsLoop(kind: LoopName) { return this.ambienceArmed && this.audible && this.preferences[kind] }

  // Fetching bytes does not create an AudioContext or grant permission to play.
  preload(kind: LoopName) {
    if (this.audible) return this.fetchTrack(this.tracks[kind], 'low')
  }

  private fetchTrack(track: Track, priority: RequestPriority) {
    if (!track.bytes) {
      this.downloads ??= new AbortController()
      const request = fetch(track.url, { signal: this.downloads.signal, priority }).then(response => {
        if (!response.ok) throw new Error('Ambience file unavailable')
        return response.arrayBuffer()
      }).catch((error: unknown) => {
        if (track.bytes === request) track.bytes = undefined
        throw error
      })
      track.bytes = request
    }
    return track.bytes
  }

  private loadTrack(track: Track, context: AudioContext) {
    if (!track.load) {
      const request = this.fetchTrack(track, 'auto').then(bytes => context.decodeAudioData(bytes)).catch((error: unknown) => {
        if (track.load === request) {
          track.load = undefined
          track.bytes = undefined
        }
        throw error
      })
      track.load = request
    }
    return track.load
  }

  private async syncAmbience(smoothing = 0.062) {
    const results = await Promise.all([this.syncLoop('music', smoothing), this.syncLoop('wind', smoothing)])
    return results.every(Boolean)
  }

  private async syncLoop(kind: LoopName, smoothing: number) {
    const track = this.tracks[kind]
    if (!this.wantsLoop(kind)) {
      this.fadeLoop(track)
      return true
    }
    const context = this.context
    if (!context || context.state !== 'running') return false
    try {
      if (!track.voice) {
        // Fetch and decode during the opening. The reveal beat will start the loop.
        const preloadOnly = this.openingAmbienceHeld
        const buffer = await this.loadTrack(track, context)
        if (preloadOnly || this.openingAmbienceHeld || this.context !== context || !this.wantsLoop(kind)) return true
        if (!track.voice) {
          const source = context.createBufferSource()
          const gain = context.createGain()
          source.buffer = buffer
          source.loop = true
          gain.gain.value = 0
          source.connect(gain).connect(this.master!)
          source.start(0, track.offset)
          track.voice = { source, gain, start: context.currentTime }
        }
      }
      window.clearTimeout(track.voice.timer)
      track.voice.timer = undefined
      ramp(track.voice.gain.gain, this.openingAmbienceHeld ? 0 : track.level, context.currentTime, smoothing)
      return true
    } catch { return !this.wantsLoop(kind) }
  }

  private fadeLoop(track: Track) {
    const voice = track.voice
    const context = this.context
    if (!voice || !context || voice.timer !== undefined) return
    ramp(voice.gain.gain, 0, context.currentTime, 0.048)
    voice.timer = window.setTimeout(() => {
      track.offset = (track.offset + context.currentTime - voice.start) % voice.source.buffer!.duration
      this.releaseLoop(track)
    }, 265)
  }

  private releaseLoop(track: Track) {
    const voice = track.voice
    if (!voice) return
    window.clearTimeout(voice.timer)
    track.voice = undefined
    voice.source.stop()
    voice.source.disconnect()
    voice.gain.disconnect()
  }

  private bellBuffer(context: AudioContext) {
    if (!this.bell) {
      const samples = synthesizeBell(context.sampleRate)
      this.bell = context.createBuffer(1, samples.length, context.sampleRate)
      this.bell.getChannelData(0).set(samples)
    }
    return this.bell
  }

  playBell(index: number) {
    this.prepareEffects()
    this.queueEffect(this.bellLane, 0.09, 0.68, bellPlaybackRate(index), context => this.bellBuffer(context))
  }

  playCue(name: SoundCue) {
    this.queueEffect(this.cueLane, 0.14, 0.72, 1, context => (this.cues[name] ??= prepareCue(context, name)).finish())
  }

  playOpeningCue(name: OpeningCue, semitones = 0) {
    this.queueEffect(this.openingLane, 0.1, 0.57, 2 ** (semitones / 12), context => (this.cues[name] ??= prepareCue(context, name)).finish())
  }

  private queueEffect(lane: EffectLane, spacing: number, level: number, pitch: number, buffer: (context: AudioContext) => AudioBuffer) {
    const context = this.context
    if (!context || !this.effectsAudible) return
    const ticket = ++lane.ticket
    const play = () => {
      if (lane.ticket !== ticket || this.context !== context || context.state !== 'running' || !this.effectsAudible || context.currentTime - lane.last < spacing) return
      try {
        const source = context.createBufferSource()
        const gain = context.createGain()
        source.buffer = buffer(context)
        gain.gain.value = level
        source.playbackRate.value = pitch
        source.connect(gain).connect(this.master!)
        source.start()
        this.fadeEffect(lane, context.currentTime)
        lane.voice = { source, gain }
        lane.last = context.currentTime
        source.onended = () => {
          source.disconnect()
          gain.disconnect()
          if (lane.voice?.source === source) lane.voice = undefined
        }
      } catch { /* A device interruption must not affect the scene. */ }
    }
    if (context.state === 'running') play()
    else if (this.resuming) void this.resuming.then(play)
  }

  private fadeEffect(lane: EffectLane, now: number) {
    const voice = lane.voice
    if (!voice) return
    lane.voice = undefined
    ramp(voice.gain.gain, 0, now, 0.007)
    voice.source.stop(now + 0.034)
  }

  private stopLane(lane: EffectLane) {
    lane.ticket++
    if (this.context) this.fadeEffect(lane, this.context.currentTime)
  }

  private stopEffects() {
    for (const lane of [this.bellLane, this.cueLane, this.openingLane]) this.stopLane(lane)
  }

  dispose() {
    this.sceneReady = false
    this.cancelWarmup?.()
    this.cancelWarmup = undefined
    this.ambienceArmed = false
    this.openingAmbienceHeld = false
    this.downloads?.abort()
    this.downloads = null
    this.stopEffects()
    for (const track of Object.values(this.tracks)) {
      this.releaseLoop(track)
      track.load = undefined
      track.bytes = undefined
      track.offset = 0
    }
    const context = this.context
    this.context = null
    this.resuming = null
    this.master?.disconnect()
    this.master = null
    this.bell = undefined
    this.cues = {}
    this.bellLane.last = this.cueLane.last = this.openingLane.last = -Infinity
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
}

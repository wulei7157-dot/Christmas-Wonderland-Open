import { useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import type { Ref } from 'react'
import type { Soundscape } from './Soundscape'
import { writeSoundSettings } from './soundSettings'
import type { SoundSettings } from './soundSettings'
import type { Copy } from '../i18n'
import './audioControls.css'

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      {muted ? <path d="m16 10 4 4m0-4-4 4" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7m2.5-9a8 8 0 0 1 0 11" />}
    </svg>
  )
}

const channels = ['music', 'wind', 'effects'] as const

export interface AudioActions {
  playSavedAmbience: () => void
}

export function AudioControls({ soundscape, copy, ref }: { soundscape: Soundscape; copy: Copy['sound']; ref?: Ref<AudioActions> }) {
  const [settings, setSettings] = useState(soundscape.settings)
  const [open, setOpen] = useState(false)
  const [playback, setPlayback] = useState<'idle' | 'loading' | 'playing' | 'blocked'>('idle')
  const panelId = useId()
  const launcher = useRef<HTMLButtonElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const attempt = useRef(0)
  const wantsAmbience = (settings.music || settings.wind) && !settings.muted && settings.volume > 0

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!container.current?.parentElement?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !container.current?.parentElement?.contains(document.activeElement)) return
      event.preventDefault()
      setOpen(false)
      launcher.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  async function startAmbience() {
    const ticket = ++attempt.current
    setPlayback('loading')
    const played = await soundscape.enableAmbience()
    if (attempt.current === ticket) setPlayback(played ? 'playing' : 'blocked')
  }

  useImperativeHandle(ref, () => ({
    playSavedAmbience() {
      if (wantsAmbience && playback !== 'loading' && playback !== 'playing') void startAmbience()
    },
  }))

  function update(next: SoundSettings, start = false) {
    setSettings(next)
    soundscape.applySettings(next)
    writeSoundSettings(undefined, next)
    if (next.effects && (!settings.effects || settings.muted || settings.volume === 0)) soundscape.prepareEffects()
    if (start && (next.music || next.wind) && !next.muted && next.volume > 0) void startAmbience()
  }

  const quiet = settings.muted || settings.volume === 0 || !settings.music && !settings.wind && !settings.effects
  const volumePercent = Math.round(settings.volume * 100)
  return (
    <div className="audio-controls" ref={container}>
      <button ref={launcher} className="audio-launch" type="button" aria-label={copy.settings} aria-expanded={open} aria-controls={panelId}
        onClick={() => setOpen(!open)}>
        <SoundIcon muted={quiet} />
        <span>{copy.label}</span>
      </button>
      <section className="audio-panel" id={panelId} aria-labelledby={`${panelId}-title`} hidden={!open}>
        <h2 id={`${panelId}-title`}>{copy.title}</h2>
        <div className="audio-channels">
          {channels.map((name) => (
            <button key={name} type="button" role="switch" aria-checked={settings[name]} className="audio-switch"
              onClick={() => update({ ...settings, [name]: !settings[name] }, name !== 'effects' && !settings[name])}>
              <span>{copy[name]}</span>
              <span className="audio-switch__track" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="audio-level">
          <label htmlFor={`${panelId}-volume`}>{copy.volume}</label>
          <span aria-hidden="true">{volumePercent}%</span>
          <input id={`${panelId}-volume`} type="range" min="0" max="100" value={volumePercent}
            aria-valuetext={copy.percent.replace('{value}', String(volumePercent))}
            onChange={(event) => update({ ...settings, volume: Number(event.currentTarget.value) / 100 })} />
        </div>
        <div className="audio-actions">
          <button type="button" className="audio-quiet" onClick={() => update({ ...settings, muted: !settings.muted }, settings.muted)}>
            <SoundIcon muted={!settings.muted} />
            {settings.muted ? copy.unmute : copy.mute}
          </button>
          {wantsAmbience && (playback === 'idle' || playback === 'blocked') && (
            <button type="button" className="audio-resume" onClick={() => { void startAmbience() }}>
              {playback === 'blocked' ? copy.retry : copy.resume}
            </button>
          )}
        </div>
        {wantsAmbience && playback === 'loading' && <p className="audio-status" role="status">{copy.loading}</p>}
        {wantsAmbience && playback === 'blocked' && <p className="audio-status" role="status">{copy.blocked}</p>}
      </section>
    </div>
  )
}

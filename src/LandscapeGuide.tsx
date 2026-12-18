import { useEffect, useState } from 'react'
import { LanguageControl } from './LanguageControl'
import { PrologueNight } from './Prologue'
import type { Copy, Locale } from './i18n'
import wink from './scene/guardian/assets/orb-wink.svg?no-inline'
import './landscape.css'

interface Props {
  copy: Copy
  locale: Locale
  select: (locale: Locale) => void
  dismiss: () => void
  reduceMotion: boolean
}

export function LandscapeGuide({copy, locale, select, dismiss, reduceMotion}: Props) {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const landscape = window.matchMedia('(orientation: landscape)')
    const check = () => { if (landscape.matches) setLeaving(true) }
    landscape.addEventListener('change', check)
    check()
    return () => landscape.removeEventListener('change', check)
  }, [])

  useEffect(() => {
    if (!leaving) return
    if (reduceMotion) return dismiss()
    const timer = window.setTimeout(dismiss, 320)
    return () => window.clearTimeout(timer)
  }, [leaving, reduceMotion, dismiss])

  return (
    <main className="turn-guide" data-leaving={leaving || undefined} aria-labelledby="turn-title">
      <PrologueNight />
      <LanguageControl locale={locale} label={copy.language} select={select} />
      <div className="turn-invitation">
        <div className="turn-portrait" aria-hidden="true">
          <svg viewBox="0 0 240 240" fill="none" stroke="currentColor">
            <circle cx="120" cy="120" r="102" opacity=".32" />
            <circle cx="120" cy="120" r="109" strokeDasharray="1 6.13" opacity=".55" />
            <path fill="currentColor" stroke="none" d="M44 30l3 13 10 3-10 3-3 13-3-13-10-3 10-3zM210 149l2 11 9 3-9 2-2 12-3-12-9-2 9-3zM20 124l2 6 5 2-5 1-2 7-2-7-5-1 5-2z" />
          </svg>
          {/* Match the scene texture loader so the browser can reuse this image. */}
          <img crossOrigin="anonymous" src={wink} width="384" height="384" alt="" fetchPriority="high" />
        </div>
        <div className="greeting-ornament" aria-hidden="true"><i /></div>
        <h1 id="turn-title">{copy.landscape.title}</h1>
        <p>{copy.landscape.line}</p>
        <svg className="turn-cue" viewBox="0 0 128 104" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <g>
            <rect x="45" y="18" width="38" height="68" rx="7" fill="#101f36" />
            <path d="M59 79h10" />
            <path d="M64 40Q65 51 74 52Q65 53 64 64Q63 53 54 52Q63 51 64 40" fill="currentColor" stroke="none" />
          </g>
          <path d="M85 10Q103 18 109 36m-9-4 9 5 4-10M43 94Q25 86 19 68m9 4-9-5-4 10" opacity=".8" />
        </svg>
      </div>
      <button type="button" className="turn-continue" onClick={() => setLeaving(true)}>
        {copy.landscape.proceed}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor">
          <path d="M1 7h11M8 3l4 4-4 4" />
        </svg>
      </button>
    </main>
  )
}

import { useEffect, useRef } from 'react'
import type { CSSProperties, RefObject } from 'react'
import type { Copy } from './i18n'
import { StarlightJourney } from './StarlightJourney'
import type { OpeningSoundPlayer, TopperProjection } from './openingTimeline'
import './prologue.css'

export type ProloguePhase = 'waiting' | 'preparing' | 'skipping' | 'revealing' | 'entered'

// Silhouette positions and heights are percentages of the forest band.
const farPines = [[0, 56], [7, 74], [13, 46], [18, 62], [24, 49], [31, 36], [37, 50], [43, 32], [48, 24],
  [55, 33], [61, 43], [67, 28], [73, 48], [80, 54], [86, 44], [92, 65], [98, 73]]
const nearPines = [[-1, 92], [4, 75], [10, 59], [15, 70], [20, 45], [25, 30], [31, 39], [38, 23], [44, 19],
  [56, 20], [62, 27], [69, 32], [76, 43], [81, 51], [87, 62], [91, 53], [96, 78], [102, 96]]
const skyStars = [[11, 19, 1.7], [19, 37, 1.2], [24, 12, 1], [31, 26, 1.8], [39, 14, 1.3], [47, 21, 1.1],
  [57, 11, 1.5], [61, 26, 1.4], [69, 18, 1.2], [76, 36, 1.3], [83, 22, 1.9], [91, 46, 1.3], [93, 14, 1.1]]
const snowflakes = [[8, 1.6, 24, 5, 27], [16, 2.6, 29, 20, 35], [24, 1.5, 34, 5, -25], [31, 1.8, 31, 23, 17],
  [40, 1.4, 28, 15, 15], [53, 1.3, 37, 34, -20], [63, 2.6, 27, 12, 34], [71, 1.7, 33, 24, -14],
  [80, 1.5, 29, 26, 22], [87, 2, 34, 5, -30], [95, 2.4, 32, 17, 16]]
const starMotes = [[14, 44, 3], [22, 21, 11], [27, 66, 2.4], [34, 35, 4], [33, 84, 6], [39, 14, 2.4],
  [59, 23, 2.4], [66, 59, 3.2], [72, 37, 9], [79, 60, 4.6], [87, 29, 2.7], [91, 76, 2.3]]

export function PrologueNight() {
  return (
    <div className="prologue__night" aria-hidden="true">
      <div className="prologue__air" />
      <div className="prologue__stars">
        {skyStars.map(([x, y, size], index) => <i key={x} style={{
          left: `${x}%`, top: `${y}%`, width: size,
          animationDelay: `-${index * 2.79}s`, animationDuration: `${10 + index % 5 * 3.1}s`,
        }} />)}
      </div>
      {[farPines, nearPines].map((pines, layer) => (
        <div className={layer === 0 ? 'prologue__woodland prologue__woodland--far' : 'prologue__woodland'} key={layer}>
          {pines.map(([left, height], index) => (
            <i key={left} style={{
              left: `${left}%`, height: `${height}%`,
              '--tree-lean': index % 2 === 0 ? 1 : -1,
              '--tree-width': index % 3 === 0 ? 0.89 : 0.69,
            } as CSSProperties} />
          ))}
        </div>
      ))}
      <div className="prologue__mist" />
      <div className="prologue__snow">
        {snowflakes.map(([x, size, duration, offset, drift]) => <i key={x} style={{
          left: `${x}%`, top: `${15 + x * 13 % 64}%`, width: size,
          animationDuration: `${duration}s`, animationDelay: `-${offset}s`, '--drift': `${drift}px`,
        } as CSSProperties} />)}
      </div>
    </div>
  )
}

interface Props {
  phase: Exclude<ProloguePhase, 'entered'>
  copy: Copy['prologue']
  loading: string
  replay: boolean
  projectTopper: RefObject<TopperProjection | null>
  openingClock: RefObject<number | null>
  onAudioBeat: OpeningSoundPlayer
  onFinish: () => void
  onStart: () => void
  onSkip: () => void
}

export function Prologue({ phase, copy, loading, replay, projectTopper, openingClock, onAudioBeat, onFinish, onStart, onSkip }: Props) {
  const start = useRef<HTMLButtonElement>(null)
  const skip = useRef<HTMLButtonElement>(null)
  const origin = useRef<HTMLDivElement>(null)
  const preparing = phase === 'preparing' || phase === 'skipping'

  useEffect(() => {
    if (replay) start.current?.focus({ preventScroll: true })
  }, [replay])

  useEffect(() => {
    const focused = document.activeElement
    if (phase !== 'waiting' && (focused === document.body || focused === start.current)) {
      skip.current?.focus({ preventScroll: true })
    }
  }, [phase])

  return (
    <section className="prologue" aria-labelledby="prologue-title" data-phase={phase}>
      <PrologueNight />
      <div className="prologue__hero">
        <div className="prologue__star" aria-hidden="true">
          <div className="prologue__glimmer" ref={origin}>
            <div className="prologue__halo" />
            <svg className="prologue__star-light" viewBox="0 0 100 100" focusable="false">
              <defs>
                <radialGradient id="prologue-starlight">
                  <stop stopColor="#fffdf2" />
                  <stop offset=".19" stopColor="#fff4d6" />
                  <stop offset=".55" stopColor="#ffdba2" />
                  <stop offset="1" stopColor="#e3a86c" stopOpacity=".08" />
                </radialGradient>
              </defs>
              <path fill="url(#prologue-starlight)"
                d="M50 0C53 37 58 46 95 50C59 55 54 62 50 100C46 62 41 55 5 50C42 46 47 37 50 0Z" />
            </svg>
          </div>
          <div className="prologue__motes">
            {starMotes.map(([x, y, size], index) => <i key={x} className={size >= 6 ? 'is-sparkle' : undefined} style={{
              left: `${x}%`, top: `${y}%`, width: size,
              '--tempo': `${8 + index % 4 * 2.15}s`, '--offset': `-${index * 1.43}s`,
              '--gather-x': (50 - x) / 100, '--gather-y': (50 - y) / 100,
            } as CSSProperties} />)}
          </div>
        </div>
        <div className="prologue__copy">
          <h1 id="prologue-title">{copy.title}</h1>
          <p className="prologue__line">{copy.line}</p>
          <div className="prologue__action">
            <button className="prologue__start" ref={start} type="button" disabled={phase !== 'waiting'} onClick={onStart}>{copy.start}</button>
            <p className="prologue__hint" role={preparing ? 'status' : undefined}>{preparing ? loading : copy.hint}</p>
          </div>
        </div>
      </div>
      {phase === 'revealing' && <StarlightJourney origin={origin} projectTopper={projectTopper} openingClock={openingClock}
        onAudioBeat={onAudioBeat} onFinish={onFinish} />}
      {(phase === 'preparing' || phase === 'revealing') && (
        <button className="prologue__skip" ref={skip} type="button" onClick={onSkip}>{copy.skip}</button>
      )}
    </section>
  )
}

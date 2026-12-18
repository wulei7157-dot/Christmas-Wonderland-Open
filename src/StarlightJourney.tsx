import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { advanceOpeningSound, arrivalGlow, clampUnit, easeUnit, flightPoint, journeyPath, openingTimeline } from './openingTimeline'
import type { OpeningSoundPlayer, TopperProjection } from './openingTimeline'

const dustAges = [23, 49, 71, 99, 132, 157, 192, 227, 258]
const landingDust = Array.from({ length: 8 }, (_, index) => ({
  angle: index * 2.39996 + 0.3,
  distance: 18 + index % 4 * 8 + index % 3 * 4,
  size: 1.1 + index % 3 * 0.55,
}))

interface Props {
  origin: RefObject<HTMLDivElement | null>
  projectTopper: RefObject<TopperProjection | null>
  openingClock: RefObject<number | null>
  onAudioBeat: OpeningSoundPlayer
  onFinish: () => void
}

export function StarlightJourney({ origin, projectTopper, openingClock, onAudioBeat, onFinish }: Props) {
  const layer = useRef<SVGSVGElement>(null)
  const core = useRef<SVGGElement>(null)
  const tail = useRef<SVGGElement>(null)
  const tailStroke = useRef<SVGPathElement>(null)
  const tailGradient = useRef<SVGLinearGradientElement>(null)
  const dust = useRef<SVGCircleElement[]>([])
  const arrival = useRef<SVGGElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const flare = useRef<SVGCircleElement>(null)
  const sparks = useRef<SVGCircleElement[]>([])

  useLayoutEffect(() => {
    const { launch, arrival: landingTime, settle, finish } = openingTimeline
    const started = performance.now()
    const svg = layer.current!
    const orb = core.current!
    const ribbon = tail.current!
    const stroke = tailStroke.current!
    const gradient = tailGradient.current!
    const landing = arrival.current!
    const haloRing = ring.current!
    const halo = flare.current!
    const armed = projectTopper.current?.() != null
    let frame: number
    let journeyFinished = false
    let nextSoundBeat = 0

    function render(now: number) {
      if (openingClock.current === null) return
      const elapsed = now - started
      if (elapsed >= finish) {
        onFinish()
        return
      }
      openingClock.current = elapsed
      nextSoundBeat = advanceOpeningSound(elapsed, nextSoundBeat, onAudioBeat)
      frame = requestAnimationFrame(render)
      if (elapsed < launch - 45) return
      if (elapsed >= settle) {
        if (!journeyFinished) {
          orb.setAttribute('opacity', '0')
          ribbon.setAttribute('opacity', '0')
          landing.setAttribute('opacity', '0')
          journeyFinished = true
        }
        return
      }

      const bounds = svg.getBoundingClientRect()
      const anchor = origin.current?.getBoundingClientRect()
      const target = armed ? projectTopper.current?.() : null
      if (!anchor || !target) {
        orb.setAttribute('opacity', '0')
        ribbon.setAttribute('opacity', '0')
        landing.setAttribute('opacity', '0')
        return
      }
      const end = { x: target.x - bounds.left, y: target.y - bounds.top }

      if (elapsed < landingTime + 100) {
        const start = { x: anchor.left + anchor.width / 2 - bounds.left, y: anchor.top + anchor.height / 2 - bounds.top }
        const path = journeyPath(start, end, bounds.width, bounds.height)
        const head = flightPoint(path, elapsed)
        const behind = flightPoint(path, elapsed - 24)
        const angle = Math.atan2(head.y - behind.y, head.x - behind.x) * 180 / Math.PI
        const headOpacity = easeUnit((elapsed - launch + 45) / 125) * (1 - easeUnit((elapsed - landingTime + 115) / 115))
        orb.setAttribute('transform', `translate(${head.x} ${head.y}) rotate(${angle})`)
        orb.setAttribute('opacity', String(headOpacity))

        const oldest = flightPoint(path, elapsed - 280)
        const trailOpacity = easeUnit((elapsed - launch) / 175) * (1 - easeUnit((elapsed - landingTime + 90) / 190))
        gradient.setAttribute('x1', String(oldest.x))
        gradient.setAttribute('y1', String(oldest.y))
        gradient.setAttribute('x2', String(head.x))
        gradient.setAttribute('y2', String(head.y))
        let line = `M${head.x},${head.y}`
        for (let i = 1; i <= 12; i++) {
          const point = flightPoint(path, elapsed - i * 23)
          line += ` L${point.x},${point.y}`
        }
        stroke.setAttribute('d', line)
        ribbon.setAttribute('opacity', String(trailOpacity))
        dustAges.forEach((age, i) => {
          const point = flightPoint(path, elapsed - age)
          const drift = Math.sin(i * 2.1 + elapsed * 0.003) * (3 + age * 0.035)
          const particle = dust.current[i]
          particle.setAttribute('cx', String(point.x + drift * 0.66))
          particle.setAttribute('cy', String(point.y + drift))
          particle.setAttribute('opacity', String(easeUnit((elapsed - age - launch) / 90) * (0.71 - i * 0.052)))
        })
      } else {
        orb.setAttribute('opacity', '0')
        ribbon.setAttribute('opacity', '0')
      }

      if (elapsed >= landingTime && elapsed < settle) {
        const progress = clampUnit((elapsed - landingTime) / (settle - landingTime))
        const spread = 1 - (1 - progress) ** 2
        const pulse = arrivalGlow(elapsed)
        const radius = Math.min(77, bounds.width * 0.16)
        landing.setAttribute('transform', `translate(${end.x} ${end.y})`)
        landing.setAttribute('opacity', '1')
        halo.setAttribute('r', String(18 + radius * spread))
        halo.setAttribute('opacity', String(pulse * 0.67))
        haloRing.setAttribute('r', String(12 + radius * spread))
        haloRing.setAttribute('opacity', String(easeUnit(progress / 0.12) * (1 - easeUnit(progress)) * 0.44))
        for (const [index, spark] of landingDust.entries()) {
          const distance = spark.distance * spread
          const node = sparks.current[index]
          node.setAttribute('cx', String(Math.cos(spark.angle) * distance))
          node.setAttribute('cy', String(Math.sin(spark.angle) * distance - 8 * progress))
          node.setAttribute('opacity', String(easeUnit(progress / 0.15) * (1 - easeUnit(progress)) * 0.78))
        }
      } else {
        landing.setAttribute('opacity', '0')
      }
    }

    frame = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [onAudioBeat, onFinish, openingClock, origin, projectTopper])

  return (
    <svg ref={layer} className="prologue__journey" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="journey-tail" ref={tailGradient} gradientUnits="userSpaceOnUse">
          <stop stopColor="#dca66a" stopOpacity="0" />
          <stop offset=".48" stopColor="#efbb78" stopOpacity=".46" />
          <stop offset="1" stopColor="#ffe2ae" stopOpacity=".88" />
        </linearGradient>
        <radialGradient id="journey-glow">
          <stop stopColor="#fff1d2" stopOpacity=".74" />
          <stop offset=".42" stopColor="#f5bb7c" stopOpacity=".31" />
          <stop offset="1" stopColor="#ebae70" stopOpacity="0" />
        </radialGradient>
        <filter id="journey-tail-blur" x="-40%" y="-50%" width="180%" height="200%">
          <feGaussianBlur stdDeviation="3.7" />
        </filter>
        <path id="journey-tail-line" ref={tailStroke} />
      </defs>
      <g ref={tail} className="journey-tail" opacity="0">
        <use href="#journey-tail-line" stroke="url(#journey-tail)" strokeWidth="12" filter="url(#journey-tail-blur)" fill="none" />
        <use href="#journey-tail-line" stroke="url(#journey-tail)" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        {dustAges.map((age, i) => (
          <circle key={age} ref={(node) => { if (node) dust.current[i] = node }} r={2 - i % 3 * 0.34} fill="#ffdc9c" opacity="0" />
        ))}
      </g>
      <g ref={core} className="journey-core" opacity="0">
        <ellipse rx="29" ry="17" fill="url(#journey-glow)" />
        <ellipse rx="9.4" ry="3.4" fill="#ffe6b0" />
        <circle r="3.8" fill="#fff5db" />
      </g>
      <g ref={arrival} className="journey-arrival" opacity="0">
        <circle ref={flare} fill="url(#journey-glow)" />
        <circle ref={ring} fill="none" stroke="#ffdaa4" strokeWidth="1.05" />
        {landingDust.map(({ angle, size }, i) => (
          <circle key={angle} ref={(node) => { if (node) sparks.current[i] = node }} r={size} fill="#ffe0a3" />
        ))}
      </g>
    </svg>
  )
}

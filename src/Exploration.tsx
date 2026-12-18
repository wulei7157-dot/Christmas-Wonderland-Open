import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { CameraActions } from './scene/CameraRig'
import { joystick } from './scene/exploration'

const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'

export default function Exploration({ actions }: { actions: RefObject<CameraActions | null> }) {
  const zone = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const keys = new Set<string>()
    let stick: { id: number; x: number; y: number; canvas: HTMLCanvasElement } | null = null

    // Picking observes motion during capture. Only suppress the orbit's bubble listener.
    function blockOrbit(event: PointerEvent) {
      if (event.pointerId === stick?.id) event.stopPropagation()
    }

    function stop() {
      keys.clear()
      stick?.canvas.removeEventListener('pointermove', blockOrbit)
      stick = null
      actions.current?.move(0, 0, true)
    }
    function focus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.closest(editable + ', dialog, .audio-launch, .audio-panel')) stop()
    }
    function key(event: KeyboardEvent) {
      const code = event.code || 'Key' + event.key.toUpperCase()
      if (!/^Key[WASD]$/.test(code) || stick) return
      if (event.type === 'keydown') {
        if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
            event.defaultPrevented || document.activeElement?.closest(editable) || document.querySelector('dialog[open], .audio-panel:not([hidden])')) return
        event.preventDefault()
        if (event.repeat) return
        keys.add(code)
      } else if (!keys.delete(code)) return
      actions.current?.move(Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
    }

    // Both downs reach OrbitControls so a second finger always takes over for pinch.
    function pointer(event: PointerEvent) {
      if (event.pointerType !== 'touch') return
      if (event.type === 'pointerdown') {
        if (stick) { stop(); return }
        if (document.querySelector('.audio-panel:not([hidden])') || !event.isPrimary || !(event.target instanceof HTMLCanvasElement)) return
        const rect = zone.current!.getBoundingClientRect()
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) return
        stop()
        stick = { id: event.pointerId, x: event.clientX, y: event.clientY, canvas: event.target }
        event.target.addEventListener('pointermove', blockOrbit)
        event.target.setPointerCapture(event.pointerId)
        return
      }
      if (!stick || event.pointerId !== stick.id) return
      if (event.type === 'pointermove') {
        const [right, forward] = joystick(event.clientX - stick.x, event.clientY - stick.y)
        actions.current?.move(right, forward, !right && !forward)
      } else stop()
    }

    const events = ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'] as const
    for (const type of events) window.addEventListener(type, pointer, true)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', stop)
    window.addEventListener('focusin', focus)
    document.addEventListener('visibilitychange', stop)
    return () => {
      for (const type of events) window.removeEventListener(type, pointer, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', stop)
      window.removeEventListener('focusin', focus)
      document.removeEventListener('visibilitychange', stop)
      stop()
    }
  }, [actions])
  return <div ref={zone} className="walk-zone" aria-hidden="true" />
}

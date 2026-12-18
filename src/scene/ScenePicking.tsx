import { useEffect, useMemo } from 'react'
import type { RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { Raycaster, Vector2 } from 'three'
import type { Camera, Intersection, Object3D } from 'three'
import { createTapTracker } from './interactionMotion'

export type SceneObjectKind = 'gift' | 'bell' | 'star' | 'guardian' | 'secretGift'
export type ObjectActions = { activateNext: (kind: SceneObjectKind) => void }

interface Target {
  kind: SceneObjectKind
  count: number
  hover: (index: number | null) => void
  activate: (index: number) => void
  accepts?: (hit: Intersection, camera: Camera) => boolean
}

interface Hit {
  key: string
  target: Target
  index: number
}

export function createScenePicker() {
  const targets = new Map<Object3D, Target>()
  const objects: Object3D[] = []
  const intersections: Intersection[] = []
  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const next: Record<SceneObjectKind, number> = { gift: 0, bell: 0, star: 0, guardian: 0, secretGift: 0 }

  return {
    register(object: Object3D, target: Target) {
      targets.set(object, target)
      objects.push(object)
      return () => {
        targets.delete(object)
        const index = objects.indexOf(object)
        if (index >= 0) objects.splice(index, 1)
      }
    },
    find(camera: Camera, rect: DOMRect, x: number, y: number): Hit | null {
      if (!rect.width || !rect.height || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null
      ndc.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2)
      raycaster.setFromCamera(ndc, camera)
      intersections.length = 0
      raycaster.intersectObjects(objects, false, intersections)
      for (const hit of intersections) {
        const target = targets.get(hit.object)
        if (target && (!target.accepts || target.accepts(hit, camera))) {
          const index = hit.instanceId ?? 0
          return { target, index, key: `${hit.object.id}/${index}` }
        }
      }
      return null
    },
    activateNext(kind: SceneObjectKind) {
      const options = Array.from(targets.values()).filter((target) => target.kind === kind)
      const total = options.reduce((sum, target) => sum + target.count, 0)
      if (!total) return
      let index = next[kind] % total
      next[kind]++
      for (const target of options) {
        if (index < target.count) { target.activate(index); return }
        index -= target.count
      }
    },
  }
}

export type ScenePicker = ReturnType<typeof createScenePicker>

const touchOffsets = [[-7, 0], [7, 0], [0, -7], [0, 7], [-9, -8], [9, -8], [-9, 8], [9, 8]]

export function ScenePicking({ picker, actions, interruptStar }: { picker: ScenePicker; actions: RefObject<ObjectActions | null>; interruptStar: () => void }) {
  const { camera, gl, events, invalidate } = useThree()
  const canvas = gl.domElement
  const connected = events.connected ?? canvas
  const owner = canvas.ownerDocument
  const touches = useMemo(createTapTracker, [])

  useEffect(() => {
    let hovered: Hit | null = null
    const cursor = canvas.style.cursor
    actions.current = { activateNext(kind) {
      if (kind !== 'star') interruptStar()
      picker.activateNext(kind)
    } }

    function pick(event: PointerEvent) {
      const rect = canvas.getBoundingClientRect()
      camera.updateMatrixWorld()
      const hit = picker.find(camera, rect, event.clientX, event.clientY)
      if (hit || event.pointerType !== 'touch') return hit
      for (const [dx, dy] of touchOffsets) {
        const nearby = picker.find(camera, rect, event.clientX + dx, event.clientY + dy)
        if (nearby) return nearby
      }
      return null
    }

    function hover(hit: Hit | null) {
      if (hovered?.key === hit?.key) return
      hovered?.target.hover(null)
      hit?.target.hover(hit.index)
      hovered = hit
      canvas.style.cursor = hit ? 'pointer' : cursor
      invalidate()
    }

    function down(event: PointerEvent) {
      if (event.button !== 0 || !connected.contains(event.target as Node)) { interruptStar(); return }
      const hit = pick(event)
      if (hit?.target.kind !== 'star' || !event.isPrimary) interruptStar()
      touches.begin(event.pointerId, event.clientX, event.clientY, hit?.key ?? null, event.pointerType === 'touch')
    }

    function move(event: PointerEvent) {
      if (touches.move(event.pointerId, event.clientX, event.clientY)) {
        // Keep click jitter away from OrbitControls. The full drag is passed on once it crosses the threshold.
        event.stopImmediatePropagation()
        return
      }
      if (event.buttons !== 0) interruptStar()
      hover(event.pointerType !== 'touch' && event.buttons === 0 && connected.contains(event.target as Node) ? pick(event) : null)
    }

    function up(event: PointerEvent) {
      const hit = touches.move(event.pointerId, event.clientX, event.clientY) ? pick(event) : null
      if (touches.end(event.pointerId, event.clientX, event.clientY, hit?.key ?? null) && hit) {
        hit.target.activate(hit.index)
        invalidate()
      } else { interruptStar() }
    }

    function cancel(event: PointerEvent) { touches.cancel(event.pointerId); interruptStar(); hover(null) }
    function release(event: PointerEvent) { touches.cancel(event.pointerId) }
    function leave() { hover(null) }
    function blur() { touches.reset(); interruptStar(); hover(null) }

    owner.addEventListener('pointerdown', down, true)
    owner.addEventListener('pointermove', move, true)
    owner.addEventListener('pointerup', up, true)
    owner.addEventListener('pointercancel', cancel, true)
    connected.addEventListener('lostpointercapture', release, true)
    connected.addEventListener('pointerleave', leave)
    window.addEventListener('blur', blur)
    return () => {
      actions.current = null
      touches.reset()
      canvas.style.cursor = cursor
      owner.removeEventListener('pointerdown', down, true)
      owner.removeEventListener('pointermove', move, true)
      owner.removeEventListener('pointerup', up, true)
      owner.removeEventListener('pointercancel', cancel, true)
      connected.removeEventListener('lostpointercapture', release, true)
      connected.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', blur)
    }
  }, [actions, camera, canvas, connected, interruptStar, invalidate, owner, picker, touches])

  return null
}

import { useEffect } from 'react'
import type { RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import type { Group, Texture } from 'three'
import { idleQueue } from '../idleQueue'

// Compile the mounted materials against the real lights without changing visibility or drawing.
export function useWarmGroup(group: RefObject<Group | null>, texture?: Texture) {
  const gl = useThree(state => state.gl)
  const scene = useThree(state => state.scene)
  const camera = useThree(state => state.camera)
  useEffect(() => {
    let cancel: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      const tasks: (() => unknown)[] = [
        () => {
          const root = group.current
          if (!root || root.visible) return
          // Three submits links inside compileAsync, but defers reflection to first use.
          // Capture only this group's new programs before yielding to another component.
          const existing = new Set(gl.info.programs)
          const linked = gl.compileAsync(root, camera, scene)
          for (const program of gl.info.programs ?? []) {
            if (existing.has(program)) continue
            tasks.push(() => {
              if (!root.visible && gl.info.programs?.includes(program)) program.getUniforms()
            })
          }
          return linked
        },
      ]
      if (texture) tasks.push(() => {
        if (group.current && !group.current.visible) gl.initTexture(texture)
      })
      cancel = idleQueue(tasks)
    })
    return () => {
      cancelAnimationFrame(frame)
      cancel?.()
    }
  }, [group, texture, gl, camera, scene])
}

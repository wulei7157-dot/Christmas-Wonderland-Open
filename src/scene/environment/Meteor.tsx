import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, Matrix4, Vector3 } from 'three'
import type { Camera, Mesh, ShaderMaterial } from 'three'
import { STAR_HEIGHT } from '../Ornaments'
import { meteorDelay, meteorHasClearance, meteorVisibility } from './weather'
import type { EnvironmentMotion, ScreenBounds } from './weather'

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform float meteorAlpha;
  varying vec2 vUv;
  void main() {
    float headX = 0.93;
    float width = mix(0.075, 0.17, vUv.x);
    float taper = (vUv.y - 0.5) / width;
    float trail = exp(-taper * taper * 1.65) * pow(vUv.x, 1.40) * (1.0 - smoothstep(headX, 1.0, vUv.x));
    vec2 tip = vec2((vUv.x - headX) * 26.0, (vUv.y - 0.5) * 4.7);
    float glow = exp(-dot(tip, tip));
    float head = exp(-dot(tip, tip) * 3.0);
    vec3 color = mix(vec3(0.42, 0.65, 0.98), vec3(1.0, 0.93, 0.78), max(head, trail * 0.48));
    gl_FragColor = vec4(color, meteorAlpha * min(1.0, trail * 0.64 + head * 0.8 + glow * 0.23));
    #include <colorspace_fragment>
  }
`

const treeSections = [[0, 2.7], [3.4, 1.65], [STAR_HEIGHT + 0.50, 0.48]]

function projectToCanvas(point: Vector3, camera: Camera, viewport: DOMRect) {
  point.project(camera)
  point.x = viewport.left + (1 + point.x) * viewport.width / 2
  point.y = viewport.top + (1 - point.y) * viewport.height / 2
  return point
}

function treeBounds(camera: Camera, viewport: DOMRect, sample: Vector3, bounds: ScreenBounds) {
  bounds.left = bounds.top = Infinity
  bounds.right = bounds.bottom = -Infinity
  for (const [y, radius] of treeSections) {
    for (const x of [-radius, radius]) {
      for (const z of [-radius, radius]) {
        projectToCanvas(sample.set(x, y, z), camera, viewport)
        bounds.left = Math.min(bounds.left, sample.x)
        bounds.right = Math.max(bounds.right, sample.x)
        bounds.top = Math.min(bounds.top, sample.y)
        bounds.bottom = Math.max(bounds.bottom, sample.y)
      }
    }
  }
  return bounds
}

export default function Meteor({ animationTime }: Pick<EnvironmentMotion, 'animationTime'>) {
  const streak = useRef<Mesh>(null)
  const material = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ meteorAlpha: { value: 0 } }), [])
  const path = useMemo(() => ({
    next: null as number | null, began: 0, duration: 0, tail: 0,
    start: new Vector3(), end: new Vector3(), head: new Vector3(),
    tangent: new Vector3(), vertical: new Vector3(), facing: new Vector3(), basis: new Matrix4(),
    from: new Vector3(), to: new Vector3(),
    tree: { left: 0, right: 0, top: 0, bottom: 0 },
  }), [])

  useFrame(({ camera, gl }) => {
    const time = animationTime.current
    const mesh = streak.current!
    path.next ??= time + meteorDelay(true, Math.random())
    if (!mesh.visible && time < path.next) return

    camera.updateMatrixWorld()
    const canvas = gl.domElement
    const viewport = canvas.getBoundingClientRect()
    const areas = [treeBounds(camera, viewport, path.from, path.tree)]
    const greeting = canvas.closest('.wonderland')?.querySelector('.greeting')?.getBoundingClientRect()
    if (greeting) areas.push(greeting)

    if (time >= path.next) {
      const portrait = viewport.width <= viewport.height
      const edges = [
        { left: -Infinity, right: viewport.left + 8, top: -Infinity, bottom: Infinity },
        { left: viewport.right - 8, right: Infinity, top: -Infinity, bottom: Infinity },
        { left: -Infinity, right: Infinity, top: -Infinity, bottom: viewport.top + 2 },
      ]
      const protectedAreas = areas.concat(edges)
      let clear = false
      for (let attempt = 0; attempt < 12 && !clear; attempt++) {
        const direction = Math.random() < 0.5 ? -1 : 1
        const x = (Math.random() - 0.5) * 1.24 - direction * 0.14
        const y = portrait ? 0.944 + Math.random() * 0.019 : 0.91 + Math.random() * 0.064
        const drop = portrait ? 0.031 + Math.random() * 0.032 : 0.07 + Math.random() * 0.105
        path.start.set(x, y, 0.65).unproject(camera).sub(camera.position).normalize()
        path.end.set(x + direction * (0.22 + Math.random() * 0.24), y - drop, 0.65)
          .unproject(camera).sub(camera.position).normalize()
        if (path.start.y < 0.038 || path.end.y < 0.022) continue

        path.start.multiplyScalar(65).add(camera.position)
        path.end.multiplyScalar(65).add(camera.position)
        path.tangent.subVectors(path.end, path.start).normalize()
        path.tail = 2.25 + Math.random() * 0.90
        projectToCanvas(path.from.copy(path.start).addScaledVector(path.tangent, -path.tail), camera, viewport)
        projectToCanvas(path.to.copy(path.end), camera, viewport)
        clear = meteorHasClearance(path.from.x, path.from.y, path.to.x, path.to.y, 7, protectedAreas)
      }
      // Retry when the camera exposes enough room for a complete streak.
      path.next = time + (clear ? meteorDelay(false, Math.random()) : 2.5 + Math.random() * 3.2)
      if (!clear) return

      path.began = time
      path.duration = 0.48 + Math.random() * 0.24
      mesh.visible = true
    }

    if (!mesh.visible) return
    const progress = (time - path.began) / path.duration
    if (progress >= 1) {
      mesh.visible = false
      return
    }

    path.head.lerpVectors(path.start, path.end, progress)
    projectToCanvas(path.from.copy(path.head).addScaledVector(path.tangent, -path.tail), camera, viewport)
    projectToCanvas(path.to.copy(path.head), camera, viewport)
    if (!meteorHasClearance(path.from.x, path.from.y, path.to.x, path.to.y, 7, areas)) {
      mesh.visible = false
      return
    }
    path.facing.subVectors(camera.position, path.head)
    path.vertical.crossVectors(path.facing, path.tangent).normalize()
    path.facing.crossVectors(path.tangent, path.vertical)
    mesh.quaternion.setFromRotationMatrix(path.basis.makeBasis(path.tangent, path.vertical, path.facing))
    mesh.position.copy(path.head).addScaledVector(path.tangent, -path.tail * 0.43)
    mesh.scale.set(path.tail, 0.41, 1)
    material.current!.uniforms.meteorAlpha.value = meteorVisibility(progress)
  })

  return (
    <mesh ref={streak} name="Shooting star" visible={false}>
      <planeGeometry />
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </mesh>
  )
}

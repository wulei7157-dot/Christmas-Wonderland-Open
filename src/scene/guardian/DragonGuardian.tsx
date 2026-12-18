import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { SRGBColorSpace, Texture, TextureLoader, Vector4 } from 'three'
import type { Group, Mesh, ShaderMaterial } from 'three'
import { useWarmGroup } from '../useWarmGroup'
import type { GuardianMessage } from '../../blessings'
import type { ScenePicker } from '../ScenePicking'
import { gifts } from '../giftLayout'
import { branchRadius } from '../layout'
import { GuardianMagic } from './GuardianMagic'
import type { GuardianClock } from './GuardianMagic'
import { createGuardianBlink, GUARDIAN_ARRIVAL_SECONDS, guardianPerch, guardianPose, writeGuardianIdlePose } from './guardianMotion'
import { createGuardianReactionPlayer } from './guardianReactions'
import type { GuardianReactionEvents } from './guardianReactions'
import spriteUrl from './assets/guardian.svg?no-inline'
import orbUrl from './assets/orb-wink.svg?no-inline'
import blinkUrl from './assets/guardian-blink.svg?no-inline'

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform sampler2D sprite;
  uniform sampler2D eyelids;
  uniform vec4 eyePatch;
  uniform float opacity;
  uniform float blink;
  uniform float hover;
  uniform float reactionGlow;
  varying vec2 vUv;
  void main() {
    vec4 art = texture2D(sprite, vUv);
    vec2 eye = (vUv - eyePatch.xy) / eyePatch.zw;
    if (blink > 0.001 && eye.x > 0.0 && eye.x < 1.0 && eye.y > 0.0 && eye.y < 1.0) {
      vec4 closed = texture2D(eyelids, eye);
      art.rgb = mix(art.rgb, closed.rgb, closed.a * blink);
    }
    float halo = 0.0;
    float contour = max(hover, abs(reactionGlow));
    if (contour > 0.001) {
      vec2 spread = vec2(0.005, 0.004);
      float edge = texture2D(sprite, vUv + vec2(spread.x, 0.0)).a
        + texture2D(sprite, vUv - vec2(spread.x, 0.0)).a
        + texture2D(sprite, vUv + vec2(0.0, spread.y)).a
        + texture2D(sprite, vUv - vec2(0.0, spread.y)).a;
      halo = max(0.0, edge * 0.25 - art.a) * contour * 0.78;
    }
    float alpha = max(art.a, halo) * opacity;
    if (alpha < 0.04) discard;
    vec3 lilac = vec3(0.58, 0.37, 0.91);
    vec3 reactionTint = reactionGlow > 0.0 ? vec3(1.0, 0.72, 0.34) : vec3(0.51, 0.70, 1.0);
    vec3 edgeTint = mix(lilac, reactionTint, abs(reactionGlow));
    vec3 color = mix(art.rgb * (0.92 + hover * 0.12 + abs(reactionGlow) * 0.075), edgeTint, halo / max(art.a + halo, 0.001));
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`

const aspect = 960 / 1123
const maskWidth = 112
const maskHeight = 132
const perch = guardianPerch(gifts)

type Artwork = HTMLImageElement | ImageBitmap

function alphaMask(image: Artwork) {
  const canvas = document.createElement('canvas')
  canvas.width = maskWidth
  canvas.height = maskHeight
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  // Bitmaps are already flipped for WebGL. Restore top-left coordinates for picking.
  if (!(image instanceof HTMLImageElement)) context.setTransform(1, 0, 0, -1, 0, maskHeight)
  context.drawImage(image, 0, 0, maskWidth, maskHeight)
  return context.getImageData(0, 0, maskWidth, maskHeight).data
}

function hiddenByTree(eye: Position3, target: Position3) {
  const x = target.x - eye.x
  const z = target.z - eye.z
  const depth = -(eye.x * x + eye.z * z) / Math.max(x * x + z * z, 0.001)
  if (depth <= 0 || depth >= 0.98) return false
  const height = eye.y + (target.y - eye.y) * depth
  return height > 0.7 && height < 5.32 && Math.hypot(eye.x + x * depth, eye.z + z * depth) < branchRadius(height) * 0.71
}

type Position3 = { x: number; y: number; z: number }

// The scene owns these textures. Preloading never mounts a guardian or registers a pick target.
export function createGuardianAssets() {
  const loader = new TextureLoader()
  const pending = new Map<string, Promise<Texture<Artwork>>>()
  async function loadTexture(url: string): Promise<Texture<Artwork>> {
    if (url !== spriteUrl || typeof createImageBitmap !== 'function') return loader.loadAsync(url)
    // Decode from compressed bytes off the critical path. Using an HTMLImageElement
    // as the bitmap source can still force synchronous pixel extraction on Android.
    const response = await fetch(url)
    if (!response.ok) throw new Error('Guardian artwork unavailable')
    const bytes = await response.blob()
    try {
      const bitmap = await createImageBitmap(bytes, {
        imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
      })
      const texture = new Texture(bitmap)
      texture.needsUpdate = true
      texture.addEventListener('dispose', () => bitmap.close())
      return texture
    } catch {
      const local = URL.createObjectURL(bytes)
      try { return await loader.loadAsync(local) }
      finally { URL.revokeObjectURL(local) }
    }
  }
  function load(url: string) {
    const cached = pending.get(url)
    if (cached) return cached
    const request = loadTexture(url).then(texture => {
      texture.colorSpace = SRGBColorSpace
      return texture
    }).catch((error: unknown) => {
      if (pending.get(url) === request) pending.delete(url)
      throw error
    })
    pending.set(url, request)
    return request
  }
  return {
    sprite: () => load(spriteUrl),
    orb: () => load(orbUrl),
    blink: () => load(blinkUrl),
    dispose() {
      for (const request of pending.values()) void request.then(texture => texture.dispose(), () => {})
      pending.clear()
    },
  }
}

interface Props {
  assets: ReturnType<typeof createGuardianAssets>
  guardianOpacity: RefObject<number>
  picker: ScenePicker
  reactionEvents: GuardianReactionEvents
  starHeight: number
  starFlash: RefObject<number>
  reduceMotion: boolean
  onReveal: (reason: GuardianMessage) => void
  onArrivalSound: () => void
  onGreetingSound: () => void
  onLoadFailure: () => void
}

export function DragonGuardian({ assets, guardianOpacity, picker, reactionEvents, starHeight, starFlash, reduceMotion, onReveal, onArrivalSound, onGreetingSound, onLoadFailure }: Props) {
  const root = useRef<Group>(null)
  useWarmGroup(root)
  const billboard = useRef<Mesh>(null)
  const material = useRef<ShaderMaterial>(null)
  const clock = useRef<GuardianClock>({ flight: 0, idle: 0, landed: false })
  const playedArrival = useRef(false)
  const idlePose = useRef({ lift: 0, scale: 1, tilt: 0 })
  const landedPose = useMemo(() => guardianPose(GUARDIAN_ARRIVAL_SECONDS, perch, starHeight), [starHeight])
  const guardianBlink = useMemo(createGuardianBlink, [])
  const reactions = useMemo(createGuardianReactionPlayer, [])
  const artwork = useRef({ ready: false, blink: false, mask: null as Uint8ClampedArray | null })
  const hover = useRef({ active: false, intensity: 0 })
  const { camera, invalidate } = useThree()
  const uniforms = useMemo(() => ({
    sprite: { value: null as Texture | null },
    eyelids: { value: null as Texture | null },
    eyePatch: { value: new Vector4(476 / 1122, 1 - 501 / 1312, 305 / 1122, 152 / 1312) },
    opacity: { value: 0 },
    blink: { value: 0 },
    hover: { value: 0 },
    reactionGlow: { value: 0 },
  }), [])

  useEffect(() => {
    let detached = false
    void assets.sprite().then(texture => {
      if (detached) return
      artwork.current.mask = alphaMask(texture.image)
      artwork.current.ready = true
      material.current!.uniforms.sprite.value = texture
      if (!artwork.current.blink) material.current!.uniforms.eyelids.value = texture
      invalidate()
      void assets.blink().then(blink => {
        if (detached) return
        artwork.current.blink = true
        material.current!.uniforms.eyelids.value = blink
        invalidate()
      }, () => { /* The base artwork works without the blink overlay. */ })
    }, () => { if (!detached) onLoadFailure() })
    return () => {
      detached = true
      starFlash.current = 0
      guardianOpacity.current = 0
    }
  }, [assets, guardianOpacity, invalidate, onLoadFailure, starFlash])

  useEffect(() => {
    if (reduceMotion) return
    return reactionEvents.subscribe((event) => {
      if (!clock.current.landed) return
      if (event.kind === 'surprised') {
        reactions.trigger('surprised')
      } else {
        const gift = gifts[event.giftIndex]
        const right = camera.matrixWorld.elements
        const alongside = (gift.x - perch[0]) * right[0] + (gift.z - perch[2]) * right[2]
        reactions.trigger('happy', -Math.sign(alongside))
      }
    })
  }, [camera, reactionEvents, reactions, reduceMotion])

  useEffect(() => picker.register(billboard.current!, {
    kind: 'guardian',
    count: 1,
    hover(index) { hover.current.active = index !== null },
    accepts(hit, camera) {
      if (!clock.current.landed || !hit.uv || hiddenByTree(camera.position, hit.point)) return false
      const mask = artwork.current.mask
      if (!mask) return true
      const x = Math.min(maskWidth - 1, Math.max(0, Math.floor(hit.uv.x * maskWidth)))
      const y = Math.min(maskHeight - 1, Math.max(0, Math.floor((1 - hit.uv.y) * maskHeight)))
      return mask[(y * maskWidth + x) * 4 + 3] > 66
    },
    activate() {
      if (!clock.current.landed) return
      if (!reduceMotion) reactions.trigger('greeting')
      onGreetingSound()
      onReveal('greeting')
    },
  }), [onGreetingSound, onReveal, picker, reactions, reduceMotion])

  useFrame(({ camera }, delta) => {
    const animation = clock.current
    if (!animation.landed) {
      const limit = artwork.current.ready ? GUARDIAN_ARRIVAL_SECONDS : 0.32
      animation.flight = Math.min(limit, reduceMotion && artwork.current.ready ? limit : animation.flight + delta)
    } else if (!reduceMotion) {
      animation.idle += delta
    }

    const pose = animation.landed ? landedPose : guardianPose(animation.flight, perch, starHeight)
    starFlash.current = reduceMotion ? (artwork.current.ready ? 0 : 0.45) : pose.flash
    const idle = animation.landed && !reduceMotion ? animation.idle : 0
    const motion = idlePose.current
    writeGuardianIdlePose(motion, idle)
    const reaction = reduceMotion ? reactions.reset() : reactions.advance(delta)
    root.current!.visible = artwork.current.ready && pose.opacity > 0.01
    if (root.current!.visible && !playedArrival.current) {
      playedArrival.current = true
      onArrivalSound()
    }
    const anchor = root.current!
    anchor.position.set(pose.x, pose.y + motion.lift + reaction.lift, pose.z)
    // Move along the viewing ray and scale by the same ratio to keep the sprite framed over the gift.
    anchor.position.lerp(camera.position, pose.depthBias)
    anchor.scale.setScalar(pose.height * (1 - pose.depthBias))
    const sprite = billboard.current!
    sprite.quaternion.copy(camera.quaternion)
    sprite.rotateZ(reduceMotion ? 0 : pose.lean + motion.tilt + reaction.tilt)
    sprite.scale.setScalar(motion.scale * reaction.scale)
    const channels = material.current!.uniforms
    channels.opacity.value = pose.opacity
    guardianOpacity.current = artwork.current.ready ? pose.opacity : 0
    channels.blink.value = artwork.current.blink && !reduceMotion ? guardianBlink(idle) : 0
    channels.reactionGlow.value = reaction.glow
    const target = hover.current.active ? 1 : 0
    hover.current.intensity = reduceMotion ? target : hover.current.intensity + (target - hover.current.intensity) * (1 - Math.exp(-11 * delta))
    channels.hover.value = hover.current.intensity

    if (!animation.landed && animation.flight >= GUARDIAN_ARRIVAL_SECONDS) {
      animation.landed = true
      onReveal('arrival')
    }
  }, -1)

  return (
    <>
      <group name="White dragon guardian" ref={root} visible={false}>
        <mesh ref={billboard} position={[0, 0.5, 0]} renderOrder={2}>
          <planeGeometry args={[aspect, 1]} />
          <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      {!reduceMotion && <GuardianMagic clock={clock} anchor={root} starHeight={starHeight} perch={perch} />}
    </>
  )
}

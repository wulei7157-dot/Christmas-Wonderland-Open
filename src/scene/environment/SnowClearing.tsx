import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  Color, DataTexture, Float32BufferAttribute, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, Object3D, PlaneGeometry,
  RepeatWrapping, RGBAFormat, Uint8BufferAttribute, Vector3, Vector4,
} from 'three'
import type { InstancedMesh, WebGLProgramParametersWithUniforms } from 'three'
import { writeInstances } from '../instances'
import { seededRandom } from '../layout'
import { snowClaws, type snowSurface, snowLantern } from './snowTerrain'
import { GiftSleigh } from './GiftSleigh'
import { ForestDetails } from './ForestDetails'
import { makeTrailMap } from './trailMap'
import type { forestLayout } from './forestLayout'
import { TrailDetails } from './TrailDetails'
import { useFrame } from '@react-three/fiber'
import type { AwakeningFrame } from '../../openingTimeline'
import { secretClaws, secretGift } from '../secretGiftLayout'

const snowShading = /* glsl */ `
  uniform sampler2D trailMask;
  uniform vec4 clawTrail[${snowClaws.length}];
  uniform float clawStrength[${snowClaws.length}];
  uniform vec4 secretTrail[${secretClaws.length}];
  uniform float secretStrength[${secretClaws.length}];
  uniform bool secretVisible;
  uniform vec4 secretBox;
  uniform vec3 lanternFlame;
  uniform float lanternAwake;

  float snowHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float snowNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(snowHash(cell), snowHash(cell + vec2(1, 0)), u.x),
      mix(snowHash(cell + vec2(0, 1)), snowHash(cell + 1.0), u.x), u.y);
  }

  float snowImpression(vec2 p, vec2 tip, vec2 size) {
    vec2 q = (p - tip) / size;
    return dot(q, q);
  }

  float taperedClaw(vec2 p, vec2 tip, vec2 size, float curve) {
    vec2 q = (p - tip) / size;
    float taper = smoothstep(-0.52, 0.96, q.y);
    q.x = (q.x - taper * curve) / mix(1.0, 0.34, taper);
    return dot(q, q);
  }

  vec2 printRelief(vec2 point, vec4 print, float strength) {
        vec2 q = point - print.xy;
        vec2 p = vec2(q.x * print.z - q.y * print.w, q.x * print.w + q.y * print.z) / (0.87 + 0.11 * strength);
        float pad = snowImpression(p, vec2(0.0, -0.045), vec2(0.065, 0.062));
        float left = taperedClaw(p, vec2(-0.059, 0.035), vec2(0.025, 0.062), -0.16);
        float middle = taperedClaw(p, vec2(-0.003, 0.062), vec2(0.025, 0.068), 0.036);
        float right = taperedClaw(p, vec2(0.053, 0.039), vec2(0.025, 0.057), 0.14);
        float bowl = min(min(left, middle), min(right, pad));
        float hollow = 1.0 - smoothstep(0.26, 1.08, bowl);
        float lip = smoothstep(0.76, 1.02, bowl) * (1.0 - smoothstep(1.04, 1.61, bowl));
        return vec2(hollow, lip) * strength;
  }

  vec2 snowTrail(vec2 point) {
    vec2 relief = vec2(0.0);
    if (point.x > -3.41 && point.x < -1.44 && point.y > 1.18 && point.y < 3.01) {
      for (int i = 0; i < ${snowClaws.length}; i++) {
        relief = max(relief, printRelief(point, clawTrail[i], clawStrength[i]));
      }
    }
    return relief;
  }

  vec2 hiddenTrail(vec2 point) {
    vec2 relief = vec2(0.0);
    if (secretVisible && point.x > -7.28 && point.x < -2.6 && point.y > -2.04 && point.y < .60) {
      for (int i = 0; i < ${secretClaws.length}; i++) {
        relief = max(relief, printRelief(point, secretTrail[i], secretStrength[i]));
      }
    }
    return relief;
  }
`

type Surface = ReturnType<typeof snowSurface>

function snowfield({axis, heights}: Surface) {
  const divisions = axis.length-1
  const ground = new PlaneGeometry(148, 148, divisions, divisions)
  ground.rotateX(-Math.PI * 0.5)
  const position = ground.getAttribute('position')
  const uv = ground.getAttribute('uv')
  for (let i = 0; i < position.count; i++) {
    const x = axis[i % axis.length]
    const z = axis[Math.floor(i/axis.length)]
    position.setXYZ(i, x, heights[i], z)
    uv.setXY(i, (x + 74) / 148, (74 - z) / 148)
  }
  ground.computeVertexNormals()
  const normals = ground.getAttribute('normal')
  const color = new Color()
  const near = new Color('#849ab4')
  const far = new Color('#273d58')
  const shades = new Uint8Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const x = axis[i % axis.length]
    const z = axis[Math.floor(i/axis.length)]
    const y = heights[i]
    const radius = Math.hypot(x, z)
    // A cool lee side and a brighter windward shoulder, baked once.
    const slope = Math.min(1, Math.max(0,(radius-4.3)/5)) * (normals.getZ(i)*.72 - normals.getX(i)*.56)
    color.copy(near).lerp(far, 1 - Math.exp(-radius * 0.068))
      .multiplyScalar(.97 + Math.min(y,.8)*.25 + slope)
    shades[i * 3] = Math.round(color.r * 255)
    shades[i * 3 + 1] = Math.round(color.g * 255)
    shades[i * 3 + 2] = Math.round(color.b * 255)
  }
  ground.setAttribute('color', new Uint8BufferAttribute(shades, 3, true))

  const random = seededRandom(118)
  const texels = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < texels.length; i += 4) {
    const pixel = 126 + random() ** 1.55 * 115
    texels[i] = pixel
    // Only the red channel drives the bump map. Rare facets in green
    // share its world-space coordinates and disappear in lower mip levels.
    texels[i + 1] = pixel > 239 ? 255 : 0
    texels[i + 3] = 255
  }
  const texture = new DataTexture(texels, 128, 128, RGBAFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(91, 91)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return { ground, texture }
}

function SnowStones({snowHeight}: {snowHeight: Surface['height']}) {
  const mesh = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => {
    const pebble = new IcosahedronGeometry(1, 1)
    const points = pebble.getAttribute('position')
    const rock = new Color('#405472')
    const frost = new Color('#8398b1')
    const color = new Color()
    const values: number[] = []
    for (let index = 0; index < points.count; index++) {
      const x = points.getX(index), y = points.getY(index), z = points.getZ(index)
      const wobble = 0.95 + 0.12 * Math.sin(x * 4.5 + z * 8.1 + y * 5.0)
      points.setXYZ(index, x * wobble, y * wobble, z * wobble)
      color.copy(rock).lerp(frost, Math.min(1, Math.max(0, (y - x * 0.16 + 0.21) / 0.66)))
      values.push(color.r, color.g, color.b)
    }
    pebble.setAttribute('color', new Float32BufferAttribute(values, 3))
    pebble.computeVertexNormals()
    return pebble
  }, [])
  const stones = useMemo(() => {
    const poses = [[-5.9, 2.1, 0.27], [-6.18, 2.28, 0.13], [5.1, -0.94, 0.30], [5.44, -1.21, 0.16],
      [-7.61, -7.34, 0.31], [0.55, -8.85, 0.22], [6.87, 4.54, 0.28], [-7.35, 6.89, 0.23]]
    const marker = new Object3D()
    return poses.map(([x, z, size], index) => {
      marker.position.set(x, snowHeight(x, z) - size * (0.23 + index % 3 * 0.05), z)
      marker.rotation.y = index * 2.39
      marker.scale.set(size * 1.24, size * 0.61, size)
      marker.updateMatrix()
      return { matrix: marker.matrix.clone() }
    })
  }, [snowHeight])
  useLayoutEffect(() => writeInstances(mesh.current!, stones), [stones])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <instancedMesh name="Snow-covered stones" ref={mesh} args={[geometry, undefined, stones.length]}>
      <meshStandardMaterial vertexColors roughness={0.96} />
    </instancedMesh>
  )
}

export function SnowClearing({ compact, surface, trees, applyFog, awakening, secretVisible }: {
  surface: Surface
  trees: ReturnType<typeof forestLayout>
  compact: boolean
  applyFog: (shader: WebGLProgramParametersWithUniforms) => void
  awakening: AwakeningFrame
  secretVisible: boolean
}) {
  const snowHeight = surface.height
  const { ground, texture } = useMemo(() => snowfield(surface), [surface])
  const trail = useMemo(() => makeTrailMap(compact, trees), [compact, trees])
  const lanternAwake = useMemo(() => ({ value: 1 }), [])
  const hidden = useMemo(() => ({ value: false }), [])
  useFrame(() => {
    lanternAwake.value = awakening.lantern
    hidden.value = secretVisible
  })
  const shadeSnow = useMemo(() => {
    const prints = snowClaws.map(({ x, z, heading }) => new Vector4(x, z, Math.cos(heading), Math.sin(heading)))
    const strengths = snowClaws.map(({ strength }) => strength)
    const { x, z, flameHeight } = snowLantern
    const flame = new Vector3(x, snowHeight(x, z) + flameHeight, z)
    return (shader: WebGLProgramParametersWithUniforms) => {
      applyFog(shader)
      shader.uniforms.clawTrail = { value: prints }
      shader.uniforms.clawStrength = { value: strengths }
      shader.uniforms.secretVisible = hidden
      shader.uniforms.secretBox = { value: new Vector4(secretGift.x, secretGift.z, secretGift.w * .85, secretGift.d * .88) }
      shader.uniforms.secretTrail = { value: secretClaws.map(({ x, z, heading }) => new Vector4(x, z, Math.cos(heading), Math.sin(heading))) }
      shader.uniforms.secretStrength = { value: secretClaws.map(({ strength }) => strength) }
      shader.uniforms.lanternFlame = { value: flame }
      shader.uniforms.lanternAwake = lanternAwake
      shader.uniforms.trailMask = { value: trail }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <color_pars_fragment>', `#include <color_pars_fragment>\n${snowShading}`)
        .replace('#include <color_fragment>', /* glsl */ `
          #include <color_fragment>
          vec2 snow = winterWorld.xz;
          vec2 trailUV = (snow+vec2(21.,37.))/vec2(27.,49.);
          vec3 pathMask = texture2D(trailMask, trailUV).rgb;
          // Fade the last texels so clamp-to-edge cannot stretch an outer shrub's shadow.
          pathMask *= 1. - smoothstep(.992, 1., trailUV.x);
          float distanceToSnow = distance(cameraPosition, winterWorld);
          float field = 1.0 - smoothstep(18.0, 48.0, distanceToSnow);
          float across = dot(snow, vec2(0.52, 0.85));
          float along = dot(snow, vec2(-0.85, 0.52));
          float snowPack = snowNoise(snow * 0.72 + vec2(9.1, 4.1));
          float wave = across * 7.1 + snowNoise(vec2(along * 0.64, across * 0.58)) * 7.4;
          float drifts = smoothstep(0.44, 0.89, snowPack);
          float grain = snowNoise(snow * 8.4);
          float packedSnow = 1.0 + field * (sin(wave) * 0.042 * drifts + (snowPack - 0.5) * 0.088 + (grain - 0.5) * 0.021);
          vec2 paw = snowTrail(snow);
          vec2 hiddenPaw = hiddenTrail(snow);
          float warmth = exp(-dot(snow - vec2(0.04, 0.63), snow - vec2(0.04, 0.63)) * 0.16);
          float cold = (1.0 - warmth) * (0.55 + 0.36 * smoothstep(0.17, 0.86, snowNoise(snow * 0.12 + mistSeconds * 0.04)));
          vec3 reflectedColor = vec3(1.0) + warmth * vec3(0.29, 0.115, -0.16) + cold * vec3(-0.019, 0.057, 0.113);
          diffuseColor.rgb *= reflectedColor * packedSnow * (1.0 - paw.x * 0.26 + paw.y * 0.095);
          diffuseColor.rgb *= 1.0 - hiddenPaw.x * 0.31 + hiddenPaw.y * 0.12;
          diffuseColor.rgb += vec3(.029,.014,.05) * hiddenPaw.y;
          if (secretVisible) {
            vec2 contact = (snow - secretBox.xy) / secretBox.zw;
            diffuseColor.rgb *= 1.0 - 0.28 * (1.0 - smoothstep(.23, 1.0, dot(contact, contact)));
          }
          diffuseColor.rgb *= 1. + pathMask.g*(.49+.12*snowPack) - pathMask.r*(.56+.16*grain);
        `)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `
          #include <roughnessmap_fragment>
          roughnessFactor -= field * (drifts * 0.061 + smoothstep(0.60, 0.91, grain) * 0.060) + paw.y * 0.048;
        `)
        .replace('#include <lights_fragment_end>', /* glsl */ `
          #include <lights_fragment_end>
          reflectedLight.directDiffuse += vec3(1.45,.60,.19)*pathMask.b*lanternAwake*(1.-.55*pathMask.r);
          // Evaluate the lantern only on snow so its light cannot spill onto the scene.
          vec3 toFlame = lanternFlame - winterWorld;
          float distanceSquared = dot(toFlame, toFlame);
          float facets = texture2D(bumpMap, vBumpMapUv).g;
          float glint = smoothstep(.17,.86,facets) * smoothstep(.32,.78,grain)
            * (1.-smoothstep(4.,14.,distanceToSnow)) * (1.-.75*pathMask.r);
          float spill = max(pathMask.b, 1.-smoothstep(.06,1.05,distanceSquared)) * lanternAwake;
          reflectedLight.directDiffuse += glint * (vec3(.085,.115,.16) + spill*vec3(.46,.26,.08));
          if (distanceSquared < 1.21) {
            float radius = length(toFlame.xz);
            float contact = 1.0 - smoothstep(0.10, 0.28, radius);
            reflectedLight.indirectDiffuse *= 1.0 - contact * 0.28;
            float angle = atan(toFlame.x, toFlame.z + 0.00001);
            float frame = 1.0 - 0.16 * pow(0.5 + 0.5 * cos(angle * 6.0), 6.0);
            float falloff = 1.0 - smoothstep(0.34, 1.21, distanceSquared);
            vec3 direction = normalize(mat3(viewMatrix) * toFlame);
            float incidence = max(dot(geometryNormal, direction), 0.0);
            float lighting = 0.32 * incidence * frame * (1.0 - contact) * falloff / (0.12 + distanceSquared);
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.46, 0.13) * lighting * lanternAwake;
          }
        `)
    }
  }, [applyFog, lanternAwake, trail, snowHeight])

  useEffect(() => () => {
    ground.dispose()
    texture.dispose()
    trail.dispose()
  }, [ground, texture, trail])

  return (
    <>
      <mesh name="Wind-shaped snow clearing" geometry={ground} receiveShadow>
        <meshPhysicalMaterial vertexColors roughness={0.94} metalness={0} bumpMap={texture} bumpScale={0.044} onBeforeCompile={shadeSnow} />
      </mesh>
      <GiftSleigh height={snowHeight} awakening={awakening} />
      <SnowStones snowHeight={snowHeight} />
      <TrailDetails snowHeight={snowHeight} awakening={awakening} />
      <ForestDetails snowHeight={snowHeight} awakening={awakening} />
    </>
  )
}

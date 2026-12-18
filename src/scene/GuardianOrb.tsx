import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import type { OrnamentMotion } from './ornamentMotion'
import { useFrame, useThree } from '@react-three/fiber'
import { useWarmGroup } from './useWarmGroup'
import { idleQueue } from '../idleQueue'
import type { Group, ShaderMaterial, Texture } from 'three'
import type { AwakeningFrame } from '../openingTimeline'

export const ORB_SCALE = 0.85

export const glassVertex = /* glsl */ `
  varying vec3 surface;
  varying vec3 eye;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.);
    surface = normalMatrix * normal;
    eye = -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`

// Analytic reflections leave the centre clear without a transmission pass.
export const glassFragment = /* glsl */ `
  varying vec3 surface;
  varying vec3 eye;
  uniform vec3 emissive;
  uniform float gain;
  void main() {
    vec3 facet = normalize(cross(dFdx(surface), dFdy(surface)));
    vec3 n = normalize(mix(normalize(surface), facet, .78));
    vec3 v = normalize(eye);
    vec3 right = normalize(cross(vec3(0.,1.,0.), v));
    vec2 p = vec2(dot(n,right), dot(n,cross(v,right)));
    float rim = pow(1. - clamp(dot(n,v),0.,1.), 1.55);
    float arc = exp(-190. * pow(abs(length(p)-.84),2.)) * smoothstep(.46,.83,dot(p,vec2(-.6,.8)));
    vec2 d = (p-vec2(-.43,.64))*vec2(10.,17.);
    float glint = exp(-dot(d,d)) + .7*exp(-600.*dot(p-vec2(.53,-.62),p-vec2(.53,-.62)));
    float diffuse = .5 + .5*dot(facet,normalize(vec3(-.62,.72,.31)));
    float sheen = pow(diffuse,8.);
    vec3 tint = mix(vec3(.72,.60,.29),vec3(1.,.95,.83),diffuse);
    float highlight = clamp(.7*glint+.42*arc+.52*rim,0.,1.);
    vec3 color = mix(tint,vec3(1.,.95,.83),highlight)*(.08+.72*gain+emissive.r);
    float alpha = .055 + 1.26*rim + .24*arc + .23*sheen + .46*glint + .10*max(0.,emissive.r-.18);
    gl_FragColor = vec4(color, min(alpha,.97));
    #include <colorspace_fragment>
  }
`

// The dust stays around the silhouette on the same camera-facing plane.
const dust = new Float32Array([
  -.18,.19,.04, -.22,.12,-.06, -.26,.03,.03, -.24,-.12,.02,
  -.16,-.23,-.04, -.09,.28,.01, .09,.26,-.02, .19,.18,.06,
  .24,.12,-.03, .27,-.02,.02, .23,-.14,.03, .17,-.22,-.04,
  // Outline fragments, from the horns around the wings and hem.
  -.08,.225,0, .015,.24,0, .08,.19,0, .115,.16,0, .12,.10,0, .15,.07,0,
  .195,.025,0, .16,-.015,0, .14,-.055,0, .18,-.10,0, .14,-.14,0, .17,-.19,0,
  .095,-.21,0, .035,-.19,0, -.065,-.21,0, -.15,-.19,0, -.125,-.14,0, -.18,-.10,0,
  -.16,-.04,0, -.205,.015,0, -.15,.065,0, -.11,.09,0, -.15,.135,0, -.1,.165,0,
])

export interface OrbFeedback {
  tap: number
  tappedAt: number
  landedAt: number
}

interface Props extends OrnamentMotion {
  orb: RefObject<OrbFeedback>
  guardianOpacity: RefObject<number>
  sprite: () => Promise<Texture>
  height: number
  awakening: AwakeningFrame
}

export function OrbInterior({ orb, sprite, height, awakening, guardianOpacity, reduceMotion, animationTime }: Props) {
  const particles = useRef<ShaderMaterial>(null)
  const sparkle = useMemo(() => ({
    time: { value: 0 }, release: { value: 0 }, pull: { value: 0 }, seal: { value: 0 },
  }), [])
  const projection = useMemo(() => ({
    art: { value: null as Texture | null },
    opacity: { value: 0 },
    release: { value: 0 },
    seal: { value: 0 }, time: { value: 0 }, pulse: { value: 0 },
  }), [])
  const group = useRef<Group>(null)
  const gl = useThree(state => state.gl)
  useWarmGroup(group)
  const material = useRef<ShaderMaterial>(null)
  useEffect(() => {
    let active = true
    // The scene owns the sticker separately from the full-body sprite.
    let cancel: (() => void) | undefined
    void sprite().then(texture => {
      if (!active) return
      material.current!.uniforms.art.value = texture
      cancel = idleQueue([() => { if (!group.current?.visible) gl.initTexture(texture) }])
    }, () => {})
    return () => { active = false; cancel?.() }
  }, [sprite, gl])
  useFrame(({ camera }) => {
    group.current!.quaternion.copy(camera.quaternion)
    group.current!.visible = awakening.topper > 0.01
    material.current!.uniforms.opacity.value = awakening.topper
    // DragonGuardian writes its actual opacity at frame priority -1.
    material.current!.uniforms.release.value = guardianOpacity.current
    particles.current!.uniforms.release.value = guardianOpacity.current
    const now = performance.now()
    const { tap, tappedAt, landedAt } = orb.current
    const time = reduceMotion ? 0 : animationTime.current
    const elapsed = now - landedAt
    const seal = reduceMotion ? Number(elapsed >= 0) : Math.min(1, Math.max(0, (elapsed - 140) / 900))
    const pulse = tap && !awakening.active ? Math.max(0, 1 - (now - tappedAt) / 550) ** 2 : 0
    const dustUniforms = particles.current!.uniforms
    const image = material.current!.uniforms
    image.seal.value = dustUniforms.seal.value = seal
    image.time.value = dustUniforms.time.value = time
    image.pulse.value = pulse * (tap === 2 ? .52 : .31)
    const gather = elapsed >= 0 && elapsed < 850 ? Math.sin(Math.PI * elapsed / 850) : 0
    dustUniforms.pull.value = reduceMotion ? 0 : .62 * gather + (tap === 2 ? .27 * pulse : 0)
  })
  return (
    <group ref={group} position={[0, height, 0]} scale={ORB_SCALE}>
      <mesh renderOrder={4}>
        <planeGeometry args={[0.7, 0.7]} />
        <shaderMaterial ref={material} uniforms={projection} transparent depthWrite={false} vertexShader={`
          varying vec2 coord;
          void main() {
            coord = uv - .5;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
          }
        `} fragmentShader={`
          uniform sampler2D art;
          uniform float opacity;
          uniform float release;
          uniform float seal;
          uniform float time;
          uniform float pulse;
          varying vec2 coord;
          float segment(vec2 p, vec2 a, vec2 b) {
            vec2 d = b-a;
            return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
          }
          // Keep the glow on the centre lines, independent of the rounded stroke widths.
          vec2 snowflake(vec2 p, float r) {
            float angle = mod(atan(p.y,p.x+.00001) - time*.065, 1.047198) - .523599;
            vec2 q = r*vec2(cos(angle),abs(sin(angle)));
            float stem = segment(q,vec2(0.),vec2(.2985,0.));
            float twig = min(segment(q,vec2(.181,0.),vec2(.240,.069)),
                             segment(q,vec2(.096,0.),vec2(.140,.049)));
            float a = stem-.0175, b = twig-.016;
            float join = max(.014-abs(a-b),0.);
            return vec2(min(a,b)-join*join/(4.*.014),min(stem,twig));
          }
          void main() {
            float r = length(coord);
            if (r >= .49) discard;
            vec2 uv = (coord - vec2(0.,.009*sin(time*1.35))) / .815 + .5;
            vec4 girl = texture2D(art, uv);
            if (any(greaterThan(abs(uv-.5),vec2(.5)))) girl.a = 0.;
            float luma = dot(girl.rgb,vec3(.2126,.7152,.0722));
            vec2 dx = vec2(.022,0.);
            float edge = (texture2D(art,uv+dx).a + texture2D(art,uv-dx).a
              + texture2D(art,uv+dx.yx).a + texture2D(art,uv-dx.yx).a)*.25;
            // Suppress faint flecks and the white sticker rim, sparing facial highlights.
            float rim = smoothstep(.76,.97,luma)*(1.-smoothstep(.73,.97,edge));
            girl.a *= smoothstep(.25,.70,girl.a)*(1.-rim);
            // Keep the wink and mouth distinct after minification at the default distance.
            girl.rgb = mix(vec3(luma),girl.rgb,.78)*vec3(.95,.92,.98)
              * mix(.47,1.,smoothstep(.16,.77,luma));
            float grain = fract(dot(floor(uv*47.),vec2(.754877,.56984)));
            girl.a *= 1.-smoothstep(.46*grain,.54+.46*grain,release);
            float veil = .72 * (1.-smoothstep(.26,.49,r));
            vec3 halo = mix(vec3(.21,.15,.31),vec3(.88,.78,.47),smoothstep(.2,.47,r));
            halo = mix(halo,vec3(.88,.78,.47),release);
            halo += vec3(.48,.43,.71)*max(0.,edge-girl.a)*(1.-release);
            float alpha = girl.a + veil*(1.-girl.a);
            vec3 color = mix(halo*veil, girl.rgb, girl.a) / max(alpha,.001);
            color *= 1. + .044*sin(time*.94)*(1.-release) + pulse;
            if (seal > 0.) {
              vec2 d = snowflake(coord,r);
              float aa = max(.004, .65*fwidth(coord.x));
              float line = 1.-smoothstep(-aa,aa,d.x);
              float form = smoothstep(0.,.48,seal-r*1.55);
              float glow = exp(-52.*d.y);
              float strength = form*(.91+.08*sin(time*1.18));
              color *= 1.-.39*form;
              color = mix(color,vec3(.89,.73,.35),line*strength);
              color += vec3(.32,.24,.08)*glow*strength;
              alpha = mix(alpha,1.,strength*max(line,glow));
            }
            gl_FragColor = vec4(color, alpha*opacity);
            #include <colorspace_fragment>
          }
        `} />
      </mesh>
      <points renderOrder={7}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
        </bufferGeometry>
        <shaderMaterial ref={particles} uniforms={sparkle} transparent depthWrite={false} vertexShader={`
          varying vec3 tint;
          varying float brightness;
          uniform float time;
          uniform float release;
          uniform float pull;
          uniform float seal;
          void main() {
            float seed = fract(float(gl_VertexID)*.618034);
            vec3 p = position;
            float phase = seed*32.;
            p.xy += .009*vec2(sin(.73*time+phase)-sin(phase),cos(.84*time+phase)-cos(phase));
            p.xy *= 1.-pull;
            float pulse = .75+.25*sin(time*(1.1+seed)+seed*32.);
            float size = 32.+p.y*45.;
            if (position.z == 0.) {
              float t = smoothstep(.24*seed,1.,release);
              p.y -= t*(.32+.27*seed);
              p.x += t*(seed-.5)*.22;
              tint = mix(vec3(.81,.74,1.),vec3(1.),seed);
              brightness = pulse*(.60+sin(3.14159*t))*(1.-smoothstep(.72,1.,t));
              size = 19.+13.*seed+24.*sin(3.14159*t);
            } else {
              tint = mix(vec3(.88,.81,1.),vec3(1.,.87,.53),position.z < 0. ? release : 1.);
              float gleam = seal*pow(max(0.,sin(time*.87+phase)),32.);
              brightness = pulse+.32*gleam+.32*pull;
              size += 20.*gleam;
            }
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
            gl_PointSize = clamp(size/gl_Position.w, 1.4, 5.) * ${ORB_SCALE};
          }
        `} fragmentShader={`
          varying vec3 tint;
          varying float brightness;
          void main() {
            gl_FragColor = vec4(tint,brightness*(1.-smoothstep(.12,.5,length(gl_PointCoord-.5))));
          }
        `} />
      </points>
    </group>
  )
}

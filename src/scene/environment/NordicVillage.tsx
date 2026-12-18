import { syncStaticMatrix } from './staticMatrix'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { ShaderMaterial } from 'three'
import type { AwakeningFrame } from '../../openingTimeline'
import { buildVillage } from './village'
import type { GroundHeight } from './snowTerrain'
import type { EnvironmentMotion } from './weather'

const square = new Vector3(-12, 1, -28)

export function NordicVillage({ compact, animationTime, awakening, snowHeight }: EnvironmentMotion & { snowHeight: GroundHeight; awakening: AwakeningFrame }) {
  const { geometry, farCount, motes } = useMemo(() => buildVillage(snowHeight, compact), [snowHeight, compact])
  const buildings = useRef<ShaderMaterial>(null)
  const haze = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({
    warmth: { value: 0 }, seconds: { value: 0 }, pixels: { value: 1 },
  }), [])
  useEffect(() => () => {
    geometry.dispose()
    motes.dispose()
  }, [geometry, motes])
  useFrame(({ camera, gl, size }) => {
    const distant = camera.position.distanceToSquared(square) > (compact ? 30 : 48) ** 2
    const count = distant ? farCount : geometry.attributes.position.count
    if (geometry.drawRange.count !== count) geometry.setDrawRange(0, count)
    buildings.current!.uniforms.warmth.value = awakening.lantern
    const fx = haze.current!.uniforms
    fx.warmth.value = awakening.lantern
    fx.seconds.value = animationTime.current
    fx.pixels.value = size.height * gl.getPixelRatio() * .5
  })
  return (
    <group onUpdate={syncStaticMatrix} name="Nordic village">
      <mesh onUpdate={syncStaticMatrix} geometry={geometry}>
        <shaderMaterial ref={buildings} uniforms={uniforms}
          vertexShader={`
            attribute vec4 paint;
            varying vec4 pigment;
            varying float distanceZ;
            void main() {
              pigment = paint;
              vec4 p = modelViewMatrix * vec4(position,1.);
              distanceZ = -p.z;
              gl_Position = projectionMatrix * p;
            }`}
          fragmentShader={`
            varying vec4 pigment;
            varying float distanceZ;
            uniform float warmth;
            void main() {
              float haze = smoothstep(16.5,56.,distanceZ);
              vec3 wall = pigment.rgb*vec3(.64,.75,.99)*(.52+.48*warmth);
              wall = mix(wall,vec3(.016,.04,.084),haze*.57);
              vec3 pane = mix(vec3(.06,.05,.05),vec3(1.,.62,.17),warmth);
              gl_FragColor = vec4(mix(wall,pane*(1.-.18*haze),pigment.a),1.);
              #include <colorspace_fragment>
            }`} />
      </mesh>
      <points onUpdate={syncStaticMatrix} geometry={motes}>
        <shaderMaterial ref={haze} uniforms={uniforms} transparent depthWrite={false}
          vertexShader={`
            attribute vec2 effect;
            uniform float seconds, pixels, warmth;
            varying vec4 tint;
            void main() {
              vec3 pos = position;
              float diameter = effect.x;
              if (diameter < 0.) {
                float t = fract(seconds*.118+effect.y);
                pos.y += 2.26*t;
                pos.x += t*(.94+.26*sin(t*5.+seconds*.61));
                diameter = .27+1.08*t;
                tint = vec4(.77,.81,.91,.23*sin(3.14159*t)*(1.-t));
              } else {
                tint = vec4(1.,.64,.22,.52);
              }
              vec4 p = modelViewMatrix*vec4(pos,1.);
              if (effect.x > 0.) p.z += .11;
              tint.a *= warmth;
              gl_Position = projectionMatrix*p;
              gl_PointSize = clamp(diameter*pixels*projectionMatrix[1][1]/max(1.,-p.z),2.,112.);
            }`}
          fragmentShader={`
            varying vec4 tint;
            void main() {
              vec2 d = gl_PointCoord-.5;
              gl_FragColor = vec4(tint.rgb,tint.a*exp(-19.*dot(d,d)));
            }`} />
      </points>
    </group>
  )
}

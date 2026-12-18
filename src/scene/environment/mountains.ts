import { BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'

export function ridgeNoise() {
  const values = new Uint8Array(64*64)
  for (let i=0; i<values.length; i++) values[i] = ridge(i/4096,4096,513)*255
  const texture = new DataTexture(values,64,64,RedFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Interpolate the signed snow depth, then soften it at pixel scale. Warping
// narrow gullies in world space keeps the two rings seamless through an orbit.
export function shadeRidges(shader: WebGLProgramParametersWithUniforms, noise: DataTexture) {
  shader.uniforms.ridgeNoise = {value: noise}
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 drift; varying vec3 ridgeDrift;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nridgeDrift = drift;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 ridgeDrift; uniform sampler2D ridgeNoise;')
    .replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      vec2 p = winterWorld.xz * .022;
      float fold = texture2D(ridgeNoise,p).r - .5;
      float seam = texture2D(ridgeNoise,p*3.71 + fold*.019).r - .5;
      float farRidge = ridgeDrift.z;
      float depth = ridgeDrift.x + (.31*fold + .14*seam)*(1.-.62*farRidge);
      float cover = smoothstep(-.072,.121+farRidge*.1,depth);
      vec3 frost = mix(vec3(.197,.31,.47),vec3(.21,.285,.38),farRidge);
      diffuseColor.rgb = mix(diffuseColor.rgb, frost*ridgeDrift.y, cover)
        * (1. + (.32*fold + .09*seam)*(1.-.75*farRidge));
    `)
}

// Periodic ridge noise. Integer stations wrap at the seam even when the
// drainage channels bend sideways towards the foot of the range.
function ridge(t: number, frequency: number, seed: number) {
  const p = (t - Math.floor(t))*frequency
  const i = Math.floor(p)
  const sample = (n: number) => {
    const v = Math.imul(n % frequency + seed, 374761393)
    const mix = Math.imul(v ^ (v >>> 13), 1274126177)
    const h = Math.imul(mix ^ (mix >>> 16), 0x85ebca6b)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const f = p-i
  const u = f*(.72 + .28*f*(3-2*f))
  return sample(i)*(1-u) + sample(i+1)*u
}

export function mountainRange() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const drifts: number[] = []
  const sides = 480
  const tint = new Color()
  for (const distant of [false,true]) {
    const seed = distant ? 545 : 268
    const start = positions.length/3
    const rock = new Color(distant ? '#506681' : '#2b4665')
    const foot = new Color('#182d47')
    const rows = [0,.36,.61,.78,.91,1]
    for (const h of rows) {
      for (let i=0; i<sides; i++) {
        const t = i/sides
        const a = t*Math.PI*2
        const u = t + (1-h)*.017*(ridge(t,19,seed)-.5)
        const mass = ridge(u,44,seed+1)
        const spur = ridge(u,113,seed+2)
        const seam = ridge(u,313,seed+3)
        const crest = 1-Math.abs(2*spur-1)
        const peak = (distant ? 7.2 : 5.05) + mass*2.2 + crest**1.45*2.04 + seam*1.25 + .51*ridge(u,401,seed+8)
        const r = (distant ? 68 : 46) + h*11 + 3.6*mass + (1-h)*(4*spur+seam)
        const y = -1.5 + (peak+1.5)*h
        const line = .91 - .16*crest + .29*(ridge(u,260,seed+5)-.5) + .13*(spur-.5)
        const slope = ridge(u+.002,113,seed+2)-ridge(u-.002,113,seed+2)
        const contrast = .5*(seam-.5) + .23*(crest-.5) + .95*slope + .16*Math.sin(a+.7)
        const value = distant ? .9 + .27*contrast : Math.max(.34,.81 + contrast)
        tint.copy(rock).multiplyScalar(value).lerp(foot,(1-h)**1.6)
        drifts.push(h-line,value,Number(distant))
        positions.push(r*Math.sin(a),y,r*Math.cos(a))
        colors.push(tint.r,tint.g,tint.b)
      }
    }
    // A buried outer skirt avoids gaps through the saddle of either ridge.
    for (let i=0; i<sides; i++) {
      const a = i/sides*Math.PI*2
      const r = distant ? 85 : 65
      positions.push(r*Math.sin(a),-2,r*Math.cos(a))
      drifts.push(-1,0,Number(distant))
      colors.push(foot.r,foot.g,foot.b)
    }
    for (let j=0; j<rows.length; j++) for (let i=0; i<sides; i++) {
      const a = start + j*sides + i, b = start + j*sides + (i+1)%sides
      indices.push(a,a+sides,b,b,a+sides,b+sides)
    }
  }
  return new BufferGeometry()
    .setAttribute('position',new Float32BufferAttribute(positions,3))
    .setAttribute('color',new Float32BufferAttribute(colors,3))
    .setAttribute('drift',new Float32BufferAttribute(drifts,3))
    .setIndex(indices)
}

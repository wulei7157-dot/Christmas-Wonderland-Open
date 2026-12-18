import type { WebGLProgramParametersWithUniforms } from 'three'

export const horizonHazeShader = /* glsl */ `
  vec3 horizonHaze(vec3 ray) {
    float altitude = (ray.y - 0.043) * 14.5;
    float horizon = exp(-altitude * altitude);
    float density = 0.58 + 0.42 * noise(ray.xz * 5.2 + vec2(0.8, 1.2));
    return vec3(0.012, 0.025, 0.045) * horizon * density;
  }
`

export function atmosphericFog(clock: { value: number }) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.mistSeconds = clock
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 winterWorld;')
      .replace('#include <worldpos_vertex>', /* glsl */ `
        #include <worldpos_vertex>
        vec4 winterPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          winterPosition = instanceMatrix * winterPosition;
        #endif
        winterWorld = (modelMatrix * winterPosition).xyz;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 winterWorld;\nuniform float mistSeconds;')
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        // Preserve the foreground pool of light. The cool tint pools low between the grove and the camera.
        float radius = length(winterWorld.xz);
        float outerSnow = smoothstep(10.0, 24.0, radius);
        float range = smoothstep(13.0, 48.0, distance(cameraPosition, winterWorld));
        float height = exp(-max(0.0, winterWorld.y) * 0.39);
        float stream = sin(winterWorld.x * 0.22 + winterWorld.z * 0.15 + mistSeconds * 0.14);
        float crosswind = cos(winterWorld.z * 0.31 - winterWorld.x * 0.14 - mistSeconds * 0.103);
        float wisps = 0.68 + 0.21 * stream + 0.11 * crosswind;
        vec3 icyAir = vec3(0.295, 0.394, 0.515);
        float veil = .19 + .46 * height * wisps;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, icyAir, outerSnow * range * veil);
      `)
  }
}

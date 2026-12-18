// Composited in the existing sky pass. Ray coordinates keep the curtains anchored during orbiting.
export const auroraShader = /* glsl */ `
  uniform float auroraSeconds;
  uniform float auroraDetail;

  vec3 auroraCurtain(vec3 ray, float longitude, float height, float offset, float drift, vec3 lower, vec3 upper) {
    float t = auroraSeconds;
    float moving = longitude - t * drift;
    float broad = sin(3.0 * moving + 0.64 + offset);
    float ripple = sin(11.0 * moving + 1.1 - offset * 1.65);
    vec2 horizontal = vec2(sin(moving), cos(moving));
    float rail = height + 0.033 * broad + 0.014 * ripple + 0.010 * sin(21.0 * moving + offset);
    float lift = ray.y - rail;
    float base = exp(-abs(lift) * 115.0);
    float folds = noise(horizontal * 132.0 + vec2(lift * 20.0, offset * 6.0));
    float tongues = noise(horizontal * 21.0 + vec2(offset, 2.6));
    float veil = smoothstep(-0.012, 0.012, lift) * exp(-max(lift, 0.0) * mix(42.0, 18.0, tongues));
    float gaps = smoothstep(0.22, 0.78, noise(horizontal * 5.8 + vec2(offset * 2.1, 0.4)));
    float foldsLight = 0.28 + 0.72 * pow(folds, 1.7);
    float light = (base * 0.30 + veil * (0.13 + 1.02 * foldsLight)) * (0.18 + gaps * 0.82);
    vec3 tint = mix(lower, upper, smoothstep(-0.004, 0.063, lift));
    return tint * light * (0.91 + 0.09 * sin(t * 0.51 + broad * 2.0));
  }

  vec3 auroraLight(vec3 ray) {
    if (ray.y < 0.014 || ray.y > 0.33) return vec3(0.0);
    float longitude = atan(ray.x, -ray.z);
    float horizon = smoothstep(0.015, 0.045, ray.y) * (1.0 - smoothstep(0.22, 0.33, ray.y));
    float height = mix(-0.014, 0.0, auroraDetail);
    vec3 color = auroraCurtain(ray, longitude, 0.058 + height, -0.85, 0.031,
      vec3(0.027, 0.39, 0.41), vec3(0.08, 0.22, 0.46));
    color += auroraCurtain(ray, longitude, 0.108 + height, 2.16, -0.023,
      vec3(0.083, 0.11, 0.37), vec3(0.29, 0.18, 0.43));
    if (auroraDetail > 0.5) color += auroraCurtain(ray, longitude, 0.173, 3.37, 0.016,
      vec3(0.12, 0.078, 0.25), vec3(0.23, 0.15, 0.31)) * 0.65;
    return color * horizon * mix(0.72, 1.0, auroraDetail);
  }
`

import * as THREE from "three";

/**
 * Останній прохід: усе, що намальовано світлом, стає гравюрою. Що темніше — то товщі штрихи,
 * у найглибшій тіні лягає другий шар навхрест. Поверх — зерно, віньєтка й відсвіт небезпеки.
 */
export const EngraveShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    res: { value: new THREE.Vector2(1280, 720) },
    time: { value: 0 },
    /** 0 — світло, 1 — зовсім темно */
    dark: { value: 0 },
    /** Червоний відсвіт по краях */
    dread: { value: 0 },
    tint: { value: new THREE.Color("#ffffff") },
    power: { value: 1 },
  },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, dark, dread, power; uniform vec3 tint;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float line(vec2 p, float a, float step, float tone, float bend) {
      float u = (p.x * sin(a) + p.y * cos(a) + bend) / step;
      float w = abs(fract(u) - 0.5) * 2.0;
      return smoothstep(-0.3, 0.3, w - tone);
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb * tint;
      c = 1.0 - exp(-c * 1.35);
      vec3 s = pow(max(c, 0.0), vec3(0.4545));
      float l = dot(s, vec3(0.32, 0.54, 0.14));
      vec2 p = vUv * vec2(res.x / res.y, 1.0) * 720.0;
      float bend = n(p * 0.017) * 9.0 + n(p * 0.09) * 1.4 + l * 7.0;
      float a = line(p, 0.62, 4.4, clamp(l * 1.62 - 0.02, 0.0, 1.35), bend);
      float b = line(p, -0.85, 4.8, clamp(l * 2.9 + 0.06, 0.0, 1.35), bend * 0.8 + 3.0);
      float ink = clamp(a * 0.86 + b * 0.5, 0.0, 1.0) * power;
      vec3 lit = s * 1.1 + 0.012;
      vec3 deep = vec3(0.026, 0.036, 0.05) + s * 0.4;
      vec3 o = mix(lit, deep, ink);
      vec2 q = vUv - 0.5;
      float v = dot(q, q);
      o *= 1.0 - smoothstep(0.1, 0.62, v) * 0.72;
      o += vec3(0.5, 0.03, 0.02) * dread * smoothstep(0.08, 0.5, v) * (0.75 + 0.25 * n(p * 0.012 + time * 0.6));
      o += (h(p + fract(time) * 91.0) - 0.5) * 0.045;
      o *= 1.0 - dark;
      gl_FragColor = vec4(o, 1.0);
    }`,
};

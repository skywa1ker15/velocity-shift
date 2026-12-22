/**
 * Patterns painted on the runner's sleeves, gloves and trims (the looks are in character/looks.ts).
 * They are drawn in the character's one material, so an outfit costs no draw call, and each is laid
 * out from the rest pose, so it stays put on the cloth however the arm bends. Nothing moves in them.
 */
import * as THREE from 'three';
import type { OutfitLook } from '../character/looks';

export interface OutfitUniforms {
  uPattern: { value: number };
  uPatB: { value: THREE.Color };
}
export const outfitUniforms = (): OutfitUniforms => ({
  uPattern: { value: 0 },
  uPatB: { value: new THREE.Color() },
});

interface Tones {
  sleeve: { value: THREE.Color };
  glove: { value: THREE.Color };
  trim: { value: THREE.Color };
  outfit: OutfitUniforms;
}
/** Dress a character material: the outfit's own colours, or the place's (`place`) without one. */
export function dress(
  u: Tones,
  look: OutfitLook | null,
  place: { sleeve: number; glove: number; trim: number },
) {
  const c = look ?? place;
  u.sleeve.value.set(c.sleeve);
  u.glove.value.set(c.glove);
  u.trim.value.set(c.trim);
  u.outfit.uPattern.value = look?.pattern ?? 0;
  if (look) u.outfit.uPatB.value.set(look.second);
}

/** `tone`: 2 glove, 3 sleeve, 4 trim. `patLit` comes out as how much of the paint glows. */
export const outfitGLSL = /* glsl */ `
uniform float uPattern;
uniform vec3 uPatB;
varying vec3 vRest;
float patLit = 0.0;
float opHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float opNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(
    mix(mix(opHash(i), opHash(i + o.yxx), f.x), mix(opHash(i + o.xyx), opHash(i + o.yyx), f.x), f.y),
    mix(mix(opHash(i + o.xxy), opHash(i + o.yxy), f.x), mix(opHash(i + o.xyy), opHash(i + o.yyy), f.x), f.y),
    f.z);
}
vec3 outfitPaint(vec3 base, float tone) {
  vec3 p = vRest;
  // round the limb (0..1) and along it (m)
  float a = atan(p.x, p.z + 1e-5) / 6.2831853;
  float px = max(length(fwidth(p)), 1e-5);
  if (uPattern < 1.5) {
    // CHECKER: squares round the sleeve, smaller and fainter on the glove
    float n = tone < 3.5 && tone > 2.5 ? 1.0 : 1.5;
    vec2 q = vec2(a * 14.0, p.y / 0.021) * n;
    vec2 s = clamp((abs(fract(q * 0.5) - 0.5) - 0.25) / max(px / 0.021 * n * 0.5, 0.02), -1.0, 1.0);
    return mix(base, uPatB, (0.5 - 0.5 * s.x * s.y) * (tone < 2.5 ? 0.6 : 1.0));
  }
  if (uPattern < 2.5) {
    // CARBON: a twill weave, each thread rounded; it settles to one tone where it is too fine to see
    vec2 q = vec2(a * 48.0, p.y / 0.0075);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float over = step(1.5, mod(id.x + id.y, 4.0));
    float thread = 1.0 - 1.6 * pow(abs(mix(f.x, f.y, over)), 1.6);
    float seen = 1.0 - smoothstep(0.15, 0.6, px / 0.0075);
    float t = mix(0.22, over * 0.42 + thread * 0.3 - 0.12, seen);
    return mix(base, uPatB, clamp(t, 0.0, 1.0) * (tone < 2.5 ? 0.6 : 1.0));
  }
  if (uPattern < 3.5) {
    // RELAY: lit traces that turn at right angles and never break, and pads where they cross
    vec2 q = vec2(a * 12.0, p.y / 0.026);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = opHash(vec3(mod(id.x, 12.0), id.y, 5.0));
    float d;
    if (h < 0.36) d = min(abs(f.x + f.y - 0.5), abs(f.x + f.y + 0.5)) * 0.707;
    else if (h < 0.72) d = min(abs(f.x - f.y - 0.5), abs(f.x - f.y + 0.5)) * 0.707;
    else d = min(abs(f.x), abs(f.y));
    float w = px / 0.026;
    float line = 1.0 - smoothstep(0.045, 0.045 + max(w, 0.02), d);
    if (h > 0.86) line = max(line, 1.0 - smoothstep(0.17, 0.17 + max(w, 0.02), length(f)));
    line *= tone > 3.5 ? 0.0 : tone < 2.5 ? 0.45 : 1.0;
    patLit = line * 0.55;
    return mix(base, uPatB, line);
  }
  if (uPattern < 4.5) {
    // KINTSUGI: a broken glaze mended with gold (the seams of a cell pattern)
    vec3 q = (p + (opNoise(p * 60.0) - 0.5) * 0.012) / (tone < 2.5 ? 0.03 : 0.052);
    vec3 id = floor(q);
    float f1 = 9.0, f2 = 9.0;
    for (int x = -1; x <= 1; x++)
      for (int y = -1; y <= 1; y++)
        for (int z = -1; z <= 1; z++) {
          vec3 c = id + vec3(float(x), float(y), float(z));
          vec3 o = vec3(opHash(c), opHash(c + 17.0), opHash(c + 41.0));
          float d = distance(q, c + o);
          if (d < f1) { f2 = f1; f1 = d; } else f2 = min(f2, d);
        }
    float seam = 1.0 - smoothstep(0.035, 0.035 + max(px / 0.04, 0.02), f2 - f1);
    patLit = seam * 0.12;
    return mix(base, uPatB, seam);
  }
  // NEBULA: slow clouds of colour and small still stars
  float cloud = opNoise(p * 26.0) * 0.65 + opNoise(p * 61.0 + 7.0) * 0.35;
  vec3 c = mix(base, uPatB, smoothstep(0.42, 0.78, cloud));
  vec3 q = p / 0.0125;
  vec3 id = floor(q);
  float h = opHash(id + 3.0);
  vec3 at = 0.3 + 0.4 * vec3(opHash(id + 9.0), opHash(id + 21.0), opHash(id + 33.0));
  float r = 0.1 + 0.2 * fract(h * 57.0);
  float star = step(0.62, h) * (1.0 - smoothstep(r * 0.6, r + px / 0.0125, distance(fract(q), at)));
  patLit = star * 0.7;
  return mix(c, vec3(1.0, 0.95, 1.0), star);
}
`;

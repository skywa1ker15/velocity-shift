/**
 * Night (endless twist): one grade applied at the end of every world shader, so it holds in every
 * universe look and on every graphics tier (no lights, shadows or bloom needed).
 *
 * The world falls to a dim moonlit blue. What the runner needs stays bright: the edges of the floor,
 * everything that glows or warns, wall-run paint, and a soft pool of light round the runner. It is a
 * fixed grade: nothing in it moves with the clock.
 */
export const nightWorldGLSL = /* glsl */ `
uniform float uNight;
vec3 nightWorld(vec3 c) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 moon = mix(vec3(lum), c, 0.5) * vec3(0.085, 0.12, 0.215) / (1.0 + lum * 0.5);
  // the runner's own light
  float d = distance(vWPos, uPlayer);
  float pool = 1.0 - smoothstep(1.0, 24.0, d);
  vec3 n = moon + c * vec3(1.0, 0.92, 0.8) * pool * pool * 0.4 / (1.0 + lum * 0.7);
  // lines are drawn in the look's accent; a look whose accent is dark (ink) gets moonlight instead
  vec3 ac = mix(uPalA[3], uPalB[3], mvM);
  float al = dot(ac, vec3(0.299, 0.587, 0.114));
  ac = mix(vec3(0.62, 0.78, 1.0), ac, smoothstep(0.1, 0.25, al));
  // lit edges: the floor's clearly and far off, everything else faintly and only near
  float w = max(0.055, mvPx * 1.5);
  float edge = (1.0 - smoothstep(w, w + mvPx, mvEdge)) * mvTiny * mvBox;
  float near = 1.0 - smoothstep(25.0, 70.0, d);
  float far = exp(-d * 0.009);
  n = mix(n, ac * (0.85 * mvWalk + 0.28 * (1.0 - mvWalk) * near) * far + n, edge);
  n += ac * mvWalk * mvBox * exp(-mvEdge * 1.8) * 0.13 * far;
  // what shines or warns keeps its daylight strength
  n = mix(n, max(c, ac * 0.8), max(clamp(mvGlow, 0.0, 1.0), mvPaint) * mix(0.55, 1.0, far));
  n = mix(n, c, max(mvHaz, clamp(mvWarn, 0.0, 1.0)));
  return mix(c, n, uNight);
}
`;

/** Props and the background architecture: the same moonlight; their own lights stay on. */
export const nightPropGLSL = /* glsl */ `
uniform float uNight;
vec3 nightProp(vec3 c, float glow, float near) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 n = mix(vec3(lum), c, 0.5) * vec3(0.085, 0.12, 0.215) / (1.0 + lum * 0.5);
  n += c * vec3(1.0, 0.92, 0.8) * near;
  return mix(c, mix(n, c * 0.8, clamp(glow, 0.0, 1.0)), uNight);
}
`;

/** The sky (expects hash() in scope): the look's own sky, dark, under still stars. */
export const nightSkyGLSL = /* glsl */ `
uniform float uNight;
vec3 nightSky(vec3 c, vec3 d) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 n = mix(vec3(lum), c, 0.55) * vec3(0.05, 0.07, 0.15) / (1.0 + lum * 0.6);
  n += vec3(0.012, 0.022, 0.05) * exp(-abs(d.y) * 5.0);
  vec2 sp = d.xz / (abs(d.y) + 0.35) * 46.0;
  vec2 cell = floor(sp);
  float r = hash(cell);
  vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float star = step(0.88, r) * smoothstep(0.1, 0.0, length(fract(sp) - 0.5 - off * 0.6));
  n += vec3(0.8, 0.9, 1.0) * star * (0.35 + 0.65 * fract(r * 53.0)) * smoothstep(0.1, 0.35, d.y);
  return mix(c, n, uNight);
}
`;

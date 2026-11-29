/**
 * The blade's aura: what a sword form does to the air round the blade, drawn as one camera-facing
 * strip along the blade line and shaded per form.
 *
 *   inferno    tongues of flame standing off both edges, drifting toward the point
 *   void       a black sheath with a violet rim, threads of light drawn in toward the steel
 *   lightning  two fine wires crawling along the blade, one of them breaking and reforming
 *   frost      a rime of crystals grown along both edges, a glint travelling up it
 *   celestial  a band of gold light with fine rays standing off it
 *
 * It lives in the view scene with the sword, in the hands camera's own space, on the plane through
 * the blade's axis that faces the eye: the blade itself hides the middle of the strip, so the aura
 * stands off its edges. Everything moves continuously on the clock: nothing is stepped or
 * re-rolled, so nothing flickers. One mesh, four vertices, no allocation per frame.
 */
import * as THREE from 'three';
import type { FormPalette } from './forms';

const vert = /* glsl */ `
attribute vec2 aUV;
varying vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
varying vec2 vUV;
uniform float uForm, uT, uK, uSwing;
uniform vec3 uCore, uBody, uDeep, uInk;
float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float x = vUV.x, y = vUV.y, d = abs(y);
  float side = y > 0.0 ? 1.0 : -1.0;
  // the aura dies away past the guard and the point
  float ends = smoothstep(-0.1, 0.05, x) * (1.0 - smoothstep(0.98, 1.12, x));
  float belly = 0.6 + 0.4 * sin(3.14159 * clamp(x, 0.0, 1.0));
  vec3 col = uBody;
  float a = 0.0;
  if (uForm < 1.5) {
    // inferno
    float h = 0.2 + 0.78 * n2(vec2(x * 5.5 - uT * 1.7, side * 3.0 + uT * 0.8));
    h *= belly * ends * (0.8 + 0.5 * uSwing);
    float k = d / max(h, 1e-3);
    float aa = fwidth(k) * 1.5;
    a = 1.0 - smoothstep(1.0 - aa, 1.0, k);
    col = k < 0.36 ? uCore : (k < 0.7 ? uBody : uDeep);
  } else if (uForm < 2.5) {
    // void
    float h = 0.3 + 0.6 * n2(vec2(x * 4.0 + uT * 0.45, y * 1.4 - side * uT * 0.6));
    h *= ends * (0.85 + 0.4 * uSwing);
    float k = d / max(h, 1e-3);
    float aa = fwidth(k) * 1.5;
    a = (1.0 - smoothstep(1.0 - aa, 1.0, k)) * 0.94;
    col = mix(uInk, uBody, step(0.76, k));
    // threads of light drawn in toward the steel
    float th = fract(x * 5.0 + d * 0.9 + uT * 0.7 + side * 0.25);
    col = mix(col, uCore, (1.0 - smoothstep(0.0, 0.05, abs(th - 0.5))) * step(k, 0.7) * 0.85);
  } else if (uForm < 3.5) {
    // lightning
    float y1 = (n1(x * 7.0 + uT * 5.0) - 0.5) * 1.25;
    float y2 = (n1(x * 11.0 - uT * 6.5 + 17.0) - 0.5) * 1.55;
    float w1 = 1.0 - smoothstep(0.045, 0.12, abs(y - y1));
    float w2 = (1.0 - smoothstep(0.03, 0.09, abs(y - y2))) * smoothstep(0.42, 0.5, n1(x * 3.0 + uT * 1.3));
    float halo = (1.0 - smoothstep(0.0, 0.5, abs(y - y1))) * 0.22;
    float wire = max(w1, w2) * ends;
    a = clamp(wire + halo * ends, 0.0, 1.0);
    col = mix(uBody, uCore, smoothstep(0.45, 0.9, wire));
  } else if (uForm < 4.5) {
    // frost
    float c = x * 9.0 + side * 0.37;
    float f = fract(c), id = floor(c);
    float h = (0.24 + 0.62 * h1(id + side * 7.0)) * (1.0 - abs(f - 0.42) * 1.9);
    h = max(h, 0.1) * ends;
    float k = d / max(h, 1e-3);
    float aa = fwidth(k) * 1.5;
    a = (1.0 - smoothstep(1.0 - aa, 1.0, k)) * 0.94;
    float tone = h1(id * 3.1 + side);
    col = tone > 0.6 ? uCore : (tone > 0.25 ? uBody : uDeep);
    // a glint runs up the rime, slowly
    float gl = 1.0 - smoothstep(0.0, 0.1, abs(x - (fract(uT * 0.3) * 1.5 - 0.25)));
    col = mix(col, uCore, gl * 0.9);
  } else {
    // celestial
    float band = 1.0 - smoothstep(0.2, 0.26, d);
    float halo = (1.0 - smoothstep(0.26, 0.62, d)) * 0.5;
    float rc = x * 8.0 - uT * 0.5;
    float len = 0.45 + 0.5 * h1(floor(rc));
    float ray = (1.0 - smoothstep(0.03, 0.08, abs(fract(rc) - 0.5))) * (1.0 - smoothstep(len * 0.7, len, d));
    a = clamp(band + halo + ray, 0.0, 1.0) * ends;
    col = mix(uDeep, uBody, clamp(halo * 2.0 + ray, 0.0, 1.0));
    col = mix(col, uCore, max(band, ray * 0.8));
  }
  // the steel itself stays in view: the aura opens along the blade's axis and stands off its edges
  if (uForm < 2.5 || uForm > 3.5) a *= smoothstep(0.1, 0.34, d);
  a *= uK;
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, a);
}`;

const FORM_ID: Record<string, number> = { inferno: 1, void: 2, lightning: 3, frost: 4, celestial: 5 };
/** Half-width of the strip (metres) per form: flames and rime stand further off than a wire. */
const HALF: Record<string, number> = {
  inferno: 0.13,
  void: 0.12,
  lightning: 0.1,
  frost: 0.1,
  celestial: 0.11,
};

const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export class BladeAura {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private pos: Float32Array;
  private k = 0;
  private swing = 0;
  private form = '';
  /** 0..1: how strongly the aura shows right now (tests). */
  get strength() {
    return this.mesh.visible ? this.k : 0;
  }
  /** The form being drawn ('' when none) (tests). */
  get shown() {
    return this.mesh.visible ? this.form : '';
  }

  constructor() {
    this.pos = new Float32Array(12);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    // along the blade from just below the guard to just past the point; -1..1 across it
    g.setAttribute('aUV', new THREE.Float32BufferAttribute([-0.12, -1, -0.12, 1, 1.14, -1, 1.14, 1], 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uForm: { value: 1 },
        uT: { value: 0 },
        uK: { value: 0 },
        uSwing: { value: 0 },
        uCore: { value: new THREE.Color() },
        uBody: { value: new THREE.Color() },
        uDeep: { value: new THREE.Color() },
        uInk: { value: new THREE.Color() },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /**
   * Per frame. `form` is the form worn ('' or 'base' for none), `has` whether there is a blade
   * line this frame (`base`, `tip`: in the hands camera's space), `amount` the comfort-scaled
   * target strength (0..1) and `swinging` whether the blade is cutting (the aura flares).
   */
  update(
    dt: number,
    time: number,
    form: string,
    palette: FormPalette | null,
    has: boolean,
    base: THREE.Vector3,
    tip: THREE.Vector3,
    amount: number,
    swinging: boolean,
    // progression: a shop effect draws in one of the forms' styles under its own name and colours
    style: string = form,
  ) {
    const id = FORM_ID[style] ?? 0;
    const want = id && has && palette ? amount : 0;
    const other = !!id && !!palette && form !== this.form;
    if (other && this.k < 0.05) this.adopt(form, id, palette!, style);
    const target = form === this.form ? want : 0;
    this.k += (target - this.k) * (1 - Math.exp(-dt * (target > this.k ? 7 : 12)));
    // (a long frame can carry the old aura all the way out: the new one starts from there)
    if (other && form !== this.form && this.k < 0.05) this.adopt(form, id, palette!, style);
    this.swing += ((swinging ? 1 : 0) - this.swing) * (1 - Math.exp(-dt * 14));
    if (this.k < 0.02 || !has) {
      this.mesh.visible = false;
      if (!has) this.k = Math.min(this.k, 0.3);
      return;
    }
    this.mesh.visible = true;
    const u = this.mat.uniforms;
    u.uT.value = time;
    u.uK.value = this.k;
    u.uSwing.value = this.swing;
    // the strip faces the camera: its width runs across the blade as seen from the eye
    _d.subVectors(tip, base);
    const len = _d.length();
    if (len < 1e-4) {
      this.mesh.visible = false;
      return;
    }
    // (the eye is the origin of this space)
    _v.copy(base).negate();
    _s.crossVectors(_d, _v);
    if (_s.lengthSq() < 1e-10) _s.set(0, 1, 0);
    _s.normalize().multiplyScalar(HALF[this.style] ?? 0.11);
    const P = this.pos;
    for (let c = 0; c < 4; c++) {
      const along = c < 2 ? -0.12 : 1.14,
        sgn = c % 2 ? 1 : -1;
      P[c * 3] = base.x + _d.x * along + _s.x * sgn;
      P[c * 3 + 1] = base.y + _d.y * along + _s.y * sgn;
      P[c * 3 + 2] = base.z + _d.z * along + _s.z * sgn;
    }
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  /** A new form takes the aura over (once the old one has gone). */
  private style = '';
  private adopt(form: string, id: number, palette: FormPalette, style: string) {
    this.form = form;
    this.style = style;
    const u = this.mat.uniforms;
    u.uForm.value = id;
    (u.uCore.value as THREE.Color).copy(palette.core);
    (u.uBody.value as THREE.Color).copy(palette.body);
    (u.uDeep.value as THREE.Color).copy(palette.deep);
    (u.uInk.value as THREE.Color).copy(palette.ink);
  }

  clear() {
    this.k = 0;
    this.swing = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}

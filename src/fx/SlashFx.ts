/**
 * Illustrated sword arcs, drawn in camera space beside the first-person sword.
 *
 * Each arc is built at the start of a swing from the very blade path the simulation cuts with
 * (`bladeDir`) and revealed in step with the swing: a brush stroke with a white-hot leading edge,
 * an accent-coloured body broken into dry-brush streaks, and an ink border, which then fades out
 * from the tail.
 *
 * The stroke's shape comes from the attack (`slashProfiles.ts`: a wide sweep, a narrow descending
 * cut, a wedge, a long draw-cut, a ring round the view) and grows with its strength: heavy and
 * special swings add echo strokes behind the first and burn hotter along the edge. A sword form
 * redraws the stroke in its own material: tongues of flame, a torn dark ribbon, a forked wire of
 * lightning, shards of ice, streaks of gold. Six pooled meshes; no allocation after construction.
 */
import * as THREE from 'three';
import type { TrailLook as CosmeticTrail } from './cosmetics';
import { bladeDir, SLASHES, windupOf, type AttackPose } from '../gameplay/Sword';
import type { Strength, SwordForm } from '../core/presentation';
import { bellyExponent, envelope, slashShape, type SlashShape } from './slashProfiles';

const N = 40;

const vert = /* glsl */ `
attribute vec2 aUV;
varying vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const frag = /* glsl */ `
varying vec2 vUV;
uniform float uHead;
uniform float uFade;
uniform float uWidth;
uniform float uHot;
uniform float uStreak;
uniform float uStyle;
uniform float uSeed;
uniform float uForm;
uniform float uBelly;
uniform float uTaper;
uniform float uAlpha;
uniform float uEcho;
uniform float uTail;
uniform vec3 uAccent;
uniform vec3 uCore;
uniform vec3 uDeep;
uniform vec3 uInk;
float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
vec3 hue(float t) { return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }
void main() {
  float u = vUV.x, v = vUV.y;
  float fm = uEcho > 0.5 ? 0.0 : uForm;
  // a sword form draws the stroke in its own material, whatever the universe's house style
  float st = uForm > 0.5 ? 0.0 : uStyle;
  // faceted universes: the stroke is built from flat steps
  if (st > 3.5 && st < 4.5) { u = floor(u * 14.0) / 14.0; v = floor(v * 5.0) / 5.0 + 0.1; }
  // corrupt: slices of the stroke jump sideways and drop out
  if (st > 4.5 && st < 5.5) {
    float sl = floor(u * 18.0);
    if (h1(sl + uSeed + floor(uHead * 12.0)) < 0.18) discard;
    v = clamp(v + (h1(sl * 3.1 + uSeed) - 0.5) * 0.35, 0.0, 1.0);
  }
  if (u > uHead) discard;
  float age = uHead - u;
  // the attack's silhouette: where the belly sits and how sharply it tapers to its two points
  float env = pow(sin(3.14159 * pow(clamp(u, 0.0, 1.0), uBelly)), uTaper);
  float th = uWidth * (0.3 + 0.7 * env) * (0.6 + 0.4 * exp(-age * 5.0));
  // ink: a rough, bristly inner edge
  if (st > 2.5 && st < 3.5) th *= 0.7 + 0.6 * n1(u * 22.0 + uSeed);
  // the form's inner edge
  float cellF = u * 13.0 + uSeed;
  if (fm > 0.5 && fm < 1.5) {
    // inferno: tongues of flame lick back off the stroke: each rises sharply and trails away
    float tc = u * 10.0 + uSeed * 1.3;
    float tooth = pow(1.0 - fract(tc), 1.6) * (0.55 + 0.45 * h1(floor(tc)));
    th *= 0.42 + 0.62 * tooth + 0.3 * n1(u * 27.0 - age * 3.0 + uSeed * 1.7);
  } else if (fm > 1.5 && fm < 2.5) {
    // void: torn, in ragged steps
    th *= 0.45 + 1.1 * abs(n1(u * 21.0 + uSeed) - 0.5);
  } else if (fm > 3.5 && fm < 4.5) {
    // frost: a row of shards, each one long at its leading side
    th *= 0.42 + 0.72 * fract(cellF) * (0.6 + 0.4 * h1(floor(cellF)));
  } else if (fm > 2.5 && fm < 3.5) {
    // lightning is a wire, not a ribbon
    th *= 0.72;
  } else if (fm > 4.5) {
    th *= 0.9;
  }
  th = min(th, 1.0);
  float inner = 1.0 - th;
  // ink splatter flicks off the inner side of the stroke
  if (v < inner) {
    if (st > 2.5 && st < 3.5) {
      float c = floor(u * 26.0);
      vec2 d = vec2(fract(u * 26.0) - 0.5, (v - (inner - 0.08 - h1(c) * 0.15)) * 9.0);
      if (h1(c + 5.0) > 0.55 && length(d) < 0.22 && age < 0.8) { gl_FragColor = vec4(uInk, exp(-age * 2.0) * uFade); return; }
    }
    discard;
  }
  float k = (v - inner) / max(th, 1e-3);   // 0 inner edge .. 1 outer (cutting) edge
  float aa = fwidth(k) * 1.5 + 0.02;
  float lane = floor(k * 9.0);
  float streak = step(0.35 + 0.4 * h1(lane + 3.1), fract(u * (6.0 + h1(lane) * 10.0) + h1(lane + 7.0)));
  float body = mix(1.0, streak, uStreak * (1.0 - smoothstep(0.45, 0.7, k)));
  vec3 acc = st > 5.5 && st < 6.5 ? hue(u * 1.6 - uHead * 0.8) : uAccent;
  // the hot edge widens with the attack's strength
  float hotFrom = 0.62 - 0.14 * clamp(uHot - 1.0, 0.0, 1.0);
  vec3 col = mix(acc, uCore, smoothstep(hotFrom, hotFrom + 0.2, k) * clamp(0.6 + 0.4 * uHot, 0.0, 1.0));
  float inkW = 2.0;
  if (uEcho > 0.5) {
    // an echo: the stroke's after-image, flat and thin
    col = mix(uDeep, acc, smoothstep(0.2, 0.8, k));
    body = 1.0;
    inkW = 0.0;
  } else if (fm > 0.5 && fm < 1.5) {
    // inferno: three hard tones, white-hot at the cutting edge, deep red at the tips
    float t3 = k + (n1(u * 19.0 + uSeed) - 0.5) * 0.16;
    col = t3 > 0.68 ? uCore : (t3 > 0.3 ? uAccent : uDeep);
    body = 1.0;
    inkW = 1.6;
  } else if (fm > 1.5 && fm < 2.5) {
    // void: a black ribbon rimmed in violet, a hairline of light on the cut, holes torn through it
    float rim = step(0.84, k) + 1.0 - step(0.12, k);
    col = mix(uInk, uAccent, clamp(rim, 0.0, 1.0));
    col = mix(col, uCore, step(0.93, k));
    float gap = step(0.72, n1(u * 10.0 + k * 3.0 + uSeed * 0.7));
    body = 1.0 - gap * (1.0 - step(0.84, k)) * step(0.12, age);
    inkW = 0.0;
  } else if (fm > 2.5 && fm < 3.5) {
    // lightning: a white wire that jags along the cutting edge, forks jumping off it, a thin glow
    float cu = u * 22.0;
    float zig = mix(h1(floor(cu) + uSeed), h1(floor(cu) + 1.0 + uSeed), fract(cu)) - 0.5;
    float wire = 1.0 - smoothstep(0.035, 0.1, abs(k - 0.8 - zig * 0.24));
    float fu = u * 5.0 + uSeed;
    float fork = (1.0 - smoothstep(0.03, 0.085, abs(k - 0.74 + fract(fu) * 0.62 - zig * 0.3)))
      * step(0.4, h1(floor(fu)));
    float glow = smoothstep(0.35, 0.95, k) * 0.1;
    col = mix(uAccent, uCore, clamp(wire + fork * 0.6, 0.0, 1.0));
    col = mix(uDeep, col, clamp(wire + fork + glow * 2.0, 0.0, 1.0));
    body = clamp(max(wire, fork) + glow, 0.0, 1.0);
    inkW = 0.0;
  } else if (fm > 3.5 && fm < 4.5) {
    // frost: flat facets, one tone to a shard, a white cutting edge and a scored line in each
    float tone = h1(floor(cellF) + 0.37);
    col = tone > 0.62 ? uCore : (tone > 0.28 ? uAccent : uDeep);
    col = mix(col, uDeep, (1.0 - step(0.035, abs(k - 0.25 - fract(cellF) * 0.5))) * 0.85);
    col = mix(col, uCore, step(0.9, k));
    body = 1.0;
    inkW = 1.8;
  } else if (fm > 4.5) {
    // celestial: long streaks of gold under a solid radiant edge, with beads of light along it
    float ln = floor(k * 7.0);
    float dash = step(0.34, fract(u * (2.5 + h1(ln) * 3.5) + h1(ln + 7.0) + uSeed));
    col = mix(uDeep, uAccent, step(0.3, k));
    col = mix(col, uCore, step(0.7, k));
    float bead = 1.0 - step(0.16, length(vec2(fract(u * 9.0 + uSeed) - 0.5, (k - 0.52) * 2.4)));
    col = mix(col, uCore, bead);
    body = max(mix(dash, 1.0, step(0.58, k)), bead);
    inkW = 0.0;
  } else if (st > 0.5 && st < 1.5) {
    // neon: hollow tube: a white-hot rim on the cutting edge, a second rim in the ink colour inside
    float rim = exp(-pow((1.0 - k) * 7.0, 2.0)) + 0.6 * exp(-pow((k - 0.35) * 9.0, 2.0));
    col = mix(uInk, mix(acc, vec3(1.0), exp(-pow((1.0 - k) * 14.0, 2.0))), smoothstep(0.2, 0.75, k));
    body = clamp(rim + 0.18, 0.0, 1.0);
    inkW = 0.0;
  } else if (st > 1.5 && st < 2.5) {
    // comic: a flat solid ribbon, a heavy black border, and speed-cut gaps toward the tail
    col = mix(acc, vec3(1.0), step(0.78, k) * 0.9);
    body = 1.0 - step(0.5, fract(u * 9.0)) * step(0.25, age) * step(k, 0.7);
    inkW = 4.0;
  } else if (st > 2.5 && st < 3.5) {
    // ink: a dark wet stroke; only the cutting edge catches a little paper-white
    col = mix(uAccent, vec3(0.92), smoothstep(0.88, 1.0, k) * 0.5);
    body = mix(1.0, streak, 0.35 * (1.0 - k));
    inkW = 0.0;
  } else if (st > 6.5) {
    // painted: bristle lanes in two warm tones along the stroke, soft edges, no hard border
    float br = n1(k * 11.0 + uSeed);
    col = mix(uAccent * 0.8, mix(uAccent, vec3(1.0, 0.96, 0.85), 0.55), br);
    col = mix(col, vec3(1.0), smoothstep(0.85, 1.0, k) * 0.5);
    body *= 0.85 + 0.15 * n1(u * 30.0 + k * 7.0);
    inkW = 0.0;
  }
  float ink = 1.0 - smoothstep(0.0, aa * inkW, k) + smoothstep(1.0 - aa * inkW * 0.7, 1.0, k);
  if (inkW > 0.0) col = mix(col, uInk, clamp(ink, 0.0, 1.0) * 0.9);
  // (a heavier stroke holds its body longer behind the blade)
  float fade = exp(-age * uTail) * uFade;
  float a = body * fade * smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.96, 1.0, u)) * uAlpha;
  if (st > 6.5) a *= smoothstep(0.0, 0.2, k);
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, min(a, 0.92));
}`;

interface Arc {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  pos: Float32Array;
  accent: THREE.Color;
  core: THREE.Color;
  deep: THREE.Color;
  ink: THREE.Color;
  t0: number; // attack clock at which the stroke starts
  dur: number;
  /** Seconds the stroke runs behind the swing (echoes). */
  delay: number;
  linger: number;
  life: number;
  live: boolean;
  serial: number;
}

const _b: [number, number, number] = [0, 0, 0];
const _h = new THREE.Vector3();
const _sx = new Float32Array(N),
  _sy = new Float32Array(N),
  _hx = new Float32Array(N),
  _hy = new Float32Array(N);

/** Hilt position (camera space) for a blade direction while swinging — same arc as Body. */
export function swingHilt(b: [number, number, number], out: THREE.Vector3) {
  // raised blades are carried further forward so an overhead swing stays out of the eye
  return out.set(0.06 + b[0] * 0.3, -0.2 + b[1] * 0.16, -0.3 + b[2] * 0.28 - Math.max(0, b[1]) * 0.12);
}

/** How a universe draws its sword stroke (see `FxLook.trail`). */
export interface TrailLook {
  tint: number | null;
  ink: number;
  streak: number;
  hot: number;
  /** 0 brush, 1 neon tube, 2 comic ribbon, 3 ink splash, 4 faceted, 5 glitch, 6 rainbow, 7 paint. */
  style: number;
}

/** One swing, as the trail needs it. */
export interface SlashSpawn {
  pose: AttackPose;
  serial: number;
  strength: Strength;
  form: SwordForm;
  /** Extra reach in metres beyond the bare blade. */
  reach: number;
  /** The form's colours (core, body, deep, ink); omitted for the plain blade. */
  colors?: { core: number; body: number; deep: number; ink: number } | null;
}

/** Keep a projected point inside the visible frame: values near the edge ease toward it. */
const soft = (x: number, lim: number) => lim * Math.tanh(x / lim);

const ARCS = 6;

export class SlashFx {
  readonly group = new THREE.Group();
  private arcs: Arc[] = [];
  private next = 0;
  private accent = new THREE.Color(0xff9a3c);
  private suit = new THREE.Color(0xff9a3c);
  private ink = new THREE.Color(0x0b0d14);
  private look: TrailLook = {
    tint: null,
    ink: 0x0b0d14,
    streak: 1,
    hot: 1,
    style: 0,
  };

  constructor() {
    for (let i = 0; i < ARCS; i++) {
      const pos = new Float32Array(N * 2 * 3);
      const uv = new Float32Array(N * 2 * 2);
      const idx: number[] = [];
      for (let j = 0; j < N; j++) {
        uv[j * 4] = j / (N - 1);
        uv[j * 4 + 1] = 0;
        uv[j * 4 + 2] = j / (N - 1);
        uv[j * 4 + 3] = 1;
        if (j < N - 1) {
          const a = j * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      const accent = new THREE.Color(),
        core = new THREE.Color(1, 1, 1),
        deep = new THREE.Color(),
        ink = new THREE.Color();
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: {
          uHead: { value: 0 },
          uFade: { value: 1 },
          uWidth: { value: 1 },
          uHot: { value: 0 },
          uStreak: { value: 1 },
          uStyle: { value: 0 },
          uSeed: { value: 0 },
          uForm: { value: 0 },
          uBelly: { value: 1 },
          uTaper: { value: 0.6 },
          uAlpha: { value: 1 },
          uEcho: { value: 0 },
          uTail: { value: 1.9 },
          uAccent: { value: accent },
          uCore: { value: core },
          uDeep: { value: deep },
          uInk: { value: ink },
        },
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.visible = false;
      this.group.add(mesh);
      this.arcs.push({
        mesh,
        mat,
        pos,
        accent,
        core,
        deep,
        ink,
        t0: 0,
        dur: 0.1,
        delay: 0,
        linger: 0.24,
        life: 0,
        live: false,
        serial: -1,
      });
    }
  }

  /** progression: a shop trail worn on the plain blade (null: the run's own colours). */
  private cosmetic: CosmeticTrail | null = null;
  setCosmetic(t: CosmeticTrail | null) {
    this.cosmetic = t;
  }

  /** The suit's accent; the universe's trail tint (if any) wins over it. */
  setAccent(c: THREE.Color) {
    this.suit.copy(c);
    this.applyLook();
  }

  /**
   * How this universe draws a sword stroke: an optional body tint, the border (ink) colour, how
   * broken the dry-brush streaks are (0 = a solid ribbon) and how hot the leading edge burns.
   */
  setLook(l: TrailLook) {
    this.look = l;
    this.ink.set(l.ink);
    this.applyLook();
  }
  private applyLook() {
    if (this.look.tint !== null) this.accent.set(this.look.tint);
    else this.accent.copy(this.suit);
    // strokes in the run's own colour follow it at once (a universe shift recolours them mid-swing)
    for (const a of this.arcs) {
      if ((a.mat.uniforms.uForm.value as number) > 0.5) continue;
      a.accent.copy(this.accent);
      a.core.setRGB(1, 1, 1);
      a.deep.copy(this.accent).multiplyScalar(0.45);
      a.ink.copy(this.ink);
    }
  }

  /** How many strokes are on screen (tests). */
  get liveCount() {
    let n = 0;
    for (const a of this.arcs) if (a.live) n++;
    return n;
  }
  /** The strokes on screen: which swing, whether an echo, and the form drawn (tests). */
  debugLive() {
    return this.arcs
      .filter((a) => a.live)
      .map((a) => ({
        serial: a.serial,
        echo: a.mat.uniforms.uEcho.value > 0.5,
        form: a.mat.uniforms.uForm.value as number,
        width: a.mat.uniforms.uWidth.value as number,
        delay: a.delay,
      }));
  }

  /**
   * Start the strokes for a swing (called when it begins): the main stroke, and one or two echoes
   * behind it on heavy and special swings. Returns the shape that was drawn.
   */
  spawn(o: SlashSpawn): SlashShape | null {
    if (this.arcs.some((a) => a.live && a.serial === o.serial)) return null;
    const shape = slashShape(o.pose.kind, o.strength, o.form, o.reach);
    this.build(o, shape, 0);
    for (let e = 1; e <= shape.echoes; e++) this.build(o, shape, e);
    return shape;
  }

  /** Lay out one stroke: `echo` 0 is the stroke itself, 1 and 2 are its after-images. */
  private build(o: SlashSpawn, shape: SlashShape, echo: number) {
    const pose = o.pose;
    const arc = this.arcs[this.next];
    this.next = (this.next + 1) % this.arcs.length;
    const s = SLASHES[pose.kind];
    const P = shape.profile;
    const w = windupOf(pose);
    // the stroke covers the cutting window plus the attack's lead-in and follow-through
    const t0 = w - s.active * P.lead,
      t1 = w + s.active * (1 + P.follow);
    // A first-person swing sweeps a plane that passes close to the eye, so the true swept
    // surface is seen almost edge-on. The arc is drawn the way an illustrator would instead: a
    // stroke laid face-on to the camera whose spine is the blade tip's real path on screen,
    // swelling toward the hilt side.
    const scale = shape.scale;
    const reach = P.reach * scale;
    // echoes ride outside the stroke, thinner each time
    const W = (0.25 + s.power * 0.14) * scale * shape.width * P.width * (echo ? 0.3 / echo : 1);
    const push = echo ? 0.05 * scale * echo : 0;
    const sx = _sx,
      sy = _sy,
      hx = _hx,
      hy = _hy;
    for (let j = 0; j < N; j++) {
      const t = t0 + ((t1 - t0) * j) / (N - 1);
      bladeDir(pose, t, _b);
      swingHilt(_b, _h);
      // the tip passes beside the eye, so its true projection runs far off-screen; the stroke is
      // laid out by the tip's *direction* from the eye instead (angles stay smooth where the
      // projection blows up), mapped into the frame and lifted a little above the hands
      const tx = _h.x + _b[0] * reach,
        ty = _h.y + _b[1] * reach,
        tzz = _h.z + _b[2] * reach;
      sx[j] = soft((Math.atan2(tx, -tzz) / (Math.PI / 2)) * 1.15, 0.95);
      sy[j] = soft((Math.atan2(ty, Math.hypot(tx, tzz)) / (Math.PI / 2)) * 1.3 + 0.12, 0.5);
      const hz = Math.min(-0.2, _h.z);
      hx[j] = soft((Math.atan2(_h.x, -hz) / (Math.PI / 2)) * 1.15, 0.95);
      hy[j] = soft((Math.atan2(_h.y, Math.hypot(_h.x, hz)) / (Math.PI / 2)) * 1.3 + 0.12, 0.5);
    }
    if (P.ring > 0) {
      // a circular sweep: the stroke starts where the blade does and closes round the view's
      // centre in the direction the blade travels, so the middle of the screen stays clear
      const cx = 0,
        cy = 0.06;
      const R = Math.min(0.5, 0.36 * scale) + push;
      const a0 = Math.atan2(sy[0] - cy, sx[0] - cx);
      const mid = N >> 1;
      const turn = (sx[0] - cx) * (sy[mid] - sy[0]) - (sy[0] - cy) * (sx[mid] - sx[0]) >= 0 ? 1 : -1;
      for (let j = 0; j < N; j++) {
        const a = a0 + turn * P.ring * Math.PI * 2 * (j / (N - 1));
        sx[j] = cx + Math.cos(a) * R * 1.12;
        sy[j] = cy + Math.sin(a) * R;
        // the stroke swells toward the centre of the ring
        hx[j] = cx;
        hy[j] = cy;
      }
    }
    const D = 1.0; // the stroke lives on the plane one metre in front of the eye
    for (let j = 0; j < N; j++) {
      const a0 = Math.max(0, j - 1),
        a1 = Math.min(N - 1, j + 1);
      let tx = sx[a1] - sx[a0],
        ty = sy[a1] - sy[a0];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      // normal pointing toward the hilt
      let nx = -ty,
        ny = tx;
      if (nx * (hx[j] - sx[j]) + ny * (hy[j] - sy[j]) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const u = j / (N - 1);
      const th = W * (0.2 + 0.8 * envelope(u, P));
      const px = sx[j] - nx * push,
        py = sy[j] - ny * push;
      const k = j * 6;
      arc.pos[k] = (px + nx * th) * D;
      arc.pos[k + 1] = (py + ny * th) * D;
      arc.pos[k + 2] = -D;
      arc.pos[k + 3] = px * D;
      arc.pos[k + 4] = py * D;
      arc.pos[k + 5] = -D;
    }
    const attr = arc.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    arc.mesh.geometry.computeBoundingSphere();
    // colours: the form's own, or the run's accent (the universe's trail tint wins over the suit)
    const c = o.colors;
    if (c) {
      arc.accent.set(c.body);
      arc.core.set(c.core);
      arc.deep.set(c.deep);
      arc.ink.set(c.ink);
    } else if (this.cosmetic) {
      const t = this.cosmetic;
      arc.accent.copy(t.body);
      arc.core.copy(t.core);
      arc.deep.copy(t.deep);
      arc.ink.copy(t.ink);
    } else {
      arc.accent.copy(this.accent);
      arc.core.setRGB(1, 1, 1);
      arc.deep.copy(this.accent).multiplyScalar(0.45);
      arc.ink.copy(this.ink);
    }
    const u = arc.mat.uniforms;
    u.uWidth.value = 1;
    u.uStyle.value = this.look.style;
    u.uSeed.value = o.serial * 7.31 + echo * 3.7;
    const ct = !c ? this.cosmetic : null;
    u.uHot.value = shape.edge * (c ? 1 : this.look.hot * (ct ? ct.hot : 1));
    u.uStreak.value = P.streak * (c ? 1 : this.look.streak * (ct ? ct.streak : 1));
    u.uForm.value = c ? shape.form : 0;
    u.uBelly.value = bellyExponent(P.belly);
    u.uTaper.value = P.taper;
    u.uEcho.value = echo ? 1 : 0;
    u.uTail.value = shape.tail;
    u.uAlpha.value = echo ? 0.5 / echo : 1;
    arc.t0 = t0;
    arc.dur = t1 - t0;
    arc.delay = echo * shape.echoDelay;
    arc.linger = shape.linger;
    arc.life = 0;
    arc.live = true;
    arc.serial = o.serial;
    arc.mesh.visible = true;
  }

  /** `attackT`: the sword's attack clock for the current swing (or -1 once it has moved on). */
  update(dt: number, serial: number, attackT: number) {
    for (const a of this.arcs) {
      if (!a.live) continue;
      a.life += dt;
      const u = a.mat.uniforms;
      // reveal tracks the real swing; once the swing is over it keeps running on its own
      const head =
        a.serial === serial && attackT >= 0 ? (attackT - a.t0 - a.delay) / a.dur : (a.life - a.delay) / a.dur;
      u.uHead.value = Math.min(1.6, Math.max(0, head));
      const done = a.dur + a.delay + 0.08;
      u.uFade.value = 1 - Math.min(1, Math.max(0, (a.life - done) / a.linger));
      if (a.life > done + a.linger + 0.1) {
        a.live = false;
        a.mesh.visible = false;
      }
    }
  }

  clear() {
    for (const a of this.arcs) {
      a.live = false;
      a.mesh.visible = false;
    }
  }

  dispose() {
    for (const a of this.arcs) {
      a.mesh.geometry.dispose();
      a.mat.dispose();
    }
    this.group.removeFromParent();
  }
}

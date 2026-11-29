/**
 * The Keystone shard (docs/campaign/05): a faceted, asymmetric crystal splinter that floats and
 * turns slowly with a soft glow and a thin ring of motes, and, when taken, folds into a line of
 * light that flies to the shard counter.
 *
 * One family, six variants: every chapter's shard is built by the same function from a
 * `ShardVariant` (four colours and a handful of shape numbers), so a new chapter's shard is a
 * new row in `SHARD_VARIANTS`. Halcyon's sandstone gold is the tuned one; the other five rows
 * are first values, to be tuned when their chapters are built.
 *
 * Drawing: the crystal (inked, cel-shaded), the mote ring and a halo: three draw calls, about
 * 300 triangles. During the flight a fourth, the line of light.
 *
 * The view is driven from outside: `place`, `collect`, `update`. It draws no sprites and plays no
 * sound itself; `update` says what happened so its owner can.
 */
import * as THREE from 'three';
import type { ChapterId } from '../campaign/contract';
import { createEnemyMaterial, type EnemyMaterial } from '../character/enemies/enemyMaterial';
import { polys, type P3 } from '../character/shapes';
import { clamp01, smoothstep } from '../core/math';
import { PartBuilder } from './ink';

export interface ShardVariant {
  name: string;
  /** Facet paints from shade to highlight, and the colour of its light (glow, motes, the line). */
  dark: number;
  mid: number;
  pale: number;
  light: number;
  /** Tip to tip, in metres, and the widest radius. */
  length: number;
  girth: number;
  /** Where the widest point sits between the lower tip (0) and the top (1). */
  waist: number;
  /** Facets round the crystal. */
  sides: number;
  /** How far the top leans off the axis (in girths) and how much the upper ring is turned. */
  lean: number;
  twist: number;
  /** How blunt the top is (0 a point .. 1 as wide as the waist), and how slanted its cut. */
  crown: number;
  slant: number;
  /** Small splinters grown from its flank. */
  splinters: number;
}

export const SHARD_VARIANTS: Record<ChapterId, ShardVariant> = {
  // Halcyon: sandstone gold, a long splinter with a slanted crown
  1: {
    name: 'sandstone gold',
    dark: 0x9a6a2c,
    mid: 0xe0a94a,
    pale: 0xffe6a8,
    light: 0xffc94d,
    length: 0.62,
    girth: 0.15,
    waist: 0.36,
    sides: 6,
    lean: 0.35,
    twist: 0.3,
    crown: 0.34,
    slant: 0.5,
    splinters: 2,
  },
  // the five below are starting values for the later chapters (not yet tuned in their settings)
  2: {
    name: 'wet ink blue',
    dark: 0x14213f,
    mid: 0x2f5fa8,
    pale: 0x9fd0ff,
    light: 0x58b6ff,
    length: 0.66,
    girth: 0.13,
    waist: 0.3,
    sides: 5,
    lean: 0.5,
    twist: 0.15,
    crown: 0.2,
    slant: 0.7,
    splinters: 1,
  },
  3: {
    name: 'ember',
    dark: 0x4a1408,
    mid: 0xd4481c,
    pale: 0xffb066,
    light: 0xff6a24,
    length: 0.56,
    girth: 0.18,
    waist: 0.42,
    sides: 5,
    lean: 0.25,
    twist: 0.5,
    crown: 0.45,
    slant: 0.35,
    splinters: 3,
  },
  4: {
    name: 'prism',
    dark: 0x5a3fb0,
    mid: 0x4fd6c0,
    pale: 0xfff2a0,
    light: 0xd08bff,
    length: 0.64,
    girth: 0.16,
    waist: 0.5,
    sides: 7,
    lean: 0.2,
    twist: 0.7,
    crown: 0.12,
    slant: 0.3,
    splinters: 2,
  },
  5: {
    name: 'white',
    dark: 0x8d93a6,
    mid: 0xdfe3ee,
    pale: 0xffffff,
    light: 0xf2f6ff,
    length: 0.7,
    girth: 0.12,
    waist: 0.5,
    sides: 4,
    lean: 0.1,
    twist: 0,
    crown: 0.1,
    slant: 0.15,
    splinters: 0,
  },
  6: {
    name: 'woven',
    dark: 0x2a2f4a,
    mid: 0xc7b08a,
    pale: 0xf4e9d2,
    light: 0xff9a3c,
    length: 0.62,
    girth: 0.15,
    waist: 0.4,
    sides: 8,
    lean: 0.3,
    twist: 1.1,
    crown: 0.3,
    slant: 0.4,
    splinters: 2,
  },
};

/** The chapter a level id belongs to ('c3-07' → 3); 1 when it cannot be told. */
export function chapterOf(levelId: string | undefined): ChapterId {
  const m = /^c([1-6])-/.exec(levelId ?? '');
  return (m ? Number(m[1]) : 1) as ChapterId;
}

// fixed irregularity: the same crystal every time
const WOBBLE = [1, 0.82, 1.12, 0.9, 1.05, 0.78, 0.96, 1.1];

/** The crystal's facets, grouped by paint: [dark, mid, pale]. Centred on the waist, long axis +Y. */
export function shardFacets(v: ShardVariant): { faces: [P3[][], P3[][], P3[][]]; centre: P3 } {
  const n = v.sides;
  const y0 = -v.length * v.waist,
    y1 = v.length * (1 - v.waist);
  const lower: P3 = [v.girth * 0.12, y0, -v.girth * 0.08];
  const ring: P3[] = [],
    top: P3[] = [];
  const lx = v.lean * v.girth,
    lz = v.lean * v.girth * 0.4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = v.girth * WOBBLE[i % WOBBLE.length];
    // the waist is not level: it tips, so no two facets match
    ring.push([Math.cos(a) * r, Math.sin(a * 1 + 0.6) * v.girth * 0.22, Math.sin(a) * r * 0.82]);
    const b = a + v.twist;
    const rt = Math.max(1e-4, v.girth * v.crown * WOBBLE[(i + 3) % WOBBLE.length]);
    // the crown is cut on a slant
    top.push([
      lx + Math.cos(b) * rt,
      y1 - (Math.cos(b) * 0.5 + 0.5) * v.slant * v.girth * 1.6,
      lz + Math.sin(b) * rt * 0.82,
    ]);
  }
  const groups: [P3[][], P3[][], P3[][]] = [[], [], []];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // lower facets in shade and mid tone, upper facets mid and pale: lit from above
    groups[i % 2].push([lower, ring[j], ring[i]]);
    // the twisted upper band is two triangles per side
    groups[1 + (i % 2)].push([ring[i], ring[j], top[j]]);
    groups[1 + ((i + 1) % 2)].push([ring[i], top[j], top[i]]);
  }
  groups[2].push(top.slice());
  return { faces: groups, centre: [lx * 0.3, (y0 + y1) * 0.5, lz * 0.3] };
}

/** One inked geometry for the crystal and its splinters. */
export function buildShardGeometry(v: ShardVariant): THREE.BufferGeometry {
  const b = new PartBuilder();
  const { faces, centre } = shardFacets(v);
  const paints = [v.dark, v.mid, v.pale];
  for (let g = 0; g < 3; g++) b.add(polys(faces[g], centre), null, paints[g], g === 2 ? { glow: 0.5 } : {});
  // splinters: small crystals of the same cut grown from the flank, each at its own angle
  const small: ShardVariant = {
    ...v,
    length: v.length * 0.36,
    girth: v.girth * 0.36,
    sides: Math.max(4, v.sides - 2),
    splinters: 0,
  };
  const sf = shardFacets(small);
  for (let k = 0; k < v.splinters; k++) {
    const a = 0.9 + k * 2.3;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(
        Math.cos(a) * v.girth * 0.85,
        (k - 0.6) * v.length * 0.2,
        Math.sin(a) * v.girth * 0.7,
      ),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * 0.7, a, -Math.cos(a) * 0.75)),
      new THREE.Vector3(1, 1, 1).multiplyScalar(1 - k * 0.18),
    );
    for (let g = 0; g < 3; g++)
      b.add(polys(sf.faces[g], sf.centre), m, paints[g], g === 2 ? { glow: 0.5 } : {});
  }
  return b.build(0.011);
}

const MOTES = 14;
/** The ring of motes: small lit octahedra on a unit circle, heights and sizes a little uneven. */
export function buildMoteGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  for (let i = 0; i < MOTES; i++) {
    const a = (i / MOTES) * Math.PI * 2 + WOBBLE[i % 8] * 0.2;
    const s = 0.016 + 0.012 * WOBBLE[(i * 3) % 8];
    const o: P3 = [Math.cos(a), (WOBBLE[(i * 5) % 8] - 0.95) * 0.12, Math.sin(a)];
    const p = (x: number, y: number, z: number): P3 => [o[0] + x * s, o[1] + y * s * 1.6, o[2] + z * s];
    const eq = [p(1, 0, 0), p(0, 0, 1), p(-1, 0, 0), p(0, 0, -1)];
    const faces: P3[][] = [];
    for (let k = 0; k < 4; k++) {
      faces.push([p(0, 1, 0), eq[k], eq[(k + 1) % 4]]);
      faces.push([p(0, -1, 0), eq[(k + 1) % 4], eq[k]]);
    }
    b.add(polys(faces, o), null, 0x1b1d28, { glow: 1.6, noInk: true });
  }
  return b.build(0);
}

export type ShardState = 'idle' | 'holding' | 'folding' | 'flying' | 'gone';
/** Seconds: the held beat, the fold, the flight. */
export const SHARD_TIMING = { hold: 0.1, fold: 0.22, fly: 0.5 };

const _t = new THREE.Vector3();
const _h = new THREE.Vector3();
const _tail = new THREE.Vector3();
const _side = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _far = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

export class ShardView {
  readonly group = new THREE.Group();
  readonly variant: ShardVariant;
  readonly light: THREE.Color;
  private crystal: THREE.Mesh;
  private ring: THREE.Mesh;
  private halo: THREE.Mesh;
  private beam: THREE.Mesh;
  private mat: EnemyMaterial;
  private haloMat: THREE.ShaderMaterial;
  private beamMat: THREE.ShaderMaterial;
  private beamPos: THREE.BufferAttribute;
  private geos: THREE.BufferGeometry[] = [];
  private home = new THREE.Vector3();
  private start = new THREE.Vector3();
  private t = 0;
  private clock = 0;
  state: ShardState = 'idle';

  constructor(readonly chapter: ChapterId) {
    const v = (this.variant = SHARD_VARIANTS[chapter]);
    this.light = new THREE.Color(v.light);
    this.mat = createEnemyMaterial();
    this.mat.userData.accent.value.copy(this.light);
    const cg = buildShardGeometry(v),
      mg = buildMoteGeometry();
    this.crystal = new THREE.Mesh(cg, this.mat);
    this.ring = new THREE.Mesh(mg, this.mat);
    this.ring.scale.setScalar(v.girth * 3.6);
    this.ring.rotation.set(0.32, 0, 0.12);
    // the glow: a soft two-step disc that always faces the eye
    this.haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uCol: { value: this.light.clone() }, uK: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = position.xy;
          vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0.0, 0.0));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; uniform float uK; varying vec2 vUv;
        void main() {
          float r = length(vUv);
          float a = (1.0 - smoothstep(0.15, 1.0, r)) * 0.3 + (1.0 - smoothstep(0.4, 0.46, r)) * 0.1;
          gl_FragColor = vec4(uCol * a * uK, 1.0);
        }`,
    });
    const quad = new THREE.BufferGeometry();
    quad.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.halo = new THREE.Mesh(quad, this.haloMat);
    this.halo.scale.setScalar(v.length * 1.25);
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 2;
    // the line of light: a strip between two points, rebuilt each frame of the flight
    const strip = new THREE.BufferGeometry();
    this.beamPos = new THREE.BufferAttribute(new Float32Array(12), 3).setUsage(THREE.DynamicDrawUsage);
    strip.setAttribute('position', this.beamPos);
    strip.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
    strip.setIndex([0, 1, 2, 0, 2, 3]);
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uCol: { value: this.light.clone() }, uK: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; uniform float uK; varying vec2 vUv;
        void main() {
          float across = abs(vUv.y - 0.5) * 2.0;
          float body = 1.0 - smoothstep(0.35, 1.0, across);
          float core = 1.0 - smoothstep(0.1, 0.3, across);
          float along = smoothstep(0.0, 0.5, vUv.x) * (1.0 - smoothstep(0.93, 1.0, vUv.x));
          vec3 c = (uCol * body + vec3(1.0) * core * 0.8) * along * uK;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.beam = new THREE.Mesh(strip, this.beamMat);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 8;
    this.beam.visible = false;
    this.geos.push(cg, mg, quad, strip);
    this.group.add(this.crystal, this.ring, this.halo);
  }

  /** Triangles drawn while idle. */
  get triangles() {
    const n = (g: THREE.BufferGeometry) => (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
    return n(this.crystal.geometry) + n(this.ring.geometry) + 2;
  }

  /** The line of light is a world-space mesh of its own: its owner adds it to the scene. */
  get line(): THREE.Object3D {
    return this.beam;
  }

  place(x: number, y: number, z: number) {
    this.home.set(x, y, z);
    this.group.position.copy(this.home);
    this.state = 'idle';
    this.t = 0;
    this.group.visible = true;
    this.beam.visible = false;
    this.crystal.scale.setScalar(1);
    this.mat.userData.flash.value.w = 0;
  }

  /** Begin the collection. Returns false if it is not there to take. */
  collect(): boolean {
    if (this.state !== 'idle') return false;
    this.state = 'holding';
    this.t = 0;
    this.start.copy(this.group.position);
    return true;
  }

  /** Hide it at once (already taken). */
  hide() {
    this.state = 'gone';
    this.group.visible = false;
    this.beam.visible = false;
  }

  /**
   * Advance. `hudX`, `hudY`: the shard counter in NDC. Returns 'arrived' on the frame the line
   * reaches the counter, else the state.
   */
  update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    calm: boolean,
    hudX: number,
    hudY: number,
  ): ShardState | 'arrived' {
    if (this.state === 'gone') return 'gone';
    this.clock += dt;
    const c = this.clock;
    const u = this.mat.userData;
    if (this.state === 'idle') {
      // float, turn slowly, breathe
      this.group.position.set(this.home.x, this.home.y + Math.sin(c * 1.3) * 0.09, this.home.z);
      this.crystal.rotation.set(0.22 + Math.sin(c * 0.7) * 0.06, c * 0.55, 0.3);
      this.ring.rotation.y = -c * 0.8;
      const breath = calm ? 0 : Math.sin(c * 1.9);
      u.glowK.value = 1.15 + 0.3 * breath;
      this.haloMat.uniforms.uK.value = 1 + 0.18 * breath;
      return 'idle';
    }
    this.t += dt;
    const T = SHARD_TIMING;
    if (this.state === 'holding') {
      // time holds: it brightens and the motes are drawn in
      const k = clamp01(this.t / T.hold);
      u.glowK.value = 1.2 + 2 * k;
      u.flash.value.set(this.light.r, this.light.g, this.light.b, 0.35 * k);
      this.crystal.scale.setScalar(1 + 0.14 * k);
      this.ring.scale.setScalar(this.variant.girth * 3.6 * (1 - 0.6 * k));
      this.haloMat.uniforms.uK.value = 1 + 0.8 * k;
      if (this.t >= T.hold) {
        this.state = 'folding';
        this.t = 0;
      }
      return 'holding';
    }
    // where the counter is in the world right now: a point on that screen ray, a little way out
    _t.set(hudX, hudY, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
      .multiplyScalar(1.6)
      .add(camera.position);
    if (this.state === 'folding') {
      // it folds: the crystal thins to a sliver along the way it will go, turning to pure light
      const k = smoothstep(0, 1, this.t / T.fold);
      _h.copy(_t).sub(this.start).normalize();
      _q.setFromUnitVectors(_up, _h);
      this.crystal.quaternion.slerp(_q, Math.min(1, k * 1.4));
      // (it thins to nothing as the line takes over, so no outline is left hanging on the light)
      this.crystal.scale.set(1.14 * (1 - k), 1.14 + 0.9 * k, 1.14 * (1 - k));
      this.ring.scale.setScalar(this.variant.girth * 3.6 * 0.4 * (1 - k));
      u.flash.value.set(this.light.r, this.light.g, this.light.b, 0.35 + 0.65 * k);
      u.glowK.value = 3.2;
      this.haloMat.uniforms.uK.value = 1.8 * (1 - k);
      // the line appears along the sliver
      const half = this.variant.length * (0.5 + 0.5 * k);
      this.strip(
        _tail.copy(this.start).addScaledVector(_h, -half),
        _far.copy(this.start).addScaledVector(_h, half),
        0.07 - 0.03 * k,
        camera,
      );
      this.beamMat.uniforms.uK.value = k;
      this.beam.visible = true;
      if (this.t >= T.fold) {
        this.state = 'flying';
        this.t = 0;
        this.group.visible = false;
      }
      return 'folding';
    }
    // flying: the head eases along an arc to the counter, the tail follows and closes up. It
    // starts as exactly the sliver the fold left, so the two read as one movement.
    const k = clamp01(this.t / T.fly);
    const along = (x: number, out: THREE.Vector3) => {
      const e = x * x * (3 - 2 * x);
      out.copy(this.start).lerp(_t, e);
      if (!calm) out.y += Math.sin(Math.PI * x) * 0.5 * (1 - x);
      return out;
    };
    _side.copy(_t).sub(this.start).normalize();
    const half = this.variant.length * (1 - k);
    along(k, _h).addScaledVector(_side, half);
    along(Math.max(0, k - 0.22 * (1 - 0.6 * k)), _tail).addScaledVector(_side, -half);
    // near the lens the line is drawn finer, so it arrives as a point
    const w = 0.04 * (1 - 0.7 * k);
    this.strip(_tail, _far.copy(_h), w, camera);
    this.beamMat.uniforms.uK.value = 1 - smoothstep(0.85, 1, k) * 0.6;
    if (k >= 1) {
      this.hide();
      return 'arrived';
    }
    return 'flying';
  }

  /** Lay the strip from `a` to `b`, `w` wide, facing the eye. */
  private strip(a: THREE.Vector3, b: THREE.Vector3, w: number, camera: THREE.Camera) {
    _mid.copy(a).add(b).multiplyScalar(0.5).sub(camera.position);
    _side
      .copy(b)
      .sub(a)
      .cross(_mid)
      .normalize()
      .multiplyScalar(w * 0.5);
    const p = this.beamPos;
    p.setXYZ(0, a.x - _side.x, a.y - _side.y, a.z - _side.z);
    p.setXYZ(1, a.x + _side.x, a.y + _side.y, a.z + _side.z);
    p.setXYZ(2, b.x + _side.x, b.y + _side.y, b.z + _side.z);
    p.setXYZ(3, b.x - _side.x, b.y - _side.y, b.z - _side.z);
    p.needsUpdate = true;
  }

  debug() {
    return {
      state: this.state,
      chapter: this.chapter,
      variant: this.variant.name,
      pos: this.group.position.toArray(),
      triangles: this.triangles,
      draws: this.state === 'idle' ? 3 : this.beam.visible ? (this.group.visible ? 4 : 1) : 0,
    };
  }

  dispose() {
    this.group.removeFromParent();
    this.beam.removeFromParent();
    for (const g of this.geos) g.dispose();
    this.mat.dispose();
    this.haloMat.dispose();
    this.beamMat.dispose();
  }
}

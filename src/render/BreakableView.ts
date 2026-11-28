/**
 * Destructible props: drawing them, and how they come apart.
 *
 * Models live in breakArt.ts (convex parts per kind) and the way each material gives way in
 * fracture.ts. This file draws them and runs the break:
 *
 *   drawing    intact objects are merged per grid cell into one mesh (and a second, near-only mesh
 *              for surface detail), so a street of props costs a draw call or two. Breaking an
 *              object blanks its triangles in the cell. Kinds that move on their own (hovering
 *              relics) and Director variants keep a mesh each.
 *   cutting    a sword cut splits every part along the blade's real sweep plane; the two halves
 *              part along the cut, fresh faces glowing hot, and close by each half breaks up
 *              further the way its material does (planks, shards, chunks).
 *   smashing   a body hit or a chain reaction breaks it by its behaviour's profile
 *              (levels/world/cascade.ts BREAK_PROFILES): collapses drop, topples lean over the way
 *              the runner travels before they let go, shatters burst, scatters fling, hanging
 *              pieces swing first. Metal leans and shears instead of crumbling.
 *   cracked    an object that is next in a chain shows crack marks until it goes.
 *
 * Fragments are kinematic (velocity, spin, gravity, one bounce): no physics engine. They are
 * pooled (meshes and materials are reused), at most `budget` are alive (the oldest go first),
 * each shrinks away at the end of its life, and breaks far from the eye make two plain pieces or
 * none (fracture.ts FRAGMENT_RANGE).
 *
 * The moment of a break comes in two steps: `break()` (called by the game when the simulation
 * reports it) hides the object and says what happened; `release()` (called by the destruction
 * layer on the `destroy` presentation event, with the behaviour's profile) throws the pieces. If
 * nobody releases a break, the next update does it with the material's own profile.
 */
import * as THREE from 'three';
import type { BreakableDef, BreakableKind } from '../levels/types';
import { BREAKABLE_SPECS, breakableCentre, type BreakableSpec } from '../gameplay/breakables';
import type { SwordHit } from '../gameplay/Sword';
import type { Simulation } from '../gameplay/Simulation';
import type { BreakProfile } from '../levels/world/cascade';
import { art } from './breakArt';
import { createCharacterMaterial, PartBuilder, type CharacterMaterial } from './ink';
import { clipPart, partGeometry, transformPart, type ConvexPart, type P3 } from './convex';
import {
  clonePart,
  fracturePlanes,
  fragmentCount,
  FRAGMENT_RANGE,
  groupBounds,
  launch,
  MATERIAL_MOTION,
  MATERIAL_PROFILES,
  sequence,
  splitGroups,
  type BreakMat,
  type Frame,
} from './fracture';

/** Fragments alive at once (the destruction layer lowers it on weaker graphics tiers). */
export const FRAGMENT_BUDGET = { min: 28, max: 64, default: 48 };
/** Bases left standing by cut columns: at most this many are kept. */
const MAX_STAYS = 12;
/** Objects bending at once (a toppling row); more than this break without the lean. */
const MAX_BENDS = 6;
/** Crack overlays alive at once. */
const MAX_CRACKS = 14;
/** Objects further than this from the eye are not drawn. */
const CULL = 110;
/** Surface detail is drawn within this distance. */
const FINE_RANGE = 42;
/** Batch cell size (m). */
const CELL = 36;

/** Kinds that bob in the air: they keep their own mesh. */
const HOVER = new Set<BreakableKind>(['relic', 'prism', 'lantern']);
/** Energy constructs: the halves drift apart weightlessly and burn out. */
const FLOAT = new Set<BreakableKind>(['relic', 'lantern', 'bloom', 'seal', 'core', 'mote']);

type Mode = 'fly' | 'slide' | 'float' | 'stay';

interface Piece {
  mesh: THREE.Mesh;
  mat: CharacterMaterial;
  vel: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  life: number;
  max: number;
  ground: number | undefined;
  mode: Mode;
  bounced: boolean;
  owner: number;
  heat: number;
  gravity: number;
  bounce: number;
  radius: number;
}

/** A merged mesh whose index buffer can blank one object's triangles. */
interface Layer {
  mesh: THREE.Mesh;
  index: THREE.BufferAttribute;
  saved: Uint32Array;
}
interface Cell {
  main: Layer | null;
  fine: Layer | null;
  rest: THREE.Mesh | null;
  c: THREE.Vector3;
  r: number;
}
interface Span {
  layer: Layer;
  i0: number;
  i1: number;
}

interface Bend {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  pivot: THREE.Vector3;
  axis: THREE.Vector3;
  angle: number;
  /** Throws the pieces once the lean is over: the final transform and the rate of turn (rad/s). */
  then: (m: THREE.Matrix4, omega: number) => void;
}

interface Obj {
  def: BreakableDef;
  spec: BreakableSpec;
  k: number;
  centre: THREE.Vector3;
  frame: Frame;
  parts: ConvexPart[];
  fine: ConvexPart[];
  /** Its own meshes (hovering kinds and Director variants); batched objects have spans instead. */
  own: THREE.Mesh | null;
  remain: THREE.Mesh | null;
  membrane: THREE.Mesh | null;
  spans: Span[];
  broken: boolean;
  absent: boolean;
  crack: THREE.Mesh | null;
  bend: Bend | null;
  /** How many times it has broken (varies the fracture between attempts in a fixed order). */
  count: number;
}

/** What broke, for the game to dress with effects and sound. */
export interface BreakInfo {
  kind: BreakableKind;
  mat: BreakMat;
  centre: THREE.Vector3;
  by: 'sword' | 'body';
  /** World-space cut plane normal and blade travel (sword only). */
  normal: THREE.Vector3;
  along: THREE.Vector3;
  power: number;
  /** A clean hit through the bullseye of a training target. */
  bullseye: boolean;
}

/** How a break is to be played (from the `destroy` presentation event). */
export interface Release {
  by: 'sword' | 'body' | 'chain';
  /** The prop group's profile; null for a single object (its material decides). */
  profile: BreakProfile | null;
  /** Metres from the eye. */
  dist: number;
  /** Blown apart by an explosion at this point: the pieces fly away from it. */
  from?: readonly [number, number, number];
}

interface Pending {
  i: number;
  by: 'sword' | 'body';
  hit: { n: THREE.Vector3; t: THREE.Vector3; power: number } | null;
  vel: THREE.Vector3;
  eye: THREE.Vector3;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

const VIEWS = new WeakMap<Simulation, BreakableView>();
/** The view drawing a simulation's breakables (the destruction layer finds it this way). */
export const breakableViewFor = (sim: Simulation): BreakableView | null => VIEWS.get(sim) ?? null;

function partsGeometry(
  parts: readonly ConvexPart[],
  ink: number,
  origin?: P3,
  capGlow = 0,
): THREE.BufferGeometry {
  const b = new PartBuilder();
  for (const p of parts) {
    b.add(partGeometry(p, 'skin', origin), null, p.color, p.opts);
    if (p.caps?.size)
      b.add(
        partGeometry(p, 'caps', origin),
        null,
        p.inner ?? p.color,
        capGlow > 0 ? { glow: capGlow } : { noInk: true },
      );
  }
  return b.build(ink);
}

/** Merge geometries built by PartBuilder into one, remembering each one's index range. */
function mergeGeometries(geos: THREE.BufferGeometry[]): {
  geo: THREE.BufferGeometry;
  spans: [number, number][];
} {
  let nv = 0,
    ni = 0;
  for (const g of geos) {
    nv += g.getAttribute('position').count;
    ni += g.getIndex()!.count;
  }
  const pos = new Float32Array(nv * 3),
    nor = new Float32Array(nv * 3),
    col = new Float32Array(nv * 3),
    info = new Float32Array(nv * 2),
    idx = new Uint32Array(ni);
  const spans: [number, number][] = [];
  let v = 0,
    i = 0;
  for (const g of geos) {
    const n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, v * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, v * 3);
    col.set(g.getAttribute('color').array as Float32Array, v * 3);
    info.set(g.getAttribute('aInfo').array as Float32Array, v * 2);
    const src = g.getIndex()!.array;
    for (let k = 0; k < src.length; k++) idx[i + k] = src[k] + v;
    spans.push([i, i + src.length]);
    v += n;
    i += src.length;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return { geo, spans };
}

/**
 * Crack marks for a unit box (sides ±1) or a unit cylinder: jagged dark lines with a lit core,
 * on the four upright sides. Scaled to an object's hit box when it is next to break.
 */
function crackGeometry(round: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  // each line: points in (u, v), both in -1..1 across a side
  const lines: [number, number][][] = [
    [
      [-0.5, 0.95],
      [-0.25, 0.5],
      [-0.42, 0.18],
      [-0.1, -0.3],
      [-0.3, -0.9],
    ],
    [
      [-0.25, 0.5],
      [0.25, 0.32],
      [0.55, 0.6],
    ],
    [
      [-0.1, -0.3],
      [0.35, -0.5],
      [0.5, -0.95],
    ],
  ];
  const at = (side: number, u: number, v: number, lift: number): [number, number, number] => {
    if (round) {
      const a = (side + (u + 1) / 2) * (Math.PI / 2);
      const r = 1 + lift;
      return [Math.cos(a) * r, v, Math.sin(a) * r];
    }
    const d = 1 + lift;
    return side === 0 ? [u, v, -d] : side === 1 ? [d, v, u] : side === 2 ? [-u, v, d] : [-d, v, -u];
  };
  const strip = (
    side: number,
    a: [number, number],
    b: [number, number],
    w: number,
    lift: number,
    c: number,
  ) => {
    const du = b[0] - a[0],
      dv = b[1] - a[1];
    const l = Math.hypot(du, dv) || 1;
    const px = (-dv / l) * w,
      py = (du / l) * w;
    const p = [
      at(side, a[0] - px, a[1] - py, lift),
      at(side, b[0] - px, b[1] - py, lift),
      at(side, b[0] + px, b[1] + py, lift),
      at(side, a[0] + px, a[1] + py, lift),
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[k]);
      col.push(c, c, c);
    }
  };
  for (let side = 0; side < 4; side++) {
    // each side shows the pattern mirrored and shifted so no two sides match
    const flip = side % 2 ? -1 : 1;
    for (const line of lines)
      for (let i = 0; i + 1 < line.length; i++) {
        const a: [number, number] = [line[i][0] * flip, line[i][1]];
        const b: [number, number] = [line[i + 1][0] * flip, line[i + 1][1]];
        strip(side, a, b, 0.05, 0.012, 0.04);
        strip(side, a, b, 0.016, 0.02, 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

const membraneMat = (accent: THREE.Color) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uAccent: { value: accent }, uFlick: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime; uniform vec3 uAccent; uniform float uFlick;
      void main(){
        vec2 p = vUv * vec2(2.4, 2.2) * 5.0;
        vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h; vec2 b = mod(p - h, r) - h;
        vec2 g = dot(a,a) < dot(b,b) ? a : b;
        float hex = 0.5 - max(dot(abs(g), normalize(r)), abs(g.x));
        float line = 1.0 - smoothstep(0.02, 0.06, hex);
        float edge = 1.0 - smoothstep(0.0, 0.06, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
        float scan = 0.5 + 0.5 * sin(vUv.y * 40.0 - uTime * 6.0);
        float a2 = 0.08 + line * (0.25 + 0.2 * scan) + edge * 0.6 + uFlick * 0.3;
        gl_FragColor = vec4(uAccent * a2 * 1.4, a2);
      }`,
  });

export class BreakableView {
  readonly group = new THREE.Group();
  private mat: CharacterMaterial;
  private objs: Obj[] = [];
  private cells: Cell[] = [];
  private pieces: Piece[] = [];
  private free: { mesh: THREE.Mesh; mat: CharacterMaterial }[] = [];
  private bends: Obj[] = [];
  private memMats: THREE.ShaderMaterial[] = [];
  private accent: THREE.Color;
  private t = 0;
  private pending: Pending | null = null;
  private eye = new THREE.Vector3();
  private crackGeo: [THREE.BufferGeometry | null, THREE.BufferGeometry | null] = [null, null];
  private crackMat: THREE.MeshBasicMaterial;
  private crackFree: THREE.Mesh[] = [];
  private cracked = new Set<number>();
  /** Most fragments alive at once. */
  budget = FRAGMENT_BUDGET.default;
  /** Whether objects lean before they let go (off under Reduce Motion: they just break). */
  bending = true;
  /** Called when a relic half crumbles (the game throws dust there). */
  onCrumble: (at: THREE.Vector3) => void = () => {};

  constructor(
    private defs: BreakableDef[],
    palette: { accent: number; glass: number },
    private sim: Simulation | null,
  ) {
    this.mat = createCharacterMaterial();
    this.accent = new THREE.Color(palette.accent);
    this.mat.userData.accent.value.copy(this.accent);
    this.crackMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: this.accent.clone().multiplyScalar(1.6),
      fog: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    if (sim) VIEWS.set(sim, this);

    const batches = new Map<
      string,
      {
        main: THREE.BufferGeometry[];
        fine: THREE.BufferGeometry[];
        rest: ConvexPart[];
        objs: Obj[];
        fineObjs: Obj[];
      }
    >();
    defs.forEach((d) => {
      const a = art(d.kind, d.hang ?? 2.4, palette);
      const k = d.scale ?? 1;
      const yaw = d.yaw ?? 0;
      const M = new THREE.Matrix4().compose(
        new THREE.Vector3(...d.p),
        new THREE.Quaternion().setFromAxisAngle(UP, yaw),
        new THREE.Vector3(k, k, k),
      );
      for (const p of a.cut) transformPart(p, M);
      for (const p of a.remain) transformPart(p, M);
      for (const p of a.fine) transformPart(p, M);
      const spec = BREAKABLE_SPECS[d.kind];
      const c = breakableCentre(d);
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw);
      const o: Obj = {
        def: d,
        spec,
        k,
        centre: new THREE.Vector3(c.x, c.y, c.z),
        frame: {
          c: [c.x, c.y, c.z],
          ax: [
            [cy, 0, -sy],
            [0, 1, 0],
            [sy, 0, cy],
          ],
          half: [spec.hx * k, spec.hy * k, spec.hz * k],
        },
        parts: a.cut,
        fine: a.fine,
        own: null,
        remain: null,
        membrane: null,
        spans: [],
        broken: false,
        absent: false,
        crack: null,
        bend: null,
        count: 0,
      };
      const single = !!d.enc || HOVER.has(d.kind);
      if (single) {
        if (a.cut.length) {
          o.own = new THREE.Mesh(partsGeometry([...a.cut, ...a.fine], 0.008 * k), this.mat);
          o.own.castShadow = true;
          this.group.add(o.own);
        }
        if (a.remain.length) {
          o.remain = new THREE.Mesh(partsGeometry(a.remain, 0.007 * k), this.mat);
          o.remain.castShadow = true;
          this.group.add(o.remain);
        }
      } else {
        const key =
          Math.floor(d.p[0] / CELL) + ',' + Math.floor(d.p[2] / CELL) + ',' + Math.floor(d.p[1] / 60);
        let b = batches.get(key);
        if (!b) batches.set(key, (b = { main: [], fine: [], rest: [], objs: [], fineObjs: [] }));
        if (a.cut.length) {
          b.main.push(partsGeometry(a.cut, 0.008 * k));
          b.objs.push(o);
        }
        if (a.fine.length) {
          b.fine.push(partsGeometry(a.fine, 0));
          b.fineObjs.push(o);
        }
        b.rest.push(...a.remain);
      }
      if (d.kind === 'energy') {
        const mm = membraneMat(this.accent);
        this.memMats.push(mm);
        const g = new THREE.PlaneGeometry(spec.hx * 2, spec.hy * 2);
        o.membrane = new THREE.Mesh(g, mm);
        o.membrane.position.set(d.p[0], d.p[1] + spec.cy * k, d.p[2]);
        o.membrane.rotation.y = yaw;
        o.membrane.scale.setScalar(k);
        this.group.add(o.membrane);
      }
      this.objs.push(o);
    });

    for (const b of batches.values()) {
      const cell: Cell = { main: null, fine: null, rest: null, c: new THREE.Vector3(), r: 0 };
      const layer = (geos: THREE.BufferGeometry[], objs: Obj[], shadow: boolean): Layer | null => {
        if (!geos.length) return null;
        const { geo, spans } = mergeGeometries(geos);
        const mesh = new THREE.Mesh(geo, this.mat);
        mesh.castShadow = shadow;
        this.group.add(mesh);
        const index = geo.getIndex()!;
        const L: Layer = { mesh, index, saved: (index.array as Uint32Array).slice() };
        spans.forEach(([i0, i1], n) => objs[n].spans.push({ layer: L, i0, i1 }));
        return L;
      };
      cell.main = layer(b.main, b.objs, true);
      cell.fine = layer(b.fine, b.fineObjs, false);
      if (b.rest.length) {
        cell.rest = new THREE.Mesh(partsGeometry(b.rest, 0.007), this.mat);
        cell.rest.castShadow = true;
        this.group.add(cell.rest);
      }
      const box = new THREE.Box3();
      for (const m of [cell.main?.mesh, cell.fine?.mesh, cell.rest])
        if (m)
          box.union(
            new THREE.Box3().setFromBufferAttribute(
              m.geometry.getAttribute('position') as THREE.BufferAttribute,
            ),
          );
      const sph = box.getBoundingSphere(new THREE.Sphere());
      cell.c.copy(sph.center);
      cell.r = sph.radius;
      this.cells.push(cell);
    }
  }

  // ----- showing and hiding one object ----------------------------------------------------------
  private show(o: Obj, on: boolean) {
    if (o.own) o.own.visible = on;
    for (const s of o.spans) {
      const arr = s.layer.index.array as Uint32Array;
      if (on) arr.set(s.layer.saved.subarray(s.i0, s.i1), s.i0);
      else arr.fill(0, s.i0, s.i1);
      s.layer.index.addUpdateRange(s.i0, s.i1 - s.i0);
      s.layer.index.needsUpdate = true;
    }
  }

  /**
   * Break object `i`: it disappears and the pieces are thrown at `release` (or on the next
   * update). Returns what happened so the game can add effects and sound.
   */
  break(
    i: number,
    by: 'sword' | 'body',
    hit: SwordHit | undefined,
    playerVel: THREE.Vector3,
    eye: THREE.Vector3,
  ): BreakInfo | null {
    const o = this.objs[i];
    if (!o || o.broken) return null;
    this.flush();
    o.broken = true;
    o.count++;
    this.show(o, false);
    if (o.membrane) o.membrane.visible = false;
    this.uncrack(i);
    const info: BreakInfo = {
      kind: o.def.kind,
      mat: o.spec.mat,
      centre: o.centre.clone(),
      by,
      normal: new THREE.Vector3(0, 1, 0),
      along: new THREE.Vector3(1, 0, 0),
      power: hit?.power ?? 0.6,
      bullseye: false,
    };
    const p: Pending = { i, by, hit: null, vel: playerVel.clone(), eye: eye.clone() };
    if (by === 'sword' && hit) {
      p.hit = {
        n: new THREE.Vector3(hit.nx, hit.ny, hit.nz),
        t: new THREE.Vector3(hit.tx, hit.ty, hit.tz),
        power: hit.power,
      };
      info.normal.copy(p.hit.n);
      info.along.copy(p.hit.t);
      if (o.def.kind === 'target') info.bullseye = Math.abs(_v.copy(o.centre).sub(eye).dot(p.hit.n)) < 0.14;
    } else {
      // a body smash: thrown along the run
      const dir = _t.copy(playerVel).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
      dir.normalize();
      info.normal.crossVectors(dir, UP).normalize();
      info.along.copy(dir);
    }
    this.pending = p;
    return info;
  }

  /** Throw the pieces of the break just reported, the way its behaviour says. */
  release(i: number, how: Release) {
    const p = this.pending;
    if (!p || p.i !== i) return;
    this.pending = null;
    const o = this.objs[i];
    if (!o.parts.length || how.dist > FRAGMENT_RANGE.far) return;
    const near = how.dist <= FRAGMENT_RANGE.near;
    const prof = how.profile ?? MATERIAL_PROFILES[o.spec.mat];
    const parts = near && o.fine.length ? [...o.parts, ...o.fine] : o.parts;
    const rnd = sequence(i * 7919 + o.count * 104729 + 17);
    if (p.by === 'sword' && p.hit) this.cut(i, o, parts, prof, near, how.dist, p, rnd);
    else this.smash(i, o, parts, prof, near, how, p, rnd);
  }

  /** A break nobody released (no destruction layer, or the menu backdrop): play it plainly. */
  private flush() {
    const p = this.pending;
    if (p) this.release(p.i, { by: p.by, profile: null, dist: this.objs[p.i].centre.distanceTo(p.eye) });
  }

  // ----- sword: split along the blade ------------------------------------------------------------
  private cut(
    i: number,
    o: Obj,
    parts: ConvexPart[],
    prof: BreakProfile,
    near: boolean,
    dist: number,
    p: Pending,
    rnd: () => number,
  ) {
    const d = o.def,
      kind = d.kind,
      mat = o.spec.mat;
    const n = p.hit!.n,
      along = p.hit!.t,
      power = p.hit!.power,
      playerVel = p.vel;
    // the blade's plane passes through the eye; cut the object where the blade actually crossed
    // it, pulled toward the centre so both halves are worth seeing
    const offset = _v.copy(o.centre).sub(p.eye).dot(n);
    const dd = o.centre.dot(n) - offset * 0.25;
    const front: ConvexPart[] = [],
      back: ConvexPart[] = [];
    const split = (at: number) => {
      front.length = back.length = 0;
      for (const part of parts) {
        const [f, b] = clipPart(part, [n.x, n.y, n.z], at);
        if (f) front.push(f);
        if (b) back.push(b);
      }
    };
    split(dd);
    // the blade only grazed it: cut through the middle so it always comes apart in two
    if (!front.length || !back.length) split(o.centre.dot(n));
    const cy = (ps: ConvexPart[]) => (ps.length ? groupBounds(ps).c[1] : 0);
    const lowFront = cy(front) < cy(back);
    const heat = 1.6 + power;
    // close by, each half breaks up further the way its material does
    const total = fragmentCount(prof, dist, this.budget);
    const perHalf = near ? Math.max(1, Math.ceil(total / 2)) : 1;
    for (const [ps, sgn] of [
      [front, 1],
      [back, -1],
    ] as const) {
      if (!ps.length) continue;
      const vel = new THREE.Vector3();
      const isLow = sgn === 1 ? lowFront : !lowFront;
      if (kind === 'column' || kind === 'pillar' || kind === 'lamp') {
        if (isLow) {
          this.spawn(i, ps, vel, 'stay', heat, d.ground, sgn, 0, 16, 0.3);
          continue;
        }
        // the top slides down the cut plane, pushed along by the blade, and topples
        const g = _w.set(0, -1, 0);
        const down = g.addScaledVector(n, -g.dot(n));
        if (down.lengthSq() < 1e-4) down.copy(along);
        vel.copy(down.normalize()).multiplyScalar(1.4).addScaledVector(along, 1.2);
        this.spawn(i, ps, vel, 'slide', heat, d.ground, sgn, 1.4, 13, 0.3);
        continue;
      }
      if (kind === 'sentinel') {
        // the construct collapses: the top slides off the cut, the legs fold where they stand
        const g = _w.set(0, -1, 0);
        const down = g.addScaledVector(n, -g.dot(n));
        if (down.lengthSq() < 1e-4) down.copy(along);
        vel
          .copy(down.normalize())
          .multiplyScalar(isLow ? 0.4 : 1.6)
          .addScaledVector(along, isLow ? 0.3 : 1.4);
        this.spawn(i, ps, vel, 'slide', heat, d.ground, sgn, 1.4, 13, 0.3);
        continue;
      }
      if (FLOAT.has(kind)) {
        // energy constructs come apart weightlessly and burn out
        vel
          .copy(n)
          .multiplyScalar(sgn * 0.9)
          .add(_w.set(0, 0.35, 0))
          .addScaledVector(along, 0.4);
        this.spawn(i, ps, vel, 'float', heat, d.ground, sgn, 0.8 * sgn, 14, 0);
        continue;
      }
      // the half's own motion: apart along the cut normal, thrown along the blade's path, keeping
      // some of the runner's speed. A wall is thrown clear of the opening, away from the runner.
      if (kind === 'wall')
        vel
          .copy(along)
          .multiplyScalar(3)
          .addScaledVector(playerVel, 1.15)
          .addScaledVector(n, sgn * 2)
          .add(_w.set(0, 2, 0));
      else if (mat === 'glass')
        vel
          .copy(n)
          .multiplyScalar(sgn * 2.4)
          .addScaledVector(along, 3)
          .addScaledVector(playerVel, 0.5)
          .add(_w.set(0, 1.2, 0));
      else
        vel
          .copy(n)
          .multiplyScalar(sgn * (1.6 + power * 1.6))
          .addScaledVector(along, 2.2 + power * 2)
          .addScaledVector(playerVel, 0.45)
          .add(_w.set(0, 1.6, 0));
      const want = kind === 'wall' && near ? 5 : perHalf;
      const groups = want > 1 ? this.fragments(ps, mat, want, o.frame, rnd) : [ps];
      const mm = MATERIAL_MOTION[mat];
      const jitter = kind === 'wall' ? 3 : prof.spread * mm.spread * 0.5;
      for (const g of groups) {
        const b = groupBounds(g);
        if (b.r < 0.03) continue;
        const v = vel.clone();
        if (groups.length > 1) {
          _w.set(b.c[0], b.c[1], b.c[2]).sub(o.centre).normalize();
          v.addScaledVector(_w, jitter * (0.4 + rnd())).add(_n.set(0, rnd() * prof.lift * 0.6, 0));
        }
        this.spawn(
          i,
          g,
          v,
          'fly',
          heat,
          d.ground,
          sgn,
          (3 + rnd() * 3) * mm.spin * sgn,
          16 * prof.gravity * mm.gravity,
          mm.bounce,
        );
      }
    }
  }

  // ----- body or chain: break by the behaviour's profile ----------------------------------------
  private smash(
    i: number,
    o: Obj,
    parts: ConvexPart[],
    prof: BreakProfile,
    near: boolean,
    how: Release,
    p: Pending,
    rnd: () => number,
  ) {
    const dir = new THREE.Vector3().copy(p.vel).setY(0);
    const speed = dir.length();
    if (speed < 0.1) dir.set(0, 0, 1);
    else dir.multiplyScalar(1 / speed);
    // a body hit carries the runner's speed into the pieces; a chain reaction only a little;
    // an explosion throws them away from the charge
    let carry = how.by === 'chain' ? Math.min(speed, 6) * 0.2 : speed * 0.75;
    if (how.from) {
      dir.set(o.centre.x - how.from[0], 0, o.centre.z - how.from[2]);
      if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
      dir.normalize();
      carry = 3.5;
    }
    const throwAll = (
      m: THREE.Matrix4 | null,
      omega: number,
      pivot: THREE.Vector3 | null,
      axis: THREE.Vector3 | null,
    ) => {
      const want = fragmentCount(prof, how.dist, this.budget);
      if (want <= 0) return;
      const groups = this.fragments(parts, o.spec.mat, want, o.frame, rnd);
      const mm = MATERIAL_MOTION[o.spec.mat];
      const centre = _t.copy(o.centre);
      if (m) centre.applyMatrix4(m);
      const cx = centre.x,
        cy = centre.y,
        cz = centre.z;
      for (const g of groups) {
        if (m) for (const part of g) transformPart(part, m);
        const b = groupBounds(g);
        if (b.r < 0.03) continue;
        const out = _w.set(b.c[0] - cx, b.c[1] - cy, b.c[2] - cz);
        if (out.lengthSq() < 1e-6) out.set(rnd() - 0.5, rnd(), rnd() - 0.5);
        out.normalize();
        const L = launch(prof, o.spec.mat, [out.x, out.y, out.z], [dir.x, 0, dir.z], carry, rnd);
        const vel = new THREE.Vector3(L.vel[0], L.vel[1], L.vel[2]);
        // what was leaning keeps turning: each piece leaves with the speed of its place on the arc
        if (pivot && axis && omega)
          vel.add(_n.set(b.c[0], b.c[1], b.c[2]).sub(pivot).cross(axis).multiplyScalar(-omega));
        const mode: Mode = o.spec.mat === 'energy' && FLOAT.has(o.def.kind) ? 'float' : 'fly';
        this.spawn(i, g, vel, mode, 0, o.def.ground, L.spin < 0 ? -1 : 1, L.spin, L.gravity, mm.bounce);
      }
    };
    if (prof.bend > 0 && near && this.bending && this.bends.length < MAX_BENDS) {
      // it leans first: about its foot (a topple), or about where it hangs (a swing)
      const h = o.frame.half[1];
      const pivot = new THREE.Vector3(o.centre.x, o.centre.y - h + 2 * h * prof.hinge, o.centre.z);
      // tilting about this axis carries the top the way the runner travels; a hanging piece
      // swings its foot that way instead
      const axis = new THREE.Vector3(dir.z, 0, -dir.x);
      if (prof.hinge > 0.5) axis.negate();
      const mesh = new THREE.Mesh(partsGeometry(parts, 0.008 * o.k), this.mat);
      mesh.castShadow = true;
      this.group.add(mesh);
      o.bend = {
        mesh,
        t: 0,
        dur: prof.bend,
        pivot,
        axis,
        angle: prof.hinge > 0.5 ? 0.42 : o.spec.mat === 'metal' && !how.profile ? 0.22 : 0.5,
        then: (m, omega) => throwAll(m, omega, pivot, axis),
      };
      this.bends.push(o);
      return;
    }
    throwAll(null, 0, null, null);
  }

  /** Split parts into at most `want` fragments the way `mat` breaks. */
  private fragments(
    parts: ConvexPart[],
    mat: BreakMat,
    want: number,
    frame: Frame,
    rnd: () => number,
  ): ConvexPart[][] {
    const planes = fracturePlanes(mat, want, frame, rnd);
    if (!planes.length) return [parts.map(clonePart)];
    const groups = splitGroups(parts, planes);
    // more sides than pieces allowed: the smallest ride along with the last one kept
    while (groups.length > Math.max(1, want)) groups[want - 1].push(...groups.pop()!);
    return groups;
  }

  private spawn(
    owner: number,
    parts: ConvexPart[],
    vel: THREE.Vector3,
    mode: Mode,
    heat: number,
    ground: number | undefined,
    sgn: number,
    spin: number,
    gravity: number,
    bounce: number,
  ) {
    // room: the oldest loose pieces go first; bases left standing are kept to a few
    if (mode === 'stay') {
      let stays = 0;
      for (const q of this.pieces) if (q.mode === 'stay') stays++;
      if (stays >= MAX_STAYS) this.retire(this.pieces.findIndex((q) => q.mode === 'stay'));
    }
    while (this.pieces.length >= this.budget) {
      const old = this.pieces.findIndex((q) => q.mode !== 'stay');
      if (old < 0) return;
      this.retire(old);
    }
    // centre the piece on its own centroid so it spins about itself
    const b = groupBounds(parts);
    const slot = this.free.pop() ?? this.newSlot();
    const { mesh, mat } = slot;
    mat.userData.glowK.value = heat > 0 ? 2.2 : 1;
    mesh.geometry = partsGeometry(parts, 0.007, b.c, heat > 0 ? 1 : 0);
    mesh.position.set(b.c[0], b.c[1], b.c[2]);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    mesh.visible = true;
    const axis = new THREE.Vector3(vel.z, 0.3 * sgn, -vel.x);
    if (axis.lengthSq() < 1e-4) axis.set(1, 0, 0);
    axis.normalize();
    this.pieces.push({
      mesh,
      mat,
      vel: vel.clone(),
      axis,
      spin: mode === 'stay' ? 0 : spin,
      life: 0,
      max: mode === 'stay' ? Infinity : mode === 'float' ? 1.5 : 1.9 + (owner % 5) * 0.12,
      ground,
      mode,
      bounced: false,
      owner,
      heat,
      gravity,
      bounce,
      radius: b.r,
    });
  }

  private newSlot() {
    const mat = createCharacterMaterial();
    mat.userData.accent.value.copy(this.accent);
    const mesh = new THREE.Mesh(undefined, mat);
    mesh.castShadow = true;
    this.group.add(mesh);
    return { mesh, mat };
  }

  private retire(k: number) {
    if (k < 0) return;
    const p = this.pieces[k];
    p.mesh.visible = false;
    p.mesh.geometry.dispose();
    this.free.push({ mesh: p.mesh, mat: p.mat });
    this.pieces.splice(k, 1);
  }

  private endBend(o: Obj) {
    const b = o.bend;
    if (!b) return;
    b.mesh.removeFromParent();
    b.mesh.geometry.dispose();
    o.bend = null;
    const k = this.bends.indexOf(o);
    if (k >= 0) this.bends.splice(k, 1);
  }

  private restore(i: number) {
    const o = this.objs[i];
    o.broken = false;
    if (this.pending?.i === i) this.pending = null;
    this.endBend(o);
    this.show(o, true);
    if (o.membrane) o.membrane.visible = true;
    for (let k = this.pieces.length - 1; k >= 0; k--) if (this.pieces[k].owner === i) this.retire(k);
  }

  // ----- cracked: next to break --------------------------------------------------------------------
  /** The objects that are about to break in a chain: they show crack marks until they do. */
  setCracked(indices: readonly number[]) {
    if (!indices.length && !this.cracked.size) return;
    for (const i of this.cracked) if (!indices.includes(i)) this.uncrack(i);
    for (const i of indices) {
      const o = this.objs[i];
      if (!o || o.broken || o.absent || this.cracked.has(i) || !o.parts.length) continue;
      if (this.cracked.size >= MAX_CRACKS) break;
      const round = o.spec.round ? 1 : 0;
      const geo = (this.crackGeo[round] ??= crackGeometry(!!round));
      const mesh = this.crackFree.pop() ?? new THREE.Mesh(geo, this.crackMat);
      mesh.geometry = geo;
      const pad = round ? 0.01 : 0.025;
      mesh.position.copy(o.centre);
      mesh.rotation.set(0, o.def.yaw ?? 0, 0);
      const rx = (o.spec.crackR ?? o.spec.hx) * o.k,
        rz = (o.spec.crackR ?? o.spec.hz) * o.k;
      mesh.scale.set(rx + pad, o.spec.hy * o.k * 0.96, rz + pad);
      mesh.visible = true;
      this.group.add(mesh);
      o.crack = mesh;
      this.cracked.add(i);
    }
  }
  private uncrack(i: number) {
    const o = this.objs[i];
    if (!o?.crack) return;
    o.crack.visible = false;
    this.crackFree.push(o.crack);
    o.crack = null;
    this.cracked.delete(i);
  }
  /** Is object `i` showing crack marks? */
  isCracked(i: number) {
    return this.cracked.has(i);
  }

  update(dt: number) {
    this.t += dt;
    this.flush();
    for (const m of this.memMats) m.uniforms.uTime.value = this.t;
    // the simulation is the source of truth: a restart brings everything back
    if (this.sim) {
      const br = this.sim.broken,
        pr = this.sim.breakPresent;
      for (let i = 0; i < this.objs.length; i++) {
        const o = this.objs[i];
        if (o.broken && !br[i]) this.restore(i);
        // Director variants that are absent this attempt are not drawn
        o.absent = pr[i] === false;
      }
    }
    // hovering kinds bob
    for (const o of this.objs) {
      if (!o.own || o.broken || !HOVER.has(o.def.kind)) continue;
      o.own.position.y = Math.sin(this.t * 1.7 + o.def.p[0]) * (o.def.kind === 'relic' ? 0.05 : 0.08);
    }
    // leaning objects: an accelerating tilt about the hinge, then they let go
    for (let k = this.bends.length - 1; k >= 0; k--) {
      const o = this.bends[k],
        b = o.bend!;
      b.t += dt;
      const u = Math.min(1, b.t / b.dur);
      const a = b.angle * u * u;
      _q.setFromAxisAngle(b.axis, a);
      b.mesh.quaternion.copy(_q);
      b.mesh.position.copy(b.pivot).sub(_v.copy(b.pivot).applyQuaternion(_q));
      if (u >= 1) {
        _m.compose(b.mesh.position, _q, _v.set(1, 1, 1));
        const then = b.then;
        const omega = (2 * b.angle) / b.dur;
        this.endBend(o);
        if (o.broken) then(_m.clone(), omega);
      }
    }
    for (let k = this.pieces.length - 1; k >= 0; k--) {
      const p = this.pieces[k];
      p.life += dt;
      if (p.mode === 'stay') {
        p.mat.userData.glowK.value = Math.max(0.6, 2.2 - p.life * 1.6);
        continue;
      }
      const g =
        p.mode === 'float'
          ? p.life < 0.7
            ? 0
            : 14
          : p.mode === 'slide'
            ? p.life < 0.25
              ? 4
              : 13
            : p.gravity;
      if (p.mode === 'float' && p.life < 0.7) p.vel.multiplyScalar(Math.exp(-dt * 1.2));
      p.vel.y -= g * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      _q.setFromAxisAngle(p.axis, p.spin * dt * (p.mode === 'slide' ? Math.min(1, p.life * 2) : 1));
      p.mesh.quaternion.premultiply(_q);
      // one bounce on the floor under the object, then it skids and settles
      const r = p.radius;
      if (p.ground !== undefined && p.mesh.position.y - r * 0.45 < p.ground && p.vel.y < 0) {
        p.mesh.position.y = p.ground + r * 0.45;
        p.vel.y = p.bounced ? 0 : -p.vel.y * p.bounce;
        p.vel.x *= 0.55;
        p.vel.z *= 0.55;
        p.spin *= 0.5;
        p.bounced = true;
      }
      // hot cut faces cool down
      if (p.heat > 0)
        p.mat.userData.glowK.value = Math.max(0.5, (p.mode === 'float' ? 3 : 2.2) - p.life * 2.2);
      const left = p.max - p.life;
      if (p.mode === 'float' && p.life > 0.9 && p.life - dt <= 0.9) this.onCrumble(p.mesh.position);
      if (left < 0.35) p.mesh.scale.setScalar(Math.max(0.001, left / 0.35));
      if (left <= 0) this.retire(k);
    }
  }

  /**
   * Far objects are not drawn: cells (and single objects) beyond CULL metres of the eye are
   * hidden until you come back within range, surface detail beyond FINE_RANGE.
   */
  cull(eye: THREE.Vector3) {
    this.eye.copy(eye);
    for (const c of this.cells) {
      const d = c.c.distanceTo(eye) - c.r;
      const on = d < CULL;
      if (c.main) c.main.mesh.visible = on;
      if (c.rest) c.rest.visible = on;
      if (c.fine) c.fine.mesh.visible = d < FINE_RANGE;
    }
    const c2 = CULL * CULL;
    for (const o of this.objs) {
      if (!o.own && !o.remain && !o.membrane) continue;
      const far = o.absent || o.centre.distanceToSquared(eye) > c2;
      if (o.remain) o.remain.visible = !far;
      if (o.broken) continue;
      if (o.own) o.own.visible = !far;
      if (o.membrane) o.membrane.visible = !far;
    }
    // bases left standing far behind are let go
    for (let k = this.pieces.length - 1; k >= 0; k--) {
      const p = this.pieces[k];
      if (p.mode === 'stay' && p.mesh.position.distanceToSquared(eye) > c2) this.retire(k);
    }
  }

  /** Number of loose pieces alive (for tests / profiling). */
  get pieceCount() {
    return this.pieces.length;
  }

  /** Counts for tests and profiling. */
  debug() {
    let batched = 0,
      single = 0;
    for (const o of this.objs) {
      if (o.spans.length) batched++;
      else if (o.own) single++;
    }
    return {
      objects: this.objs.length,
      batched,
      single,
      cells: this.cells.length,
      pieces: this.pieces.length,
      pooled: this.free.length,
      budget: this.budget,
      bends: this.bends.length,
      cracked: [...this.cracked],
    };
  }

  dispose() {
    while (this.pieces.length) this.retire(this.pieces.length - 1);
    for (const s of this.free) s.mat.dispose();
    this.free.length = 0;
    for (const o of [...this.bends]) this.endBend(o);
    for (const o of this.objs) for (const m of [o.own, o.remain, o.membrane]) m?.geometry.dispose();
    for (const c of this.cells) for (const m of [c.main?.mesh, c.fine?.mesh, c.rest]) m?.geometry.dispose();
    for (const g of this.crackGeo) g?.dispose();
    this.crackMat.dispose();
    for (const m of this.memMats) m.dispose();
    this.mat.dispose();
    if (this.sim && VIEWS.get(this.sim) === this) VIEWS.delete(this.sim);
    this.group.removeFromParent();
  }
}

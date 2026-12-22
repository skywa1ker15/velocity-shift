/**
 * Bends: real changes of direction for courses built by the section library.
 *
 * Sections are authored "unrolled": the lane runs straight along +Z and a turn is a straight strip
 * whose length is the arc's. When the course is closed, everything it built is mapped onto the
 * real path: each item is moved rigidly by the frame of the path at its own position, so whatever
 * follows a 90° turn is laid along the new heading (axis-aligned boxes stay axis-aligned, with
 * their width and depth swapped), and the pieces inside a turn fan out round its centre.
 *
 * Heading `a` is the angle from +Z toward +X (a left turn, seen by a runner heading +Z, raises
 * it). A runner's yaw is `a + PI`.
 */
import { quatFromAxisAngle, quatFromEuler, quatMul, type Quat, type Vec3Tuple } from '../core/math';
import type { BotPoint, EntityDef, LevelData, TurnDef } from './types';

export interface Bend {
  /** Unrolled z where the turn starts, and the lane centre there. */
  z: number;
  x: number;
  y: number;
  /** +1 turns left (toward +X when heading +Z), -1 right. */
  dir: 1 | -1;
  /** Centreline radius and arc length (R·π/2 for a quarter turn). */
  R: number;
  L: number;
  /** Lane width (for the view assist volume). */
  w: number;
}

/** A rigid frame: where a point of the unrolled course really is, and how it is turned. */
export interface Frame {
  /** Heading change in radians. */
  a: number;
  /** Nothing to do (before the first turn). */
  id: boolean;
  pt(p: Vec3Tuple): Vec3Tuple;
  vec(v: Vec3Tuple): Vec3Tuple;
}

const rot = (vx: number, vz: number, a: number): [number, number] => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [vx * c + vz * s, -vx * s + vz * c];
};

/** XYZ Euler angles of a quaternion (the convention of `quatFromEuler`). */
export function eulerFromQuat(q: Quat): Vec3Tuple {
  const { x, y, z, w } = q;
  const m11 = 1 - 2 * (y * y + z * z),
    m12 = 2 * (x * y - z * w),
    m13 = 2 * (x * z + y * w);
  const m22 = 1 - 2 * (x * x + z * z),
    m23 = 2 * (y * z - x * w);
  const m32 = 2 * (y * z + x * w),
    m33 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
  if (Math.abs(m13) < 0.9999999) return [Math.atan2(-m23, m33), ey, Math.atan2(-m12, m11)];
  return [Math.atan2(m32, m22), ey, 0];
}

export class BendMap {
  constructor(readonly bends: Bend[]) {}

  /** The frame of the path at unrolled position z. */
  frame(z: number): Frame {
    // each step: shift along z, then rotate about a centre (applied latest bend first)
    const steps: { dz: number; cx: number; cz: number; a: number }[] = [];
    let a = 0;
    for (let i = this.bends.length - 1; i >= 0; i--) {
      const b = this.bends[i];
      if (z < b.z) continue;
      const s = Math.min(z - b.z, b.L);
      const th = (b.dir * s) / b.R;
      steps.push({ dz: z > b.z + b.L ? b.L : s, cx: b.x + b.dir * b.R, cz: b.z, a: th });
      a += th;
    }
    const k = a / (Math.PI / 2);
    if (Math.abs(k - Math.round(k)) < 1e-9) a = Math.round(k) * (Math.PI / 2);
    const pt = (p: Vec3Tuple): Vec3Tuple => {
      let x = p[0],
        zz = p[2];
      for (const st of steps) {
        const [rx, rz] = rot(x - st.cx, zz - st.dz - st.cz, st.a);
        x = st.cx + rx;
        zz = st.cz + rz;
      }
      return [x, p[1], zz];
    };
    const vec = (v: Vec3Tuple): Vec3Tuple => {
      const [x, zz] = rot(v[0], v[2], a);
      return [x, v[1], zz];
    };
    return { a, id: steps.length === 0, pt, vec };
  }
}

const quarter = (a: number) => {
  const k = a / (Math.PI / 2);
  return Math.abs(k - Math.round(k)) < 1e-6 ? ((Math.round(k) % 4) + 4) % 4 : -1;
};
const yawQ = (a: number) => quatFromAxisAngle(0, 1, 0, a);
const swap = (s: Vec3Tuple, f: Frame): Vec3Tuple => (quarter(f.a) % 2 === 1 ? [s[2], s[1], s[0]] : s);
const euler = (r: Vec3Tuple | undefined, f: Frame): Vec3Tuple =>
  eulerFromQuat(quatMul(yawQ(f.a), r ? quatFromEuler(r[0], r[1], r[2]) : { x: 0, y: 0, z: 0, w: 1 }));
/** An axis-aligned volume: it must sit on a straight (a multiple of 90°). */
function aligned(f: Frame, what: string) {
  if (quarter(f.a) < 0)
    throw new Error(`bend: ${what} inside a turn (axis-aligned volumes only on straights)`);
}

function bendEntity(e: EntityDef, map: BendMap) {
  switch (e.type) {
    case 'mover': {
      const f = map.frame(e.path[0][2]);
      aligned(f, 'mover');
      e.path = e.path.map((p) => f.pt(p));
      e.s = swap(e.s, f);
      break;
    }
    case 'rotator': {
      const f = map.frame(e.p[2]);
      aligned(f, 'rotator');
      e.p = f.pt(e.p);
      e.axis = f.vec(e.axis);
      e.parts = e.parts.map((part) => ({ ...part, p: f.vec(part.p), s: swap(part.s, f) }));
      break;
    }
    case 'structure': {
      const f = map.frame(e.p[2]);
      if (f.id) break;
      e.p = f.pt(e.p);
      e.r = euler(e.r, f);
      e.steps = e.steps.map((st) => ({
        ...st,
        rot: st.rot ? ([...f.vec([st.rot[0], st.rot[1], st.rot[2]]), st.rot[3]] as typeof st.rot) : undefined,
        move: st.move ? f.vec(st.move) : undefined,
      }));
      if (e.lead) e.lead = { ...e.lead, p: f.pt(e.lead.p), f: f.vec(e.lead.f) };
      break;
    }
    case 'field': {
      if (e.link) break; // local to its structure
      const f = map.frame(e.p[2]);
      if (f.id) break;
      aligned(f, 'field');
      e.p = f.pt(e.p);
      e.s = swap(e.s, f);
      if (e.dir) e.dir = f.vec(e.dir);
      if (e.center) e.center = f.pt(e.center);
      if (e.axis) e.axis = f.vec(e.axis);
      break;
    }
    case 'hazard': {
      const f = map.frame(e.p[2]);
      e.p = f.pt(e.p);
      if (e.r || quarter(f.a) < 0) e.r = euler(e.r, f);
      else e.s = swap(e.s, f);
      break;
    }
    case 'collapse': {
      const f = map.frame(e.p[2]);
      e.p = f.pt(e.p);
      if (e.trail) e.trail = f.vec(e.trail);
      if (e.r || quarter(f.a) < 0) e.r = euler(e.r, f);
      else e.s = swap(e.s, f);
      break;
    }
    default: {
      const f = map.frame(e.p[2]);
      aligned(f, e.type);
      e.p = f.pt(e.p);
      e.s = swap(e.s, f);
      if (e.type === 'boost' || e.type === 'impulse') e.dir = f.vec(e.dir);
      if (e.type === 'jumppad') {
        e.v = f.vec(e.v);
        if (e.to) e.to = f.pt(e.to);
      }
      if (e.type === 'rail') {
        e.pts = e.pts.map((p) => f.pt(p));
        if (e.across)
          e.across = { ...e.across, step: f.vec(e.across.step), pts: e.across.pts.map((p) => f.pt(p)) };
      }
      if (e.type === 'swing') {
        e.dir = f.vec(e.dir);
        e.to = f.pt(e.to);
      }
    }
  }
}

/** Counts of everything in a level's data, to bend only what a course added. */
export type Marks = Record<string, number>;
const LISTS = [
  'solids',
  'decor',
  'entities',
  'checkpoints',
  'triggers',
  'prompts',
  'collectibles',
  'shortcuts',
  'bot',
  'breakables',
  'evoItems',
  'encounters',
  'powerups',
] as const;
export function mark(d: LevelData): Marks {
  const m: Marks = {};
  for (const k of LISTS) m[k] = (d[k] as unknown[] | undefined)?.length ?? 0;
  return m;
}

/** Map everything added to `d` since `from` onto the bent path, and record the turns. */
export function applyBends(d: LevelData, from: Marks, bends: Bend[], bot: (BotPoint | unknown[])[]) {
  if (!bends.length) return;
  const map = new BendMap(bends);
  const since = <T>(k: (typeof LISTS)[number]) => ((d[k] as T[] | undefined) ?? []).slice(from[k]);

  for (const s of since<LevelData['solids'][number]>('solids')) {
    const f = map.frame(s.p[2]);
    if (f.id) continue;
    s.p = f.pt(s.p);
    if (s.q || s.r || quarter(f.a) < 0) {
      const q0 = s.q
        ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }
        : s.r
          ? quatFromEuler(s.r[0], s.r[1], s.r[2])
          : { x: 0, y: 0, z: 0, w: 1 };
      const q = quatMul(yawQ(f.a), q0);
      s.q = [q.x, q.y, q.z, q.w];
      s.r = undefined;
    } else s.s = swap(s.s, f);
  }
  for (const c of since<LevelData['decor'][number]>('decor')) {
    const f = map.frame(c.p[2]);
    if (f.id) continue;
    c.p = f.pt(c.p);
    if (c.r || quarter(f.a) < 0) c.r = euler(c.r, f);
    else c.s = swap(c.s, f);
  }
  for (const e of since<EntityDef>('entities')) bendEntity(e, map);
  for (const c of since<LevelData['checkpoints'][number]>('checkpoints')) {
    const f = map.frame(c.p[2]);
    if (f.id) continue;
    aligned(f, 'checkpoint');
    c.p = f.pt(c.p);
    c.yaw += f.a;
    if (c.s) c.s = swap(c.s, f);
  }
  for (const k of ['triggers', 'prompts', 'shortcuts'] as const)
    for (const t of since<{ p: Vec3Tuple; s: Vec3Tuple }>(k)) {
      const f = map.frame(t.p[2]);
      if (f.id) continue;
      aligned(f, k);
      t.p = f.pt(t.p);
      t.s = swap(t.s, f);
    }
  for (const k of ['collectibles', 'evoItems', 'encounters', 'powerups'] as const)
    for (const t of since<{ p: Vec3Tuple }>(k)) t.p = map.frame(t.p[2]).pt(t.p);
  for (const b of since<LevelData['breakables'][number]>('breakables')) {
    const f = map.frame(b.p[2]);
    if (f.id) continue;
    b.p = f.pt(b.p);
    b.yaw = (b.yaw ?? 0) + f.a;
  }
  for (const p of since<BotPoint>('bot')) p.p = map.frame(p.p[2]).pt(p.p);
  for (const p of bot) {
    if (Array.isArray(p)) {
      const q = map.frame(p[2] as number).pt([p[0] as number, p[1] as number, p[2] as number]);
      p[0] = q[0];
      p[2] = q[2];
    } else (p as BotPoint).p = map.frame((p as BotPoint).p[2]).pt((p as BotPoint).p);
  }
  {
    const f = map.frame(d.finish.p[2]);
    if (!f.id && d.finish.p[1] > -9999) {
      aligned(f, 'finish');
      d.finish = { p: f.pt(d.finish.p), s: swap(d.finish.s, f) };
    }
  }
  // the view assist: where each turn really is
  d.turns ??= [];
  for (const b of bends) {
    const f = map.frame(b.z);
    const c = f.pt([b.x + b.dir * b.R, b.y, b.z]);
    const t: TurnDef = { c, R: b.R, dir: b.dir, a0: f.a, w: b.w };
    d.turns.push(t);
  }
}

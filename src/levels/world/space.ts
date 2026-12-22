/**
 * The space around a course: where the line runs, and where nothing may be put.
 *
 * World dressing is pure decoration (no collision), so it must never stand where the player can
 * be: on or over the line, on or just above any floor, inside anything that moves. `KeepOut`
 * collects those volumes into a coarse grid and answers "is this box clear?". `Line` gives the
 * course's reference line (its recorded slots) as frames: a point, its heading and its right, at
 * any distance along it, after the course's turns are applied, so nothing here assumes +Z.
 */
import { quatFromEuler, quatRotate } from '../../core/math';
import type { Slot } from '../../evolution/slots';
import { exclusionZones } from '../../evolution/slots';
import type { DecorDef, LevelData, SolidDef } from '../types';

export type V3 = [number, number, number];
export interface Aabb {
  min: V3;
  max: V3;
}

const CELL = 12;

/** World AABB of an oriented box. */
export function solidAabb(s: SolidDef): Aabb {
  const hx = s.s[0] / 2,
    hy = s.s[1] / 2,
    hz = s.s[2] / 2;
  const q = s.q
    ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }
    : s.r
      ? quatFromEuler(s.r[0], s.r[1], s.r[2])
      : null;
  if (!q)
    return { min: [s.p[0] - hx, s.p[1] - hy, s.p[2] - hz], max: [s.p[0] + hx, s.p[1] + hy, s.p[2] + hz] };
  // rotation matrix rows, absolute values times half extents
  const { x, y, z, w } = q;
  const m = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
  const e = [0, 1, 2].map((i) => Math.abs(m[i][0]) * hx + Math.abs(m[i][1]) * hy + Math.abs(m[i][2]) * hz);
  return {
    min: [s.p[0] - e[0], s.p[1] - e[1], s.p[2] - e[2]],
    max: [s.p[0] + e[0], s.p[1] + e[1], s.p[2] + e[2]],
  };
}

/** A ring decor's tube radius (see render/LevelView ringTube: the two ways rings are written). */
const ringTube = (s: readonly number[]) => (s[0] === s[1] && s[2] < s[0] ? s[2] : s[1]);

/** Conservative world AABB of a decor piece. */
export function decorAabb(d: DecorDef): Aabb {
  let ex: number, ey: number, ez: number;
  if (d.shape === 'ring') {
    ex = ey = ez = d.s[0] + ringTube(d.s);
  } else {
    const hx = d.s[0] / 2,
      hy = d.s[1] / 2,
      hz = d.s[2] / 2;
    const r = d.r;
    if (!r || (r[0] === 0 && r[2] === 0)) {
      const c = Math.abs(Math.cos(r?.[1] ?? 0)),
        sn = Math.abs(Math.sin(r?.[1] ?? 0));
      ex = c * hx + sn * hz;
      ez = sn * hx + c * hz;
      ey = hy;
    } else ex = ey = ez = Math.hypot(hx, hy, hz);
  }
  const bob = d.bob ?? 0;
  return {
    min: [d.p[0] - ex, d.p[1] - ey - bob, d.p[2] - ez],
    max: [d.p[0] + ex, d.p[1] + ey + bob, d.p[2] + ez],
  };
}

/**
 * Boxes that cover a decor piece for clearance tests. A ring is covered by small boxes round its
 * tube, so a ring can stand round the line (a gate) without its empty middle counting as solid.
 */
export function decorBoxes(d: DecorDef): Aabb[] {
  if (d.shape !== 'ring' || d.s[0] < 3) return [decorAabb(d)];
  const q = d.r ? quatFromEuler(d.r[0], d.r[1], d.r[2]) : { x: 0, y: 0, z: 0, w: 1 };
  const R = d.s[0],
    t = ringTube(d.s) + 0.4;
  const n = Math.max(12, Math.ceil((R * Math.PI * 2) / 3));
  const out: Aabb[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const v = quatRotate(q, { x: Math.cos(a) * R, y: Math.sin(a) * R, z: 0 });
    const h = t + (Math.PI * R) / n;
    out.push({
      min: [d.p[0] + v.x - h, d.p[1] + v.y - h, d.p[2] + v.z - h],
      max: [d.p[0] + v.x + h, d.p[1] + v.y + h, d.p[2] + v.z + h],
    });
  }
  return out;
}

const overlaps = (a: Aabb, b: Aabb) =>
  a.min[0] < b.max[0] &&
  a.max[0] > b.min[0] &&
  a.min[1] < b.max[1] &&
  a.max[1] > b.min[1] &&
  a.min[2] < b.max[2] &&
  a.max[2] > b.min[2];

/** Volumes dressing must stay out of, in a coarse xz grid. */
export class KeepOut {
  private grid = new Map<number, Aabb[]>();
  /** Boxes added (for tests and stats). */
  count = 0;

  private keyOf(ix: number, iz: number) {
    return (ix + 32768) * 65536 + (iz + 32768);
  }

  add(b: Aabb) {
    this.count++;
    const x0 = Math.floor(b.min[0] / CELL),
      x1 = Math.floor(b.max[0] / CELL),
      z0 = Math.floor(b.min[2] / CELL),
      z1 = Math.floor(b.max[2] / CELL);
    // a huge box (a kilometre-long floor) is stored once per cell it covers: still cheap
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.keyOf(ix, iz);
        let list = this.grid.get(k);
        if (!list) this.grid.set(k, (list = []));
        list.push(b);
      }
  }

  /** Is the box clear of every keep-out volume? */
  clear(b: Aabb): boolean {
    const x0 = Math.floor(b.min[0] / CELL),
      x1 = Math.floor(b.max[0] / CELL),
      z0 = Math.floor(b.min[2] / CELL),
      z1 = Math.floor(b.max[2] / CELL);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const list = this.grid.get(this.keyOf(ix, iz));
        if (list) for (const o of list) if (overlaps(o, b)) return false;
      }
    return true;
  }
}

/** Clearances (m) kept round the line and above every floor. */
export const CLEAR = {
  /** Sideways round every point of the reference line. */
  line: 3.4,
  /** Head room over the line (jumps peak about 2.7 m above the take-off). */
  lineUp: 5.2,
  /** Below the line's body centre. */
  lineDown: 2.6,
  /** Above any walkable top (alternative and hidden routes run anywhere on a floor). */
  floorUp: 4.6,
  /** Beside any solid. */
  solidSide: 0.9,
  /** Round anything that moves or kills. */
  moving: 1.5,
};

/** Build the keep-out volumes for a course. */
export function keepOutFor(data: LevelData, slots: readonly Slot[]): KeepOut {
  const k = new KeepOut();
  for (const s of data.solids) {
    if (s.collide === false) continue;
    const b = solidAabb(s);
    b.min[0] -= CLEAR.solidSide;
    b.min[2] -= CLEAR.solidSide;
    b.max[0] += CLEAR.solidSide;
    b.max[2] += CLEAR.solidSide;
    b.max[1] += CLEAR.floorUp;
    b.min[1] -= 0.2;
    k.add(b);
  }
  for (const z of exclusionZones(data.entities)) {
    k.add({
      min: [z.min[0] - CLEAR.moving, z.min[1] - CLEAR.moving, z.min[2] - CLEAR.moving],
      max: [z.max[0] + CLEAR.moving, z.max[1] + CLEAR.moving, z.max[2] + CLEAR.moving],
    });
  }
  for (const v of data.space ?? [])
    k.add({
      min: [v.p[0] - v.s[0] / 2, v.p[1] - v.s[1] / 2, v.p[2] - v.s[2] / 2],
      max: [v.p[0] + v.s[0] / 2, v.p[1] + v.s[1] / 2, v.p[2] + v.s[2] / 2],
    });
  // the line itself, including the stretch between two recorded points
  const pts = slots.filter((s) => s.k !== 'cut');
  const addPt = (x: number, y: number, z: number) =>
    k.add({
      min: [x - CLEAR.line, y - CLEAR.lineDown, z - CLEAR.line],
      max: [x + CLEAR.line, y + CLEAR.lineUp, z + CLEAR.line],
    });
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i].p;
    addPt(a[0], a[1], a[2]);
    const b = pts[i + 1]?.p;
    if (!b) continue;
    const gap = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (gap > 2.5 && gap < 30) {
      const n = Math.ceil(gap / 2.5);
      for (let j = 1; j < n; j++) {
        const t = j / n;
        addPt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      }
    }
  }
  // checkpoint beacons and the finish gate keep their space
  for (const c of data.checkpoints)
    k.add({ min: [c.p[0] - 5, c.p[1] - 1, c.p[2] - 5], max: [c.p[0] + 5, c.p[1] + 7, c.p[2] + 5] });
  const f = data.finish.p;
  k.add({ min: [f[0] - 9, f[1] - 4, f[2] - 9], max: [f[0] + 9, f[1] + 9, f[2] + 9] });
  return k;
}

/** A frame on the line: where it is, which way it goes, which way is right, the floor height. */
export interface Frame {
  d: number;
  p: V3;
  f: V3;
  r: V3;
  floor: number;
  speed: number;
  kind: Slot['k'];
  upright: boolean;
}

/** The course's reference line as frames along its length. */
export class Line {
  readonly frames: Frame[];
  readonly length: number;

  constructor(slots: readonly Slot[]) {
    this.frames = slots
      .filter((s) => s.k !== 'cut')
      .map((s) => {
        const hl = Math.hypot(s.f[0], s.f[2]) || 1;
        const f: V3 = [s.f[0] / hl, 0, s.f[2] / hl];
        return {
          d: s.d,
          p: [s.p[0], s.p[1], s.p[2]],
          f,
          r: [-f[2], 0, f[0]],
          floor: s.p[1] - 0.9,
          speed: s.s,
          kind: s.k,
          upright: Math.abs(s.u[1] - 1) < 1e-3,
        };
      });
    this.length = this.frames.length ? this.frames[this.frames.length - 1].d : 0;
  }

  /** The recorded frame nearest to distance d (upright ones only when `upright`). */
  at(d: number, upright = true): Frame | null {
    const fs = this.frames;
    if (!fs.length) return null;
    let lo = 0,
      hi = fs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (fs[mid].d < d) lo = mid + 1;
      else hi = mid;
    }
    if (!upright) return fs[lo];
    for (let k = 0; k < 6; k++) {
      if (fs[lo + k]?.upright) return fs[lo + k];
      if (fs[lo - k]?.upright) return fs[lo - k];
    }
    return null;
  }

  /** Frames in [d0, d1). */
  between(d0: number, d1: number): Frame[] {
    return this.frames.filter((f) => f.d >= d0 && f.d < d1);
  }

  /** Is [d0, d1) one straight, upright stretch on the ground (same heading throughout)? */
  straight(d0: number, d1: number, minFrac = 0.8): boolean {
    const fs = this.between(d0, d1);
    if (fs.length < Math.max(2, Math.floor((d1 - d0) / 5))) return false;
    const f0 = fs[0].f;
    let ground = 0;
    for (const f of fs) {
      if (!f.upright) return false;
      if (f.f[0] * f0[0] + f.f[2] * f0[2] < 0.985) return false;
      if (Math.abs(f.floor - fs[0].floor) > 1.5) return false;
      if (f.kind === 'ground') ground++;
    }
    return ground / fs.length >= minFrac;
  }

  /** A point in the frame's local space: `side` m to the right, `up` m over the floor, `ahead` m on. */
  static local(fr: Frame, side: number, up: number, ahead = 0): V3 {
    return [
      fr.p[0] + fr.r[0] * side + fr.f[0] * ahead,
      fr.floor + up,
      fr.p[2] + fr.r[2] * side + fr.f[2] * ahead,
    ];
  }

  /** Yaw (about +Y) that turns local +Z onto the frame's heading. */
  static yaw(fr: Frame): number {
    return Math.atan2(fr.f[0], fr.f[2]);
  }
}

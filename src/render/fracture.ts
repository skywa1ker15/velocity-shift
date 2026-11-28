/**
 * Fracture: how an object of a given material comes apart, as pure geometry.
 *
 * A break is a handful of planes through the object; every convex part is clipped by all of them
 * and the pieces that end up on the same side of every plane form one fragment. The planes are
 * chosen by material, so the result reads as that material giving way:
 *
 *   wood    parallel planes along the grain (the long axis): planks and splinters, snapped across
 *           once when there are many
 *   glass   planes fanned through one point in the pane: shards radiating from the blow
 *   stone   a few skewed planes across the long axis first: drums and chunks
 *   metal   one or two shearing planes: it tears into big bent pieces rather than crumbling
 *   energy  one plane: two halves that drift apart
 *
 * Nothing here is random: every choice comes from a seeded sequence, so the same object breaks the
 * same way every time (captures are repeatable, nothing re-rolls).
 */
import type { BreakProfile } from '../levels/world/cascade';
import { clipPart, type ConvexPart, type P3 } from './convex';

export type BreakMat = 'wood' | 'stone' | 'metal' | 'glass' | 'energy';

export interface Plane {
  n: P3;
  d: number;
}

/** The object's own box: centre, three unit axes (x across, y up, z through) and half extents. */
export interface Frame {
  c: P3;
  ax: [P3, P3, P3];
  half: P3;
}

/** A fixed pseudo-random sequence in [0, 1) from a seed (mulberry32). */
export function sequence(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A plane with normal `n` passing through point `p`. */
const through = (n: P3, p: P3): Plane => ({ n, d: dot(n, p) });

/**
 * Planes that break an object of `mat` into about `want` fragments. `focus` is where it was
 * struck (glass radiates from it); it defaults to the centre.
 */
export function fracturePlanes(
  mat: BreakMat,
  want: number,
  f: Frame,
  rnd: () => number,
  focus?: P3,
): Plane[] {
  const planes: Plane[] = [];
  if (want <= 1) return planes;
  // axes sorted by extent: long, mid, thin
  const order = [0, 1, 2].sort((a, b) => f.half[b] - f.half[a]);
  const [L, M, T] = order;
  const jit = (k: number) => (rnd() * 2 - 1) * k;
  switch (mat) {
    case 'wood': {
      // planks: slices side by side across the wider cross axis, a little skewed so the edges are
      // not ruler-straight; many pieces: one snap across the grain as well
      const snap = want >= 5;
      const slabs = Math.max(2, snap ? Math.ceil(want / 2) : want);
      // skewed only as far as neighbouring cuts stay apart over the board's length
      const skew = Math.min(0.12, (0.8 * f.half[M]) / slabs / Math.max(1e-3, f.half[L]));
      for (let i = 1; i < slabs; i++) {
        const n = unit(add(add(f.ax[M], f.ax[L], jit(skew)), f.ax[T], jit(0.2)));
        const off = ((i / slabs) * 2 - 1 + jit(0.25 / slabs)) * f.half[M];
        planes.push(through(n, add(f.c, f.ax[M], off)));
      }
      if (snap) {
        const n = unit(add(add(f.ax[L], f.ax[M], jit(0.35)), f.ax[T], jit(0.2)));
        planes.push(through(n, add(f.c, f.ax[L], jit(0.3) * f.half[L])));
      }
      break;
    }
    case 'glass': {
      // shards: planes fanned about the thin axis through the point of the blow
      const k = Math.max(1, Math.ceil(want / 2));
      const p = focus ?? add(add(f.c, f.ax[L], jit(0.3) * f.half[L]), f.ax[M], jit(0.3) * f.half[M]);
      const a0 = rnd() * Math.PI;
      for (let i = 0; i < k; i++) {
        const a = a0 + (i / k) * Math.PI + jit(0.5 / k);
        const n = unit(add(add([0, 0, 0], f.ax[L], Math.cos(a)), f.ax[M], Math.sin(a)));
        planes.push(through(n, p));
      }
      break;
    }
    case 'stone': {
      // chunks: across the long axis first (a column goes in drums), then the others
      const k = Math.max(1, Math.ceil(Math.log2(want)));
      const tall = f.half[L] > 1.8 * f.half[M];
      for (let i = 0; i < k; i++) {
        const axis = tall && i < 2 ? L : order[i % 3];
        const o1 = order[(order.indexOf(axis) + 1) % 3],
          o2 = order[(order.indexOf(axis) + 2) % 3];
        const n = unit(add(add(f.ax[axis], f.ax[o1], jit(0.3)), f.ax[o2], jit(0.3)));
        const at = tall && i < 2 ? (i === 0 ? -0.3 : 0.35) + jit(0.12) : jit(0.25);
        planes.push(through(n, add(f.c, f.ax[axis], at * f.half[axis])));
      }
      break;
    }
    case 'metal': {
      // a shear across the long axis at a slant; a second tear only for big breaks
      const k = want >= 5 ? 2 : 1;
      for (let i = 0; i < k; i++) {
        const axis = i === 0 ? L : M;
        const other = i === 0 ? M : L;
        const n = unit(add(add(f.ax[axis], f.ax[other], 0.55 * (rnd() < 0.5 ? -1 : 1)), f.ax[T], jit(0.25)));
        planes.push(through(n, add(f.c, f.ax[axis], jit(0.3) * f.half[axis])));
      }
      break;
    }
    default: {
      const n = unit(add(add(f.ax[L], f.ax[M], jit(0.4)), f.ax[T], jit(0.4)));
      planes.push(through(n, f.c));
    }
  }
  return planes;
}

/** A deep copy of a part (clipping and transforming work in place on point arrays). */
export function clonePart(p: ConvexPart): ConvexPart {
  return {
    faces: p.faces.map((f) => f.map((q) => [q[0], q[1], q[2]] as P3)),
    color: p.color,
    opts: p.opts,
    inner: p.inner,
    caps: p.caps ? new Set(p.caps) : undefined,
  };
}

/**
 * Clip every part by every plane and group what lies on the same side of all of them. Returns
 * the groups (fragments), largest first. The input parts are not modified.
 */
export function splitGroups(parts: readonly ConvexPart[], planes: readonly Plane[]): ConvexPart[][] {
  let live: { part: ConvexPart; key: number }[] = parts.map((part) => ({ part, key: 0 }));
  planes.forEach((pl, i) => {
    const next: typeof live = [];
    for (const { part, key } of live) {
      const [f, b] = clipPart(part, pl.n, pl.d);
      if (f) next.push({ part: f, key: key | (1 << i) });
      if (b) next.push({ part: b, key });
    }
    live = next;
  });
  const groups = new Map<number, ConvexPart[]>();
  for (const { part, key } of live) {
    const g = groups.get(key);
    if (g) g.push(part);
    else groups.set(key, [part]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

/** Centre and rough radius of a fragment (mean of its points, farthest point from it). */
export function groupBounds(parts: readonly ConvexPart[]): { c: P3; r: number } {
  let x = 0,
    y = 0,
    z = 0,
    n = 0;
  for (const p of parts)
    for (const f of p.faces)
      for (const q of f) {
        x += q[0];
        y += q[1];
        z += q[2];
        n++;
      }
  if (!n) return { c: [0, 0, 0], r: 0 };
  const c: P3 = [x / n, y / n, z / n];
  let r = 0;
  for (const p of parts)
    for (const f of p.faces)
      for (const q of f) r = Math.max(r, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]));
  return { c, r };
}

/** How a single object (not in a prop group) breaks, by material. */
export const MATERIAL_PROFILES: Record<BreakMat, BreakProfile> = {
  wood: { fragments: 5, spread: 2.6, lift: 1.8, spin: 5, gravity: 1, bend: 0, hinge: 0, directional: true },
  stone: {
    fragments: 4,
    spread: 1.6,
    lift: 0.9,
    spin: 2.2,
    gravity: 1.15,
    bend: 0,
    hinge: 0,
    directional: true,
  },
  metal: {
    fragments: 2,
    spread: 1.4,
    lift: 1.1,
    spin: 1.6,
    gravity: 1.1,
    bend: 0.16,
    hinge: 0,
    directional: true,
  },
  glass: { fragments: 9, spread: 3.2, lift: 1.4, spin: 7, gravity: 1, bend: 0, hinge: 0, directional: false },
  energy: {
    fragments: 2,
    spread: 0.9,
    lift: 0.35,
    spin: 0.8,
    gravity: 0.4,
    bend: 0,
    hinge: 0,
    directional: false,
  },
};

/** How fragments of each material move relative to the profile's numbers. */
export const MATERIAL_MOTION: Record<
  BreakMat,
  { spread: number; spin: number; gravity: number; bounce: number }
> = {
  wood: { spread: 1, spin: 1.15, gravity: 1, bounce: 0.32 },
  stone: { spread: 0.85, spin: 0.7, gravity: 1.12, bounce: 0.18 },
  metal: { spread: 0.9, spin: 0.55, gravity: 1.08, bounce: 0.42 },
  glass: { spread: 1.2, spin: 1.3, gravity: 1, bounce: 0.1 },
  energy: { spread: 1, spin: 1, gravity: 1, bounce: 0 },
};

/** Fragment budget by distance from the eye. */
export const FRAGMENT_RANGE = {
  /** Within this: full fragment count, surface detail included, bends play. */
  near: 34,
  /** Beyond `near` and within this: two plain pieces. Beyond it: no fragments at all. */
  far: 70,
};

/** How many fragments a break may make, given the profile, the distance and the room left in the pool. */
export function fragmentCount(profile: BreakProfile, dist: number, room: number): number {
  if (dist > FRAGMENT_RANGE.far) return 0;
  const want = dist > FRAGMENT_RANGE.near ? 2 : profile.fragments;
  return Math.max(0, Math.min(want, room));
}

export interface Launch {
  vel: P3;
  spin: number;
  gravity: number;
}

/**
 * The launch of one fragment: thrown outward from the object's centre by the profile's spread,
 * lifted, carried the way the runner travels when the behaviour is directional, and spun.
 * `out` is the unit direction from the object's centre to the fragment, `dir` the travel
 * direction on the ground (unit), `carry` the runner's velocity share (m/s along `dir`).
 */
export function launch(
  profile: BreakProfile,
  mat: BreakMat,
  out: P3,
  dir: P3,
  carry: number,
  rnd: () => number,
): Launch {
  const mm = MATERIAL_MOTION[mat];
  const s = profile.spread * mm.spread * (0.55 + 0.9 * rnd());
  const lift = profile.lift * (0.5 + rnd());
  const along = profile.directional ? profile.spread * 0.6 + carry : carry * 0.35;
  return {
    vel: [out[0] * s + dir[0] * along, out[1] * s * 0.6 + lift, out[2] * s + dir[2] * along],
    spin: profile.spin * mm.spin * (0.6 + 0.8 * rnd()) * (rnd() < 0.5 ? -1 : 1),
    gravity: 16 * profile.gravity * mm.gravity,
  };
}

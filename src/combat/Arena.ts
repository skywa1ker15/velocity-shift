/**
 * Where a fight's ground enemies may walk: the fight's floors (convex polygons in XZ at a height),
 * how they connect (floors that overlap or touch at one height are walked between through a portal;
 * jump links are hopped), and the box its flyers keep to.
 *
 * Pure geometry: no simulation state, no allocation after construction.
 */
import type { FightDef } from '../campaign/contract';

export interface Floor {
  index: number;
  id: string;
  y: number;
  /** Vertex count, vertices (counter-clockwise in XZ) and inward unit normals with their offsets. */
  n: number;
  px: Float64Array;
  pz: Float64Array;
  nx: Float64Array;
  nz: Float64Array;
  c: Float64Array;
  /** Centroid. */
  cx: number;
  cz: number;
}

/** A way off a floor: a walk through a portal (a..: its centre, r: its radius) or a jump from a to b. */
export interface NavEdge {
  to: number;
  jump: boolean;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  r: number;
}

/** Cover standing on a floor (an axis-aligned box in XZ, from `y0` to `y1`). */
export interface Obstacle {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
}

/** Floors this close in height are one level: enemies walk between them where they meet. */
const LEVEL = 0.6;
/** Floors that only touch (a shared edge) still connect: each is grown by this much for the test. */
const TOUCH = 0.35;

export class Arena {
  readonly floors: Floor[] = [];
  /** Ways off each floor. */
  readonly edges: NavEdge[][] = [];
  /** Flyers' box, or null. */
  readonly air: FightDef['air'] | null;
  /** Cover on the floors that ground enemies walk round (the fight's `obstacles`). */
  readonly obstacles: Obstacle[] = [];
  /** obstaclesOf[f]: the obstacles that stand on floor f (they rise through its walking height). */
  readonly obstaclesOf: Obstacle[][] = [];
  /** next[a * n + b]: index into edges[a] of the first step from floor a toward floor b (-1: none). */
  private next: Int16Array;

  constructor(def: FightDef) {
    this.air = def.air ?? null;
    def.floors.forEach((f, i) => this.floors.push(makeFloor(i, f.id, f.y, f.poly)));
    const n = this.floors.length;
    for (let i = 0; i < n; i++) this.edges.push([]);
    for (const o of def.obstacles ?? []) {
      const hx = Math.abs(o.s[0]) / 2,
        hy = Math.abs(o.s[1]) / 2,
        hz = Math.abs(o.s[2]) / 2;
      this.obstacles.push({
        x0: o.p[0] - hx,
        z0: o.p[2] - hz,
        x1: o.p[0] + hx,
        z1: o.p[2] + hz,
        y0: o.p[1] - hy,
        y1: o.p[1] + hy,
      });
    }
    for (let i = 0; i < n; i++) {
      const y = this.floors[i].y;
      // in the way of a body walking this floor: from below its knees to above its feet
      this.obstaclesOf.push(this.obstacles.filter((o) => o.y1 > y + 0.3 && o.y0 < y + 1.5));
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const A = this.floors[i],
          B = this.floors[j];
        if (Math.abs(A.y - B.y) > LEVEL) continue;
        const p = portal(A, B);
        if (p)
          this.edges[i].push({
            to: j,
            jump: false,
            ax: p.x,
            ay: A.y,
            az: p.z,
            bx: p.x,
            by: B.y,
            bz: p.z,
            r: p.r,
          });
      }
    for (const l of def.links ?? []) {
      const a = this.floors.findIndex((f) => f.id === l.from),
        b = this.floors.findIndex((f) => f.id === l.to);
      if (a < 0 || b < 0 || a === b) continue;
      this.edges[a].push({
        to: b,
        jump: true,
        ax: l.a[0],
        ay: l.a[1],
        az: l.a[2],
        bx: l.b[0],
        by: l.b[1],
        bz: l.b[2],
        r: 0,
      });
    }
    // first steps, breadth first from every floor
    this.next = new Int16Array(n * n).fill(-1);
    const queue: number[] = [];
    for (let s = 0; s < n; s++) {
      const first = new Int16Array(n).fill(-1);
      const seen = new Uint8Array(n);
      seen[s] = 1;
      queue.length = 0;
      queue.push(s);
      for (let q = 0; q < queue.length; q++) {
        const a = queue[q];
        const es = this.edges[a];
        for (let k = 0; k < es.length; k++) {
          const b = es[k].to;
          if (seen[b]) continue;
          seen[b] = 1;
          first[b] = a === s ? k : first[a];
          queue.push(b);
        }
      }
      for (let b = 0; b < n; b++) this.next[s * n + b] = first[b];
    }
  }

  /** How far inside floor `f` the point is (negative: outside). */
  depth(f: number, x: number, z: number): number {
    const F = this.floors[f];
    let d = Infinity;
    for (let i = 0; i < F.n; i++) {
      const e = F.nx[i] * x + F.nz[i] * z - F.c[i];
      if (e < d) d = e;
    }
    return d;
  }

  /** Nearest point of floor `f` (kept `margin` inside its edges) to (x, z). */
  clamp(f: number, x: number, z: number, margin: number, out: { x: number; z: number }) {
    const F = this.floors[f];
    if (this.depth(f, x, z) < 0) {
      // outside: the nearest point of the outline
      let bd = Infinity,
        bx = x,
        bz = z;
      for (let i = 0; i < F.n; i++) {
        const j = (i + 1) % F.n;
        const ex = F.px[j] - F.px[i],
          ez = F.pz[j] - F.pz[i];
        const l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - F.px[i]) * ex + (z - F.pz[i]) * ez) / l2));
        const qx = F.px[i] + ex * t,
          qz = F.pz[i] + ez * t;
        const d = (qx - x) * (qx - x) + (qz - z) * (qz - z);
        if (d < bd) {
          bd = d;
          bx = qx;
          bz = qz;
        }
      }
      x = bx;
      z = bz;
    }
    // then in from the edges by the margin (a few rounds settle it in a corner)
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (let i = 0; i < F.n; i++) {
        const e = F.nx[i] * x + F.nz[i] * z - F.c[i];
        if (e < margin - 1e-9) {
          x += F.nx[i] * (margin - e);
          z += F.nz[i] * (margin - e);
          moved = true;
        }
      }
      if (!moved) break;
    }
    out.x = x;
    out.z = z;
  }

  /**
   * The floor a point belongs to: the one under it nearest in height, otherwise the nearest floor.
   * -1 when the fight has no floors.
   */
  locate(x: number, y: number, z: number): number {
    let best = -1,
      score = Infinity;
    for (let i = 0; i < this.floors.length; i++) {
      const F = this.floors[i];
      const d = this.depth(i, x, z);
      const dy = y - F.y;
      // standing on it or above it is best; a floor overhead is a poor match; outside costs its distance
      let s = dy >= -LEVEL ? dy : 4 - dy;
      if (d < 0) s += 8 - d * 2;
      if (s < score) {
        score = s;
        best = i;
      }
    }
    return best;
  }

  /** First step from floor `a` toward floor `b` (null: already there, or no way). */
  route(a: number, b: number): NavEdge | null {
    if (a < 0 || b < 0 || a === b) return null;
    const k = this.next[a * this.floors.length + b];
    return k < 0 ? null : this.edges[a][k];
  }

  /**
   * Keep a body on the floors: free on its own floor, through a portal, and on the floor beyond it
   * (which then becomes its floor). Returns the floor it is on now; `out.hit` says it was held back.
   */
  confine(
    f: number,
    x: number,
    z: number,
    margin: number,
    out: { x: number; z: number; hit: boolean },
  ): number {
    out.x = x;
    out.z = z;
    out.hit = false;
    if (f < 0) return f;
    if (this.depth(f, x, z) >= margin) return f;
    const es = this.edges[f];
    for (let k = 0; k < es.length; k++) {
      const e = es[k];
      if (e.jump) continue;
      if (this.depth(e.to, x, z) >= margin) return e.to;
      const dx = x - e.ax,
        dz = z - e.az;
      if (dx * dx + dz * dz <= e.r * e.r) return f;
    }
    this.clamp(f, x, z, margin, out);
    out.hit = Math.hypot(out.x - x, out.z - z) > 1e-4;
    return f;
  }

  /**
   * Push a body of radius `r` on floor `f` out of the cover standing there (to the nearest side).
   * Returns true when it was moved. `out` receives the position.
   */
  pushOut(f: number, x: number, z: number, r: number, out: { x: number; z: number }): boolean {
    out.x = x;
    out.z = z;
    if (f < 0) return false;
    const os = this.obstaclesOf[f];
    let moved = false;
    for (let k = 0; k < os.length; k++) {
      const o = os[k];
      // nearest point of the box to the centre; inside: out along the shallowest side
      const cx = Math.max(o.x0, Math.min(o.x1, out.x)),
        cz = Math.max(o.z0, Math.min(o.z1, out.z));
      const dx = out.x - cx,
        dz = out.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        out.x = cx + (dx / d) * r;
        out.z = cz + (dz / d) * r;
      } else {
        const l = out.x - o.x0,
          rt = o.x1 - out.x,
          b = out.z - o.z0,
          t = o.z1 - out.z;
        const m = Math.min(l, rt, b, t);
        if (m === l) out.x = o.x0 - r;
        else if (m === rt) out.x = o.x1 + r;
        else if (m === b) out.z = o.z0 - r;
        else out.z = o.z1 + r;
      }
      moved = true;
    }
    return moved;
  }

  /**
   * Steering round cover: the point to head for on the way from (x, z) to (tx, tz) on floor `f`
   * for a body of radius `r`. Straight there when the way is clear; otherwise the nearer way round
   * the first box in the way (past one of its corners, kept clear by the radius and a margin).
   * Returns false (and `out` = the target) when nothing is in the way.
   */
  steer(
    f: number,
    x: number,
    z: number,
    tx: number,
    tz: number,
    r: number,
    out: { x: number; z: number },
  ): boolean {
    out.x = tx;
    out.z = tz;
    if (f < 0) return false;
    const os = this.obstaclesOf[f];
    if (!os.length) return false;
    const m = r + 0.3;
    let first: Obstacle | null = null,
      ft = Infinity;
    // (a line that only grazes the grown box is clear: the push-out keeps the body off the cover)
    const g = r - 0.06;
    for (let k = 0; k < os.length; k++) {
      const o = os[k];
      const t = segBox(x, z, tx, tz, o.x0 - g, o.z0 - g, o.x1 + g, o.z1 + g);
      if (t < ft) {
        ft = t;
        first = o;
      }
    }
    if (!first) return false;
    // the corners of the grown box: of those reachable in a straight line, the one that makes the
    // shorter way to the target
    const o = first;
    let best = Infinity;
    for (let c = 0; c < 4; c++) {
      const cx = c & 1 ? o.x1 + m : o.x0 - m,
        cz = c & 2 ? o.z1 + m : o.z0 - m;
      // (not the corner it is standing at: from there it goes on to the next)
      if (Math.hypot(cx - x, cz - z) < 0.35) continue;
      if (segBox(x, z, cx, cz, o.x0 - g, o.z0 - g, o.x1 + g, o.z1 + g) < Infinity) continue;
      const len = Math.hypot(cx - x, cz - z) + Math.hypot(tx - cx, tz - cz);
      if (len < best) {
        best = len;
        out.x = cx;
        out.z = cz;
      }
    }
    if (best === Infinity) {
      // hemmed in (inside the grown box already): step straight out
      this.pushOut(f, x, z, m, out);
    }
    return true;
  }

  /** Is the straight way from (x, z) to (tx, tz) on floor `f` free of cover, for a body of radius `r`? */
  clearLine(f: number, x: number, z: number, tx: number, tz: number, r: number): boolean {
    if (f < 0) return true;
    const os = this.obstaclesOf[f];
    for (let k = 0; k < os.length; k++) {
      const o = os[k];
      if (segBox(x, z, tx, tz, o.x0 - r, o.z0 - r, o.x1 + r, o.z1 + r) < Infinity) return false;
    }
    return true;
  }

  /** Keep a flyer inside the air box (no-op without one). Returns true when it was held back. */
  confineAir(p: { x: number; y: number; z: number }, margin: number): boolean {
    const a = this.air;
    if (!a) return false;
    const x = Math.min(a[1][0] - margin, Math.max(a[0][0] + margin, p.x)),
      y = Math.min(a[1][1] - margin, Math.max(a[0][1] + margin, p.y)),
      z = Math.min(a[1][2] - margin, Math.max(a[0][2] + margin, p.z));
    const hit = x !== p.x || y !== p.y || z !== p.z;
    p.x = x;
    p.y = y;
    p.z = z;
    return hit;
  }
}

/**
 * The one place a floor's outline is put in order. Authors may give a floor in either winding (the
 * contract's "counter-clockwise" is seen from above, which is clockwise in plain (x, z)
 * coordinates, and a bent or mirrored zone flips it), may repeat the first vertex at the end, and
 * may leave repeated or collinear vertices. What comes back has none of those and runs with a
 * positive shoelace area in (x, z): every edge's inward side is its left (-ez, ex).
 * Fewer than three distinct corners: an empty outline.
 */
export function normaliseFloor(poly: readonly (readonly [number, number])[]): [number, number][] {
  const pts: [number, number][] = [];
  for (const p of poly) {
    const q = pts[pts.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > 1e-6 || Math.abs(q[1] - p[1]) > 1e-6) pts.push([p[0], p[1]]);
  }
  while (
    pts.length > 1 &&
    Math.abs(pts[0][0] - pts[pts.length - 1][0]) < 1e-6 &&
    Math.abs(pts[0][1] - pts[pts.length - 1][1]) < 1e-6
  )
    pts.pop();
  // drop corners that are not corners (on the line between their neighbours)
  for (let i = 0; pts.length >= 3 && i < pts.length;) {
    const a = pts[(i + pts.length - 1) % pts.length],
      b = pts[i],
      c = pts[(i + 1) % pts.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-9) pts.splice(i, 1);
    else i++;
  }
  if (pts.length < 3) return [];
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area < 0 ? pts.reverse() : pts;
}

/** Where the segment (x, z) → (tx, tz) first enters the box, as a fraction 0..1; Infinity: it does not. */
function segBox(
  x: number,
  z: number,
  tx: number,
  tz: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
) {
  const dx = tx - x,
    dz = tz - z;
  let t0 = 0,
    t1 = 1;
  for (let k = 0; k < 2; k++) {
    const p = k ? z : x,
      d = k ? dz : dx,
      lo = k ? z0 : x0,
      hi = k ? z1 : x1;
    if (Math.abs(d) < 1e-9) {
      if (p <= lo || p >= hi) return Infinity;
      continue;
    }
    let a = (lo - p) / d,
      b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 >= t1) return Infinity;
  }
  return t0;
}

function makeFloor(
  index: number,
  id: string,
  y: number,
  poly: readonly (readonly [number, number])[],
): Floor {
  const pts = normaliseFloor(poly);
  const n = pts.length;
  const F: Floor = {
    index,
    id,
    y,
    n,
    px: new Float64Array(n),
    pz: new Float64Array(n),
    nx: new Float64Array(n),
    nz: new Float64Array(n),
    c: new Float64Array(n),
    cx: 0,
    cz: 0,
  };
  for (let i = 0; i < n; i++) {
    F.px[i] = pts[i][0];
    F.pz[i] = pts[i][1];
    F.cx += pts[i][0] / n;
    F.cz += pts[i][1] / n;
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ex = F.px[j] - F.px[i],
      ez = F.pz[j] - F.pz[i];
    const l = Math.hypot(ex, ez) || 1;
    // the inward normal of a counter-clockwise edge is its left-hand side
    F.nx[i] = -ez / l;
    F.nz[i] = ex / l;
    F.c[i] = F.nx[i] * F.px[i] + F.nz[i] * F.pz[i];
  }
  return F;
}

/** Where floor A meets floor B (grown by TOUCH): the centre and radius of the way across, or null. */
function portal(A: Floor, B: Floor): { x: number; z: number; r: number } | null {
  let xs: number[] = [],
    zs: number[] = [];
  for (let i = 0; i < A.n; i++) {
    xs.push(A.px[i]);
    zs.push(A.pz[i]);
  }
  // clip A by each of B's edges (Sutherland–Hodgman)
  for (let e = 0; e < B.n && xs.length; e++) {
    const nx = B.nx[e],
      nz = B.nz[e],
      c = B.c[e] - TOUCH;
    const ox: number[] = [],
      oz: number[] = [];
    for (let i = 0; i < xs.length; i++) {
      const j = (i + 1) % xs.length;
      const di = nx * xs[i] + nz * zs[i] - c,
        dj = nx * xs[j] + nz * zs[j] - c;
      if (di >= 0) {
        ox.push(xs[i]);
        oz.push(zs[i]);
      }
      if (di >= 0 !== dj >= 0) {
        const t = di / (di - dj);
        ox.push(xs[i] + (xs[j] - xs[i]) * t);
        oz.push(zs[i] + (zs[j] - zs[i]) * t);
      }
    }
    xs = ox;
    zs = oz;
  }
  if (xs.length < 3) return null;
  let area = 0,
    cx = 0,
    cz = 0;
  for (let i = 0; i < xs.length; i++) {
    const j = (i + 1) % xs.length;
    const w = xs[i] * zs[j] - xs[j] * zs[i];
    area += w;
    cx += (xs[i] + xs[j]) * w;
    cz += (zs[i] + zs[j]) * w;
  }
  if (Math.abs(area) < 0.04) return null;
  cx /= 3 * area;
  cz /= 3 * area;
  // the widest circle about the centre that stays in the overlap, but never a pinhole
  let r = Infinity;
  for (let i = 0; i < xs.length; i++) {
    const j = (i + 1) % xs.length;
    const ex = xs[j] - xs[i],
      ez = zs[j] - zs[i];
    const l = Math.hypot(ex, ez);
    if (l < 1e-6) continue;
    const d = Math.abs((cx - xs[i]) * ez - (cz - zs[i]) * ex) / l;
    if (d < r) r = d;
  }
  return { x: cx, z: cz, r: Math.max(0.7, Math.min(2.5, r)) };
}

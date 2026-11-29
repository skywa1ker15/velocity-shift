/**
 * A scripted runner's line (Sable's chase): a polyline of authored points with a move tag on each
 * stretch, measured by distance along it. Pure: sampling a distance always gives the same point.
 *
 * Tags on a point apply to the stretch that starts there: 'j' a jump (an arc to the next point),
 * 'w' a wall-run, 's' a slide, 'wait' a pause at the point, 'cp' a section start, 'end' the last
 * point (she waits there), 'fire:<event>' a level event fired as she passes. Tags combine with '+'.
 */
import type { V3 } from '../../core/math';

export interface LinePoint {
  x: number;
  y: number;
  z: number;
  tags: string[];
  /** Distance along the line at this point. */
  s: number;
}

export class ChaseLine {
  readonly pts: LinePoint[];
  readonly length: number;

  constructor(raw: readonly (readonly [number, number, number, string?])[]) {
    const pts: LinePoint[] = [];
    let s = 0;
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i];
      if (i > 0) {
        const p = pts[i - 1];
        s += Math.hypot(r[0] - p.x, r[1] - p.y, r[2] - p.z);
      }
      pts.push({ x: r[0], y: r[1], z: r[2], tags: r[3] ? r[3].split('+') : [], s });
    }
    this.pts = pts;
    this.length = s;
  }

  /** The stretch that contains distance s (index of its first point). */
  segment(s: number): number {
    const p = this.pts;
    if (s <= 0) return 0;
    let lo = 0,
      hi = p.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (p[m].s <= s) lo = m;
      else hi = m;
    }
    return Math.min(lo, p.length - 2);
  }

  has(i: number, tag: string): boolean {
    return this.pts[i]?.tags.includes(tag) ?? false;
  }

  /** The point at distance s; a jump stretch rises in an arc over its straight line. */
  at(s: number, out: V3): V3 {
    const p = this.pts;
    if (p.length === 1) {
      out.x = p[0].x;
      out.y = p[0].y;
      out.z = p[0].z;
      return out;
    }
    const sc = Math.max(0, Math.min(this.length, s));
    const i = this.segment(sc);
    const a = p[i],
      b = p[i + 1];
    const len = b.s - a.s;
    const k = len > 1e-6 ? (sc - a.s) / len : 1;
    out.x = a.x + (b.x - a.x) * k;
    out.y = a.y + (b.y - a.y) * k;
    out.z = a.z + (b.z - a.z) * k;
    if (a.tags.includes('j')) out.y += 4 * jumpHeight(a, b) * k * (1 - k);
    return out;
  }

  /**
   * The distance along the line nearest to a point, searched from `from - back` to `from + ahead`
   * (so a line that doubles back on itself is followed, not jumped across). Height counts double.
   */
  project(x: number, y: number, z: number, from: number, back = 30, ahead = 80): number {
    const p = this.pts;
    let best = from,
      bd = Infinity;
    const lo = Math.max(0, from - back),
      hi = Math.min(this.length, from + ahead);
    for (let i = this.segment(lo); i < p.length - 1 && p[i].s <= hi; i++) {
      const a = p[i],
        b = p[i + 1];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z;
      const l2 = dx * dx + dy * dy + dz * dz;
      let k = l2 > 1e-9 ? ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l2 : 0;
      k = Math.max(0, Math.min(1, k));
      const qx = a.x + dx * k - x,
        qy = a.y + dy * k - y,
        qz = a.z + dz * k - z;
      const d = qx * qx + 4 * qy * qy + qz * qz;
      const s = a.s + (b.s - a.s) * k;
      if (d < bd && s >= lo && s <= hi) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
}

/** How high a jump between two points arcs over their straight line (m). */
export function jumpHeight(a: { x: number; z: number; y: number }, b: { x: number; z: number; y: number }) {
  const h = Math.hypot(b.x - a.x, b.z - a.z);
  return Math.min(3.2, 0.7 + h * 0.12) + Math.max(0, (b.y - a.y) * 0.35);
}

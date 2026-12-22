/**
 * Clearance: where visual-only geometry may go without touching anything the player can reach.
 *
 * Built from a level's data: every solid, decoration, entity (with its whole travel), breakable,
 * checkpoint, volume and the autopilot's racing line (a tube the player's body sweeps). Queries
 * answer "how deep can I hang structure under this footprint" and "is this box free".
 */
import * as THREE from 'three';
import type { LevelData } from '../levels/types';
import type { Aabb } from './kit';

export interface Box3 {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** Caller-defined tag (e.g. "solid:12") so a query can ignore its own source. */
  tag?: string;
  /**
   * A ring (at any rotation, spinning or not) only occupies a spherical shell around its centre:
   * the box above is its bound, and this refines the test.
   */
  shell?: { x: number; y: number; z: number; rIn: number; rOut: number };
}

/** Does box q (grown by m) touch the shell? Nearest and farthest box points against both radii. */
function hitsShell(sh: NonNullable<Box3['shell']>, q: Box3, m: number) {
  const nx = Math.max(q.x0 - m - sh.x, 0, sh.x - q.x1 - m),
    ny = Math.max(q.y0 - m - sh.y, 0, sh.y - q.y1 - m),
    nz = Math.max(q.z0 - m - sh.z, 0, sh.z - q.z1 - m);
  const near = Math.hypot(nx, ny, nz);
  const fx = Math.max(Math.abs(q.x0 - m - sh.x), Math.abs(q.x1 + m - sh.x)),
    fy = Math.max(Math.abs(q.y0 - m - sh.y), Math.abs(q.y1 + m - sh.y)),
    fz = Math.max(Math.abs(q.z0 - m - sh.z), Math.abs(q.z1 + m - sh.z));
  const far = Math.hypot(fx, fy, fz);
  return near < sh.rOut && far > sh.rIn;
}

const _v = new THREE.Vector3();
const _e = new THREE.Euler();
/**
 * Bound of a box: exact for a known rotation (quaternion or euler), the sphere of its
 * half-diagonal when it may turn freely (`spins`).
 */
const rotBound = (
  p: readonly number[],
  s: readonly number[],
  rot: { q?: readonly number[]; r?: readonly number[]; spins?: boolean } | null,
  tag?: string,
): Box3 => {
  if (rot?.spins) {
    const r = Math.hypot(s[0], s[1], s[2]) / 2;
    return { x0: p[0] - r, x1: p[0] + r, y0: p[1] - r, y1: p[1] + r, z0: p[2] - r, z1: p[2] + r, tag };
  }
  const q = rot?.q
    ? new THREE.Quaternion(rot.q[0], rot.q[1], rot.q[2], rot.q[3])
    : rot?.r
      ? new THREE.Quaternion().setFromEuler(_e.set(rot.r[0], rot.r[1], rot.r[2], 'XYZ'))
      : null;
  if (!q)
    return {
      x0: p[0] - s[0] / 2,
      x1: p[0] + s[0] / 2,
      y0: p[1] - s[1] / 2,
      y1: p[1] + s[1] / 2,
      z0: p[2] - s[2] / 2,
      z1: p[2] + s[2] / 2,
      tag,
    };
  const b: Box3 = {
    x0: Infinity,
    y0: Infinity,
    z0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
    z1: -Infinity,
    tag,
  };
  for (let i = 0; i < 8; i++) {
    _v.set(
      ((i & 1) - 0.5) * s[0],
      (((i >> 1) & 1) - 0.5) * s[1],
      (((i >> 2) & 1) - 0.5) * s[2],
    ).applyQuaternion(q);
    b.x0 = Math.min(b.x0, p[0] + _v.x);
    b.x1 = Math.max(b.x1, p[0] + _v.x);
    b.y0 = Math.min(b.y0, p[1] + _v.y);
    b.y1 = Math.max(b.y1, p[1] + _v.y);
    b.z0 = Math.min(b.z0, p[2] + _v.z);
    b.z1 = Math.max(b.z1, p[2] + _v.z);
  }
  return b;
};

export class Clearance {
  readonly boxes: Box3[] = [];
  private cell = 32;
  private grid = new Map<string, number[]>();

  add(b: Box3) {
    const i = this.boxes.length;
    this.boxes.push(b);
    const c = this.cell;
    for (let x = Math.floor(b.x0 / c); x <= Math.floor(b.x1 / c); x++)
      for (let z = Math.floor(b.z0 / c); z <= Math.floor(b.z1 / c); z++) {
        const k = x + ',' + z;
        let l = this.grid.get(k);
        if (!l) this.grid.set(k, (l = []));
        l.push(i);
      }
  }

  private near(x0: number, z0: number, x1: number, z1: number): Set<number> {
    const out = new Set<number>();
    const c = this.cell;
    for (let x = Math.floor(x0 / c); x <= Math.floor(x1 / c); x++)
      for (let z = Math.floor(z0 / c); z <= Math.floor(z1 / c); z++) {
        const l = this.grid.get(x + ',' + z);
        if (l) for (const i of l) out.add(i);
      }
    return out;
  }

  /** True when the box (grown by `margin`) touches nothing except boxes tagged in `ignore`. */
  free(q: Box3, margin = 0, ignore?: Set<string>): boolean {
    for (const i of this.near(q.x0 - margin, q.z0 - margin, q.x1 + margin, q.z1 + margin)) {
      const b = this.boxes[i];
      if (ignore && b.tag && ignore.has(b.tag)) continue;
      if (
        b.x0 < q.x1 + margin &&
        b.x1 > q.x0 - margin &&
        b.y0 < q.y1 + margin &&
        b.y1 > q.y0 - margin &&
        b.z0 < q.z1 + margin &&
        b.z1 > q.z0 - margin &&
        (!b.shell || hitsShell(b.shell, q, margin))
      )
        return false;
    }
    return true;
  }

  /**
   * How far below `yTop` the footprint [x0,x1]×[z0,z1] is free (up to `max`), keeping `margin`
   * from everything else sideways and `vmargin` (default: margin) above and below.
   */
  depthBelow(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    yTop: number,
    max: number,
    margin: number,
    ignore?: Set<string>,
    vmargin = margin,
  ) {
    let depth = max;
    const shells: Box3[] = [];
    for (const i of this.near(x0 - margin, z0 - margin, x1 + margin, z1 + margin)) {
      const b = this.boxes[i];
      if (ignore && b.tag && ignore.has(b.tag)) continue;
      if (b.shell) {
        shells.push(b);
        continue;
      }
      if (b.x0 >= x1 + margin || b.x1 <= x0 - margin || b.z0 >= z1 + margin || b.z1 <= z0 - margin) continue;
      if (b.y0 >= yTop + vmargin) continue; // wholly above
      if (b.y1 > yTop - vmargin) return 0; // already level with the top
      depth = Math.min(depth, yTop - b.y1 - vmargin);
    }
    // rings: shrink the hang until it clears every shell
    for (const b of shells) {
      while (
        depth > 0.3 &&
        hitsShell(b.shell!, { x0, z0, x1, z1, y0: yTop - depth, y1: yTop }, Math.max(margin, vmargin))
      )
        depth *= 0.7;
      if (depth <= 0.3) return 0;
    }
    return Math.max(0, depth);
  }

  /** Every box that touches `a` (diagnostics and tests). */
  hits(a: Aabb, margin = 0, ignore?: Set<string>): Box3[] {
    const out: Box3[] = [];
    for (const i of this.near(a.min[0] - margin, a.min[2] - margin, a.max[0] + margin, a.max[2] + margin)) {
      const b = this.boxes[i];
      if (ignore && b.tag && ignore.has(b.tag)) continue;
      if (
        b.x0 < a.max[0] + margin &&
        b.x1 > a.min[0] - margin &&
        b.y0 < a.max[1] + margin &&
        b.y1 > a.min[1] - margin &&
        b.z0 < a.max[2] + margin &&
        b.z1 > a.min[2] - margin &&
        (!b.shell ||
          hitsShell(
            b.shell,
            { x0: a.min[0], y0: a.min[1], z0: a.min[2], x1: a.max[0], y1: a.max[1], z1: a.max[2] },
            margin,
          ))
      )
        out.push(b);
    }
    return out;
  }
}

/**
 * Everything in a level that visual-only geometry must keep clear of. Decor with an index in
 * `skipDecor` (pieces the caller is replacing) is left out.
 */
export function levelClearance(data: LevelData, skipDecor: Set<number> = new Set()): Clearance {
  const c = new Clearance();
  data.solids.forEach((s, i) => c.add(rotBound(s.p, s.s, s, 'solid:' + i)));
  data.decor.forEach((d, i) => {
    if (skipDecor.has(i)) return;
    if (d.shape === 'ring') {
      // radius s[0], tube s[1]: whatever its rotation or spin, it stays in this shell
      const R = d.s[0],
        t = d.s[1] + 0.5;
      c.add({
        x0: d.p[0] - R - t,
        x1: d.p[0] + R + t,
        y0: d.p[1] - R - t,
        y1: d.p[1] + R + t,
        z0: d.p[2] - R - t,
        z1: d.p[2] + R + t,
        tag: 'decor:' + i,
        shell: { x: d.p[0], y: d.p[1], z: d.p[2], rIn: Math.max(0, R - t), rOut: R + t },
      });
      return;
    }
    // pillars and orbs are built scaled from unit shapes; a shard is a diamond: all fit their box
    c.add(rotBound(d.p, d.s, { r: d.r, spins: !!d.spin }, 'decor:' + i));
  });
  for (const e of data.entities as unknown as {
    type: string;
    p?: number[];
    s?: number[];
    r?: number[];
    path?: number[][];
    mode?: string;
    parts?: { p: number[]; s: number[] }[];
    steps?: { move?: number[] }[];
    fall?: number;
  }[]) {
    if (e.s && e.path) {
      // a mover covers every point between its waypoints, not just the waypoints
      const path = e.path;
      const segs = e.mode === 'loop' ? path.length : path.length - 1;
      if (path.length === 1) c.add(rotBound(path[0], e.s, null, 'entity'));
      for (let k = 0; k < segs; k++) {
        const a = path[k],
          b = path[(k + 1) % path.length];
        const n = Math.max(
          1,
          Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / Math.max(1, Math.min(...e.s))),
        );
        for (let j = 0; j <= n; j++) {
          const t = j / n;
          c.add(
            rotBound(
              [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
              e.s,
              null,
              'entity',
            ),
          );
        }
      }
    }
    if (e.p && e.parts) {
      // a rotator or structure can sweep its parts anywhere round its pivot
      let r = 0;
      for (const part of e.parts) r = Math.max(r, Math.hypot(...part.p) + Math.hypot(...part.s) / 2);
      // a structure can also travel (its steps' moves add up) and fall away at the end
      let mx = 0,
        my = 0,
        mz = 0;
      const at = [[0, 0, 0]];
      for (const st of e.steps ?? []) {
        if (!st.move) continue;
        mx += st.move[0];
        my += st.move[1];
        mz += st.move[2];
        at.push([mx, my, mz]);
      }
      if (e.fall) at.push([mx, my - e.fall, mz]);
      for (const o of at)
        c.add(rotBound([e.p[0] + o[0], e.p[1] + o[1], e.p[2] + o[2]], [r * 2, r * 2, r * 2], null, 'entity'));
    } else if (e.p && e.s) {
      // gravity volumes and fields: the player may stand on any face in there, so keep well away
      const grow = e.type === 'field' || e.type === 'gravity' ? 6 : 0;
      c.add(rotBound(e.p, [e.s[0] + grow * 2, e.s[1] + grow * 2, e.s[2] + grow * 2], { r: e.r }, 'entity'));
    }
  }
  // ground breakables stand on their floor (p is the floor height); hanging ones are centred on p
  for (const b of data.breakables)
    c.add(
      b.ground !== undefined
        ? {
            x0: b.p[0] - 1.5,
            x1: b.p[0] + 1.5,
            y0: b.p[1] - 0.2,
            y1: b.p[1] + 4,
            z0: b.p[2] - 1.5,
            z1: b.p[2] + 1.5,
            tag: 'breakable',
          }
        : rotBound(b.p, [3, 4, 3], null, 'breakable'),
    );
  // checkpoints and the racing line sit on floors: they reach up from the feet, not down
  for (const k of data.checkpoints)
    c.add(rotBound([k.p[0], k.p[1] + 3.1, k.p[2]], [8, 6, 8], null, 'checkpoint'));
  for (const v of [...data.triggers, ...data.shortcuts, ...data.prompts])
    c.add(rotBound(v.p, v.s, null, 'volume'));
  c.add(rotBound(data.finish.p, data.finish.s, null, 'volume'));
  for (const k of data.collectibles) c.add(rotBound(k.p, [2, 2, 2], null, 'item'));
  for (const v of data.space ?? []) c.add(rotBound(v.p, v.s, null, 'space'));
  // the racing line: a 3 m wide, 4.5 m tall tube around each autopilot point, and between points
  const bot = data.bot;
  for (let i = 0; i < bot.length; i++) {
    const a = bot[i].p;
    c.add({
      x0: a[0] - 1.5,
      x1: a[0] + 1.5,
      y0: a[1] - 0.3,
      y1: a[1] + 3,
      z0: a[2] - 1.5,
      z1: a[2] + 1.5,
      tag: 'line',
    });
    const b = bot[i + 1]?.p;
    if (!b) continue;
    const n = Math.min(40, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const x = a[0] + (b[0] - a[0]) * t,
        y = a[1] + (b[1] - a[1]) * t,
        z = a[2] + (b[2] - a[2]) * t;
      c.add({ x0: x - 1.5, x1: x + 1.5, y0: y - 0.3, y1: y + 3, z0: z - 1.5, z1: z + 1.5, tag: 'line' });
    }
  }
  return c;
}

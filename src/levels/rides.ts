/**
 * Rides: sections that carry the runner (grind rails, bounce pads, swinging bars).
 *
 * Laid through a `Course` (levels/sections.ts), and to the same rules: each starts on a floor with a
 * checkpoint, ends on one at least 10 m long, and its line asks only for moves the runner always has.
 * What carries or throws the runner is an entity (entities/Entities.ts: Rail, JumpPad, Swing), and
 * its throws are aimed, so an upgraded or sprinting runner comes down in the same place as a plain one.
 */
import type { LevelBuilder } from './LevelBuilder';
import type { MatId } from './types';
import type { Vec3Tuple } from '../core/math';
import { SWING } from '../entities/Entities';

/** What a section needs of the course laying it: the cursor, its materials, its line. */
export interface Lay {
  b: LevelBuilder;
  x: number;
  y: number;
  z: number;
  base: MatId;
  alt: MatId;
  pt(dx: number, dy: number, z: number, act?: string, r?: number): void;
  cp(z: number): void;
}

/** A chevron lying at height `y`, pointing toward (dx, dz); half a metre a side per unit of `k`. */
function chevron(b: LevelBuilder, x: number, y: number, z: number, dx: 1 | 0 | -1, k = 1) {
  for (const s of [-1, 1]) {
    // (each arm runs back and out from the point)
    const yaw = dx ? (dx * Math.PI) / 2 + s * 0.7 : s * 0.7;
    b.decor(
      'box',
      [x - Math.sin(yaw) * 0.45 * k, y, z - Math.cos(yaw) * 0.45 * k],
      [0.18 * k, 0.05, 1 * k],
      'accent',
      { glow: 1, r: [0, yaw, 0] },
    );
  }
}

/** The landing after a ride: a floor, a lit edge to come down past, and chevrons on from it. */
function landing(l: Lay, x: number, y: number, z: number, len: number, w = 12) {
  l.b.plat(x, y, z + len / 2, w, len, { mat: l.base });
  l.b.strip([x, y + 0.03, z + 0.4], [w - 1.2, 0.05, 0.3], 1);
  for (const dz of [2.6, 4]) chevron(l.b, x, y + 0.03, z + dz, 0, 1.3);
}

// ===== grind rails ===========================================================================

/** Between the two lines of a course that switches rails, and how long both run side by side. */
const RAIL_STEP = 2.6;
const RAIL_SHARED = 15;

/**
 * Rails over a drop. The first one starts on the floor, so running along the lit line is enough to
 * be on it. `n` rails: each ends in the air beside the next, and the runner hops across. With `auto`
 * the end of a rail does the hop by itself (the first ones met); without it, it is up to the runner.
 */
export function layRails(l: Lay, n: number, span: number, wave: number, side: 1 | -1, auto: boolean): number {
  const { b, x, y } = l;
  const edge = l.z + 16;
  const far = edge + span;
  b.plat(x, y, l.z + 8, 12, 16, { mat: l.base });
  l.cp(l.z + 4);
  landing(l, x, y, far, 18);

  const z0 = l.z + 12,
    z1 = far + 1.2;
  // the line all of them follow: up off the floor, then swells and slow swerves, level at both ends
  const total = z1 - z0;
  const env = (z: number) => Math.min(1, Math.max(0, Math.min((z - edge) / 8, (far - z) / 8)));
  const lift = (z: number) => 0.15 + 0.35 * Math.min(1, (z - z0) / 4);
  const waves = Math.max(1, Math.round(span / 26));
  const line = (z: number, off: number): Vec3Tuple => {
    const u = ((z - edge) / span) * Math.PI * 2 * waves;
    return [
      x + off + side * Math.sin(u / 2) * wave * env(z),
      y + lift(z) - (1 - Math.cos(u)) * 0.45 * env(z),
      z,
    ];
  };
  const len = (total + RAIL_SHARED * (n - 1)) / n;
  const offs = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i % 2 ? 1 : -1) * side * (RAIL_STEP / 2)));
  const rail = (i: number) => {
    const steps = Math.round(len / 1.5);
    return Array.from({ length: steps + 1 }, (_, k) =>
      line(z0 + i * (len - RAIL_SHARED) + (len * k) / steps, offs[i]),
    );
  };
  for (let i = 0; i < n; i++) {
    const a = z0 + i * (len - RAIL_SHARED),
      e = a + len;
    const pts = rail(i);
    let lo = Infinity,
      hi = -Infinity;
    for (const q of pts) {
      lo = Math.min(lo, q[1]);
      hi = Math.max(hi, q[1]);
    }
    const more = i < n - 1;
    b.entity({
      type: 'rail',
      p: [x + offs[i], (lo + hi) / 2 + 0.6, (a + e) / 2],
      // (the box the runner's middle must be in to be caught at all)
      s: [2 * wave + 3.6, hi - lo + 4, len + 3],
      pts,
      ...(more
        ? {
            across: { step: [offs[i + 1] - offs[i], 0, 0], pts: rail(i + 1), from: len - RAIL_SHARED + 1.5 },
            auto,
          }
        : {}),
    });
    // what holds it up: slim posts out of the drop, clear of the runner's feet
    for (let z = Math.max(a, edge) + 4; z < Math.min(e, far) - 1; z += 11) {
      const q = line(z, offs[i]);
      b.decor('box', [q[0], q[1] - 7.4, z], [0.34, 14, 0.34], 'dark');
      b.decor('box', [q[0], q[1] - 0.5, z], [0.9, 0.2, 0.5], 'dark');
    }
    if (!more) continue;
    // arrows over the gap between the two, pointing across, for as long as the next is in reach
    const dir = Math.sign(offs[i + 1] - offs[i]) as 1 | -1;
    for (const dz of [3, 6, 9]) {
      const q = line(e - RAIL_SHARED + dz, (offs[i] + offs[i + 1]) / 2);
      chevron(b, q[0], q[1] - 0.15, q[2], dir, 1);
    }
  }
  // the lit line on the floor that runs into the first rail
  b.strip([x + offs[0], y + 0.03, l.z + 7.5], [0.3, 0.05, 8], 1);

  // the line: a point every so often, the hop off each rail, and where it comes down on the next
  const at = (i: number, z: number, act?: string) => {
    const q = line(z, offs[i]);
    l.pt(q[0] - x, q[1] - y, z, act, 1.4);
  };
  l.pt(offs[0], 0, l.z + 9);
  let on = edge + 2;
  for (let i = 0; i < n; i++) {
    const hop = i < n - 1 ? z0 + i * (len - RAIL_SHARED) + len - RAIL_SHARED + 3 : far;
    for (let z = on; z < hop - 3; z += 10) at(i, z);
    if (i < n - 1) at(i, hop, 'hop');
    on = hop + 9;
  }
  l.pt(0, 0.3, far + 0.5, undefined, 2);
  l.pt(0, 0, far + 15);
  return far + 18;
}

// ===== bounce pads ===========================================================================

/**
 * A chain of bounce pads over a drop: a wide one at the edge of the floor, `n` floating ones, and a
 * landing `rise` metres up. Each throws the runner in the same arc, down onto the middle of the next.
 */
export function layBounce(l: Lay, n: number, rise: number, size: number, weave: number): [number, number] {
  const { b, x, y } = l;
  const UP = 14.5,
    STEP = 14;
  b.plat(x, y, l.z + 7, 12, 14, { mat: l.base });
  l.cp(l.z + 4);
  const at: Vec3Tuple[] = [[x, y, l.z + 11.7]];
  for (let i = 1; i <= n; i++)
    at.push([x + (i % 2 ? 1 : -1) * weave, y + (rise * i) / (n + 1), l.z + 11.7 + STEP * i]);
  const deck = at[n][2] + STEP - 5;
  const top = y + rise;
  at.push([x, top, deck + 5]);
  for (let i = 0; i <= n; i++) {
    const [px, py, pz] = at[i],
      to = at[i + 1];
    const w = i ? size : 8,
      d = i ? size : 4;
    if (i) {
      b.plat(px, py - 0.12, pz, size, size, { mat: l.alt, dress: false });
      b.decor('shard', [px, py - 2.6, pz], [size * 0.36, 2.4, size * 0.36], 'dark');
      l.pt(px - x, py - y, pz, undefined, 1.8);
    } else l.pt(0, 0, pz - 2.4);
    b.entity({ type: 'jumppad', p: [px, py + 0.8, pz], s: [w, 1.6, d], v: [0, UP, 0], to: [...to] });
    // a hoop at the top of the arc: go up through it, and the next pad is right below
    const g = 28;
    const over = UP / g;
    const peak = (UP * UP) / (2 * g);
    const all = over + Math.sqrt((2 * (peak - (to[1] - py))) / (g * 1.6));
    const k = over / all;
    b.ring(
      px + (to[0] - px) * k,
      py + peak + 1,
      pz + (to[2] - pz) * k,
      2.5,
      0.14,
      [0, 0, 0],
      [0, 0, 0],
      'accent',
      1,
    );
  }
  landing(l, x, top, deck, 18);
  l.pt(0, rise, deck + 5, undefined, 2);
  l.pt(0, rise, deck + 15);
  return [deck + 18, top];
}

// ===== swinging bars =========================================================================

/**
 * Bars over a drop: jump at the first, and each swing throws the runner to the next (on a jump, or by
 * itself at the top). `weave` sets them to either side of the lane in turn.
 */
export function laySwings(l: Lay, n: number, step: number, weave: number): number {
  const { b, x, y } = l;
  const edge = l.z + 16;
  const ROPE = 3.2,
    WIDTH = 2.6;
  /** The feet of a runner hanging straight down, over the floor. */
  const FEET = 0.6;
  const beam = y + FEET + ROPE + SWING.hang;
  b.plat(x, y, l.z + 8, 12, 16, { mat: l.base });
  l.cp(l.z + 4);
  // the line to jump from, and the way it points
  b.strip([x, y + 0.03, edge - 0.5], [10.8, 0.05, 0.3], 1);
  for (const dz of [3, 4.4]) chevron(b, x, y + 0.03, edge - dz, 0, 1.3);
  l.pt(0, 0, edge - 1.2, 'j', 0.6);

  // (the first is near enough for a tired runner, out of stamina, to reach)
  const zs = Array.from({ length: n }, (_, i) => edge + 4.2 + i * step);
  const xs = zs.map((_, i) => (i ? (i % 2 ? 1 : -1) * weave : 0));
  const far = zs[n - 1] + 8.5;
  zs.forEach((z, i) => {
    const last = i === n - 1;
    b.entity({
      type: 'swing',
      p: [x + xs[i], beam, z],
      s: [WIDTH + 1.6, 2 * (ROPE + SWING.hang), 2 * (ROPE + 1.2)],
      rope: ROPE,
      width: WIDTH,
      dir: [0, 0, 1],
      to: last ? [x, y, far + 4] : [x + xs[i + 1], y + FEET + 0.4, zs[i + 1] - 1.4],
    });
    // the frame it hangs from: two posts out of the drop and a lit beam
    for (const s of [-1, 1]) {
      b.decor('box', [x + xs[i] + s * 3.4, beam - 9, z], [0.6, 19, 0.6], 'dark');
      b.decor('box', [x + xs[i] + s * 2.9, beam + 0.05, z], [1.4, 0.7, 0.8], l.alt);
    }
    b.decor('box', [x + xs[i], beam + 0.15, z], [7.6, 0.4, 0.5], 'dark');
    b.decor('box', [x + xs[i], beam - 0.1, z - 0.27], [5.6, 0.08, 0.06], 'accent', { glow: 1 });
    l.pt(xs[i], FEET, z, undefined, 2.5);
  });
  landing(l, x, y, far, 18);
  l.pt(0, 0, far + 4, undefined, 2);
  l.pt(0, 0, far + 15);
  return far + 18;
}

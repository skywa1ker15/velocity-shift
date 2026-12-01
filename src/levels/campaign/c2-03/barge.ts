/**
 * 2-3 FERRYMAN'S RUN — Bram's barges and the canal they run on.
 *
 * A barge is a moving floor: a long deck with a wheelhouse at its stern (both movers on the same
 * path and speed, so they travel as one). It waits at its mooring until the runner steps aboard
 * (a trigger on its deck fires `<id>-go`), then runs its course once at `speed`.
 */
import type { Vec3Tuple } from '../../../core/math';
import { canal, gaslamp, piles } from '../../kit/maren';
import type { Zone } from '../../kit/zone';

export interface BargeOpts {
  id: string;
  /** Where the deck's top is at each point of its course (the first is its mooring). */
  path: Vec3Tuple[];
  speed: number;
  /** Deck length and width (default 12 x 4.6). */
  len?: number;
  w?: number;
  /** Starts on this event instead of its own boarding trigger. */
  on?: string;
}

/** A barge: returns the event that starts it. */
export function barge(zn: Zone, o: BargeOpts): string {
  const b = zn.b;
  const len = o.len ?? 12,
    w = o.w ?? 4.6;
  const go = o.on ?? `${o.id}-go`;
  const deck = o.path.map((p): Vec3Tuple => [p[0], p[1] - 0.45, p[2]]);
  b.entity({
    type: 'mover',
    id: `${o.id}-deck`,
    on: go,
    s: [w, 0.9, len],
    path: deck,
    speed: o.speed,
    mode: 'once',
    mat: 'alt',
    ride: true,
  });
  // the wheelhouse aft on the starboard side (the deck stays clear from stern to bow on the other)
  const house = o.path.map((p): Vec3Tuple => [p[0] + w / 2 - 0.95, p[1] + 1.1, p[2] - len / 2 + 2.6]);
  b.entity({
    type: 'mover',
    id: `${o.id}-house`,
    on: go,
    s: [1.7, 2.2, 2.6],
    path: house,
    speed: o.speed,
    mode: 'once',
    mat: 'dark',
    ride: true,
  });
  if (!o.on) {
    const [x, y, z] = o.path[0];
    b.trigger([x, y + 1, z], [w - 0.6, 2, len - 5], go);
  }
  return go;
}

/**
 * The canal from z0 to z1 at x: its water, quay walls with mooring posts, and the lamps along it.
 * `w` is the water's width; the towpaths (if any) are built by the zone.
 */
export function canalCourse(zn: Zone, x: number, z0: number, z1: number, w: number, water = zn.ground) {
  canal(zn, x, z0, z1, w, water);
  for (let zz = z0 + 8; zz < z1 - 4; zz += 22) {
    gaslamp(zn, x - w / 2 - 1.6, water + 1.2, zz, 3.2, 1);
    gaslamp(zn, x + w / 2 + 1.6, water + 1.2, zz + 11, 3.2, -1);
  }
}

/** A footbridge over the canal at z: a deck `clear` metres over the deck tops, on piers in the water. */
export function footbridge(zn: Zone, x: number, z: number, w: number, deckY: number, clear: number) {
  const b = zn.b;
  const by = deckY + clear;
  b.decor('box', [x, by + 0.3, z], [w + 4, 0.6, 2.4], 'base');
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * (w / 2 + 1), by + 0.95, z], [0.2, 0.7, 2.4], 'dark');
    b.decor('box', [x, by + 0.95, z + e * 1.1], [w + 4, 0.7, 0.15], 'dark');
  }
  piles(zn, x - w / 2 - 1.4, by - 0.1, z, 1.6, 2, zn.ground);
  piles(zn, x + w / 2 + 1.4, by - 0.1, z, 1.6, 2, zn.ground);
}

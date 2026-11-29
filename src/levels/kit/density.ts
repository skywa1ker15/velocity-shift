/**
 * Density: the street furniture, clutter and breakables that make a floor the line runs over read
 * as a lived-in place instead of a bare slab (the review of the first slice: "wide, flat and bare").
 *
 * `densify` looks at the floors a zone's main line runs over and dresses their long edges, every
 * few metres, with things from the Halcyon vocabulary: stacks of crates and barrels, urns, benches,
 * lamp posts, planters, market stalls with their goods, awnings over doorways, and washing strung
 * across narrow floors overhead. Wide floors get their furniture set further in, so the clear way
 * along them narrows to a lane. Everything is decoration or a breakable (neither ever collides), so
 * no line the runner takes changes. Deterministic: variety comes from positions and indices only.
 *
 * Call it before closing the zone (in unrolled space, like everything else).
 */
import type { BreakableKind } from '../types';
import { awning, planter, stall, washing } from './halcyon';
import type { Pt, Zone } from './zone';

export interface DensifyOpts {
  /** Floors narrower than this are left alone (default 6). */
  minW?: number;
  /** Floors wider than this are courts or arenas: left alone (default 22). */
  maxW?: number;
  /** Metres between furniture along an edge (default 5). */
  every?: number;
  /** The clear way kept down the middle of a wide floor (default 5). */
  lane?: number;
  /** Unrolled z ranges to leave bare (set pieces that need their floor clear). */
  skip?: [number, number][];
}

const SETS: BreakableKind[][] = [
  ['crate', 'crate', 'barrel'],
  ['urn', 'urn'],
  ['bench'],
  ['lamp'],
  ['barrel', 'crate'],
  ['urn', 'crate'],
];

/** Dress the edges of the floors the main line runs over. Returns how many things it placed. */
export function densify(zn: Zone, o: DensifyOpts = {}) {
  const b = zn.b;
  const minW = o.minW ?? 6,
    maxW = o.maxW ?? 22,
    every = o.every ?? 5,
    clear = o.lane ?? 5;
  const pts = zn.course.bot as Pt[];
  const line = pts;
  const onLine = (x0: number, x1: number, z0: number, z1: number, top: number) =>
    line.some((p) => p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1 && Math.abs(p[1] - top) < 0.6);
  const skipped = (z: number) => (o.skip ?? []).some(([a, c]) => z > a && z < c);
  let n = 0;
  const floors = b.data.solids.filter(
    (s) => !s.q && !s.r && s.collide !== false && !s.wallrun && s.s[1] <= 1.6,
  );
  for (const s of floors) {
    const [w, , d] = s.s;
    if (w < minW || w > maxW || d < 6) continue;
    const top = s.p[1] + s.s[1] / 2;
    const x0 = s.p[0] - w / 2,
      x1 = s.p[0] + w / 2,
      z0 = s.p[2] - d / 2,
      z1 = s.p[2] + d / 2;
    if (!onLine(x0, x1, z0, z1, top)) continue;
    // how far in from the edge the furniture stands: wide floors close in toward a lane
    const inset = Math.max(0.7, Math.min(3.2, (w - clear) / 2 - 0.6));
    let k = Math.round(s.p[0] * 3 + s.p[2] * 7 + top * 11);
    for (const side of [-1, 1]) {
      const ex = s.p[0] + side * (w / 2 - inset);
      for (let z = z0 + 2 + ((k & 3) * every) / 4; z < z1 - 1.5; z += every, k++) {
        if (skipped(z)) continue;
        // never right on a waypoint the line jumps, slides or swings at
        if (pts.some((p) => p[3] && Math.abs(p[2] - z) < 1.6 && Math.abs(p[0] - ex) < 2.6)) continue;
        const pick = ((k % 9) + 9) % 9;
        if (pick < 6) {
          const set = SETS[pick];
          set.forEach((kind, i) => {
            const dz = (i - (set.length - 1) / 2) * 0.95;
            const scale = kind === 'crate' && i > 0 ? 0.8 : undefined;
            b.breakable(kind, ex + side * (i % 2) * 0.35, top, z + dz, {
              yaw: kind === 'bench' ? Math.PI / 2 : (k * 0.7) % 1,
              scale,
            });
            n++;
          });
        } else if (pick === 6) {
          planter(zn, ex, top, z, 1.2, 2.4);
          n++;
        } else if (pick === 7 && w >= 9) {
          stall(zn, ex, top, z, 2.4, k % 2 ? 'alt' : 'glass');
          b.breakable('urn', ex, top + 1, z - 0.5, { scale: 0.55 });
          b.breakable('urn', ex, top + 1, z + 0.5, { scale: 0.5 });
          n += 3;
        } else {
          // an awning over a doorway at the floor's edge (on the house front beyond it)
          awning(
            zn,
            s.p[0] + side * (w / 2 + 0.05),
            top,
            z,
            2.6,
            1.4,
            -side as 1 | -1,
            k % 2 ? 'glass' : 'alt',
          );
          b.decor('box', [s.p[0] + side * (w / 2 + 0.3), top + 1.2, z], [0.4, 2.4, 1.6], 'dark');
          n++;
        }
      }
    }
    // washing strung across narrow floors, high enough to run under
    if (w <= 14)
      for (let z = z0 + 6; z < z1 - 4; z += 13) {
        if (skipped(z)) continue;
        washing(zn, x0 + 0.3, z, x1 - 0.3, z + 0.8, top + 4.4, Math.round(z));
        for (const e of [-1, 1])
          b.decor(
            'box',
            [s.p[0] + e * (w / 2 - 0.2), top + 2.25, z + (e > 0 ? 0.8 : 0)],
            [0.12, 4.5, 0.12],
            'dark',
          );
        n++;
      }
  }
  return n;
}

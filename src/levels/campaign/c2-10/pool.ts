/**
 * 2-10 TIDEMOTHER — the amphitheatre's pool and the engine in it.
 *
 * The amphitheatre is laid along the line: its tiers run along +Z with the pool on their left
 * (−X). The Tidemother stands in the pool facing the tiers, so its beam crosses the line side-on.
 */
import type { EnemySpawn } from '../../../campaign/contract';
import type { Vec3Tuple } from '../../../core/math';
import type { Zone } from '../../kit/zone';

/** Where the pool's edge is (the tiers' left side) and its water height. */
export const POOL_EDGE = -9;

/** The pool: dark water from the tiers' edge out to the far seating, and the far seating itself. */
export function pool(zn: Zone, z0: number, z1: number, water: number) {
  const b = zn.b;
  const len = z1 - z0,
    cz = (z0 + z1) / 2;
  b.decor('box', [POOL_EDGE - 22, water - 0.05, cz], [44, 0.1, len + 20], 'glass', { glow: 0.08 });
  // the far tiers across the water (seating, never reached)
  for (let k = 0; k < 6; k++)
    b.decor(
      'box',
      [POOL_EDGE - 46 - k * 3, water + 1 + k * 1.6, cz],
      [3, 2 + k * 3.2, len + 30 - k * 4],
      k % 2 ? 'alt' : 'base',
    );
  // the near seating's face down to the water, under the tiers
  b.decor('box', [POOL_EDGE + 0.3, water + 0.8, cz], [0.6, 1.6, len], 'dark');
}

/** The Tidemother's spawn and its fight's floor (a pad on the water at (x, y, z)). */
export function tideSpawn(
  x: number,
  y: number,
  z: number,
  role: 'p1' | 'p2' | 'p3',
  targets: { p: Vec3Tuple; ev: string }[],
): { spawn: EnemySpawn; floor: { id: string; y: number; poly: [number, number][] } } {
  return {
    spawn: {
      kind: 'tidemother',
      p: [x, y, z],
      yaw: -Math.PI / 2,
      role,
      tally: role === 'p3' ? undefined : false,
      line: targets.map((t): [number, number, number, string] => [t.p[0], t.p[1], t.p[2], `target:${t.ev}`]),
    },
    floor: {
      id: 'pool',
      y,
      poly: [
        [x - 4, z - 4],
        [x + 4, z - 4],
        [x + 4, z + 4],
        [x - 4, z + 4],
      ],
    },
  };
}

/**
 * An intake hose: a fat pipe from the pool up over the tier's edge to a clamp on the tier at
 * (x, y, z), where its chain is cut (`ev`). The chain is the target.
 */
export function hose(zn: Zone, x: number, y: number, z: number, ev: string, water: number) {
  const b = zn.b;
  // the pipe: out of the water, over the edge, along the tier to the clamp
  b.decor('box', [POOL_EDGE - 6, water + 0.6, z], [12, 1.2, 1.2], 'dark');
  b.decor('box', [(POOL_EDGE + x) / 2, y + 0.6, z + 0.9], [x - POOL_EDGE, 1.2, 1.2], 'dark');
  for (let k = 0; k < 4; k++) b.decor('box', [POOL_EDGE - 1 - k * 3, water + 0.6, z], [0.3, 1.5, 1.5], 'alt');
  // the clamp and its lit seam
  b.decor('box', [x, y + 0.9, z + 0.9], [1.4, 1.8, 1.6], 'alt');
  b.decor('box', [x, y + 1.6, z + 0.9], [1.5, 0.12, 1.7], 'accent', { glow: 1 });
  b.breakable('chain', x, y + 1.8, z, { hang: 1.6, fires: ev });
}

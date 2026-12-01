/**
 * 2-5 PUMP WORKS — the works' machinery: the pump hearts and the halls they stand in.
 */
import type { FightDef } from '../../../campaign/contract';
import { gauge, pipe, pumpEngine } from '../../kit/machinery';
import type { Zone } from '../../kit/zone';

/**
 * A pump heart: the great pump's crystal core in its iron cage, stasis pumping out of it into the
 * pipes. Breaking the crystal (a breakable with id `id`) destroys the heart. Its cage is cover.
 */
export function heart(zn: Zone, id: string, x: number, y: number, z: number) {
  const b = zn.b;
  b.solid({ p: [x, y + 0.3, z], s: [4.4, 0.6, 4.4], mat: 'dark' });
  b.breakable('pylon', x, y + 0.6, z, { id, scale: 2.4, ground: y + 0.6 });
  // the cage: four iron posts and a crown, pipes away to the walls
  for (const sx of [-1.8, 1.8])
    for (const sz of [-1.8, 1.8]) b.decor('box', [x + sx, y + 3, z + sz], [0.3, 4.8, 0.3], 'dark');
  b.decor('box', [x, y + 5.5, z], [4.2, 0.5, 4.2], 'alt');
  b.decor('orb', [x, y + 6.2, z], [2.4, 1, 2.4], 'alt');
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * 6, y + 5.8, z], [8, 0.6, 0.6], 'dark');
    b.decor('box', [x + e * 6, y + 5.8, z], [8, 0.25, 0.25], 'glass', { glow: 0.5 });
  }
  gauge(zn, x + 2.2, y + 1.6, z - 2.21, 'z', -1, Math.round(x + z));
}

/** The air box for flyers over a court centred at (x, y, z), w x d. */
export const airOver = (
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  lo = 2.6,
  hi = 10,
): NonNullable<FightDef['air']> => [
  [x - w / 2 + 1, y + lo, z - d / 2 + 1],
  [x + w / 2 - 1, y + hi, z + d / 2 - 1],
];

/** A row of pump engines along a wall, with pipes over them (decoration). */
export function engineRow(zn: Zone, x: number, y: number, z0: number, z1: number, side: 1 | -1) {
  for (let z = z0 + 3; z < z1 - 2; z += 7) pumpEngine(zn, x, y, z, 3, 4, 2.4);
  pipe(zn, [x, y + 4.2, z0], [x, y + 4.2, z1], 0.35, 'alt');
  void side;
}

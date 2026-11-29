/**
 * 1-6 SIGNAL CLIMB — what its zones share: the city spread out below the spire in the low sun,
 * its houses, towers and the aqueduct, seen from higher and higher.
 */
import { aqueduct, bellTower, cypress, house } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

/**
 * Houses in rings round the spire on the ground (the zone's ground), bell towers and cypresses
 * among them, the aqueduct across the valley beyond. `line` is the route's height (for scale).
 */
export function townBelow(zn: Zone, line: number) {
  const g = zn.ground,
    r = zn.rng;
  let k = 0;
  for (let ring = 0; ring < 4; ring++) {
    const rad = 24 + ring * 22;
    const n = 10 + ring * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.37;
      const x = Math.cos(a) * rad,
        z = Math.sin(a) * rad;
      const w = 7 + r() * 4,
        d = 8 + r() * 5;
      house(zn, {
        x,
        z0: z - d / 2,
        z1: z + d / 2,
        w,
        top: g + 6 + r() * 8,
        faces: 'lrsn',
        rows: 2,
        roof: k % 5 === 3 ? 'flat' : 'tile',
        chimney: k % 3 === 0,
      });
      if (k % 7 === 2) cypress(zn, x + w / 2 + 1.5, g, z, 8);
      k++;
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.5,
      rad = 70 + (i % 2) * 30;
    bellTower(zn, Math.cos(a) * rad, Math.sin(a) * rad, g, 24 + (i % 3) * 6, 6);
  }
  aqueduct(zn, -220, 160, 220, 160, g + 34, 12, 7);
  void line;
}

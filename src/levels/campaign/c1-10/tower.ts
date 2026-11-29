/**
 * 1-10 GATEKEEPER — what its zones share: the signal Tower's crown at dusk, high over the city.
 */
import { bellTower, house } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

/** The city's streets, far below the crown. */
export const GROUND = -46;
/** Half the crown terrace's width, and its parapet. */
export const HALF = 28;
export const PARAPET = { h: 1.1, t: 0.8 };

/**
 * The Tower under the crown and the city far below it: the Tower's flanks dropping away under the
 * terrace, its buttresses, the roofs of the upper town round its foot, other towers in the haze.
 */
export function dressCrown(zn: Zone, cz: number) {
  const b = zn.b,
    g = GROUND,
    x = zn.x;
  // the Tower's body under the terrace (decoration: the terrace's own supports carry it)
  b.decor('box', [x, (g - 2) / 2 - 1, cz], [44, -g - 4, 44], 'base');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor('box', [x + sx * 23, (g - 1) / 2, cz + sz * 23], [5, -g - 1, 5], 'dark');
  for (let k = 0; k < 4; k++) b.decor('box', [x, -6 - k * 9, cz], [45.4, 0.6, 45.4], 'dark');
  // the upper town round its foot
  let n = 0;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 7, n++) {
    const r = 62 + (n % 3) * 14;
    const hx = x + Math.cos(a) * r,
      hz = cz + Math.sin(a) * r;
    house(zn, {
      x: hx,
      z0: hz - 7,
      z1: hz + 7,
      w: 12,
      top: g + 14 + (n % 4) * 5,
      roof: n % 3 ? 'tile' : 'dome',
      faces: 'lrns',
      rows: 3,
    });
  }
  // other towers in the haze
  bellTower(zn, x - 110, cz + 60, g, 70, 7);
  bellTower(zn, x + 120, cz - 40, g, 62, 6.5);
  bellTower(zn, x + 70, cz + 140, g, 58, 6);
}

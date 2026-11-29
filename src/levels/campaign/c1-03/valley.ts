/**
 * 1-3 AQUEDUCT RUN — what its three zones share: the valley the aqueduct crosses, seen from the
 * deck seventy metres up. The river and its banks below, terraced fields and farmhouses on the
 * valley floor, cypress lines, the hills either side with the city on them, and the upper city on
 * its ridge at the far end, the bell towers standing out against the sky.
 *
 * Decoration only, placed with the zone's seeded generator, kept clear of the aqueduct's line.
 */
import { bellTower, cypress, house, orchardTree, type HouseOpts } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

export const GROUND = -64;

/** A house standing on `base` instead of the valley floor (the kit's house rises from the zone's ground). */
export function houseOn(zn: Zone, base: number, o: HouseOpts) {
  house({ b: zn.b, ground: base } as unknown as Zone, o);
}

/**
 * A terraced hill beside the line, `x0..x1` across and `z0..z1` along, its top at `top`, with houses
 * standing on it (the city on the valley's side).
 */
export function hillTown(
  zn: Zone,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  top: number,
  o: { houses?: boolean; tower?: boolean } = {},
) {
  const b = zn.b,
    g = zn.ground;
  const w = x1 - x0,
    d = z1 - z0;
  // the hill in three terraces, each a little in from the one below
  for (let k = 0; k < 3; k++) {
    const t = g + ((top - g) * (k + 1)) / 3;
    const inset = k * Math.min(w, d) * 0.08;
    const h = (top - g) / 3;
    b.decor(
      'box',
      [(x0 + x1) / 2, t - h / 2, (z0 + z1) / 2],
      [w - inset * 2, h, d - inset * 2],
      k === 2 ? 'base' : 'alt',
    );
    b.decor(
      'box',
      [(x0 + x1) / 2, t + 0.15, (z0 + z1) / 2],
      [w - inset * 2 + 0.6, 0.3, d - inset * 2 + 0.6],
      'dark',
    );
  }
  if (o.houses !== false) {
    const inset = 2 * Math.min(w, d) * 0.08;
    const nx = Math.max(1, Math.floor((w - inset * 2) / 13)),
      nz = Math.max(1, Math.floor((d - inset * 2) / 14));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const hx = x0 + inset + ((i + 0.5) * (w - inset * 2)) / nx,
          hz = z0 + inset + ((j + 0.5) * (d - inset * 2)) / nz;
        const k = (i * 7 + j * 3) % 5;
        houseOn(zn, top, {
          x: hx,
          z0: hz - 5,
          z1: hz + 5 + (k % 2) * 2,
          w: 8 + (k % 3) * 1.5,
          top: top + 6 + k * 1.6,
          faces: 'lrsn',
          roof: k === 3 ? 'flat' : 'tile',
          chimney: k % 2 === 0,
        });
      }
  }
  if (o.tower) bellTower(zn, (x0 + x1) / 2, (z0 + z1) / 2, top, 20, 6);
}

/**
 * The valley floor round the line from `from` to `to` (unrolled z): the river crossing under the
 * aqueduct, fields, farms, orchards and cypress lines, and hills either side far off.
 */
export function valley(zn: Zone, from: number, to: number, o: { river?: number } = {}) {
  const b = zn.b,
    g = zn.ground,
    r = zn.rng;
  const len = to - from,
    mid = (from + to) / 2;
  // the river: a broad teal band winding under the aqueduct, with pale banks
  const rz = o.river ?? mid;
  for (let k = -6; k <= 6; k++) {
    const x = k * 30,
      z = rz + Math.sin(k * 0.7) * 14;
    b.decor('box', [x, g + 0.06, z], [32, 0.08, 15], 'glass', { glow: 0.12, r: [0, Math.sin(k) * 0.3, 0] });
    b.decor('box', [x, g + 0.03, z], [33, 0.05, 21], 'base', { r: [0, Math.sin(k) * 0.3, 0] });
  }
  // fields in strips either side of the line, farmhouses, orchards, cypresses
  for (let z = from; z < to; z += 26) {
    for (const side of [-1, 1]) {
      const x = side * (18 + r() * 50);
      const fw = 16 + r() * 14,
        fd = 18 + r() * 6;
      b.decor('box', [x, g + 0.05, z + 13], [fw, 0.08, fd], r() < 0.5 ? 'alt' : 'glass', { glow: 0 });
      const roll = r();
      if (roll < 0.28) {
        const hx = side * (30 + r() * 60);
        house(zn, {
          x: hx,
          z0: z + 4,
          z1: z + 12,
          w: 7 + r() * 3,
          top: g + 5 + r() * 3,
          faces: 'lrsn',
          rows: 1,
          chimney: true,
        });
      } else if (roll < 0.62)
        for (let k = 0; k < 4; k++)
          orchardTree(zn, x - fw / 3 + (k % 2) * (fw / 1.5), g, z + 6 + Math.floor(k / 2) * 9, 4.6, k);
      else
        for (let k = 0; k < 5; k++)
          cypress(zn, side * (16 + k * 0.1) + side * (k % 2) * 1.4, g, z + k * 5, 9 + (k % 3) * 2);
    }
  }
  // the hills either side, far off, with farms on their shoulders
  for (const side of [-1, 1])
    for (let z = from - 40; z < to + 40; z += 90) {
      const x = side * (150 + r() * 30);
      const h = 34 + r() * 22;
      b.decor('orb', [x, g + h * 0.35, z + 45], [130, h * 1.7, 110], r() < 0.5 ? 'alt' : 'base');
      cypress(zn, x - side * 40, g + h * 0.55, z + 30, 8);
    }
  void len;
}

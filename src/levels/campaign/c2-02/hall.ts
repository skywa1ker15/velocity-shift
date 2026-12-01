/**
 * 2-2 THE STACKS — the drowned library's pieces: bookcases, reading galleries, sluice chains and
 * the halls' standing water (a floor that moves: see kit/cistern risingWater).
 */
import type { Vec3Tuple } from '../../../core/math';
import { risingWater } from '../../kit/cistern';
import { gaslamp, weed } from '../../kit/maren';
import type { Zone } from '../../kit/zone';

/** A run of bookcases against a wall: tall dark cases with rows of book spines, from z0 to z1 at x. */
export function bookcases(
  zn: Zone,
  x: number,
  y: number,
  z0: number,
  z1: number,
  h: number,
  face: 1 | -1,
  seed = 0,
) {
  const b = zn.b;
  const zc = (z0 + z1) / 2,
    len = z1 - z0;
  b.decor('box', [x, y + h / 2, zc], [0.8, h, len], 'dark');
  // shelves and spines (books in alt and base, a few lit gold titles)
  const rows = Math.floor(h / 0.9);
  for (let r = 0; r < rows; r++) {
    const ry = y + 0.5 + r * 0.9;
    b.decor('box', [x + face * 0.38, ry - 0.36, zc], [0.1, 0.06, len], 'alt');
    for (let s = 0; s < Math.floor(len / 1.6); s++) {
      const k = (seed * 13 + r * 7 + s * 3) % 7;
      if (k === 0) continue;
      b.decor(
        'box',
        [x + face * 0.32, ry, z0 + 0.8 + s * 1.6],
        [0.24, 0.6 + (k % 3) * 0.08, 1.3],
        k === 3 ? 'accent' : k % 2 ? 'alt' : 'base',
        k === 3 ? { glow: 0.3 } : {},
      );
    }
  }
}

/**
 * A sluice chain on a gallery at (x, y, z): an iron frame and wheel with the chain hanging, cut it
 * to fire `event`. Returns the point the bot stands at to cut it.
 */
export function sluice(zn: Zone, x: number, y: number, z: number, event: string): Vec3Tuple {
  const b = zn.b;
  b.decor('box', [x, y + 2.2, z], [2.6, 0.3, 0.4], 'dark');
  for (const sx of [-1.2, 1.2]) b.decor('box', [x + sx, y + 1.1, z], [0.3, 2.2, 0.3], 'dark');
  b.decor('ring', [x, y + 2.9, z], [1.3, 1.3, 0.2], 'dark');
  b.decor('box', [x, y + 2.9, z], [0.3, 0.3, 0.3], 'accent', { glow: 0.9 });
  b.breakable('chain', x, y + 1.2, z, { hang: 1, fires: event });
  return [x, y, z];
}

export interface FloodedHallOpts {
  len: number;
  w: number;
  /** How far over the floor the water stands before it drains (the floor is the cursor's height). */
  high: number;
  /** The level event that drains it. */
  drain: string;
  /** Wall height over the floor. */
  h?: number;
  seed?: number;
}

/**
 * A flooded reading hall from the cursor (the floor at the cursor's height): its water stands `high`
 * over the floor until `drain` fires, then sinks to the floor. Walls, bookcases on both walls, lamps.
 * The cursor is left at the hall's far end, on the floor. Returns its extent.
 */
export function floodedHall(zn: Zone, o: FloodedHallOpts) {
  const b = zn.b;
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const h = o.h ?? 10;
  const z1 = z0 + o.len;
  b.plat(x, y, z0 + o.len / 2, o.w + 2, o.len, { mat: 'dark' });
  for (const e of [-1, 1]) {
    b.solid({ p: [x + e * (o.w / 2 + 0.5), y + h / 2, z0 + o.len / 2], s: [1, h, o.len], mat: 'base' });
    bookcases(zn, x + e * (o.w / 2 - 0.4), y, z0 + 1, z1 - 1, h - 1.5, -e as 1 | -1, (o.seed ?? 0) + e);
    for (let zz = z0 + 6; zz < z1 - 3; zz += 12)
      gaslamp(zn, x + e * (o.w / 2 - 1.2), y + o.high, zz, 2.6, -e as 1 | -1);
  }
  // the coffered ceiling
  b.decor('box', [x, y + h + 0.3, z0 + o.len / 2], [o.w + 2, 0.6, o.len], 'dark');
  for (let zz = z0 + 4; zz < z1; zz += 8) b.decor('box', [x, y + h - 0.2, zz], [o.w, 0.5, 0.5], 'alt');
  risingWater(zn, {
    x,
    z: z0 + o.len / 2,
    w: o.w - 0.1,
    d: o.len - 0.1,
    levels: [y + o.high, y + 0.05],
    stages: [{ on: o.drain, at: 1 }],
    speed: 2.2,
  });
  // weed on the walls at the water's old line
  for (let zz = z0 + 3; zz < z1 - 2; zz += 7)
    weed(zn, x + ((zz * 7) % 2 ? -1 : 1) * (o.w / 2 - 0.6), y + o.high + 0.2, zz, 1.4, 3);
  zn.z = z1;
  return { x, y, z0, z1, w: o.w };
}

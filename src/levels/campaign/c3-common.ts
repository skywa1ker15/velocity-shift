/**
 * Chapter 3 (Emberlock) zone helpers shared by the level modules: the landing each zone starts on,
 * a vent lift (an updraft from a pad up onto a ledge) and the zone's close.
 */
import { densify } from '../kit/density';
import { vent } from '../kit/ember';
import { Zone } from '../kit/zone';
import type { LevelData, MatId } from '../types';

export const GROUND = -20;

/** A new Emberlock zone with its opening landing (12 m wide, `len` long). */
export function open(id: string, seed: number, len = 16, mat: MatId = 'dark'): Zone {
  const zn = new Zone({ id, seed, ground: GROUND });
  const z0 = zn.z - 6;
  zn.b.plat(0, 0, z0 + len / 2, 12, len, { mat });
  zn.pt(0, 0, z0 + len - 2);
  zn.z = z0 + len;
  return zn;
}

/** A vent lift: a landing with a checkpoint, a vent, and a ledge `rise` metres up ahead of it. */
export function lift(zn: Zone, rise = 7, cp = true) {
  const b = zn.b;
  const z0 = zn.z,
    x = zn.x,
    y = zn.y;
  b.plat(x, y, z0 + 5, 10, 10, { mat: 'dark' });
  if (cp) zn.checkpoint(z0 + 3);
  vent(zn, x, y, z0 + 8, rise);
  b.plat(x, y + rise, z0 + 20, 8, 8, { mat: 'base' });
  zn.pt(0, 0, z0 + 7);
  zn.pt(0, 0, z0 + 8, undefined, 0.8);
  zn.pt(0, rise, z0 + 20, undefined, 1.2);
  zn.y = y + rise;
  zn.z = z0 + 24;
}

/** Close an Emberlock zone: densify the route and seal it. */
export function done(zn: Zone, w = 8): LevelData {
  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [] };
  return zn.close({ w });
}

/**
 * The molten flow (3-7): a lethal ghost wall of metal `h` high that waits at `from` and, once the
 * runner trips `on`, rolls along +Z to `to` at `speed`. A ride: a respawn sends it back to wait.
 */
export function flow(zn: Zone, on: string, from: number, to: number, y: number, speed: number, h = 40) {
  zn.b.entity({
    type: 'mover',
    id: zn.uid('flow'),
    s: [60, h, 3],
    path: [
      [0, y + h / 2 - 6, from],
      [0, y + h / 2 - 6, to],
    ],
    speed,
    mat: 'glass',
    ghost: true,
    lethal: true,
    ride: true,
    pursuit: true,
    stages: [{ on, at: 1 }],
  });
  zn.b.trigger([0, y + 1.5, from + 30], [14, 3, 2], on);
}

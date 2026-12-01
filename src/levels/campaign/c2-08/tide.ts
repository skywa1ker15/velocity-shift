/**
 * 2-8 FLOOD LINE — the tide and the residents.
 *
 * The tide is a lethal sheet of water (a ghost staged mover) filling a block's footprint from below:
 * it waits under the floor, and when the runner comes in (`on`) it climbs to `to` at `speed`. It is
 * a ride, so a respawn sends it back down to wait again: every attempt at a climb is a fair race.
 */
import type { Vec3Tuple } from '../../../core/math';
import type { Zone } from '../../kit/zone';

export function tide(
  zn: Zone,
  o: { x: number; z: number; w: number; d: number; from: number; to: number; on: string; speed: number },
) {
  const th = 1.2;
  const id = zn.uid('tide');
  zn.b.entity({
    type: 'mover',
    id,
    s: [o.w, th, o.d],
    path: [
      [o.x, o.from - th / 2, o.z],
      [o.x, o.to - th / 2, o.z],
    ],
    speed: o.speed,
    mat: 'glass',
    ghost: true,
    lethal: true,
    ride: true,
    stages: [{ on: o.on, at: 1 }],
  });
  return id;
}

/** The trigger volume that lets the water go: the full width of the way, `d` deep, at (x, y, z). */
export function release(zn: Zone, ev: string, x: number, y: number, z: number, w: number, d = 2) {
  zn.b.trigger([x, y + 1.5, z], [w, 3, d], ev);
}

/**
 * A resident on a balcony or a landing, waving: reaching them (a small trigger by them) fires
 * `ev`. Their part of the rescue is the reaching: they follow you out.
 */
export function resident(zn: Zone, ev: string, x: number, y: number, z: number, yaw = 0) {
  const b = zn.b;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (dx: number, dy: number, dz: number): Vec3Tuple => [
    x + dx * c + dz * s,
    y + dy,
    z - dx * s + dz * c,
  ];
  b.decor('box', at(-0.14, 0.45, 0), [0.2, 0.9, 0.2], 'dark', { r: [0, yaw, 0] });
  b.decor('box', at(0.14, 0.45, 0), [0.2, 0.9, 0.2], 'dark', { r: [0, yaw, 0] });
  b.decor('box', at(0, 1.25, 0), [0.52, 0.72, 0.3], 'alt', { r: [0, yaw, 0] });
  b.decor('box', at(0.38, 1.75, 0), [0.14, 0.7, 0.14], 'alt', { r: [0, yaw, -0.5] });
  b.decor('box', at(-0.34, 1.15, 0), [0.14, 0.6, 0.14], 'alt', { r: [0, yaw, 0.1] });
  b.decor('orb', at(0, 1.82, 0), [0.32, 0.36, 0.32], 'base');
  // a lamp they hold up so you can see them through the rain
  b.decor('orb', at(0.5, 2.15, 0), [0.22, 0.22, 0.22], 'accent', { glow: 1 });
  b.trigger([x, y + 1.5, z], [3, 3, 3], ev);
}

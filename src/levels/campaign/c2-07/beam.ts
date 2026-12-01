/**
 * 2-7 LIGHTHOUSE PROTOCOL — the harbour light's beam, its mirror towers and the stasis barriers
 * it burns through.
 *
 * The beam is a ray of light from the lamp to a mirror and on: drawn as glowing rods that come on
 * when their mirror is turned (ghost movers that rise into place on the mirror's event, no
 * collision). A mirror tower holds its mirror on a mount chained in place: cut the chain and the
 * mirror swings round to catch the beam (a structure that turns on the event). A stasis barrier is
 * a wall of stopped glass across the way that the beam burns down (a gate that drops on the event).
 */
import type { Vec3Tuple } from '../../../core/math';
import type { Zone } from '../../kit/zone';

/** A beam rod from a to b that comes on when `on` fires. */
export function beamRay(zn: Zone, a: Vec3Tuple, b: Vec3Tuple, on: string) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2];
  const len = Math.hypot(dx, dz);
  const alongX = Math.abs(dx) >= Math.abs(dz);
  const c: Vec3Tuple = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const s: Vec3Tuple = alongX ? [len, 0.5, 0.5] : [0.5, 0.5, len];
  zn.noSupport.add(
    zn.b.entity({
      type: 'mover',
      on,
      ghost: true,
      s,
      path: [
        [c[0], c[1] - 60, c[2]],
        [c[0], c[1], c[2]],
      ],
      speed: 400,
      mode: 'once',
      mat: 'accent',
    }),
  );
}

/**
 * A mirror tower at (x, y, z), `h` tall: a stone tower, the mirror on top on its mount, the mount's
 * chain hanging to a cleat at the foot (cut it: fires `event`, the mirror turns 90° about Y).
 * Returns the chain's foot (where to stand to cut it).
 */
export function mirrorTower(zn: Zone, event: string, x: number, y: number, z: number, h = 8): Vec3Tuple {
  const b = zn.b;
  b.solid({ p: [x, y + h / 2, z], s: [2.4, h, 2.4], mat: 'base' });
  b.decor('box', [x, y + h + 0.15, z], [3, 0.3, 3], 'dark');
  b.entity({
    type: 'structure',
    id: `${event}-mirror`,
    on: event,
    p: [x, y + h + 1.6, z],
    warn: 0.8,
    steps: [{ t: 1.2, rot: [0, 1, 0, 90], ease: 'smooth' }],
    parts: [
      { p: [0, 0, 0], s: [2.6, 2.6, 0.2], mat: 'glass' },
      { p: [0, 0, 0.15], s: [2.8, 2.8, 0.1], mat: 'dark' },
    ],
  });
  b.decor('box', [x + 1.6, y + h / 2, z], [0.1, h, 0.1], 'dark');
  b.breakable('chain', x + 1.6, y + 1.2, z, { id: `${event}-chain`, fires: event, hang: 1 });
  b.decor('box', [x + 1.6, y + 0.4, z], [0.5, 0.8, 0.5], 'accent', { glow: 0.6 });
  return [x + 1.6, y, z];
}

/** A stasis barrier across the way at z, from x0 to x1, `h` high: burnt down by `event`. */
export function barrier(zn: Zone, x0: number, x1: number, y: number, z: number, h: number, event: string) {
  const b = zn.b;
  const w = x1 - x0;
  b.entity({
    type: 'mover',
    on: event,
    s: [w, h, 0.6],
    path: [
      [(x0 + x1) / 2, y + h / 2, z],
      [(x0 + x1) / 2, y - h / 2 - 0.5, z],
    ],
    speed: 3,
    mode: 'once',
    mat: 'glass',
  });
  // its frame
  for (const sx of [x0 - 0.3, x1 + 0.3]) b.decor('box', [sx, y + h / 2, z], [0.6, h, 0.8], 'dark');
  b.decor('box', [(x0 + x1) / 2, y + h + 0.2, z], [w + 1.2, 0.4, 0.8], 'dark');
}

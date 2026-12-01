/**
 * 3-6 CLOCKFACE — zone 1: the gear train.
 *
 * The foundry keeps its own time, in a clock the size of a cathedral. In through the gear train:
 * the spokes are the floor, the teeth close on anything caught between them.
 */
import { girder, press, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import type { Zone } from '../../kit/zone';
import { done, lift, open } from '../c3-common';

/** A great gear face standing beside the line at (x, y, z): rings and spokes. */
export function gear(zn: Zone, x: number, y: number, z: number, r = 8) {
  const b = zn.b;
  b.decor('ring', [x, y, z], [r * 2, r * 2, 0.8], 'alt', { r: [0, Math.PI / 2, 0] });
  b.decor('ring', [x, y, z], [r * 0.7, r * 0.7, 1], 'dark', { r: [0, Math.PI / 2, 0] });
  for (let k = 0; k < 4; k++)
    b.decor('box', [x, y, z], [0.6, r * 1.9, 0.6], 'dark', { r: [(k * Math.PI) / 4, 0, 0] });
}

export function build() {
  const zn = open('c3-06-a', 3601);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-06-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The foundry keeps its own clock. The Relay clocks stopped answering me an hour ago.',
  });
  zn.comms({
    id: 'c3-06-curator',
    who: 'curator',
    at: { p: [zn.x, 2, zn.z - 3], s: [12, 4, 3] },
    text: 'Every clock in the city was set by this one. Mind the hour',
  });
  rail(zn, 28, { drop: 1 });
  gear(zn, zn.x - 12, zn.y + 4, zn.z - 14, 9);
  c.gaps(3, 3.6);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2.2 });
    press(zn, x, y, z0 + 22, { w: 7, rest: 2.2, phase: 0.5 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 16);
    zn.pt(0, 0, z0 + 17, 'g');
    zn.pt(0, 0, z0 + 28);
    zn.z = z0 + 30;
  }
  lift(zn, 7);
  gear(zn, zn.x + 12, zn.y + 2, zn.z - 10, 10);
  c.collapseRun(4);
  rail(zn, 30, { drop: 2 });
  girder(zn, [zn.x - 7, zn.y + 7, zn.z - 30], [zn.x - 7, zn.y + 7, zn.z]);
  c.gaps(2, 3.4);
  c.stairs(3, 0.8);
  c.collapseRun(4);
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

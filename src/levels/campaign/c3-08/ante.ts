/**
 * 3-8 PROVING GROUND — zone 1: the antechamber.
 *
 * Where finished Wardens are walked in to be tested. The doors seal behind Kite; a voice comes on
 * the intercom.
 */
import { furnace, press, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

export function build() {
  const zn = open('c3-08-a', 3801);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-08-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Test chambers. The doors behind you just locked. That was not me.',
  });
  zn.comms({
    id: 'c3-08-sable',
    who: 'sable',
    at: { p: [0, 2, 30], s: [14, 4, 3] },
    text: 'It was me. I opened the crucible too. You were meant to be slower.',
  });
  c.gaps(3, 3.6);
  c.collapseRun(4);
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
  lift(zn, 6);
  rail(zn, 28, { drop: 1 });
  furnace(zn, zn.x - 10, zn.y, zn.z - 10, 6, 5, 1);
  c.gaps(2, 3.4);
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

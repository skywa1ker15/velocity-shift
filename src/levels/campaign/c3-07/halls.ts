/**
 * 3-7 MELTDOWN — zone 1: the crucible halls.
 *
 * The crucible breaches: someone opened it. The metal comes down the halls behind you faster than
 * anything should flow. Nothing here can stop you except the floor going.
 */
import { belt, furnace, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, flow, open } from '../c3-common';

export function build() {
  const zn = open('c3-07-a', 3701);
  const c = zn.course;
  zn.comms({
    id: 'c3-07-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The crucible just breached. Kite, run. The blast doors are the only way out.',
  });
  zn.comms({
    id: 'c3-07-opened',
    who: 'kite',
    at: { p: [0, 2, 40], s: [14, 4, 3] },
    text: 'Crucibles do not open themselves. Someone did this.',
  });
  const z0 = zn.z;
  furnace(zn, -10, 0, z0 - 6, 8, 6, 1);
  c.collapseRun(5);
  belt(zn, 30);
  c.gaps(3, 3.6);
  rail(zn, 30, { drop: 2 });
  lane(zn, 6, 10, { cp: true });
  c.collapseRun(4);
  belt(zn, 30);
  c.gaps(2, 3.4);
  lane(zn, 8, 10, { cp: true });
  flow(zn, 'c3-07-flow-a', z0 - 40, zn.z - 4, 0, 7.5, 50);
  return done(zn);
}

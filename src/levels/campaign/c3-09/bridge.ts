/**
 * 3-9 REGENT'S CAUSEWAY — zone 1: the piston bridge.
 *
 * A mile of pistons leads to the forge. Three gate engines drive them: break each and its span
 * stops. The pistons stamp across the deck as you go.
 */
import { press, rail, stack } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { station } from '../c3-04/stations';

export function build() {
  const zn = open('c3-09-a', 3901);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-09-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The causeway to the forge. Three gate engines drive it. Break all three.',
  });
  for (let k = 0; k < 4; k++) stack(zn, (k % 2 ? 1 : -1) * 16, -6, 30 + k * 40, 30, 2);
  c.gaps(3, 3.6);
  for (let n = 0; n < 2; n++) {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2 });
    press(zn, x, y, z0 + 22, { w: 7, rest: 2, phase: 0.5 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 16);
    zn.pt(0, 0, z0 + 17, 'g');
    zn.pt(0, 0, z0 + 28);
    zn.z = z0 + 30;
    if (n === 0) rail(zn, 28, { drop: 1 });
  }
  station(zn, 'engine-1', zn.z);
  zn.goal({ id: 'engine-a', kind: 'destroy', tag: 'engine', count: 1, label: 'Break the first gate engine' });
  zn.comms({
    id: 'c3-09-one',
    who: 'dess',
    on: 'goal:engine-a',
    text: 'One span stopped. The pistons on it just went slack.',
  });
  lift(zn, 6);
  c.collapseRun(4);
  c.gaps(3, 3.6);
  rail(zn, 30, { drop: 1 });
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

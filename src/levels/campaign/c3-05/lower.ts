/**
 * 3-5 THE BELLOWS — zone 1: the lower chambers.
 *
 * The foundry breathes: great bellows push air up through stacked chambers to the fires above.
 * Go up on the inhale. Each chamber's floor vents throw you to the next.
 */
import { furnace, girder, press } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

export function build() {
  const zn = open('c3-05-a', 3501);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-05-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The bellows push air up to the fires. Ride it up to the clock level.',
  });
  b.prompt([zn.x, 1.5, zn.z - 3], [10, 3, 4], 'look', 'Stand on a vent to ride the updraft');
  lift(zn, 6);
  c.gaps(2, 3.4);
  lift(zn, 7);
  furnace(zn, zn.x + 9, zn.y - 7, zn.z - 14, 6, 5, -1);
  c.collapseRun(4);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 8, 20, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    // a bellows plate: it drops across the chamber on the exhale
    press(zn, x, y, z0 + 12, { w: 7, d: 4, rest: 2.4 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    zn.comms({
      id: 'c3-05-plates',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 3], s: [8, 4, 3] },
      text: 'Plates drop between the chambers on the exhale. Wait for the inhale.',
    });
  }
  lift(zn, 7);
  girder(zn, [zn.x - 6, zn.y + 6, zn.z - 24], [zn.x - 6, zn.y + 6, zn.z]);
  c.gaps(3, 3.6);
  // the flue walls between chambers: run them
  c.wallChain();
  c.chute(4, 20);
  lift(zn, 6);
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

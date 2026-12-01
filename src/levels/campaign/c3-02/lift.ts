/**
 * 3-2 THE INTAKE — zone 3: the smelter lift.
 *
 * The ore goes up to the smelters on the heat of the furnaces below: the vents along the lift
 * shaft throw anything light enough. Kite is light enough.
 */
import { furnace, press, stack } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

export function build() {
  const zn = open('c3-02-c', 3203);
  const b = zn.b,
    c = zn.course;
  c.stairs(4, 0.8);
  lift(zn, 7);
  zn.comms({
    id: 'c3-02-heat',
    who: 'kite',
    at: { p: [zn.x, zn.y + 2, zn.z - 3], s: [8, 4, 3] },
    text: 'It gets hotter the higher it goes.',
  });
  c.gaps(2, 3.4);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 8, 20, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }
  lift(zn, 7);
  c.collapseRun(4);
  c.gaps(3, 3.6);
  c.stairs(3, 0.8);
  lift(zn, 6);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    furnace(zn, x - 10, y, z0 + 10, 6, 5, 1);
    stack(zn, x + 10, y, z0 + 12, 22, 1.8);
    zn.goal({
      id: 'smelter',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Ride up to the smelter level',
    });
    zn.goal({
      id: 'belts',
      kind: 'level',
      rule: 'no-falls',
      optional: true,
      label: 'Ride the intake without a fall',
    });
    zn.comms({
      id: 'c3-02-up',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 12], s: [12, 4, 3] },
      text: 'Smelter level. The heat readings are off my scale.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  return done(zn);
}

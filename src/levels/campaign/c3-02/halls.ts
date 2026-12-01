/**
 * 3-2 THE INTAKE — zone 1: the sorting halls.
 *
 * The way in is the way the ore goes. Belts carry it in from the gate, presses break it, chutes
 * drop it a level. Belts that run your way push; belts that run back at you hold you down.
 */
import { belt, furnace, ingots, press } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

export function build() {
  const zn = open('c3-02-a', 3201);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-02-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Everything goes in on the belts. Ride them where they go.',
  });

  // ===== A. The first belt ====================================================================
  b.prompt(
    [zn.x, 1.5, zn.z - 3],
    [10, 3, 4],
    'look',
    'Belts running your way push you on. Belts running back hold you down',
  );
  belt(zn, 36);
  lane(zn, 8, 10, { cp: true });
  ingots(zn, zn.x - 4, zn.y, zn.z - 4);

  // ===== B. The crusher row: presses over the line ================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
    press(zn, x, y, z0 + 12, { w: 7, rest: 2.2 });
    press(zn, x, y, z0 + 22, { w: 7, rest: 2.2, phase: 0.5 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 16);
    zn.pt(0, 0, z0 + 17, 'g');
    zn.pt(0, 0, z0 + 28);
    zn.comms({
      id: 'c3-02-press',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 3], s: [8, 4, 3] },
      text: 'The presses glow before they drop. Go on the glow fading.',
    });
    zn.z = z0 + 30;
  }
  c.chute(6, 26);
  c.gaps(3, 3.6);
  belt(zn, 30);
  // ===== C. Against the belt ======================================================================
  {
    lane(zn, 8, 10, { cp: true });
    belt(zn, 24, { against: true });
    furnace(zn, zn.x + 9, zn.y, zn.z - 10, 5, 4, -1);
  }
  c.gaps(3, 3.4);
  belt(zn, 30);
  c.collapseRun(4);
  lane(zn, 10, 10, { cp: true });
  return done(zn);
}

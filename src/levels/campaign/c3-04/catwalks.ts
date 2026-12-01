/**
 * 3-4 ASSEMBLY LINE NINE — zone 3: the catwalks and station four.
 *
 * Up over the line on the catwalks the fitters use, past the foreman's office (the order sheet is
 * on its desk), to the last station at the head of the line.
 */
import { press, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { frame, station } from './stations';

export function build() {
  const zn = open('c3-04-c', 3403);
  const b = zn.b,
    c = zn.course;
  lift(zn, 7);
  zn.comms({
    id: 'c3-04-catwalk',
    who: 'kite',
    at: { p: [zn.x, zn.y + 2, zn.z - 3], s: [8, 4, 3] },
    text: 'They hang them up like coats. Hundreds of them.',
  });
  rail(zn, 28, { drop: 1 });
  for (let k = 0; k < 4; k++) frame(zn, zn.x + (k % 2 ? 6 : -6), zn.y - 8, zn.z - 26 + k * 7);
  c.gaps(3, 3.6);
  // ===== The foreman's office (the order sheet) ===================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const ox = x - 8;
    b.plat(ox, y + 1.6, z0 + 8, 6, 8, { mat: 'alt' });
    b.decor('box', [ox - 1.5, y + 2.4, z0 + 8], [1.6, 1, 3], 'base');
    zn.page('c3-04-sheet', ox + 0.5, y + 2.6, z0 + 8);
    zn.detour(
      [x - 2.5, y, z0 + 6, 'j', 0.8],
      [ox + 0.5, y + 1.6, z0 + 8, undefined, 0.8],
      [x - 2, y, z0 + 12, undefined, 1.2],
    );
    zn.goal({
      id: 'sheet',
      kind: 'pages',
      ids: ['c3-04-sheet'],
      optional: true,
      label: 'Find the order sheet',
    });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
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
  c.collapseRun(4);
  rail(zn, 30, { drop: 2 });
  c.gaps(3, 3.6);
  station(zn, 'station-4', zn.z);
  zn.goal({ id: 'line-c', kind: 'destroy', tag: 'station', count: 1, label: 'Break station four' });
  zn.comms({
    id: 'c3-04-stopped',
    who: 'dess',
    on: 'goal:line-c',
    text: 'Line Nine has stopped. Every frame on it just went dark.',
  });
  lane(zn, 10, 10, { cp: true });
  return done(zn);
}

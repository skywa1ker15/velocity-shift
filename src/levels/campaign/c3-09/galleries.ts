/**
 * 3-9 REGENT'S CAUSEWAY — zone 2: the side galleries.
 *
 * Galleries along the causeway where the forge keeps its books, and its guns. The ledger room is
 * open: whoever ordered the first Wardens signed for them.
 */
import { arena } from '../../kit/arena';
import { rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';
import { station } from '../c3-04/stations';

const FIGHT = 'c3-09-gallery';

export function build() {
  const zn = open('c3-09-b', 3902);
  const b = zn.b,
    c = zn.course;
  rail(zn, 30, { drop: 1 });
  // ===== The ledger room ===========================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const ox = x - 8;
    b.plat(ox, y + 1.6, z0 + 8, 6, 8, { mat: 'alt' });
    b.decor('box', [ox - 1.5, y + 2.4, z0 + 8], [1.6, 1, 3], 'base');
    zn.page('c3-09-ledger', ox + 0.5, y + 2.6, z0 + 8);
    zn.detour(
      [x - 2.5, y, z0 + 6, 'j', 0.8],
      [ox + 0.5, y + 1.6, z0 + 8, undefined, 0.8],
      [x - 2, y, z0 + 12, undefined, 1.2],
    );
    zn.goal({
      id: 'ledger',
      kind: 'pages',
      ids: ['c3-09-ledger'],
      optional: true,
      label: 'Find the ledger room',
    });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.gaps(3, 3.6);
  arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 32,
    wallH: 1.6,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: -3, w: 3, d: 2, h: 1.8, mat: 'dark' },
      { x: 6, z: 3, w: 3, d: 2, h: 1.8, mat: 'dark' },
      { x: -2, z: 9, w: 3, d: 2, h: 1.8, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'turret', x: -11, z: 14 },
          { kind: 'turret', x: 11, z: 14 },
          { kind: 'forgehand', x: 0, z: 8 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'tinker', x: -6, z: 12 },
          { kind: 'tinker', x: 6, z: 12 },
          { kind: 'forgehand', x: 0, z: 12, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -12],
      [6, 0, undefined, 1.4],
      [-6, 10, undefined, 1.4],
      [0, 14, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the gallery' });
  zn.goal({
    id: 'turrets',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear the gallery without a hit',
  });
  zn.comms({
    id: 'c3-09-elite',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Elite Forgehands. Same trick: get behind them.',
  });
  lane(zn, 8, 28, { cp: true });
  station(zn, 'engine-2', zn.z);
  zn.goal({
    id: 'engine-b',
    kind: 'destroy',
    tag: 'engine',
    count: 1,
    label: 'Break the second gate engine',
  });
  c.collapseRun(4);
  c.gaps(2, 3.4);
  lane(zn, 8, 10);
  return done(zn);
}

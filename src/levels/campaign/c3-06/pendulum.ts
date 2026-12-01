/**
 * 3-6 CLOCKFACE — zone 3: the pendulum hall.
 *
 * The pendulum swings the length of a hall below the face. A light patrol keeps it. The
 * clockmaker's bench is in an alcove off the hall, a note still pinned over it.
 */
import { arena } from '../../kit/arena';
import { rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';
import { gear } from './gears';

const FIGHT = 'c3-06-patrol';

export function build() {
  const zn = open('c3-06-c', 3603);
  const b = zn.b,
    c = zn.course;
  c.gaps(3, 3.6);
  c.stairs(3, 0.8);
  // ===== The clockmaker's alcove (the note) ======================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const ox = x - 8;
    b.plat(ox, y + 1.6, z0 + 8, 6, 8, { mat: 'alt' });
    b.decor('box', [ox - 1.5, y + 2.4, z0 + 8], [1.6, 1, 3], 'base');
    zn.page('c3-06-note', ox + 0.5, y + 2.6, z0 + 8);
    zn.detour(
      [x - 2.5, y, z0 + 6, 'j', 0.8],
      [ox + 0.5, y + 1.6, z0 + 8, undefined, 0.8],
      [x - 2, y, z0 + 12, undefined, 1.2],
    );
    zn.goal({
      id: 'note',
      kind: 'pages',
      ids: ['c3-06-note'],
      optional: true,
      label: "Find the clockmaker's note",
    });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 30,
    wallH: 1.4,
    floorMat: 'alt',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -5, z: -2, w: 3, d: 2, h: 1.6, mat: 'dark' },
      { x: 5, z: 5, w: 3, d: 2, h: 1.6, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -5, z: 8 },
          { kind: 'stalker', x: 5, z: 10 },
          { kind: 'turret', x: 0, z: 14 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'tinker', x: -7, z: 12 },
          { kind: 'stalker', x: 7, z: 12, from: 'hard' },
        ],
      },
    ],
    line: [
      [-3, -11],
      [4, 1, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the pendulum hall' });
  zn.comms({
    id: 'c3-06-patrol',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'A patrol. Light, but they will call for more if you dawdle.',
  });
  // the pendulum: a great bob hanging over the hall, still
  b.decor('box', [a.x, a.y + 16, a.z], [0.5, 22, 0.5], 'dark');
  b.decor('orb', [a.x, a.y + 5, a.z], [4, 4, 1.4], 'alt', { glow: 0.2 });
  gear(zn, a.x - a.w / 2 - 8, a.y + 6, a.z, 10);
  lane(zn, 8, 26, { cp: true });
  rail(zn, 30, { drop: 1 });
  c.gaps(3, 3.6);
  c.collapseRun(4);
  lane(zn, 8, 10);
  return done(zn);
}

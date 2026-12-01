/**
 * 3-8 PROVING GROUND — zone 2: the test floor.
 *
 * The round floor where Wardens are proved. Kite gets the whole catalogue, three waves of it.
 * Sable's observation slit looks down from the wall, if you can get up to it.
 */
import { arena } from '../../kit/arena';
import { stack } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

const FIGHT = 'c3-08-trial';

export function build() {
  const zn = open('c3-08-b', 3802);
  const b = zn.b,
    c = zn.course;
  c.gaps(2, 3.4);
  c.stairs(3, 0.8);
  c.collapseRun(4);
  // ===== The observation slit (hidden) ==============================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const ox = x - 8;
    b.plat(ox, y + 1.6, z0 + 8, 6, 8, { mat: 'alt' });
    b.decor('box', [ox - 2.8, y + 3.4, z0 + 8], [0.4, 0.5, 5], 'accent', { glow: 0.8 });
    b.trigger([ox, y + 3, z0 + 8], [5, 3, 6], 'done:floor');
    zn.goal({ id: 'floor', kind: 'custom', optional: true, label: "Find Sable's observation slit" });
    zn.secret('c3-08-slit', [ox, y + 3, z0 + 8], [5, 3, 6]);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 32,
    wallH: 1.8,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: -4, w: 3, d: 3, h: 1.8, mat: 'dark' },
      { x: 7, z: 2, w: 3, d: 3, h: 1.8, mat: 'dark' },
      { x: 0, z: 9, w: 4, d: 2, h: 1.2, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -6, z: 6 },
          { kind: 'stalker', x: 6, z: 8 },
          { kind: 'skimmer', x: 0, z: 12 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'turret', x: -12, z: 14 },
          { kind: 'tinker', x: 0, z: 13 },
          { kind: 'stalker', x: 8, z: 10 },
        ],
      },
      {
        when: 1,
        delay: 1,
        spawns: [
          { kind: 'forgehand', x: 0, z: 10 },
          { kind: 'skimmer', x: -8, z: 12, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -12],
      [6, -2, undefined, 1.4],
      [-6, 8, undefined, 1.4],
      [0, 14, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 14, a.y + 2.6, a.z - 15],
    [a.x + 14, a.y + 10, a.z + 15],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Survive the first three waves' });
  zn.comms({
    id: 'c3-08-catalogue',
    who: 'sable',
    on: `fight:${FIGHT}:start`,
    text: 'The whole catalogue, Kite. Show me what you are.',
  });
  for (const sx of [-1, 1]) stack(zn, a.x + sx * (a.w / 2 + 5), a.y, a.z, 24, 2);
  lane(zn, 8, 30, { cp: true });
  c.collapseRun(4);
  lane(zn, 8, 10);
  return done(zn);
}

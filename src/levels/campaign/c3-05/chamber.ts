/**
 * 3-5 THE BELLOWS — zone 2: the cinder chamber.
 *
 * The middle chamber, where the draught carries embers up off the fires: Cinder Skimmers ride it.
 */
import { arena } from '../../kit/arena';
import { stack } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

const FIGHT = 'c3-05-cinders';

export function build() {
  const zn = open('c3-05-b', 3502);
  const c = zn.course;
  lift(zn, 6);
  c.gaps(2, 3.4);
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 28,
    wallH: 1.4,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: 0, w: 2, d: 3, h: 1.8, mat: 'dark' },
      { x: 6, z: 4, w: 2, d: 3, h: 1.8, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'skimmer', x: -6, z: 8 },
          { kind: 'skimmer', x: 6, z: 10 },
          { kind: 'stalker', x: 0, z: 10 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'skimmer', x: 0, z: 12 },
          { kind: 'skimmer', x: -7, z: 12, from: 'hard' },
          { kind: 'tinker', x: 7, z: 12 },
        ],
      },
    ],
    line: [
      [-3, -10],
      [4, 2, undefined, 1.4],
      [0, 12, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 12, a.y + 2.6, a.z - 13],
    [a.x + 12, a.y + 10, a.z + 13],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the cinder chamber' });
  zn.goal({
    id: 'untouched',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear the cinder chamber without a hit',
  });
  zn.comms({
    id: 'c3-05-skimmers',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Skimmers ride the draught. Hit them as they come down.',
  });
  for (const sx of [-1, 1]) stack(zn, a.x + sx * (a.w / 2 + 5), a.y, a.z, 22, 1.8);
  lane(zn, 8, 26, { cp: true });
  lift(zn, 7);
  c.collapseRun(4);
  c.gaps(2, 3.6);
  lane(zn, 8, 10);
  return done(zn);
}

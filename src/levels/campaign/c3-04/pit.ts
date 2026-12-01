/**
 * 3-4 ASSEMBLY LINE NINE — zone 2: the parts pit and station three.
 *
 * Below the line, the pit where parts are sorted. Tinkers keep the unfinished Wardens running;
 * turrets watch from the racks. Some of the frames on the floor are further along than they look.
 */
import { arena } from '../../kit/arena';
import { belt, ingots } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { frame, station } from './stations';

const FIGHT = 'c3-04-pit';

export function build() {
  const zn = open('c3-04-b', 3402);
  const c = zn.course;
  c.gaps(3, 3.6);
  c.collapseRun(4);
  c.chute(5, 24);
  const a = arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 32,
    wallH: 1.6,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: -3, w: 3, d: 2, h: 1.8, mat: 'dark' },
      { x: 6, z: 2, w: 2, d: 3, h: 1.8, mat: 'dark' },
      { x: 0, z: 8, w: 4, d: 1.5, h: 1.2, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -6, z: 6, asleep: true, wake: 9 },
          { kind: 'stalker', x: 6, z: 8, asleep: true, wake: 9 },
          { kind: 'tinker', x: 0, z: 12 },
          { kind: 'turret', x: -11, z: 14 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'turret', x: 11, z: 14 },
          { kind: 'tinker', x: -4, z: 13 },
          { kind: 'stalker', x: 4, z: 12, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -12],
      [5, -1, undefined, 1.4],
      [-5, 10, undefined, 1.4],
      [0, 14, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the parts pit' });
  zn.goal({
    id: 'presses',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear the parts pit without a hit',
  });
  zn.comms({
    id: 'c3-04-tinkers',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Tinkers. They keep the others running. Turrets on the racks.',
  });
  for (let k = 0; k < 4; k++) frame(zn, a.x + (k % 2 ? 9 : -9), a.y, a.z - 10 + k * 7);
  ingots(zn, a.x - 10, a.y, a.z + 6);
  lane(zn, 8, 28, { cp: true });
  lift(zn, 6);
  station(zn, 'station-3', zn.z);
  zn.goal({ id: 'line-b', kind: 'destroy', tag: 'station', count: 1, label: 'Break station three' });
  belt(zn, 30);
  c.gaps(2, 3.4);
  c.stairs(3, 0.8);
  c.collapseRun(4);
  lane(zn, 8, 10);
  return done(zn);
}

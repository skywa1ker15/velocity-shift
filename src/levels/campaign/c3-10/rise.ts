/**
 * 3-10 REGENT ANVIL — zone 3: the molten rise (phase two).
 *
 * The metal comes up round the forge and Tinkers come down off the cranes to mend him. Beat them,
 * then cut the crane magnet's two chains: it drops on him.
 */
import { arena } from '../../kit/arena';
import { rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';
import { anvilSpawn, cutPoint, forgePit, FORGE_X } from './forge';

const FIGHT = 'c3-10-rise';
const MENDERS = 'c3-10-menders';

export function build() {
  const zn = open('c3-10-c', 31003, 20);
  const b = zn.b,
    c = zn.course;
  const zStart = zn.z - 20;
  arena(zn, {
    fight: MENDERS,
    w: 12,
    d: 28,
    wallH: 1.2,
    floorMat: 'base',
    exitGate: `goal:${MENDERS}`,
    waves: [
      {
        spawns: [
          { kind: 'tinker', x: -3, z: 6 },
          { kind: 'tinker', x: 3, z: 9 },
          { kind: 'stalker', x: 0, z: 10 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'tinker', x: 0, z: 12, from: 'hard' },
          { kind: 'stalker', x: 3, z: 12 },
        ],
      },
    ],
    line: [
      [-2, -10],
      [2, 2, undefined, 1.4],
      [0, 12, undefined, 1.4],
    ],
  });
  zn.goal({ id: MENDERS, kind: 'clear', fight: MENDERS, label: 'Beat the Tinkers off him' });
  zn.comms({
    id: 'c3-10-menders',
    who: 'dess',
    on: `fight:${MENDERS}:start`,
    text: 'Tinkers, coming to mend him. Do not let them reach the forge.',
  });
  lane(zn, 6, 12, { cp: true });
  const chains: { p: [number, number, number]; ev: string }[] = [];
  for (let i = 1; i <= 2; i++) {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'base' });
    zn.checkpoint(z0 + 2);
    const ev = `c3-10-magnet-${i}`;
    cutPoint(zn, x - 4, y, z0 + 9, ev, 3);
    chains.push({ p: [x - 4, y + 1.8, z0 + 9], ev });
    zn.at(x - 2.6, y, z0 + 7.8, 'x', 0.8);
    zn.at(x - 2.6, y, z0 + 10.4, `until:${ev}`, 0.8);
    zn.at(x + 2, y, z0 + 13, 'nx', 1.2);
    zn.at(x, y, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
    if (i === 1) {
      rail(zn, 26, { drop: 0 });
      c.gaps(2, 3.4);
    }
  }
  const zEnd = zn.z;
  // the crane over his forge and its magnet
  b.decor('box', [FORGE_X, 22, (zStart + zEnd) / 2], [2, 1.2, 40], 'dark');
  b.decor('box', [FORGE_X, 14, (zStart + zEnd) / 2 + 10], [6, 1.6, 6], 'alt');
  forgePit(zn, zStart, zEnd + 10, 0);
  const t = anvilSpawn(FORGE_X, 0, Math.min((zStart + zEnd) / 2 + 10, zStart + 18), 'p2', chains);
  zn.fight({
    id: FIGHT,
    floors: [t.floor],
    trigger: { p: [0, 2, zStart + 6], s: [12, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: "Cut the crane magnet's chains" });
  zn.comms({
    id: 'c3-10-phase3',
    who: 'kite',
    on: `boss:${FIGHT}:phase3`,
    text: 'He is still standing. He is coming into the crucible after me.',
  });
  lane(zn, 12, 10, { cp: true });
  return done(zn);
}

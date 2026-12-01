/**
 * 2-6 BLACKWATER DESCENT — zone 3: the bottom grate.
 *
 * The last wells, and the shaft's floor: a great iron grate over the old city's cisterns, the
 * Still waiting on it. Clear them and the grate's hatch opens on the old city.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { descent } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver } from '../c2-05/works';
import { waterColumn } from './drain';

const GROUND = -120;
const FIGHT = 'c2-06-grate';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-06-c', seed: 2603, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16, { mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  const s1 = descent(zn, { w: 12, ledges: 10, wallMat: 'base', ledgeMat: 'dark' });
  waterColumn(zn, s1.x - 4.2, s1.z, s1.yFoot, s1.yTop + 2, 1.2);
  c.wallChain();

  // ===== The bottom grate ============================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 32,
    wallH: 9,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: 2, w: 3, d: 3, h: 2.2, mat: 'alt' },
      { x: 7, z: -4, w: 3, d: 3, h: 2.2, mat: 'alt' },
      { x: 4, z: 10, w: 5, d: 1.4, h: 1.4, mat: 'base' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 8, asleep: true, wake: 12 },
          { kind: 'stalker', x: -5, z: 6, asleep: true, wake: 11 },
          { kind: 'skimmer', x: 5, z: 8, asleep: true, wake: 16 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: -4, z: 12 },
          { kind: 'stalker', x: 4, z: 13, hardElite: true },
          { kind: 'skimmer', x: 0, z: 14, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -10],
      [-6, 4, undefined, 1.4],
      [2, 12, undefined, 1.4],
    ],
  });
  a.fight.air = airOver(a.x, a.y, a.z, 30, 32, 2.6, 11);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the bottom grate' });
  zn.goal({
    id: 'untouched',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Take no damage on the bottom grate',
  });
  zn.goal({
    id: 'fast',
    kind: 'level',
    rule: 'under',
    seconds: 180,
    optional: true,
    label: 'Reach the bottom in under three minutes',
  });
  // the grate's bars across the court's floor
  for (let k = -6; k <= 6; k++) b.decor('box', [a.x + k * 2.2, a.y + 0.03, a.z], [0.2, 0.05, 31], 'alt');
  for (const sx of [-14, 14]) gaslamp(zn, a.x + sx, a.y, a.z - 8, 3.4, sx > 0 ? -1 : 1);
  zn.comms({
    id: 'c2-06-down',
    who: 'bram',
    on: `goal:${FIGHT}`,
    text: 'You made the bottom. The old city is through that hatch. Mind the lighthouse beam.',
  });
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x - 3.4, zn.y, z0 + 6, 3.4, 1);
  }

  // along the old city's culvert ledge to the hatch
  zn.course.gaps(2, 3.2);
  zn.course.stairs(3, 0.5);
  lane(zn, 10, 10);
  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: true, details: [], groundPlane: false };
  return zn.close({ w: 6 });
}

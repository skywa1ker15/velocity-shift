/**
 * 2-7 LIGHTHOUSE PROTOCOL — zone 1: the breakwater.
 *
 * The harbour light still burns: its beam can burn through stasis, if it can be aimed. Run the
 * breakwater out to the first mirror tower with the sea breaking on the stones. Lancers on the
 * beacon platform across the harbour mouth duel you over the water. Cut the first mirror's chain:
 * it swings round, catches the beam and throws it on to the first stasis barrier.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, piles, wireRun } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { barrier, beamRay, mirrorTower } from './beam';

const GROUND = -4;
const FIGHT = 'c2-07-beacon';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-07-a', seed: 2701, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  zn.comms({
    id: 'c2-07-start',
    who: 'bram',
    on: 'zone:start',
    text: 'The harbour light. Turn its beam on the barriers and it burns through stasis like fog.',
  });

  // ===== A. The quay and the breakwater =====================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, -4.8, 0, z0 + 6, 3.4, 1);
    // the lighthouse far off to the left, its lamp lit (decoration: the beam comes from here)
    b.decor('box', [-60, 14, z0 + 120], [8, 40, 8], 'base');
    b.decor('box', [-60, 36, z0 + 120], [6, 4, 6], 'accent', { glow: 1 });
  }
  c.gaps(3, 3.4);
  c.stairs(3, 0.6);
  wireRun(zn, 26, { drop: 0 });
  c.collapseRun(4);
  c.stairs(3, -0.6);

  // ===== B. The beacon platform: Lancers across the harbour mouth ================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 30,
    wallH: 1.2,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -5, z: -4, w: 3, d: 1.4, h: 1.6, mat: 'dark' },
      { x: 6, z: 2, w: 1.4, d: 4, h: 1.6, mat: 'dark' },
      { x: -2, z: 8, w: 4, d: 1.4, h: 1.6, mat: 'dark' },
    ],
    raised: [
      { id: 'beacon-l', x: -9, z: 9, w: 5, d: 6, h: 1.5, steps: 'l', mat: 'dark' },
      { id: 'beacon-r', x: 9, z: 11, w: 5, d: 6, h: 1.5, steps: 'r', mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -9, z: 9, on: 'beacon-l', asleep: true, wake: 22 },
          { kind: 'lancer', x: 9, z: 11, on: 'beacon-r', asleep: true, wake: 22 },
          { kind: 'stalker', x: 0, z: 4, asleep: true, wake: 11 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: 0, z: 12 },
          { kind: 'stalker', x: 4, z: 12, hardElite: true },
        ],
      },
    ],
    line: [
      [-3, -10],
      [4, 2, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 12, a.y + 2.6, a.z - 14],
    [a.x + 12, a.y + 10, a.z + 14],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Take the beacon platform' });
  piles(zn, a.x, a.y - 0.5, a.z, a.w + 2, a.d + 2);

  // ===== C. The first mirror and the first barrier ===================================================
  const M1 = 'c2-07-mirror-1';
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 14, 14, 28);
    zn.checkpoint(z0 + 3);
    const cut = mirrorTower(zn, M1, x - 5, y, z0 + 8, 8);
    barrier(zn, x - 7, x + 7, y, z0 + 22, 6, M1);
    // the beam: from the lighthouse to the mirror, then along the way to the barrier
    beamRay(zn, [x - 60, y + 9.6, z0 + 8], [x - 5, y + 9.6, z0 + 8], M1);
    beamRay(zn, [x - 5, y + 9.6, z0 + 8], [x - 5, y + 9.6, z0 + 22], M1);
    b.prompt([x, y + 1.5, z0 + 4], [14, 4, 4], 'look', 'Cut the mirror free: it turns to catch the beam');
    zn.goal({ id: 'barrier-1', kind: 'custom', label: 'Turn the first mirror' });
    zn.campaign.relays ??= [];
    zn.campaign.relays.push({ all: [M1], fires: 'done:barrier-1' });
    zn.at(cut[0] + 1.4, y, cut[2] - 1.2, 'x', 0.8);
    zn.at(cut[0] + 1.4, y, cut[2] + 1.2, `until:${M1}`, 0.8);
    zn.at(x, y, z0 + 18, 'nx', 1.2);
    zn.at(x, y, z0 + 27, undefined, 1.2);
    zn.comms({
      id: 'c2-07-burn',
      who: 'dess',
      on: 'goal:barrier-1',
      text: 'Look at that. It burns the stasis right off. Two more barriers.',
    });
    zn.z = z0 + 28;
  }
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x + 4.8, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}

/**
 * 2-1 RAINFALL DISTRICT — zone 3: the waterline.
 *
 * The low district: plank walks on piles over the black water, stepping down past the drowned
 * ground floors to the ferry quay. A storm drain runs under the last terrace: drop through its
 * grate on the right and run the culvert to come out by the quay (the optional route). At the quay
 * the Still are waiting: Stalkers on the boards and a Lancer on the ferry office's roof.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, marenTown, piles, weed } from '../../kit/maren';
import { wallZ } from '../../kit/parts';
import { hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -16;
const FIGHT = 'c2-01-quay';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-01-c', seed: 2103, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  // ===== A. The last roof, and down the stairs to the walks ======================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 10, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, 4.2, 0, z0 + 8, 3.4, -1);
  }
  c.stairs(4, -1.2);
  // ===== B. The plank walks: gaps between landings on piles =========================================
  {
    const z0 = zn.z;
    lane(zn, 12, 7, { cp: true, mat: 'dark' });
    piles(zn, zn.x, zn.y - 0.5, z0 + 6, 6, 11);
    weed(zn, zn.x - 3.6, zn.y - 0.4, z0 + 4, 1.4);
  }
  c.gaps(3, 3.2);
  hurdleRun(zn, { pattern: 'js' });
  zn.corner(1, 10);

  // ===== C. The drowned terrace: the storm drain under it ===========================================
  {
    const z0 = zn.z;
    const LEN = 40;
    b.plat(zn.x, zn.y, z0 + LEN / 2, 10, LEN);
    zn.checkpoint(z0 + 3);
    // the drain's grate on the right: a hole in a side landing, the culvert below
    const gx = zn.x - 8,
      gy = zn.y;
    b.plat(gx, gy, z0 + 6, 6, 6);
    // the culvert: a tunnel at water level running alongside the terrace, out at its far end
    const cy = gy - 3.6;
    b.plat(gx, cy, z0 + 22, 3.6, 34, { mat: 'dark' });
    b.solid({ p: [gx, cy + 3.3, z0 + 24.5], s: [4.4, 0.4, 29], mat: 'dark' });
    wallZ(zn, gx - 2.05, z0 + 5, z0 + 39, cy, 3.1, 0.5, [], { mat: 'base' });
    // the grate's opening: drop in from the landing's far side
    b.plat(gx, gy - 1.8, z0 + 9.6, 3.2, 1.2, { mat: 'dark' });
    b.trigger([gx, cy + 1.5, z0 + 22], [3.4, 3, 6], 'done:drain');
    zn.goal({ id: 'drain', kind: 'custom', optional: true, label: 'Take the storm-drain route' });
    // the culvert comes out on a ledge, and steps climb back to the terrace's end
    b.plat(gx, cy + 1.2, z0 + 40.5, 3.6, 3);
    b.plat(gx + 2.6, cy + 2.4, z0 + 40.5, 1.6, 3);
    for (let k = 0; k < 6; k++) weed(zn, gx + 1.6, cy + 3, z0 + 10 + k * 5, 1.2, 2);
    gaslamp(zn, zn.x + 4.2, zn.y, z0 + 14, 3.4, -1);
    gaslamp(zn, zn.x - 4.2, zn.y, z0 + 30, 3.4, 1);
    b.breakable('barrel', zn.x + 3.6, zn.y, z0 + 22);
    b.breakable('crate', zn.x - 3.4, zn.y, z0 + 18, { yaw: 0.5 });
    zn.pt(0, 0, z0 + LEN - 1);
    zn.z = z0 + LEN;
  }
  c.stairs(3, -0.8);

  // ===== D. The ferry quay ======================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 36,
    wallH: 4.5,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    cover: [
      // bollards, stacked crates, the ticket booth
      { x: -6, z: -4, w: 2.4, d: 2.4, h: 1.6, mat: 'alt' },
      { x: 7, z: 4, w: 3, d: 2, h: 1.8, mat: 'alt' },
      { x: -3, z: 9, w: 3, d: 3, h: 2.4, mat: 'base' },
    ],
    raised: [{ id: 'office', x: 10, z: 13, w: 7, d: 6, h: 1.5, steps: 'r', mat: 'base' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -5, z: 2, asleep: true, wake: 12 },
          { kind: 'stalker', x: 5, z: 8, asleep: true, wake: 12 },
          { kind: 'lancer', x: 10, z: 13, on: 'office', asleep: true, wake: 20 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'stalker', x: -8, z: 12 },
          { kind: 'stalker', x: 2, z: 14, hardElite: true },
          { kind: 'lancer', x: -10, z: -10, from: 'hard' },
        ],
      },
    ],
    line: [
      [-3, -10],
      [-8, 2, undefined, 1.4],
      [0, 14, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the ferry quay' });
  for (const sx of [-14, 14])
    for (const sz of [-12, 6]) gaslamp(zn, a.x + sx, a.y, a.z + sz, 3.4, sx > 0 ? -1 : 1);
  b.breakable('barrel', a.x + 9, a.y, a.z - 9);
  b.breakable('crate', a.x - 9.5, a.y, a.z + 5, { yaw: 0.3 });
  zn.comms({
    id: 'c2-01-bram',
    who: 'bram',
    on: `goal:${FIGHT}`,
    text: "You're the runner Dess keeps talking about. Get aboard. Mind the water, it bites now.",
  });

  // ===== E. Onto the ferry pontoon ==============================================================
  {
    const z0 = zn.z;
    lane(zn, 14, 9, { cp: true, mat: 'dark' });
    piles(zn, zn.x, zn.y - 0.5, z0 + 7, 8, 13);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 1 },
    only: { rooftops: ['mast'] },
    density: 0.25,
    details: ['metropolis'],
    flora: 0.3,
  };
  marenTown(zn, { eaves: [3, 10], stilts: true });
  return zn.close({ w: 8 });
}

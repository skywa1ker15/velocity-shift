/**
 * 2-3 FERRYMAN'S RUN — zone 3: the lock.
 *
 * The convoy's way up to the high canal is the great lock. Its chamber stands empty: run in along
 * the bottom, past the barges waiting there, and cut the sluice chain on the upper gate. The water
 * comes in and lifts everything, you included, to the lock's top. The Still hold the lock walls:
 * clear them and Bram's barges go through.
 */
import { arena } from '../../kit/arena';
import { risingWater } from '../../kit/cistern';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, marenTown, piles, weed } from '../../kit/maren';
import { steps } from '../../kit/parts';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { sluice } from '../c2-02/hall';

const GROUND = -8;
const LIFT = 7;
const FIGHT = 'c2-03-walls';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-03-c', seed: 2303, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;
  zn.campaign.water = true;

  // ===== A. The lower pound: jetties to the lock's foot =============================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20, { mat: 'dark' });
    piles(zn, 0, -0.5, z0 + 10, 11, 19, GROUND);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, 5, 0, z0 + 10, 3.4, -1);
  }
  c.gaps(2, 3.2);
  c.wallChain();

  // ===== B. The lock chamber: in along the bottom, cut the sluice, ride the water up ==============
  const FILL = 'c2-03-fill';
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    const LEN = 54,
      W = 14;
    const z1 = z0 + LEN;
    b.plat(x, y, z0 + LEN / 2, W + 2, LEN, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    // the chamber's walls (the lock walls the fight is on stand on top of them)
    for (const e of [-1, 1])
      b.solid({ p: [x + e * (W / 2 + 1.5), y + LIFT / 2, z0 + LEN / 2], s: [3, LIFT, LEN], mat: 'base' });
    // the upper gate at the far end: its top a step under the lock's top level
    b.solid({ p: [x, y + (LIFT - 0.3) / 2, z1 + 0.75], s: [W + 6, LIFT - 0.3, 1.5], mat: 'base' });
    // the sluice: its post stands in the chamber, the chain cut from the bottom
    const s = sluice(zn, x - 3, y, z1 - 20, FILL);
    // the lock's water (it fills the chamber up to the stair), and the barges waiting on it
    risingWater(zn, {
      x,
      z: z0 + (LEN - 14) / 2 + 2,
      w: W - 0.1,
      d: LEN - 18,
      levels: [y + 0.05, y + LIFT - 1],
      stages: [{ on: FILL, at: 1 }],
      speed: 1.2,
      float: { w: 4.4, d: 12, dx: 3.6, dz: -6 },
    });
    // the stair up the chamber's far end to the gate's top
    {
      const keep = [zn.x, zn.y, zn.z] as const;
      zn.x = x;
      zn.y = y;
      zn.z = z1 - 13.4;
      steps(zn, 10, 0.66, W - 1, 1.2, 'base');
      [zn.x, zn.y, zn.z] = keep;
    }
    zn.at(x, y, z0 + 6);
    zn.at(s[0] + 1.3, y, s[2] - 0.8, 'x', 0.8);
    zn.at(s[0] - 1.3, y, s[2] - 0.8, `until:${FILL}`, 0.8);
    zn.at(s[0] - 1.3, y, s[2] - 1, 'nx', 0.8);
    zn.at(x, y, z1 - 15, undefined, 1.2);
    zn.at(x, y + 6.6, z1 - 1.4, undefined, 1.2);
    for (let k = 0; k < 4; k++)
      weed(zn, x + (k % 2 ? 1 : -1) * (W / 2 - 0.2), y + 3, z0 + 8 + k * 11, 2.2, 4);
    zn.comms({
      id: 'c2-03-fill',
      who: 'bram',
      at: { p: [s[0], y + 2, s[2] - 1], s: [6, 4, 4] },
      text: 'That is the sluice. Hold on to something. Up we go.',
    });
    zn.x = x;
    zn.y = y + LIFT;
    zn.z = z1 + 1.5;
  }

  // ===== C. The lock walls: the Still holding the top ============================================
  {
    const z0 = zn.z;
    lane(zn, 6, 10, { mat: 'dark' });
    void z0;
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 28,
    wallH: 1.2,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: 0, w: 2, d: 6, h: 1.6, mat: 'dark' },
      { x: 6, z: 6, w: 3, d: 2, h: 1.6, mat: 'dark' },
    ],
    raised: [{ id: 'house', x: 9, z: -6, w: 6, d: 6, h: 1.5, steps: 'r', mat: 'dark' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -3, z: 4, asleep: true, wake: 12 },
          { kind: 'stalker', x: 4, z: -2, asleep: true, wake: 12 },
          { kind: 'lancer', x: 9, z: -6, on: 'house', asleep: true, wake: 18 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'stalker', x: 0, z: 10, hardElite: true },
          { kind: 'stalker', x: -8, z: 9 },
          { kind: 'lancer', x: -9, z: 11 },
        ],
      },
    ],
    line: [
      [-3, -8],
      [3, 3, undefined, 1.4],
      [0, 11, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the lock walls' });
  for (const sx of [-12.2, 12.2]) gaslamp(zn, a.x + sx, a.y, a.z + 4, 3.2, sx > 0 ? -1 : 1);
  zn.comms({
    id: 'c2-03-through',
    who: 'bram',
    on: `goal:${FIGHT}`,
    text: 'Gates open. The barges are through. I owe you a dry bed, runner.',
  });
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true });
    gaslamp(zn, zn.x - 4.4, zn.y, z0 + 7, 3.2, 1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.5 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: false,
    details: [],
  };
  marenTown(zn, { eaves: [8, 16], stilts: true, setback: 12 });
  return zn.close({ w: 8 });
}

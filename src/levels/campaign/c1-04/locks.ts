/**
 * 1-4 THE UNDERCROFT — zone 3: the sluice locks (length pass).
 *
 * Between the flooded galleries and the hub, the old water stair: three lock chambers that once
 * passed barges of stone down to the hub's level. Each is a walled pool whose water is the floor;
 * the way out of each is at another height from the way in, so the water itself has to be moved.
 *
 *  1. The first lock: the way out is four metres up across the water. Climb the quay, cut the
 *     counterweight's chain at its end, and ride the water up to the far door.
 *  2. The keepers' hall between the locks: statues of the lock-keepers in the dark, and a shield.
 *  3. The second lock: the way out is below the water, behind a gate. Cut the drain chain over the
 *     water and sink with it; the gate lifts as the level falls.
 *  4. The culvert: stepping stones over the race, the culvert's walls to run.
 *  5. The third lock, the first one harder: two quays, two chains, two rises.
 *  6. The last pair: down again into the barge pool, and up to the hub's door.
 *
 * This is the hub in small, so the hub's counterweights make sense when Kite gets there.
 */
import { counterweight, doorWall, lightShaft, risingWater, undercroft, vaultHall } from '../../kit/cistern';
import { wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { gate } from '../../kit/parts';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './well';

const D = 16;
const DOOR = 3.4;

/** A lock chamber's shell: pit floor, the four walls with their doors (`inC`/`outC` along x, sills over `y`). */
function chamber(
  zn: Zone,
  x: number,
  y: number,
  z0: number,
  inSill: number,
  outC: number,
  outSill: number,
  top: number,
) {
  const b = zn.b;
  const foot = y - 7;
  const z1 = z0 + 1 + D;
  b.plat(x, foot, z0 + 1 + D / 2, 14, D + 2, { h: 1 });
  doorWall(zn, 'x', z0 + 0.5, x - 7, x + 7, foot, top, 1, [{ c: x, w: 4, sill: inSill - foot, h: DOOR }]);
  doorWall(zn, 'x', z1 + 0.5, x - 7, x + 7, foot, top, 1, [
    { c: outC, w: 3.6, sill: outSill - foot, h: DOOR },
  ]);
  for (const e of [-1, 1])
    b.solid({ p: [x + e * 6.5, (foot + top) / 2, z0 + 1 + D / 2], s: [1, top - foot, D], mat: 'base' });
  // gauge marks up the side walls, a lamp at each level, the vault's ribs overhead (decoration)
  for (const yy of [y, y + 2, y + 4, y + 6, y + 8])
    b.decor('box', [x - 5.98, yy - 0.05, z0 + 4], [0.06, 0.1, 2], 'accent', { glow: 0.4 });
  wallLantern(zn, x - 6, y + 3, z0 + 9, 1);
  for (let k = 0; k < 4; k++) b.decor('box', [x, top + 0.4, z0 + 2 + k * 5], [14, 0.6, 0.8], 'dark');
  lightShaft(zn, x - 2, y, z0 + 9, top + 3, { w: 1.8, lean: 0.08 });
  return { foot, z1 };
}

/**
 * A lock whose way out is `rise` higher, across the water. The quay along its left wall climbs in
 * giant steps (one per two metres of rise); the chain is at its end, over the water.
 */
function lockUp(zn: Zone, rise: 4 | 8) {
  const b = zn.b;
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const top = y + rise + 6;
  const { z1 } = chamber(zn, x, y, z0, y, x - 4, y + rise, top);
  zn.checkpoint(z0 - 2.5, 0, y, [4, 5, 3]);
  const ev1 = zn.uid('lock'),
    ev2 = zn.uid('lock');
  const levels = rise === 4 ? [y, y + 4] : [y, y + 4, y + 8];
  risingWater(zn, {
    x: x - 1.2,
    z: z0 + 1 + D / 2,
    w: 9.5,
    d: D - 0.1,
    levels,
    stages:
      rise === 4
        ? [{ on: ev1, at: 1 }]
        : [
            { on: ev1, at: 1 },
            { on: ev2, at: 2 },
          ],
    speed: 1.4,
  });
  // the quay: blocks from the pit floor, each two metres higher
  const foot = y - 7;
  const quay = (za: number, zb: number, h: number) =>
    b.solid({
      p: [x + 4.8, (foot + y + h) / 2, (za + zb) / 2],
      s: [2.4, y + h - foot, zb - za],
      mat: h % 4 ? 'alt' : 'base',
    });
  quay(z0 + 1, z0 + 10, 2);
  quay(z0 + 10, z1, 4);
  // the line: in on the water, onto the quay sideways, up its step
  zn.at(x, y, z0 - 1, undefined, 1);
  zn.at(x - 2.5, y, z0 + 3.5, undefined, 1);
  zn.at(x + 0.9, y, z0 + 3.5, 'j', 0.6);
  zn.at(x + 4.8, y + 2, z0 + 3.5, undefined, 1.1);
  zn.at(x + 4.8, y + 2, z0 + 7.3, 'j', 0.6);
  zn.at(x + 4.8, y + 4, z0 + 12, undefined, 1.1);
  // the first chain, at the quay's end over the water
  counterweight(zn, {
    weight: [x - 4.6, top - 3, z1 - 1.8],
    drop: 8,
    post: [x + 5.4, y + 4, z1 - 3],
    chain: [x + 3.4, y + 4 + 1.6, z1 - 3],
    event: ev1,
  });
  zn.at(x + 4.2, y + 4, z1 - 3, 'x', 0.8);
  zn.at(x + 3.9, y + 4, z1 - 3, 'w', 1);
  zn.at(x - 0.5, y + 4, z1 - 3, 'nx', 1.2);
  if (rise === 8) {
    // the harder lock: a second quay on the right wall, from the water at its first level, and
    // its own chain: the water's second rise
    b.solid({ p: [x - 4.8, (foot + y + 6) / 2, z0 + 7.5], s: [2.4, y + 6 - foot, 7], mat: 'alt' });
    b.solid({ p: [x - 4.8, (foot + y + 8) / 2, z0 + 2.5], s: [2.4, y + 8 - foot, 3], mat: 'base' });
    zn.at(x - 2.6, y + 4, z0 + 16, undefined, 1.2);
    zn.at(x - 4.8, y + 4, z0 + 16.2, undefined, 0.9);
    zn.at(x - 4.8, y + 4, z0 + 13.7, 'j', 0.6);
    zn.at(x - 4.8, y + 6, z0 + 9, undefined, 1.1);
    zn.at(x - 4.8, y + 6, z0 + 6.7, 'j', 0.6);
    zn.at(x - 4.8, y + 8, z0 + 2.6, undefined, 1.1);
    counterweight(zn, {
      weight: [x + 2, top - 3, z0 + 2.4],
      drop: 10,
      post: [x - 5.4, y + 8, z0 + 2],
      chain: [x - 3.4, y + 8 + 1.6, z0 + 3.2],
      event: ev2,
    });
    zn.at(x - 4.2, y + 8, z0 + 3.2, 'x', 0.8);
    zn.at(x - 3.9, y + 8, z0 + 3.3, 'w', 1);
    zn.at(x - 0.5, y + 8, z0 + 4, 'nx', 1.2);
  }
  zn.at(x - 4, y + rise, z1 - 1, undefined, 1.1);
  zn.at(x - 4, y + rise, z1 + 2, undefined, 1.1);
  zn.x = x - 4;
  zn.y = y + rise;
  zn.z = z1 + 1;
  lane(zn, 6, 6);
}

/** A lock whose way out is four metres down, behind a gate under the water: drain it and sink. */
function lockDown(zn: Zone) {
  const b = zn.b;
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const top = y + 6;
  const { z1 } = chamber(zn, x, y, z0, y, x + 3.6, y - 4, top);
  zn.checkpoint(z0 - 2.5, 0, y, [4, 5, 3]);
  const ev = zn.uid('drain');
  risingWater(zn, {
    x,
    z: z0 + 1 + D / 2,
    w: 11.8,
    d: D - 0.1,
    levels: [y, y - 4],
    stages: [{ on: ev, at: 1 }],
    speed: 1.4,
  });
  gate(zn, x + 3.6, y - 4, z1 + 0.5, 3.6, DOOR, 'z', ev);
  // the drain chain, hung from a beam over the water near the way in
  b.decor('box', [x, top - 0.5, z0 + 5], [12, 0.5, 0.6], 'dark');
  b.decor('box', [x + 1.6, (top - 0.75 + y + 2.4) / 2, z0 + 5], [0.1, top - 0.75 - y - 2.4, 0.1], 'dark');
  b.breakable('chain', x + 1.6, y + 1.6, z0 + 5, { fires: ev });
  b.decor('box', [x + 1.6, y + 0.6, z0 + 5], [0.5, 0.5, 0.5], 'accent', { glow: 0.6 });
  zn.at(x, y, z0 - 1, undefined, 1);
  zn.at(x + 1, y, z0 + 2.6, 'x', 0.8);
  zn.at(x + 1.2, y, z0 + 4, 'w', 1);
  zn.at(x + 2, y - 4, z0 + 9, 'nx', 1.2);
  zn.at(x + 3.6, y - 4, z1 - 1, undefined, 1.1);
  zn.at(x + 3.6, y - 4, z1 + 2, undefined, 1.1);
  zn.x = x + 3.6;
  zn.y = y - 4;
  zn.z = z1 + 1;
  lane(zn, 6, 6);
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-04-d', seed: 1404, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The barge hall ========================================================================
  zn.z -= 6;
  vaultHall(zn, 24, { columns: [-4, 4], light: [10], channels: [-2, 2] });
  for (const [x, z, k] of [
    [5.6, 4, 'crate'],
    [5.2, 5.4, 'crate'],
    [-5.4, 14, 'barrel'],
  ] as const)
    b.breakable(k, x, 0, z - 6, {});

  // ===== B. The first lock: up ======================================================================
  lockUp(zn, 4);

  // ===== C. The keepers' hall ======================================================================
  {
    const hall = vaultHall(zn, 30, { columns: [-4, 4], light: [8, 22] });
    zn.fight({
      id: 'c1-04-keepers',
      floors: [hall.floor],
      obstacles: hall.obstacles,
      trigger: { p: [hall.x, hall.y + 2, hall.z0 + 5], s: [8, 4, 3] },
      waves: [
        {
          spawns: [
            { kind: 'bulwark', p: [hall.x, hall.y, hall.z0 + 18], yaw: 0, asleep: true, wake: 11 },
            { kind: 'stalker', p: [hall.x - 5.5, hall.y, hall.z0 + 13], yaw: 0, asleep: true, wake: 9 },
            { kind: 'stalker', p: [hall.x + 5.5, hall.y, hall.z0 + 22], yaw: 0, asleep: true, wake: 9 },
          ],
        },
        {
          when: 1,
          delay: 2.5,
          spawns: [
            { kind: 'stalker', p: [hall.x - 2, hall.y, hall.z0 + 28], yaw: 0 },
            { kind: 'stalker', p: [hall.x + 2, hall.y, hall.z0 + 28], yaw: 0 },
          ],
        },
      ],
    });
    // the keepers' lodge along the wall: their desks, the lock ledgers, a stove gone cold
    for (let k = 0; k < 3; k++) {
      b.decor('box', [hall.x + 6.2, hall.y + 0.4, hall.z0 + 6 + k * 8], [1.2, 0.8, 2.4], 'dark');
      b.decor('box', [hall.x + 6.2, hall.y + 0.86, hall.z0 + 6 + k * 8], [1.3, 0.08, 2.5], 'alt');
    }
  }

  // ===== D. The second lock: down ==================================================================
  lockDown(zn);

  // ===== E. The culvert race ========================================================================
  undercroft(
    zn,
    () => {
      c.gaps(3, 3.4);
      c.wallChain();
    },
    { water: 5 },
  );

  // ===== F. The third lock: two rises ===============================================================
  lockUp(zn, 8);

  // ===== G. The fourth and fifth locks, the last pair of the stair: down, then up again ====================
  lockDown(zn);
  {
    // the barge pool between them: the stone the locks were built to pass, still waiting on its sledges
    const z0 = zn.z;
    vaultHall(zn, 16, { w: 12, columns: [-3.5, 3.5], bay: 5, light: [8] });
    for (let k = 0; k < 3; k++)
      b.decor('box', [zn.x - 4.8, zn.y + 0.9, z0 + 3 + k * 5], [1.6, 1.8, 3.4], 'base');
  }
  lockUp(zn, 4);

  // ===== H. To the hub's door ========================================================================
  vaultHall(zn, 18, { light: [9] });

  zn.dressing = { density: 0, kerbs: true, groundPlane: false };
  return zn.close({ w: 4 });
}

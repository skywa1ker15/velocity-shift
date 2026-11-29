/**
 * 1-4 THE UNDERCROFT — zone 3: the hub.
 *
 * The great cistern under the hill: a square well of water twenty metres deep with a branch off
 * each wall, four counterweights hanging in its corners, and daylight falling from the grate at its
 * top. Each counterweight's chain is tied off on the far side of a branch, one level higher than
 * its way in: go in by the water's edge, through the branch and up, and cut the chain at its door;
 * the weight drops, the water rises a level, and the next branch's door is at your feet.
 *
 *   1. West: the pump room (two statues in the dark). Its sluice board blocks the gallery step:
 *      cut its chain at the broken pump. Water to the first gallery.
 *   2. North: the old filter beds. The backwash gate is shut across the walk: round the troughs to
 *      its chain by the outfall, back through the clogged screens. Water to the second.
 *   3. East: the keeper's hall (a Bulwark and two statues), where the valve wheel is, behind a
 *      grille worked by the keeper's floor latch. Water to the third gallery.
 *   4. South: the gate niche. Carry the wheel to its socket, the gate lifts, cut the last chain: the
 *      water carries the float, and you, up to the surface door.
 *
 * The shard: from the water at the top, cut the drain chain in the north window. The water falls
 * back, and the fifth branch (sealed while the water stood) opens at the bottom. The refill chain is
 * at its door: ride back up.
 *
 * Built in absolute coordinates (the hub is a place, not a line): the hub's middle is at (0, 23).
 */
import type { Vec3Tuple } from '../../../core/math';
import {
  carryKey,
  counterweight,
  doorWall,
  lightShaft,
  risingWater,
  vault,
  type WallDoor,
} from '../../kit/cistern';
import { stall, wallLantern } from '../../kit/halcyon';
import { gate } from '../../kit/parts';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './well';

const HZ = 23;
const R = 11; // the hub's inner half-width
const FOOT = -3; // the walls' foot (the floor of the pit under the water)
const TOP = 27;
const L = [0, 4, 8, 12, 16, 20];
const DOOR_H = 3.4;
const EV = {
  cw1: 'c1-04-weight-1',
  cw2: 'c1-04-weight-2',
  cw3: 'c1-04-weight-3',
  cw4: 'c1-04-weight-4',
  key: 'c1-04-wheel',
  drain: 'c1-04-drain',
  refill: 'c1-04-refill',
};
const F_PUMP = 'c1-04-pump';
const F_KEEPER = 'c1-04-keeper';

const door = (c: number, level: number, w = 4): WallDoor => ({ c, w, sill: level - FOOT, h: DOOR_H });

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-04-c', seed: 1403, ground: GROUND, start: [0, 0, -22] });
  const b = zn.b;

  // ===== the way in: a vaulted passage from the galleries ===========================================
  zn.comms({
    id: 'c1-04-hub',
    who: 'dess',
    on: 'zone:start',
    text: 'The hub cistern. Four counterweights. Drop them and the water lifts you to the surface.',
  });
  b.plat(0, 0, -6.5, 8, 35);
  for (const e of [-1, 1]) b.solid({ p: [e * 4.5, 2.5, -6.5], s: [1, 5, 35], mat: 'base' });
  vault(zn, 0, 5, -6.5, 10, 35, { bay: 4 });
  for (const [x, z, sd] of [
    [4, -18, -1],
    [-4, -9, 1],
    [4, 0, -1],
    [-4, 7, 1],
  ] as const)
    wallLantern(zn, x, 3, z, sd);
  lightShaft(zn, 0, 0, -13, 9, { w: 1.6, lean: 0.1 });
  b.breakable('barrel', 3.4, 0, 3, {});
  b.breakable('crate', -3.4, 0, 6, {});
  // length: (the passage is walked from its start, so Evolve's pickups lie along all of it)
  zn.at(0, 0, -19, undefined, 1.2);
  zn.at(0, 0, -10, undefined, 1.2);
  zn.at(0, 0, 9, undefined, 1.2);

  // ===== the hub: its pit, its walls with their doors, its vault and grate ============================
  b.plat(0, FOOT, HZ, 2 * R + 2, 2 * R + 2, { h: 1 });
  // south (z = HZ - R - 0.5): the way in, the fifth branch's... (no: the gate niche), north, west, east
  doorWall(zn, 'x', HZ - R - 0.5, -R - 1, R + 1, FOOT, TOP, 1, [door(0, L[0]), door(7, L[3])]);
  doorWall(zn, 'x', HZ + R + 0.5, -R - 1, R + 1, FOOT, TOP, 1, [
    door(6, L[1]),
    door(-8.8, L[2]),
    door(0, L[5], 4),
    door(9.5, L[5], 2),
  ]);
  doorWall(zn, 'z', R + 0.5, HZ - R, HZ + R, FOOT, TOP, 1, [door(HZ - 7, L[0]), door(HZ + 8.5, L[1])]);
  doorWall(zn, 'z', -R - 0.5, HZ - R, HZ + R, FOOT, TOP, 1, [
    door(HZ + 7, L[2]),
    door(HZ - 9, L[3]),
    door(HZ - 3, L[0]),
  ]);
  vault(zn, 0, TOP, HZ, 2 * R + 2, 2 * R + 2, { bay: 4.6 });
  lightShaft(zn, 0, L[0], HZ, TOP + 6, { w: 4.6, lean: 0.06 });
  // the water and its float
  risingWater(zn, {
    x: 0,
    z: HZ,
    w: 2 * R - 0.2,
    d: 2 * R - 0.2,
    levels: L,
    stages: [
      { on: EV.cw1, at: 1 },
      { on: EV.cw2, at: 2 },
      { on: EV.cw3, at: 3 },
      { on: EV.cw4, at: 5 },
      { on: EV.drain, at: 0 },
      { on: EV.refill, at: 5 },
    ],
    speed: 1.8,
    float: { w: 5, d: 5 },
  });
  // lamps up the walls at each gallery, gauge marks for the levels
  for (let k = 1; k <= 5; k++)
    for (const [x, z, sx] of [
      [R - 0.1, HZ - 3, -1],
      [-R + 0.1, HZ + 2, 1],
    ] as const) {
      wallLantern(zn, x, L[k] - 0.6, z, sx);
      b.decor('box', [x + sx * 0.02, L[k] - 0.05, z + 2], [0.06, 0.1, 2.6], 'accent', { glow: 0.5 });
    }

  // ===== the four counterweights in the corners, their chains to the branches' doors ================
  const W = (x: number, z: number): Vec3Tuple => [x, TOP - 4, z];
  counterweight(zn, {
    weight: W(R - 1.8, HZ + R - 1.8),
    drop: 34,
    post: [R + 1.6, L[1], HZ + 8.5 + 2.6],
    chain: [R + 0.5, L[1] + 1.6, HZ + 8.5],
    event: EV.cw1,
  });
  counterweight(zn, {
    weight: W(-R + 1.8, HZ + R - 1.8),
    drop: 34,
    post: [-8.8 - 2, L[2], HZ + R + 1.6],
    chain: [-8.8, L[2] + 1.6, HZ + R + 0.5],
    event: EV.cw2,
  });
  counterweight(zn, {
    weight: W(-R + 1.8, HZ - R + 1.8),
    drop: 34,
    post: [-R - 1.6, L[3], HZ - 9 - 2.6],
    chain: [-R - 0.5, L[3] + 1.6, HZ - 9],
    event: EV.cw3,
  });
  counterweight(zn, {
    weight: W(R - 1.8, HZ - R + 1.8),
    drop: 34,
    post: [7 + 2.6, L[3], HZ - R - 1.6],
    chain: [7, L[3] + 1.6, HZ - R - 1.1],
    event: EV.cw4,
  });

  // ===== 1. West: the pump room ======================================================================
  branch(zn, {
    room: [R + 1, R + 15, HZ - 15, HZ + 17],
    level: L[0],
    // lower floor, the step, the gallery (along +z)
    lower: [HZ - 15, HZ + 2],
    step: [HZ + 2, HZ + 7],
    upper: [HZ + 7, HZ + 17],
    axis: 'z',
    dir: 1,
  });
  {
    const x0 = R + 1;
    for (const [x, z] of [
      [x0 + 4.5, HZ - 8],
      [x0 + 9.5, HZ - 8],
      [x0 + 4.5, HZ - 1],
      [x0 + 9.5, HZ - 1],
    ])
      b.solid({ p: [x, L[0] + 3, z], s: [1, 6, 1], mat: 'base' });
    // the broken pump: its wheel and cylinder
    b.decor('pillar', [x0 + 11.5, 1.6, HZ - 12], [2.4, 3.2, 2.4], 'dark');
    b.decor('ring', [x0 + 11.5, 3.6, HZ - 9.4], [3, 3, 0.3], 'dark');
    for (const [x, z, k] of [
      [x0 + 1.4, HZ - 13, 'barrel'],
      [x0 + 2.2, HZ - 13.6, 'barrel'],
      [x0 + 12.6, HZ + 1.5, 'crate'],
      [x0 + 12.4, HZ + 2.6, 'crate'],
    ] as const)
      b.breakable(k, x, 0, z, {});
    lightShaft(zn, x0 + 7, 0, HZ - 5, 8, { w: 1.6, lean: 0.12 });
    zn.fight({
      id: F_PUMP,
      floors: [
        {
          id: 'pump',
          y: 0,
          poly: [
            [x0 + 0.4, HZ - 14.6],
            [x0 + 13.6, HZ - 14.6],
            [x0 + 13.6, HZ + 1.3],
            [x0 + 0.4, HZ + 1.3],
          ],
        },
      ],
      trigger: { p: [x0 + 2, 1.5, HZ - 7], s: [3, 4, 5] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [x0 + 11.5, 0, HZ - 4], yaw: Math.PI / 2, asleep: true, wake: 9 },
            { kind: 'stalker', p: [x0 + 7, 0, HZ + 0.6], yaw: Math.PI / 2, asleep: true, wake: 9 },
          ],
        },
      ],
      obstacles: [
        { p: [x0 + 4.5, 3, HZ - 8], s: [1, 6, 1] },
        { p: [x0 + 9.5, 3, HZ - 8], s: [1, 6, 1] },
        { p: [x0 + 4.5, 3, HZ - 1], s: [1, 6, 1] },
        { p: [x0 + 9.5, 3, HZ - 1], s: [1, 6, 1] },
      ],
    });
    // length: the puzzle step: the pump's sluice board stands in front of the gallery step; its
    // chain is on the broken pump in the far corner. Cut it and the board drops into its slot.
    const sluice = 'c1-04-pump-sluice';
    b.entity({
      type: 'mover',
      on: sluice,
      s: [13.4, 2.6, 0.3],
      path: [
        [x0 + 7, L[0] + 1.3, HZ + 1.75],
        [x0 + 7, L[0] - 1.4, HZ + 1.75],
      ],
      speed: 3,
      mode: 'once',
      mat: 'dark',
    });
    for (let k = 0; k < 6; k++)
      b.decor('box', [x0 + 1.6 + k * 2.2, L[0] + 2.8, HZ + 1.75], [0.2, 0.4, 0.5], 'dark');
    b.decor('box', [x0 + 12.9, 1.9, HZ - 10.6], [0.4, 3.8, 0.4], 'dark');
    b.breakable('chain', x0 + 12.5, 1.6, HZ - 10, { id: `${sluice}-chain`, fires: sluice });
    b.decor('box', [x0 + 12.5, 0.02, HZ - 10], [1.6, 0.04, 1.6], 'accent', { glow: 0.7 });
    // the line: across the water to the west door, in, along, to the pump's chain, back, up, to the
    // chain at the gallery door
    zn.at(4, 0, HZ - 7, undefined, 1.4);
    zn.at(R + 2.2, 0, HZ - 7, undefined, 1.2);
    zn.checkpoint(HZ - 7, R + 4 - zn.x, 0, [3, 5, 4]);
    zn.at(x0 + 9.5, 0, HZ - 8.6, undefined, 1);
    zn.at(x0 + 11.7, 0, HZ - 10.2, 'x+until:' + sluice, 0.8);
    zn.at(x0 + 9, 0, HZ - 7.4, 'nx', 1);
    zn.at(x0 + 7, 0, HZ - 4, undefined, 1.4);
    climb(zn, x0 + 7, L[0], 'z', 1, HZ + 2, HZ + 7);
    zn.at(x0 + 6, L[1], HZ + 11.5, undefined, 1.2);
    cut(zn, [R + 2, L[1], HZ + 8.5], [R - 3, L[1], HZ + 8.5]);
  }

  // ===== 2. North: the filter beds ===================================================================
  branch(zn, {
    room: [-R, R - 1, HZ + R + 1, HZ + R + 15],
    level: L[1],
    lower: [R - 1, -1],
    step: [-1, -6],
    upper: [-6, -R],
    axis: 'x',
    dir: -1,
    roof: true,
  });
  {
    const z0 = HZ + R + 1;
    // the filter beds: low troughs of gravel and water either side of the walk
    for (const x of [10, 3]) {
      b.decor('box', [x, L[1] + 0.25, z0 + 3], [5, 0.5, 2.4], 'base');
      b.decor('box', [x, L[1] + 0.52, z0 + 3], [4.6, 0.06, 2], 'glass', { glow: 0.06 });
      b.decor('box', [x, L[1] + 0.25, z0 + 11], [5, 0.5, 2.4], 'base');
      b.decor('box', [x, L[1] + 0.52, z0 + 11], [4.6, 0.06, 2], 'alt');
    }
    for (const [x, z, k] of [
      [14, z0 + 7, 'urn'],
      [15.4, z0 + 7.8, 'urn'],
      [7, z0 + 13, 'barrel'],
      [-9.6, z0 + 12.6, 'crate'],
      [-10, z0 + 4, 'crate'],
    ] as const)
      b.breakable(k, x, x < -6 ? L[2] : L[1], z, {});
    lightShaft(zn, 4, L[1], z0 + 7, L[1] + 8, { w: 1.6 });
    // length: the puzzle step: the beds' backwash gate is shut across the walk, and the screens
    // before it are clogged solid. Its wheel-chain is at the far end of the beds, by the outfall:
    // round the troughs to it, cut it, and back through the screens to the step.
    const back = 'c1-04-backwash';
    b.entity({
      type: 'mover',
      on: back,
      s: [0.3, 2.6, 13.4],
      path: [
        [0.4, L[1] + 1.3, z0 + 7],
        [0.4, L[1] - 1.4, z0 + 7],
      ],
      speed: 3,
      mode: 'once',
      mat: 'dark',
    });
    b.decor('box', [9.3, L[1] + 1.9, z0 + 13.3], [0.4, 3.8, 0.4], 'dark');
    b.breakable('chain', 9, L[1] + 1.6, z0 + 12.8, { id: `${back}-chain`, fires: back });
    b.decor('box', [9, L[1] + 0.02, z0 + 12.8], [1.6, 0.04, 1.6], 'accent', { glow: 0.7 });
    for (const zz of [z0 + 4, z0 + 10]) b.breakable('barrier', 2.6, L[1], zz, { yaw: Math.PI / 2 });
    zn.at(6, L[1], HZ + R - 2, undefined, 1.2);
    zn.at(6, L[1], z0 + 3, undefined, 1.2);
    zn.checkpoint(z0 + 6, 9 - zn.x, L[1], [4, 5, 3]);
    zn.at(7, L[1], z0 + 7, undefined, 1.2);
    zn.at(8.4, L[1], z0 + 8, 'x', 1.2);
    zn.at(8.6, L[1], z0 + 11.8, 'until:' + back, 0.9);
    zn.at(7.6, L[1], z0 + 8.6, undefined, 1.2);
    zn.at(8, L[1], z0 + 7, undefined, 1.2);
    climb(zn, z0 + 7, L[1], 'x', -1, -1, -6);
    zn.at(-8.8, L[2], z0 + 6, undefined, 1.2);
    cut(zn, [-8.8, L[2], z0 + 1.2], [-8.8, L[2], HZ + R - 4]);
  }

  // ===== 3. East: the keeper's hall, the Bulwark, the valve wheel =====================================
  branch(zn, {
    room: [-R - 15, -R - 1, HZ - 21, HZ + 11],
    level: L[2],
    lower: [HZ + 11, HZ - 1],
    step: [HZ - 1, HZ - 6],
    upper: [HZ - 6, HZ - 21],
    axis: 'z',
    dir: -1,
  });
  {
    const x1 = -R - 1,
      y = L[2];
    for (const [x, z] of [
      [x1 - 4, HZ + 10],
      [x1 - 10, HZ + 10],
      [x1 - 4, HZ + 3],
      [x1 - 10, HZ + 3],
    ])
      b.solid({ p: [x, y + 3, z], s: [1.2, 6, 1.2], mat: 'base' });
    b.decor('box', [x1 - 12.6, y + 0.5, HZ + 9], [2, 1, 3], 'dark');
    stall(zn, x1 - 12.4, y, HZ + 6, 3, 'alt');
    for (const [x, z, k] of [
      [x1 - 1.6, HZ + 9.8, 'barrel'],
      [x1 - 2.6, HZ + 10, 'crate'],
      [x1 - 13, HZ + 0.5, 'urn'],
      [x1 - 12.6, HZ - 12, 'urn'],
      [x1 - 2, HZ - 18, 'crate'],
    ] as const)
      b.breakable(k, x, z < HZ - 6 ? L[3] : y, z, {});
    wallLantern(zn, x1 - 14, y + 3, HZ + 8, 1);
    wallLantern(zn, x1 - 14, y + 3, HZ - 1, 1);
    lightShaft(zn, x1 - 7, y, HZ + 7, y + 8, { w: 1.8 });
    zn.fight({
      id: F_KEEPER,
      floors: [
        {
          id: 'keeper',
          y,
          poly: [
            [x1 - 13.6, HZ - 0.6],
            [x1 - 0.4, HZ - 0.6],
            [x1 - 0.4, HZ + 10.6],
            [x1 - 13.6, HZ + 10.6],
          ],
        },
      ],
      trigger: { p: [x1 - 2.5, y + 1.5, HZ + 7], s: [3, 4, 6] },
      waves: [
        {
          spawns: [
            { kind: 'bulwark', p: [x1 - 7, y, HZ + 1], yaw: 0, asleep: true, wake: 12 },
            { kind: 'stalker', p: [x1 - 11.5, y, HZ + 8.5], yaw: -Math.PI / 2, asleep: true, wake: 10 },
            { kind: 'stalker', p: [x1 - 11.5, y, HZ + 2], yaw: -Math.PI / 2, asleep: true, wake: 10 },
          ],
        },
      ],
      obstacles: [
        { p: [x1 - 4, y + 3, HZ + 10], s: [1.2, 6, 1.2] },
        { p: [x1 - 10, y + 3, HZ + 10], s: [1.2, 6, 1.2] },
        { p: [x1 - 4, y + 3, HZ + 3], s: [1.2, 6, 1.2] },
        { p: [x1 - 10, y + 3, HZ + 3], s: [1.2, 6, 1.2] },
      ],
    });
    zn.comms({
      id: 'c1-04-keeper',
      who: 'dess',
      on: `fight:${F_KEEPER}:start`,
      text: 'A shield again, and two more. Get behind the shield. Statues do not turn quickly.',
    });
    // the valve wheel on the keeper's desk in the gallery; its socket by the south gate niche
    carryKey(zn, [x1 - 7, L[3], HZ - 14], [7, L[3] + 1.4, HZ - R + 0.6], EV.key);
    // length: the puzzle step: a grille is down across the gallery, before the keeper's desk. It is
    // counterweighted to his floor latch, the worn plate in the corner behind his old stove: step on
    // it and the grille lifts.
    const latch = 'c1-04-latch';
    b.trigger([x1 - 12.4, y + 1, HZ + 9.4], [1.8, 2, 1.8], latch);
    b.decor('box', [x1 - 12.4, y + 0.03, HZ + 9.4], [1.6, 0.06, 1.6], 'accent', { glow: 0.5 });
    b.entity({
      type: 'mover',
      on: latch,
      s: [13.4, 3.4, 0.3],
      path: [
        [x1 - 7, L[3] + 1.7, HZ - 10.5],
        [x1 - 7, L[3] + 5.3, HZ - 10.5],
      ],
      speed: 3,
      mode: 'once',
      mat: 'dark',
    });
    zn.at(-R + 2.5, y, HZ + 7, undefined, 1.2);
    zn.at(x1 - 3, y, HZ + 7, undefined, 1.2);
    zn.checkpoint(HZ + 7, x1 - 3 - zn.x, y, [3, 5, 4]);
    zn.at(x1 - 10.6, y, HZ + 6, undefined, 1.2);
    zn.at(x1 - 12.2, y, HZ + 9.2, 'until:' + latch, 1);
    zn.at(x1 - 7, y, HZ + 6, undefined, 1.4);
    climb(zn, x1 - 7, y, 'z', -1, HZ - 1, HZ - 6);
    zn.at(x1 - 7, L[3], HZ - 14, undefined, 1);
    zn.at(x1 - 5, L[3], HZ - 11, undefined, 1.2);
    cut(zn, [x1 - 1.4, L[3], HZ - 9], [-R + 3, L[3], HZ - 9]);
  }

  // ===== 4. South: the gate niche; the last chain; the ride to the surface ============================
  gate(zn, 7, L[3], HZ - R - 0.5, 4, DOOR_H, 'z', EV.key);
  b.plat(7, L[3], HZ - R - 3, 4.4, 4, { mat: 'dark' });
  b.decor('box', [7, L[3] + 2, HZ - R - 5.2], [4.4, 4, 0.4], 'base');
  zn.at(4, L[3], HZ - 5, undefined, 1.4);
  zn.at(7, L[3], HZ - R + 1.6, 'x', 0.8);
  zn.at(7, L[3], HZ - R + 1.3, 'w', 1);
  zn.at(7, L[5], HZ - R + 0.8, 'nx', 1.2);
  fifthRoute(zn);
  zn.comms({
    id: 'c1-04-up',
    who: 'dess',
    on: 'goal:c1-04-w4',
    text: 'That is the last one. Hold on to something. You are going up.',
  });
  // the surface door, its landing, and the way out
  b.plat(0, L[5], HZ + R + 5, 6, 8);
  b.decor('box', [0, L[5] + 4.6, HZ + R + 5], [6.4, 0.4, 8.4], 'base');
  lightShaft(zn, 0, L[5], HZ + R + 6, L[5] + 8, { w: 2.4, lean: 0.04 });
  zn.at(0, L[5], HZ + R - 2, undefined, 1.4);
  zn.at(0, L[5], HZ + R + 3, undefined, 1.2);
  zn.checkpoint(HZ + R + 3.4, 0 - zn.x, L[5], [5, 5, 3]);
  zn.x = 0;
  zn.y = L[5];
  zn.z = HZ + R + 7;
  zn.pt(0, 0, HZ + R + 6.5);

  // ===== the goals: the four counterweights, in the order the water allows ===============================
  zn.goal({ id: 'c1-04-w1', kind: 'switches', ids: [EV.cw1], label: 'Free the four counterweights' });
  zn.goal({ id: 'c1-04-w2', kind: 'switches', ids: [EV.cw2], label: 'Free the four counterweights (1/4)' });
  zn.goal({ id: 'c1-04-w3', kind: 'switches', ids: [EV.cw3], label: 'Free the four counterweights (2/4)' });
  zn.goal({ id: 'c1-04-w4', kind: 'switches', ids: [EV.cw4], label: 'Free the four counterweights (3/4)' });
  zn.goal({
    id: 'c1-04-surface',
    kind: 'reach',
    label: 'Ride the float to the surface',
    p: [0, L[5] + 1.5, HZ + R + 3],
    s: [5, 3, 3],
  });

  // ===== the shard: drain the water, the fifth branch, refill ===========================================
  fifth(zn);

  zn.dressing = { density: 0, kerbs: true, groundPlane: false };
  return zn.close({ w: 5, gate: true });
}

/**
 * A branch room off the hub: its floor in three parts (the lower floor at `level`, a two-metre step,
 * the upper gallery four metres up) laid along `axis` in direction `dir`, its outer walls and vault.
 * `room` is [x0, x1, z0, z1] (inner); the hub's wall is one of its sides.
 */
function branch(
  zn: Zone,
  o: {
    room: [number, number, number, number];
    level: number;
    lower: [number, number];
    step: [number, number];
    upper: [number, number];
    axis: 'x' | 'z';
    dir: 1 | -1;
    /** A solid roof over it (something stands on it). */
    roof?: boolean;
  },
) {
  const b = zn.b;
  const [x0, x1, z0, z1] = o.room;
  const y = o.level;
  const H = 9;
  const slab = (a: number, c: number, top: number, h: number, mat: 'base' | 'alt' | 'dark' = 'base') => {
    const u0 = Math.min(a, c),
      u1 = Math.max(a, c);
    if (o.axis === 'z') b.plat((x0 + x1) / 2, top, (u0 + u1) / 2, x1 - x0, u1 - u0, { h, mat });
    else b.plat((u0 + u1) / 2, top, (z0 + z1) / 2, u1 - u0, z1 - z0, { h, mat });
  };
  slab(o.lower[0], o.lower[1], y, 1);
  slab(o.step[0], o.step[1], y + 2, 3, 'alt');
  slab(o.upper[0], o.upper[1], y + 4, 5);
  // the gold lips of the step and the gallery
  const lip = (u: number, top: number) => {
    if (o.axis === 'z') b.strip([(x0 + x1) / 2, top - 0.02, u], [x1 - x0 - 1, 0.07, 0.07], 0.7);
    else b.strip([u, top - 0.02, (z0 + z1) / 2], [0.07, 0.07, z1 - z0 - 1], 0.7);
  };
  lip(o.step[0], y + 2);
  lip(o.upper[0], y + 4);
  // outer walls (the hub's wall closes the fourth side) and the vault
  const hubSide =
    o.axis === 'z'
      ? Math.abs(x0) < Math.abs(x1)
        ? 'x0'
        : 'x1'
      : Math.abs(z0 - HZ) < Math.abs(z1 - HZ)
        ? 'z0'
        : 'z1';
  const wt = 1;
  if (hubSide !== 'x0')
    b.solid({ p: [x0 - wt / 2, y + H / 2, (z0 + z1) / 2], s: [wt, H, z1 - z0], mat: 'base' });
  if (hubSide !== 'x1')
    b.solid({ p: [x1 + wt / 2, y + H / 2, (z0 + z1) / 2], s: [wt, H, z1 - z0], mat: 'base' });
  // (the end walls stop at the hub's wall, never running into it)
  const ex0 = x0 - (hubSide === 'x0' ? 0 : wt),
    ex1 = x1 + (hubSide === 'x1' ? 0 : wt);
  if (hubSide !== 'z0')
    b.solid({ p: [(ex0 + ex1) / 2, y + H / 2, z0 - wt / 2], s: [ex1 - ex0, H, wt], mat: 'base' });
  if (hubSide !== 'z1')
    b.solid({ p: [(ex0 + ex1) / 2, y + H / 2, z1 + wt / 2], s: [ex1 - ex0, H, wt], mat: 'base' });
  if (o.roof) {
    const rx0 = x0 - (hubSide === 'x0' ? 0 : wt),
      rx1 = x1 + (hubSide === 'x1' ? 0 : wt),
      rz0 = z0 - (hubSide === 'z0' ? 0 : wt),
      rz1 = z1 + (hubSide === 'z1' ? 0 : wt);
    b.solid({
      p: [(rx0 + rx1) / 2, y + H + 0.25, (rz0 + rz1) / 2],
      s: [rx1 - rx0, 0.5, rz1 - rz0],
      mat: 'dark',
    });
  } else
    vault(zn, (x0 + x1) / 2, y + H, (z0 + z1) / 2, x1 - x0 + 2, z1 - z0 + 2, {
      bay: 4.5,
      along: o.axis === 'z' ? 'z' : 'x',
    });
}

/** The waypoints up a branch's two-metre step and on to its gallery (the step's near and far faces). */
function climb(zn: Zone, across: number, y: number, axis: 'x' | 'z', dir: 1 | -1, face: number, far: number) {
  const p = (u: number, yy: number, act?: string, r?: number) =>
    axis === 'z' ? zn.at(across, yy, u, act, r) : zn.at(u, yy, across, act, r);
  p(face - dir * 6, y, undefined, 1.2);
  p(face - dir * 2.7, y, 'j', 0.6);
  p(face + dir * 2.2, y + 2, undefined, 1.1);
  p(far - dir * 2.7, y + 2, 'j', 0.6);
  p(far + dir * 2.4, y + 4, undefined, 1.1);
}

/**
 * At a branch's gallery door: swing at the chain hanging in the doorway from `from` (inside the
 * branch), hold there while the weight drops and the water rises, then step out onto it at `onto`.
 */
function cut(zn: Zone, from: Vec3Tuple, onto: Vec3Tuple) {
  zn.at(from[0], from[1], from[2], 'x', 0.8);
  const dx = onto[0] - from[0],
    dz = onto[2] - from[2],
    l = Math.hypot(dx, dz) || 1;
  zn.at(from[0] + (dx / l) * 0.3, from[1], from[2] + (dz / l) * 0.3, 'w', 1);
  zn.at(onto[0], onto[1], onto[2], 'nx', 1.2);
}

/**
 * The fifth branch: sealed while the water stands, at the bottom of the east wall. The drain chain
 * hangs in the north window at the top; the refill chain at the fifth branch's door.
 */
function fifth(zn: Zone) {
  const b = zn.b;
  const x1 = -R - 1,
    y = L[0],
    z0 = HZ - 9,
    z1 = HZ + 3;
  // the room (under the keeper's hall): floor, walls, its own roof
  b.plat((x1 - 12 + x1) / 2, y, (z0 + z1) / 2, 12, z1 - z0, { h: 1 });
  b.solid({ p: [x1 - 12 - 0.5, y + 2.4, (z0 + z1) / 2], s: [1, 4.8, z1 - z0], mat: 'base' });
  for (const z of [z0 - 0.5, z1 + 0.5]) b.solid({ p: [x1 - 6, y + 2.4, z], s: [13, 4.8, 1], mat: 'base' });
  b.solid({ p: [x1 - 6.5, y + 5, (z0 + z1) / 2], s: [13, 0.4, z1 - z0 + 2], mat: 'dark' });
  gate(zn, -R - 0.5, y, HZ - 3, 4, DOOR_H, 'x', EV.drain);
  // the old reliquary: the shard on a stone table, lamps, the first keepers' things
  b.decor('box', [x1 - 8, y + 0.5, HZ - 3], [2, 1, 1.4], 'base');
  b.decor('box', [x1 - 8, y + 1.03, HZ - 3], [2.2, 0.06, 1.6], 'accent', { glow: 0.6 });
  zn.shard(x1 - 8, y + 2, HZ - 3);
  wallLantern(zn, x1 - 11.9, y + 3, HZ - 6, 1);
  wallLantern(zn, x1 - 11.9, y + 3, HZ, 1);
  for (const [x, z, k] of [
    [x1 - 2, z0 + 1, 'urn'],
    [x1 - 11, z1 - 1, 'urn'],
    [x1 - 11.2, z0 + 1.2, 'crate'],
  ] as const)
    b.breakable(k, x, y, z, {});
  zn.secret('c1-04-fifth', [x1 - 6, y + 1.5, HZ - 3], [8, 3, 8]);
  // the drain chain, in the north window over the water at the top
  b.decor('box', [9.5 + 1.6, L[5] + 1.9, HZ + R + 1.4], [0.4, 3.8, 0.4], 'dark');
  b.breakable('chain', 9.5, L[5] + 1.6, HZ + R + 0.5, { fires: EV.drain });
  b.decor('box', [10.3, L[5] + 3.6, HZ + R + 1], [1.8, 0.16, 0.2], 'dark');
  // the refill chain, at the fifth branch's door, cut from the water
  b.decor('box', [-R - 1.6, y + 1.9, HZ - 5.6], [0.4, 3.8, 0.4], 'dark');
  b.breakable('chain', -R - 0.6, y + 1.6, HZ - 4.6, { fires: EV.refill });
  b.decor('box', [-R - 1.1, y + 3.6, HZ - 5.1], [1.2, 0.16, 0.2], 'dark');
  zn.comms({
    id: 'c1-04-shard',
    who: 'dess',
    on: 'shard',
    text: 'It was sealed in under the water. Someone hid it there on purpose, Kite.',
  });
}

/** The shard route: from the water at the top, drain, ride down, in, out, refill, ride up, and on. */
function fifthRoute(zn: Zone) {
  const x1 = -R - 1,
    y = L[0];
  zn.detour(
    [7.5, L[5], HZ + R - 3, undefined, 1.2],
    [9.5, L[5], HZ + R - 1.6, 'x', 0.8],
    [9.5, L[5], HZ + R - 1.3, 'w', 1],
    [9.5, L[0], HZ + R - 0.4, 'nx', 1.4],
    [0, L[0], HZ - 3, undefined, 1.4],
    [-R + 1.5, L[0], HZ - 3, undefined, 1.2],
    [x1 - 6, y, HZ - 3, undefined, 1.2],
    [x1 - 8, y, HZ - 2.4, undefined, 0.8],
    [x1 - 5, y, HZ - 3, undefined, 1.2],
    [-R + 0.6, y, HZ - 4.6, undefined, 1],
    [-R + 1.4, y, HZ - 4.6, 'x', 0.7],
    [-R + 1.1, y, HZ - 4.6, 'w', 1],
    [-R + 2.2, L[5], HZ - 4.6, 'nx', 1.4],
    [0, L[5], HZ + R - 4, undefined, 1.4],
  );
}

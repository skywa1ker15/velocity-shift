/**
 * 1-5 MARKET OF ECHOES — zone 1: the awning lanes.
 *
 * The covered bazaar on the market hill. The Still has planted stasis anchors in its squares, and
 * the streets round each one have stopped. Narrow lanes between shops you can see into, stalls
 * spilling goods across them, washing overhead; the first anchor in the Weighers' Square with its
 * pocket of stopped air and the statues round it; an awning that throws Kite up onto the roofs, a
 * run across them and a plank over the lane; the second anchor in the Dyers' Court, on its upper
 * gallery, guarded by a Bulwark, with reinforcements if Kite lingers.
 */
import { arena } from '../../kit/arena';
import { anchor, bazaarLane, blastBarrel, prop, propGroups, SHOP } from '../../kit/bazaar';
import { awning, pergola, planter, stall, wallLantern, washing } from '../../kit/halcyon';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

export const GROUND = -6;
const SQUARE = 'c1-05-weighers';
const COURT = 'c1-05-dyers';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-05-a', seed: 1501, ground: GROUND });
  const b = zn.b;

  zn.comms({
    id: 'c1-05-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Those crystals in the squares are stasis anchors. Each one holds a street still. Break them.',
  });

  // ===== A. Into the bazaar ======================================================================
  zn.z -= 6;
  bazaarLane(zn, 46, {
    cp: true,
    stalls: [
      [8, 1],
      [15, -1],
      [24, 1],
      [33, -1],
      [40, 1],
    ],
    washing: [11, 28, 41],
  });

  // ===== B. The Weighers' Square: the first anchor ================================================
  const sq = arena(zn, {
    fight: SQUARE,
    w: 26,
    d: 28,
    wallH: 6,
    entryW: 5,
    exitW: 3.4,
    cover: [
      { x: -7, z: -6, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: 8, z: -3, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
      { x: -8, z: 8, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
      { x: 7, z: 9, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -4, z: 4, asleep: true, wake: 10 },
          { kind: 'stalker', x: 4, z: 6, asleep: true, wake: 10 },
          { kind: 'stalker', x: 0, z: 11, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -10, z: 11 },
          { kind: 'stalker', x: 10, z: 11 },
        ],
      },
      {
        // length: and the weighers' own guard, off the scale house steps
        when: 0,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', x: 0, z: 12 },
          { kind: 'bulwark', x: -6, z: 12, from: 'standard' },
        ],
      },
    ],
    line: [
      [-2, -10],
      [-1, 0, undefined, 1.2],
      [0, 9, undefined, 1],
      [0, 12.8, undefined, 0.6],
    ],
  });
  // the anchor stands in the mouth of the way out, its pocket of still air reaching back into the square
  anchor(zn, 'c1-05-anchor-1', sq.x, sq.y, sq.z + 28 / 2 + 1 + 2.6, [12, 4, 12]);
  (sq.fight.traps ??= []).push(
    blastBarrel(zn, sq.x + 5.5, sq.y, sq.z - 6),
    blastBarrel(zn, sq.x - 9, sq.y, sq.z + 4),
  );
  marketWalls(zn, sq.x, sq.y, sq.z, 26, 28);
  zn.comms({
    id: 'c1-05-square',
    who: 'dess',
    on: `fight:${SQUARE}:start`,
    text: 'The air round the anchor is stopped: you will be slow in it. Clear them, then break it.',
  });

  // ===== C. Up onto the roofs: an awning throws you up, the roof run, the plank ====================
  {
    const z0 = zn.z;
    const lane = bazaarLane(zn, 48, {
      cp: true,
      stalls: [
        [5, -1],
        [20, -1],
        [36, 1],
      ],
      bounces: [[10, 1]],
      planks: [27],
      washing: [16, 33],
      line: false,
    });
    const L = lane.L,
      R = lane.R;
    b.prompt([zn.x, zn.y + 1.5, z0 + 5], [6, 4, 4], 'jump', 'Jump onto the awning: it throws you up');
    // the line: jump at the awning, ride it up, along the left roofs, over the plank, along the right
    zn.at(zn.x + 1.2, zn.y, z0 + 6, undefined, 1);
    zn.at(zn.x + 1.8, zn.y, z0 + 8.2, 'j', 0.6);
    zn.at(L.roofX, L.roofTop, z0 + 13, undefined, 1.6);
    zn.at(L.roofX, L.roofTop, z0 + 25, undefined, 1.2);
    zn.at(L.roofX - 2, L.roofTop, z0 + 27, undefined, 1);
    zn.at(R.roofX + 2, R.roofTop, z0 + 27, undefined, 1);
    zn.at(R.roofX, R.roofTop, z0 + 31, undefined, 1.2);
    zn.at(R.roofX, R.roofTop, z0 + 45, undefined, 1.2);
    // off the end of the roofs, down into the lane's mouth
    zn.at(zn.x - 1, zn.y, z0 + 50.5, undefined, 1.6);
    for (const [x, z, k] of [
      [L.roofX + 1, z0 + 18, 'urn'],
      [L.roofX - 1, z0 + 21, 'crate'],
      [R.roofX + 1, z0 + 38, 'urn'],
      [R.roofX, z0 + 41, 'barrel'],
    ] as const)
      b.breakable(k, x, L.roofTop, z, {});
    pergola(zn, L.roofX, L.roofTop, z0 + 20, 3.4, 4);
    washing(zn, R.roofX - 1.6, z0 + 34, R.roofX + 1.6, z0 + 40, R.roofTop + 2.2, 4);
  }
  bazaarLane(zn, 8, {});

  // ===== D. The Dyers' Court: the second anchor, on its gallery ======================================
  const ct = arena(zn, {
    fight: COURT,
    w: 28,
    d: 30,
    wallH: 7,
    exitW: 3.4,
    cover: [
      { x: -6, z: -7, w: 1.4, d: 1.4, h: 2.4, mat: 'base' },
      { x: 6, z: -4, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: -9, z: 2, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
    ],
    raised: [{ id: 'gallery', x: 4, z: 9, w: 16, d: 8, h: 2, steps: 's' }],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 4, z: 9, on: 'gallery', asleep: true, wake: 14 },
          { kind: 'stalker', x: -6, z: 4, asleep: true, wake: 11 },
          { kind: 'stalker', x: 9, z: 1, asleep: true, wake: 11 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -1, z: 10, on: 'gallery' },
          { kind: 'stalker', x: 10, z: 10, on: 'gallery' },
        ],
      },
    ],
    line: [
      [-3, -11],
      [-3, 0, undefined, 1.2],
      [-5, 9, undefined, 1],
      [0, 13.4, undefined, 0.6],
    ],
  });
  // the anchor stands in the mouth of the way out, its pocket of still air reaching back into the square
  anchor(zn, 'c1-05-anchor-2', ct.x, ct.y, ct.z + 30 / 2 + 1 + 2.6, [12, 4, 12]);
  (ct.fight.traps ??= []).push(
    blastBarrel(zn, ct.x - 4, ct.y, ct.z - 2),
    blastBarrel(zn, ct.x + 11, ct.y + 2, ct.z + 10.5),
  );
  marketWalls(zn, ct.x, ct.y, ct.z, 28, 30);
  // the dyers' vats along the left wall, cloth drying on lines
  for (let k = 0; k < 3; k++) {
    b.decor('box', [ct.x - 12, ct.y + 0.6, ct.z - 8 + k * 5], [2, 1.2, 2], 'dark');
    b.decor('box', [ct.x - 12, ct.y + 1.22, ct.z - 8 + k * 5], [1.7, 0.05, 1.7], k % 2 ? 'glass' : 'alt');
  }
  washing(zn, ct.x - 13, ct.z - 12, ct.x + 13, ct.z - 12, ct.y + 4.6, 7);
  washing(zn, ct.x - 13, ct.z + 3, ct.x + 13, ct.z + 4, ct.y + 5, 2);
  zn.comms({
    id: 'c1-05-court',
    who: 'dess',
    on: `fight:${COURT}:start`,
    text: 'A shield on the gallery, by the anchor. Take too long and more of them will come.',
  });

  // ===== E. Out of the court ========================================================================
  bazaarLane(zn, 24, {
    cp: true,
    stalls: [
      [8, -1],
      [17, 1],
    ],
    washing: [12],
  });
  // length: the Potters' Yard, where the lane comes out among the kilns
  pottersYard(zn);
  bazaarLane(zn, 14, { cp: true, stalls: [[6, 1]], washing: [8] });
  zn.goal({
    id: 'c1-05-a-anchors',
    kind: 'destroy',
    tag: 'c1-05-anchor',
    count: 2,
    label: 'Destroy the stasis anchors',
  });

  zn.dressing = { density: 0, kerbs: true };
  const d = zn.close({ w: 5 });
  propGroups(zn, d);
  return d;
}

/**
 * length: the Potters' Yard: kilns, drying racks and stacks of pots between the lanes, held by a
 * shield and its statues. Everything in it breaks; the fuel barrels by the kilns take statues with
 * them when they go.
 */
function pottersYard(zn: Zone) {
  const b = zn.b;
  const a = arena(zn, {
    fight: 'c1-05-potters',
    w: 24,
    d: 24,
    wallH: 5,
    exitW: 3.4,
    cover: [
      // two kilns, round-shouldered, and a drying rack
      { x: -6, z: 3, w: 3.4, d: 3.4, h: 3, mat: 'base' },
      { x: 6.5, z: -3, w: 3.4, d: 3.4, h: 3, mat: 'base' },
      { x: 1, z: 7, w: 5, d: 1, h: 1.6, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 3, asleep: true, wake: 10 },
          { kind: 'stalker', x: -8, z: -4, asleep: true, wake: 9 },
          { kind: 'stalker', x: 8, z: 6, asleep: true, wake: 9 },
        ],
      },
      {
        when: 1,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', x: -9, z: 9 },
          { kind: 'stalker', x: 9, z: 9 },
        ],
      },
    ],
    line: [
      [-2, -8],
      [-2.5, 0, undefined, 1.2],
      [-1, 9, undefined, 1],
      [0, 10.8, undefined, 0.6],
    ],
  });
  (a.fight.traps ??= []).push(
    blastBarrel(zn, a.x - 3.5, a.y, a.z + 5.5),
    blastBarrel(zn, a.x + 8.5, a.y, a.z + 1),
  );
  marketWalls(zn, a.x, a.y, a.z, 24, 24);
  for (const [kx, kz] of [
    [-6, 3],
    [6.5, -3],
  ]) {
    b.decor('orb', [a.x + kx, a.y + 3, a.z + kz], [3.6, 1.6, 3.6], 'base');
    b.decor('box', [a.x + kx, a.y + 1, a.z + kz - 1.75], [1.2, 1, 0.1], 'accent', { glow: 0.5 });
    b.decor('box', [a.x + kx, a.y + 4.4, a.z + kz], [0.6, 1.4, 0.6], 'dark');
  }
  // stacks of pots along the walls (they all break)
  for (let k = 0; k < 10; k++)
    prop(zn, k % 3 ? 'urn' : 'crate', a.x + (k % 2 ? 10.6 : -10.6), a.y, a.z - 9 + k * 2, { scale: 0.8 });
  for (let k = 0; k < 4; k++) prop(zn, 'urn', a.x + 1 - 2 + k * 1.3, a.y + 1.6, a.z + 7, { scale: 0.5 });
}

/**
 * Dress a walled square as part of the market: shopfronts painted on its walls, awnings over
 * them, stalls along their feet, lamps, planters by the doors.
 */
export function marketWalls(zn: Zone, x: number, y: number, z: number, w: number, d: number) {
  const b = zn.b;
  for (const e of [-1, 1]) {
    const wx = x + e * (w / 2 - 0.02);
    for (let k = 0; k < Math.floor(d / 7); k++) {
      const zz = z - d / 2 + 3.5 + k * 7;
      b.decor('box', [wx, y + 1.5, zz], [0.06, 3, 2.4], 'dark');
      b.decor('box', [wx - e * 0.04, y + 4.2, zz], [0.06, 1.2, 1.6], 'glass');
      awning(zn, wx, y + 0.2, zz, 2.8, 1.3, -e as 1 | -1, k % 2 ? 'alt' : 'glass');
      if (k % 2) stall(zn, wx - e * 2.2, y, zz + 3.5, 1.8, 'alt');
    }
    wallLantern(zn, wx, y + 3.6, z - d / 4, -e as 1 | -1);
    wallLantern(zn, wx, y + 3.6, z + d / 4, -e as 1 | -1);
    planter(zn, x + e * (w / 2 - 1.2), y, z - d / 2 + 1.6, 1.4, 1.2);
  }
  void SHOP;
}

/**
 * 1-5 MARKET OF ECHOES — zone 2: the spice rows.
 *
 * The bazaar's heart, packed tight. The rows ahead are stopped: pockets of still air stand in the
 * lane, and three stallholders are frozen mid-step in their shells (free them: an optional
 * objective). Over the awnings is the faster way, across the roofs to the Spice Hall, where the third
 * anchor stands among the columns, guarded by a Bulwark and its statues. Then up again onto the
 * Tanners' terrace, held on two levels at once, the lane and the roofs (the fourth anchor is beyond
 * it, up on the dovecote roofs: roofs.ts).
 * Everything in these rows breaks: break a hundred and fifty things (the other optional objective).
 */
import { arena } from '../../kit/arena';
import { anchor, bazaarLane, blastBarrel, frozenHolder, prop, propGroups } from '../../kit/bazaar';
import { pergola, washing } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { giantSteps, roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND, marketWalls } from './lanes';

const HALL = 'c1-05-spice';
const TERRACE = 'c1-05-tanners';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-05-b', seed: 1502, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c1-05-rows',
    who: 'dess',
    on: 'zone:start',
    text: 'The spice rows have stopped. People are frozen in them. Free whoever you can.',
  });

  // ===== A. The stopped rows: pockets in the lane, the frozen stallholders; the roofs over them =====
  zn.z -= 6;
  {
    const z0 = zn.z;
    const lane = bazaarLane(zn, 64, {
      cp: true,
      stalls: [
        [4, -1],
        [13, 1],
        [22, -1],
        [31, 1],
        [40, -1],
        [49, 1],
        [57, -1],
      ],
      bounces: [[8, 1]],
      planks: [30, 50],
      washing: [17, 35, 46, 60],
      line: false,
    });
    const L = lane.L,
      R = lane.R;
    // the still air hanging in the lane (gone when the hall's anchor breaks)
    for (const dz of [20, 38, 54])
      b.entity({
        type: 'gravity',
        p: [zn.x, lane.y + 2, z0 + dz],
        s: [6, 4, 8],
        scale: 0.75,
        slow: 3.6,
        until: 'c1-05-anchor-3',
      });
    frozenHolder(zn, 'c1-05-holder-1', zn.x - 1.6, lane.y, z0 + 24, 0.6);
    frozenHolder(zn, 'c1-05-holder-2', zn.x + 1.4, lane.y, z0 + 41, -0.4);
    frozenHolder(zn, 'c1-05-holder-3', zn.x - 1.2, lane.y, z0 + 56, 2.6);
    zn.goal({
      id: 'c1-05-stallholders',
      kind: 'destroy',
      tag: 'c1-05-holder',
      count: 3,
      optional: true,
      label: 'Free three frozen stallholders',
    });
    // the roof route: up by the awning, the left roofs, over to the right, back, down at the end
    zn.at(zn.x + 1.2, zn.y, z0 + 4, undefined, 1);
    zn.at(zn.x + 1.8, zn.y, z0 + 6.2, 'j', 0.6);
    zn.at(L.roofX, L.roofTop, z0 + 11, undefined, 1.6);
    zn.at(L.roofX, L.roofTop, z0 + 28, undefined, 1.2);
    zn.at(L.roofX - 2, L.roofTop, z0 + 30, undefined, 1);
    zn.at(R.roofX + 2, R.roofTop, z0 + 30, undefined, 1);
    zn.at(R.roofX, R.roofTop, z0 + 34, undefined, 1.2);
    zn.at(R.roofX, R.roofTop, z0 + 48, undefined, 1.2);
    zn.at(R.roofX + 2, R.roofTop, z0 + 50, undefined, 1);
    zn.at(L.roofX - 2, L.roofTop, z0 + 50, undefined, 1);
    zn.at(L.roofX, L.roofTop, z0 + 54, undefined, 1.2);
    zn.at(L.roofX, L.roofTop, z0 + 61, undefined, 1.2);
    zn.at(zn.x + 1, zn.y, z0 + 66.5, undefined, 1.6);
    // on the roofs: jars, a pergola, washing, a dovecote
    for (const [x, dz, k] of [
      [L.roofX + 1, 15, 'urn'],
      [L.roofX - 1.2, 19, 'crate'],
      [L.roofX + 1, 23, 'urn'],
      [R.roofX - 1, 38, 'barrel'],
      [R.roofX + 1, 42, 'crate'],
      [L.roofX + 1.2, 57, 'urn'],
    ] as const)
      prop(zn, k, x, L.roofTop, z0 + dz);
    pergola(zn, L.roofX, L.roofTop, z0 + 20, 3.4, 4);
    washing(zn, R.roofX - 1.6, z0 + 38, R.roofX + 1.6, z0 + 45, R.roofTop + 2.2, 5);
    b.decor('box', [R.roofX + 1.2, R.roofTop + 1.4, z0 + 44], [1.4, 2.8, 1.4], 'base');
    b.decor('shard', [R.roofX + 1.2, R.roofTop + 3.2, z0 + 44], [1.2, 1, 1.2], 'alt', {
      r: [0, Math.PI / 4, 0],
    });
  }
  bazaarLane(zn, 6, {});

  // ===== B. The Spice Hall: the third anchor among the columns ======================================
  const hall = arena(zn, {
    fight: HALL,
    w: 26,
    d: 32,
    wallH: 8,
    exitW: 3.4,
    cover: [
      { x: -6, z: -8, w: 1.2, d: 1.2, h: 7.6, mat: 'base' },
      { x: 6, z: -8, w: 1.2, d: 1.2, h: 7.6, mat: 'base' },
      { x: -6, z: 2, w: 1.2, d: 1.2, h: 7.6, mat: 'base' },
      { x: 6, z: 2, w: 1.2, d: 1.2, h: 7.6, mat: 'base' },
      { x: -9, z: -3, w: 3, d: 1.4, h: 1.1, mat: 'dark' },
      { x: 9, z: 6, w: 3, d: 1.4, h: 1.1, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 9, asleep: true, wake: 14 },
          { kind: 'stalker', x: -8, z: 5, asleep: true, wake: 11 },
          { kind: 'stalker', x: 8, z: -2, asleep: true, wake: 11 },
          { kind: 'stalker', x: 3, z: 12, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -10, z: 12 },
          { kind: 'stalker', x: 10, z: 12 },
        ],
      },
      {
        // length: linger, and the spice merchants' guard comes down from the loading bays
        when: 0,
        delay: 3,
        spawns: [
          { kind: 'bulwark', x: 0, z: 13 },
          { kind: 'stalker', x: -9, z: -6 },
        ],
      },
    ],
    line: [
      [-3, -12],
      [-2, 0, undefined, 1.2],
      [0, 10, undefined, 1],
      [0, 14.8, undefined, 0.6],
    ],
  });
  // the anchor stands in the mouth of the way out, its pocket of still air reaching back into the square
  anchor(zn, 'c1-05-anchor-3', hall.x, hall.y, hall.z + 32 / 2 + 1 + 2.6, [12, 4, 12]);
  (hall.fight.traps ??= []).push(
    blastBarrel(zn, hall.x - 10.5, hall.y, hall.z - 8),
    blastBarrel(zn, hall.x + 10.5, hall.y, hall.z + 1),
    blastBarrel(zn, hall.x - 3, hall.y, hall.z + 11),
  );
  marketWalls(zn, hall.x, hall.y, hall.z, 26, 32);
  // the hall's timber roof on its columns, spice sacks and jars along the walls
  for (let k = 0; k < 6; k++)
    b.decor('box', [hall.x, hall.y + 8.3, hall.z - 14 + k * 5.6], [27, 0.4, 0.5], 'dark');
  b.decor('box', [hall.x, hall.y + 8.9, hall.z], [27, 0.3, 33], 'alt');
  for (let k = 0; k < 8; k++)
    prop(zn, k % 3 ? 'urn' : 'crate', hall.x + (k % 2 ? 11.8 : -11.8), hall.y, hall.z - 12 + k * 3.2, {
      scale: 0.9,
    });
  zn.comms({
    id: 'c1-05-hall',
    who: 'dess',
    on: `fight:${HALL}:start`,
    text: 'Barrels of lamp oil by the walls. Cut one near them and step back.',
  });

  // ===== C. Up onto the Tanners' terrace: the fourth anchor, held on two levels ======================
  bazaarLane(zn, 18, {
    cp: true,
    stalls: [
      [6, -1],
      [12, 1],
    ],
    washing: [9],
  });
  const tr = arena(zn, {
    fight: TERRACE,
    w: 30,
    d: 30,
    wallH: 7,
    exitW: 3.4,
    cover: [
      { x: 8, z: -6, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: -2, z: 4, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
    ],
    raised: [
      { id: 'tan-roof-l', x: -8, z: -1, w: 10, d: 18, h: 3, steps: 'n' },
      { id: 'tan-roof-r', x: 9, z: 8, w: 10, d: 8, h: 3, steps: 's' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -8, z: 0, on: 'tan-roof-l', asleep: true, wake: 12 },
          { kind: 'stalker', x: 9, z: 8, on: 'tan-roof-r', asleep: true, wake: 12 },
          { kind: 'bulwark', x: 3, z: 10, asleep: true, wake: 13 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -9, z: 4, on: 'tan-roof-l' },
          { kind: 'bulwark', x: 9, z: 8, on: 'tan-roof-r' },
        ],
      },
      {
        // length: the tanners' yard men, stopped at the vats, the last to wake
        when: 0,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', x: 10, z: -8 },
          { kind: 'stalker', x: -2, z: 12 },
          { kind: 'stalker', x: -8, z: 6, on: 'tan-roof-l', from: 'hard' },
        ],
      },
    ],
    line: [
      [2, -12],
      [3, 0, undefined, 1.2],
      [1, 10, undefined, 1],
      [0, 13.8, undefined, 0.6],
    ],
  });
  // length: the fourth anchor now stands up on the dovecote roofs (roofs.ts), reached over the roofs;
  // the Tanners hold their terrace all the same
  (tr.fight.traps ??= []).push(
    blastBarrel(zn, tr.x - 8, tr.y + 3, tr.z - 6),
    blastBarrel(zn, tr.x + 12, tr.y, tr.z - 2),
  );
  marketWalls(zn, tr.x, tr.y, tr.z, 30, 30);
  // hides drying on frames over the terraces
  for (const [x, z] of [
    [-8, -6],
    [-8, 4],
    [9, 8],
  ])
    for (let k = 0; k < 3; k++)
      b.decor(
        'box',
        [tr.x + x + (k - 1) * 1.6, tr.y + 4.4, tr.z + z],
        [1.3, 1.6, 0.06],
        k % 2 ? 'alt' : 'base',
      );

  // length: up the tannery's drying racks to its roof and over the hides, toward the dovecote roofs
  {
    lane(zn, 6, 8, { cp: true });
    const z0 = zn.z;
    giantSteps(zn, 2, { w: 8, depth: 5 });
    const tops = roofRun(zn, 3, { w: 2.4, h: 2, len: 7, gap: 2.4, floorW: 8 });
    for (const tz of tops)
      for (let k = 0; k < 3; k++)
        b.decor(
          'box',
          [zn.x + (k - 1) * 0.8, zn.y + 3.2, tz + (k - 1) * 2],
          [0.7, 1.6, 0.05],
          k % 2 ? 'alt' : 'base',
        );
    for (let k = 0; k < 4; k++) {
      b.decor('box', [zn.x + 4.6, zn.y + 0.6, z0 + 22 + k * 5], [2.2, 1.2, 2.2], 'dark');
      b.decor('box', [zn.x + 4.6, zn.y + 1.22, z0 + 22 + k * 5], [1.9, 0.05, 1.9], k % 2 ? 'alt' : 'glass');
    }
    c.chute(4, 18);
  }
  bazaarLane(zn, 22, {
    cp: true,
    stalls: [
      [7, 1],
      [15, -1],
    ],
    washing: [11],
  });
  zn.goal({
    id: 'c1-05-b-anchors',
    kind: 'destroy',
    tag: 'c1-05-anchor',
    count: 1,
    label: 'Destroy the stasis anchors',
  });
  zn.goal({
    id: 'c1-05-wreck',
    kind: 'destroy',
    tag: 'c1-05-b-m',
    count: 150,
    optional: true,
    label: 'Break 150 objects',
  });

  zn.dressing = { density: 0, kerbs: true };
  const d = zn.close({ w: 5 });
  propGroups(zn, d);
  return d;
}

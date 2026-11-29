/**
 * 1-5 MARKET OF ECHOES — zone 3: the dovecote roofs (length pass).
 *
 * Past the Tanners' terrace the Still have done more than stop the street: the Rope Walk below is
 * choked with stopped air and its arch has come down across it, so the only way on is the second
 * level of the market, over the awning roofs. Up by an awning, across the roofs and their plank
 * bridges, where statues wait on the ridge of the right-hand row; over the gap to the roof walk,
 * where the old tiles give underfoot; to the Dovecote Court, a walled roof garden round the market's
 * dovecote, its pigeons stopped in the air above it. The fourth anchor stands in the court's far
 * gate. Then up onto the loft roofs, along the nesting boxes, and down the grain chute into the
 * Clothiers' Hall, two storeys of cloth market held on both its galleries.
 */
import { arena } from '../../kit/arena';
import { anchor, bazaarLane, blastBarrel, prop, propGroups } from '../../kit/bazaar';
import { pergola, planter, tileRoof, washing } from '../../kit/halcyon';
import { hop, lane } from '../../kit/joins';
import { giantSteps, roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND, marketWalls } from './lanes';

const RIDGE = 'c1-05-ridge';
const DOVECOTE = 'c1-05-dovecote';
const CLOTH = 'c1-05-clothiers';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-05-d', seed: 1504, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The Rope Walk: stopped below, the roofs over it ========================================
  zn.z -= 6;
  const z0 = zn.z;
  const lane0 = bazaarLane(zn, 52, {
    cp: true,
    stalls: [
      [4, -1],
      [14, 1],
      [26, -1],
      [44, 1],
    ],
    bounces: [[12, 1]],
    planks: [20, 38],
    washing: [12, 30, 47],
    line: false,
  });
  const L = lane0.L,
    R = lane0.R;
  // the lane is stopped: still air hanging in it (gone with the anchor), and its arch fallen across it
  for (const dz of [16, 24])
    b.entity({
      type: 'gravity',
      p: [zn.x, lane0.y + 2, z0 + dz],
      s: [6, 4, 7],
      scale: 0.75,
      slow: 3.6,
      until: 'c1-05-anchor-4',
    });
  b.solid({ p: [zn.x, lane0.y + 2.6, z0 + 33], s: [5.9, 5.2, 2.4], mat: 'base' });
  // (and the shops either side are bricked up behind it: no way through below)
  for (const sx of [-1, 1])
    b.solid({ p: [zn.x + sx * 5.6, lane0.y + 2.6, z0 + 33], s: [4.16, 5.2, 2.4], mat: 'base' });
  b.decor('box', [zn.x, lane0.y + 5.4, z0 + 33], [6.6, 0.5, 2.8], 'dark');
  for (const [dx, dz, r] of [
    [-1.6, 30.6, 0.4],
    [1.2, 35.2, -0.6],
    [0.4, 36.4, 1.1],
  ] as const)
    b.decor('box', [zn.x + dx, lane0.y + 0.35, z0 + dz], [1.4, 0.7, 0.9], 'base', { r: [0, r, 0.2] });
  b.prompt([zn.x, zn.y + 1.5, z0 + 8], [6, 4, 4], 'jump', 'The street is stopped. Take the roofs');
  // the roof route: the awning up, the left roofs, the first plank to the ridge of the right row
  zn.at(zn.x + 1.2, zn.y, z0 + 8, undefined, 1);
  zn.at(zn.x + 1.8, zn.y, z0 + 10.2, 'j', 0.6);
  zn.at(L.roofX, L.roofTop, z0 + 11, undefined, 1.6);
  zn.at(L.roofX, L.roofTop, z0 + 18, undefined, 1.2);
  zn.at(L.roofX - 2, L.roofTop, z0 + 20, undefined, 1);
  zn.at(R.roofX + 2, R.roofTop, z0 + 20, undefined, 1);
  zn.checkpoint(z0 + 21, R.roofX - zn.x, R.roofTop, [4.6, 5, 3]);

  // ===== B. The ridge: statues on the right row's roof =================================================
  zn.fight({
    id: RIDGE,
    floors: [
      {
        id: 'ridge',
        y: R.roofTop,
        poly: [
          [R.roofX - 2.2, z0 + 19.4],
          [R.roofX + 2.2, z0 + 19.4],
          [R.roofX + 2.2, z0 + 37.4],
          [R.roofX - 2.2, z0 + 37.4],
        ],
      },
    ],
    trigger: { p: [R.roofX, R.roofTop + 2, z0 + 22.5], s: [4.4, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [R.roofX, R.roofTop, z0 + 27], yaw: 0, asleep: true, wake: 6 },
          { kind: 'stalker', p: [R.roofX - 1, R.roofTop, z0 + 31], yaw: 0, asleep: true, wake: 6 },
        ],
      },
      {
        when: 0,
        delay: 2,
        spawns: [
          { kind: 'stalker', p: [R.roofX + 1, R.roofTop, z0 + 35.5], yaw: 0 },
          { kind: 'stalker', p: [R.roofX - 1, R.roofTop, z0 + 36], yaw: 0, from: 'standard' },
        ],
      },
    ],
  });
  zn.at(R.roofX, R.roofTop, z0 + 25, undefined, 1.2);
  zn.at(R.roofX, R.roofTop, z0 + 36, undefined, 1.2);
  zn.at(R.roofX + 2, R.roofTop, z0 + 38, undefined, 1);
  zn.at(L.roofX - 2, L.roofTop, z0 + 38, undefined, 1);
  zn.at(L.roofX, L.roofTop, z0 + 42, undefined, 1.2);
  zn.at(L.roofX, L.roofTop, z0 + 51, undefined, 1.2);
  for (const [x, dz, k] of [
    [R.roofX + 1.4, 24, 'urn'],
    [R.roofX - 1.4, 29, 'crate'],
    [L.roofX + 1.2, 44, 'urn'],
    [L.roofX - 1.2, 47, 'barrel'],
  ] as const)
    prop(zn, k, x, L.roofTop, z0 + dz);
  washing(zn, L.roofX - 1.6, z0 + 41, L.roofX + 1.6, z0 + 48, L.roofTop + 2.2, 6);

  // ===== C. Over the gap to the roof walk: the tiles give ===================================================
  zn.x = L.roofX;
  zn.y = L.roofTop;
  zn.z = z0 + 52;
  lane(zn, 4, 5.2, { mat: 'alt' });
  hop(zn, 3.2, 8, 5.2);
  c.collapseRun(3);
  lane(zn, 6, 6, { cp: true });
  // a pergola on the walk, washing, the town's roofs falling away either side
  pergola(zn, zn.x, zn.y, zn.z - 3, 3.4, 4);
  for (const sx of [-1, 1]) tileRoof(zn, zn.x + sx * 9, zn.y - 1.2, zn.z - 22, 9, 30, 'z');

  // ===== D. The Dovecote Court: the fourth anchor, held up here ==============================================
  const a = arena(zn, {
    fight: DOVECOTE,
    w: 24,
    d: 26,
    wallH: 4.6,
    doorH: 3.4,
    entryW: 4,
    exitW: 3.4,
    cover: [
      // the dovecote: a tall square tower of nesting holes in the middle
      { x: 2, z: 1, w: 4, d: 4, h: 8, mat: 'base' },
      { x: -7, z: -5, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: 8, z: 7, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 9, asleep: true, wake: 12, hardElite: true },
          { kind: 'stalker', x: -6, z: 3, asleep: true, wake: 10 },
          { kind: 'stalker', x: 8, z: -2, asleep: true, wake: 10 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -9, z: 10 },
          { kind: 'stalker', x: 9, z: 11 },
          { kind: 'bulwark', x: -2, z: 11, from: 'hard' },
        ],
      },
      {
        // the loft's last keepers come down off the dovecote's ledges when the court is nearly theirs
        when: 1,
        delay: 3.5,
        spawns: [
          { kind: 'bulwark', x: 6, z: 10 },
          { kind: 'stalker', x: -9, z: -3 },
          { kind: 'stalker', x: 10, z: -6 },
        ],
      },
    ],
    line: [
      [-3, -10],
      [-4, 1, undefined, 1.2],
      [-2, 9, undefined, 1],
      [0, 11.8, undefined, 0.6],
    ],
  });
  anchor(zn, 'c1-05-anchor-4', a.x, a.y, a.z + 26 / 2 + 1 + 2.6, [12, 4, 12]);
  (a.fight.traps ??= []).push(
    blastBarrel(zn, a.x - 9, a.y, a.z - 7),
    blastBarrel(zn, a.x + 9.5, a.y, a.z + 2),
  );
  marketWalls(zn, a.x, a.y, a.z, 24, 26);
  // the dovecote's nesting holes, its little roof, and the pigeons stopped in the air above it
  for (let k = 0; k < 4; k++)
    for (const [dx, dz, w, d] of [
      [0, -2.02, 3, 0.06],
      [0, 2.02, 3, 0.06],
    ] as const)
      b.decor('box', [a.x + 2 + dx, a.y + 2.4 + k * 1.4, a.z + 1 + dz], [w, 0.5, d], 'dark');
  tileRoof(zn, a.x + 2, a.y + 8, a.z + 1, 4.8, 4.8, 'x');
  for (let k = 0; k < 14; k++) {
    const ang = k * 2.39996,
      r = 3 + (k % 5) * 1.3;
    const p = [a.x + 2 + Math.cos(ang) * r, a.y + 10 + (k % 4) * 0.9, a.z + 1 + Math.sin(ang) * r] as const;
    b.decor('orb', [p[0], p[1], p[2]], [0.34, 0.24, 0.5], 'base', { r: [0, ang, 0] });
    b.decor('box', [p[0], p[1] + 0.05, p[2]], [0.9, 0.04, 0.22], 'base', { r: [0, ang, 0.2] });
  }
  for (const sx of [-1, 1]) planter(zn, a.x + sx * 10.6, a.y, a.z - 10.6, 1.4, 1.4);

  // ===== E. Up onto the loft roofs, along the nesting boxes ===================================================
  lane(zn, 4, 6);
  giantSteps(zn, 1, { w: 7, depth: 5 });
  const boxes = roofRun(zn, 3, { w: 2.6, h: 1.8, len: 7, gap: 2.6, floorW: 7 });
  for (const bz of boxes)
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++)
        b.decor(
          'box',
          [zn.x + sx * 1.32, zn.y + 0.5 + (k % 2) * 0.6, bz - 2.4 + k * 2.4],
          [0.06, 0.45, 0.6],
          'dark',
        );
  washing(zn, zn.x - 3, zn.z - 20, zn.x + 3, zn.z - 19, zn.y + 3.4, 9);

  // ===== F. Down the grain chute to the Clothiers' Hall ========================================================
  const drop = zn.y - GROUND - 6;
  c.chute(drop, 30);
  // the Clothiers' Hall: a two-storey cloth market, its galleries along both sides; they hold it
  const h = arena(zn, {
    fight: CLOTH,
    w: 22,
    d: 26,
    wallH: 7,
    exitW: 3.4,
    cover: [
      { x: 0, z: -3, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: -2, z: 6, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
    ],
    raised: [
      { id: 'gallery-l', x: 7.5, z: 2, w: 6, d: 18, h: 2.4, steps: 's' },
      { id: 'gallery-r', x: -7.5, z: 4, w: 6, d: 14, h: 2.4, steps: 's' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: 7.5, z: 4, on: 'gallery-l', asleep: true, wake: 11 },
          { kind: 'stalker', x: -7.5, z: 2, on: 'gallery-r', asleep: true, wake: 11 },
          { kind: 'bulwark', x: 1, z: 9, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: 7.5, z: 9, on: 'gallery-l' },
          { kind: 'stalker', x: -7.5, z: 8, on: 'gallery-r' },
          { kind: 'stalker', x: 0, z: 11 },
        ],
      },
      {
        when: 0,
        delay: 3,
        spawns: [
          { kind: 'bulwark', x: -7.5, z: 9, on: 'gallery-r' },
          { kind: 'stalker', x: 7.5, z: -4, on: 'gallery-l' },
        ],
      },
    ],
    line: [
      [1.5, -10],
      [2, 0, undefined, 1.2],
      [1, 10, undefined, 1],
      [0, 12.8, undefined, 0.6],
    ],
  });
  (h.fight.traps ??= []).push(
    blastBarrel(zn, h.x + 3, h.y, h.z - 7),
    blastBarrel(zn, h.x - 3.5, h.y, h.z + 10),
  );
  marketWalls(zn, h.x, h.y, h.z, 22, 26);
  // bolts of cloth hung from the galleries' rails, and on lines across the hall
  for (let k = 0; k < 5; k++)
    for (const sx of [-1, 1])
      b.decor(
        'box',
        [h.x + sx * 4.4, h.y + 1.6, h.z - 6 + k * 3.4],
        [0.05, 1.6, 1.1],
        k % 2 ? 'alt' : 'glass',
      );
  washing(zn, h.x - 10, h.z - 9, h.x + 10, h.z - 8, h.y + 5.2, 4);
  bazaarLane(zn, 22, {
    cp: true,
    stalls: [
      [6, 1],
      [14, -1],
    ],
    washing: [10],
  });
  zn.goal({
    id: 'c1-05-d-anchors',
    kind: 'destroy',
    tag: 'c1-05-anchor',
    count: 1,
    label: 'Destroy the stasis anchors',
  });

  zn.dressing = { density: 0, kerbs: true };
  const d = zn.close({ w: 5 });
  propGroups(zn, d);
  return d;
}

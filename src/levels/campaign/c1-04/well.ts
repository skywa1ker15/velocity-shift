/**
 * 1-4 THE UNDERCROFT — zone 1: the well stair.
 *
 * Dess routes Kite under the city. From the dark well-house down the old well's ledges into the
 * first cistern: a vaulted hall on two rows of columns, lit only where grates let the daylight in,
 * with two statues standing in the dark between the columns. Past the hall a passage of storerooms;
 * one wall is cracked through, and behind it is the mural room (the first image of the Curator, and
 * an optional objective). Then the grates over the drowned cistern, which drop away under the
 * runner, and the lower hall to the floodgate.
 */
import { grates, lightShaft, undercroft, vault, vaultHall } from '../../kit/cistern';
import { stall, wallLantern } from '../../kit/halcyon';
import { flight, lane } from '../../kit/joins';
import { rooms } from '../../kit/rooms';
import { descent } from '../../kit/shaft';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

export const GROUND = -34;
const FIGHT = 'c1-04-dark';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-04-a', seed: 1401, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The well-house ========================================================================
  zn.comms({
    id: 'c1-04-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Streets are frozen solid up there. Go under. The old cisterns run beneath the whole hill.',
  });
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 9, 12, 18);
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
    for (const e of [-1, 1]) b.solid({ p: [e * 6.5, 3, z0 + 9], s: [1, 6, 18], mat: 'base' });
    b.solid({ p: [0, 3, z0 - 0.5], s: [14, 6, 1], mat: 'base' });
    vault(zn, 0, 6, z0 + 9, 14, 18, { bay: 4.5 });
    // the winch over the well, buckets, rope, a lamp; sacks and jars
    b.decor('box', [0, 5.2, z0 + 17.5], [6, 0.4, 0.4], 'dark');
    b.decor('ring', [0, 5.2, z0 + 17.5], [1.4, 1.4, 0.3], 'dark', { r: [0, Math.PI / 2, 0] });
    stall(zn, -4.4, 0, z0 + 6, 2.6, 'alt');
    for (const [x, z, k] of [
      [4.6, z0 + 3, 'barrel'],
      [4.2, z0 + 4.2, 'crate'],
      [4.8, z0 + 9, 'urn'],
      [-4.8, z0 + 12, 'urn'],
      [4.5, z0 + 13.5, 'crate'],
    ] as const)
      b.breakable(k, x, 0, z, {});
    wallLantern(zn, 6, 3.4, z0 + 7, -1);
    wallLantern(zn, -6, 3.4, z0 + 12, 1);
  }

  // ===== B. Down the well ========================================================================
  b.prompt([zn.x, zn.y + 1.5, zn.z + 1], [8, 4, 4], 'jump', 'Down the well: ledge to ledge');
  descent(zn, { ledges: 4, w: 10 });
  lightShaft(zn, zn.x, zn.y - 0.1, zn.z - 14, zn.y + 9, { w: 3, lean: 0.05 });

  // ===== C. The first cistern: statues in the dark ==============================================
  const hall = vaultHall(zn, 46, {
    w: 16,
    h: 5.5,
    columns: [-4.5, 4.5],
    bay: 7,
    light: [9, 31],
    channels: [-7, 7],
  });
  zn.fight({
    id: FIGHT,
    floors: [hall.floor],
    trigger: { p: [hall.x, hall.y + 1.5, hall.z0 + 8], s: [16, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [hall.x - 6.2, hall.y, hall.z0 + 22], yaw: 0, asleep: true, wake: 8 },
          { kind: 'stalker', p: [hall.x + 6.2, hall.y, hall.z0 + 29], yaw: 0, asleep: true, wake: 8 },
          { kind: 'stalker', p: [hall.x, hall.y, hall.z0 + 40], yaw: 0, asleep: true, wake: 11 },
        ],
      },
    ],
    obstacles: hall.obstacles,
  });
  zn.comms({
    id: 'c1-04-dark',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Something moved between the columns. Statues do not hide, Kite. These ones do.',
  });
  for (const [x, z, k] of [
    [-7, 5, 'barrel'],
    [-6.8, 6, 'barrel'],
    [7, 15, 'urn'],
    [7.1, 36, 'crate'],
    [-7, 42, 'urn'],
  ] as const)
    b.breakable(k, hall.x + x, hall.y, hall.z0 + z, {});

  // ===== C2. Stepping stones across the drowned cistern ============================================
  undercroft(zn, () => c.gaps(3), { water: 5 });

  // ===== D. The storerooms: a cracked wall, the mural room behind it =============================
  {
    const z0 = zn.z;
    const rs = rooms(zn, {
      rooms: [
        { id: 'pass', x: 0, z: 9.5, w: 8, d: 18, h: 4.4 },
        { id: 'store', x: -9, z: 5.5, w: 8, d: 8, h: 4.4 },
        { id: 'mural', x: 10, z: 10.5, w: 10, d: 14, h: 5 },
      ],
      doors: [
        { room: 'pass', side: 's', w: 4, h: 3.6 },
        { room: 'pass', side: 'n', w: 4, h: 3.6 },
      ],
      connect: [
        { a: 'pass', b: 'store', side: 'r', at: -4, w: 2.4, h: 3.2, kind: 'open' },
        { a: 'pass', b: 'mural', side: 'l', at: 1, w: 4, h: 3.2, kind: 'cracked' },
      ],
    });
    const pass = rs.room('pass'),
      store = rs.room('store'),
      mural = rs.room('mural');
    // the storeroom: shelves and jars, all breakable
    for (let k = 0; k < 4; k++)
      b.breakable(k % 2 ? 'urn' : 'crate', store.x - 2.6, store.y, store.z - 3 + k * 2, {});
    b.breakable('barrel', store.x + 2.6, store.y, store.z + 2.6, {});
    b.decor('box', [store.x - 3.7, store.y + 1.6, store.z], [0.3, 3.2, 7], 'dark');
    wallLantern(zn, pass.x - 4, pass.y + 3, pass.z + 4, 1);
    wallLantern(zn, pass.x + 4, pass.y + 3, pass.z - 6, -1);
    // the mural: a painted wall, a runner with a long coat and a city held still in his hands
    const mx = mural.x + 4.9,
      my = mural.y,
      mz = mural.z;
    b.decor('box', [mx, my + 2.4, mz], [0.1, 4, 11], 'base');
    b.decor('box', [mx - 0.06, my + 2.4, mz], [0.04, 3.4, 10.2], 'alt');
    b.decor('box', [mx - 0.09, my + 2.6, mz + 1.2], [0.04, 2.6, 1.1], 'dark');
    b.decor('box', [mx - 0.09, my + 3.4, mz + 1.2], [0.04, 0.6, 0.6], 'base');
    b.decor('box', [mx - 0.1, my + 2.2, mz + 1.6], [0.04, 1.7, 0.5], 'dark', { r: [0.3, 0, 0] });
    b.decor('box', [mx - 0.1, my + 2.4, mz - 2.4], [0.04, 1.2, 3.6], 'glass', { glow: 0.2 });
    for (let k = 0; k < 5; k++)
      b.decor(
        'box',
        [mx - 0.11, my + 2.6 + (k % 2) * 0.4, mz - 3.8 + k * 0.7],
        [0.04, 0.5 + (k % 3) * 0.3, 0.4],
        'base',
      );
    b.decor('ring', [mx - 0.1, my + 2.4, mz - 2.4], [3.4, 3.4, 0.05], 'accent', {
      glow: 0.4,
      r: [0, Math.PI / 2, 0],
    });
    lightShaft(zn, mural.x + 1, my, mz, my + 5, { w: 1.4, lean: 0.12 });
    zn.goal({
      id: 'c1-04-mural',
      kind: 'reach',
      optional: true,
      label: 'Find the mural room',
      p: [mural.x + 1, my + 1.5, mz],
      s: [6, 3, 10],
    });
    zn.secret('c1-04-mural', [mural.x + 1, my + 1.5, mz], [6, 3, 10]);
    zn.comms({
      id: 'c1-04-mural',
      who: 'dess',
      on: 'goal:c1-04-mural',
      text: 'A runner holding a whole city still. That paint is older than the Relay. Who is that?',
    });
    // the line: straight down the passage; the shard route cuts into the mural room and back
    zn.at(pass.x, pass.y, z0 + 4, undefined, 1.2);
    zn.branch(() => {
      zn.at(pass.x + 2.2, pass.y, pass.z + 1, 'x', 1);
      zn.at(pass.x + 3.4, pass.y, pass.z + 1, 'nx', 0.8);
      zn.at(mural.x + 1, mural.y, mural.z, undefined, 1.2);
      zn.at(mural.x - 2, mural.y, mural.z + 1.5, undefined, 1.2);
      zn.at(pass.x + 1, pass.y, pass.z + 2.5, undefined, 1.2);
    });
    zn.at(pass.x, pass.y, z0 + 17.5, undefined, 1.2);
    zn.z = z0 + 19;
  }

  // ===== D2. Along the cistern's walls: the floor is gone, the walls are the way ======================
  undercroft(zn, () => c.wallChain(), { water: 6, h: 9 });

  // ===== E. The grates over the drowned cistern ====================================================
  lane(zn, 4, 8);
  b.prompt([zn.x, zn.y + 1.5, zn.z + 4], [8, 4, 4], 'sprint', 'The grates will not hold you long');
  {
    const z0 = zn.z;
    grates(zn, 6, { w: 6, len: 4, drop: 9 });
    vault(zn, zn.x, zn.y + 5, (z0 + zn.z) / 2, 10, zn.z - z0, { bay: 4 });
    for (const e of [-1, 1])
      b.solid({ p: [zn.x + e * 4.5, zn.y + 2.5, (z0 + zn.z) / 2], s: [1, 5, zn.z - z0], mat: 'base' });
    lightShaft(zn, zn.x, zn.y - 9, z0 + 20, zn.y + 6, { w: 2.2, lean: 0.1 });
  }

  // ===== F. Down to the lower hall, the floodgate ==================================================
  flight(zn, -3, 8, 4);
  vaultHall(zn, 30, { w: 12, h: 5, columns: [-3.6, 3.6], bay: 6, light: [14], channels: [0], lamps: true });
  // ===== G. The pipe gallery: under the fallen pipes, over the low sluice walls ======================
  undercroft(zn, () =>
    hurdleRun(zn, {
      pattern: 'sjsj',
      w: 8,
      dress: (kind, z, y) => {
        if (kind === 's') {
          // a fallen pipe across the passage, its flange, a drip of water
          b.decor('pillar', [zn.x, y + 1.75, z], [1.5, 9, 1.5], 'dark', { r: [0, 0, Math.PI / 2] });
          b.decor('box', [zn.x + 2.2, y + 1.75, z], [0.3, 1.8, 1.8], 'alt');
        } else b.decor('box', [zn.x, y + 0.82, z], [7.6, 0.06, 0.7], 'glass', { glow: 0.1 });
      },
    }),
  );
  // ===== H. Up to the middle gallery and down the overflow well ======================================
  undercroft(zn, () => giantSteps(zn, 2, { w: 8 }), { h: 7 });
  undercroft(zn, () => lane(zn, 14, 8));
  descent(zn, { ledges: 2, w: 9 });
  undercroft(zn, () => lane(zn, 10, 8, { cp: true }));

  zn.dressing = { density: 0, kerbs: true, groundPlane: false };
  return zn.close({ w: 5 });
}

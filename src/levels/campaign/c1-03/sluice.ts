/**
 * 1-3 AQUEDUCT RUN — zone 3: the upper sluice.
 *
 * The last stretch before the upper city, and the aqueduct is giving out: a long span crumbling
 * under the runner, a sluice, another span going, and then the deck itself is gone for sixty
 * metres, only its piers standing. Down onto the gantry slung between them, where four statues wait
 * (one more drops in from the broken deck), up the sluice tower's ledges, and down the last slide
 * into the upper sluice's basin, the upper city's gate beyond it.
 */
import { stall, wallLantern, washing } from '../../kit/halcyon';
import { lane, shift } from '../../kit/joins';
import { shaft } from '../../kit/shaft';
import { AQ, aqueductPiers, cascade, channel, crumbling, DECK_W } from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { lamps } from './intake';
import { hillTown, houseOn, valley } from './valley';

const GROUND = -58;
const FIGHT = 'c1-03-gantry-2';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-03-c', seed: 1303, ground: GROUND });
  const b = zn.b;
  zn.campaign.killY = -20;

  // ===== A. The spans are going ==================================================================
  zn.comms({
    id: 'c1-03-run',
    who: 'dess',
    on: 'zone:start',
    text: 'The whole span is going behind you. Do not stop. Do not look down.',
  });
  const aq0 = zn.z - 6;
  zn.z = aq0;
  aqueductPiers(zn, () => {
    {
      const z0 = zn.z;
      channel(zn, 26, {
        cp: true,
        debris: [
          { at: 10, kind: 'j' },
          { at: 18, kind: 's' },
        ],
      });
      lamps(zn, z0, 22);
    }
    crumbling(zn, 7, { delay: 0.85 });
    {
      const z0 = zn.z;
      channel(zn, 30, { cp: true, surges: [{ at: 18, from: -1, rest: 2.2 }], line: false });
      zn.pt(0, 0, z0 + 9, 'g', 1.2);
      zn.pt(0, 0, z0 + 29);
    }
    crumbling(zn, 4, { delay: 0.85 });
  });

  // ===== B. The deck is gone: down onto the gantry between the standing piers ======================
  const deck = zn.y;
  const z0 = zn.z;
  aqueductPiers(zn, () => channel(zn, 14, { cp: true, breaches: [{ side: -1, at: 9, w: 4 }], line: false }));
  // the broken end of the deck, its torn stones
  b.decor('box', [zn.x, deck - 0.9, z0 + 14.6], [DECK_W - 0.6, 1.4, 1.2], 'base', { r: [0.3, 0, 0.1] });
  const gz0 = z0 + 6,
    gz1 = z0 + 72;
  const gw = 3.8 + 3;
  const inner = zn.x - (DECK_W / 2 + 0.05);
  const gcx = inner - gw / 2;
  const gy = deck - 6;
  // the gantry: carried here by brackets from the standing piers, not by the deck
  const fl = b.solid({ p: [gcx, gy - 0.2, (gz0 + gz1) / 2], s: [gw, 0.4, gz1 - gz0], mat: 'alt' });
  zn.noSupport.add(fl);
  for (let k = 0; k < Math.floor((gz1 - gz0) / 1.6); k++)
    b.decor('box', [gcx, gy + 0.02, gz0 + 0.8 + k * 1.6], [gw - 0.2, 0.04, 0.12], 'dark');
  b.decor('box', [inner - gw + 0.1, gy + 1.05, (gz0 + gz1) / 2], [0.1, 0.1, gz1 - gz0], 'dark');
  b.entity({ type: 'mover', s: [0.2, 2.6, gz1 - gz0], path: [[inner - gw + 0.1, gy + 1.3, (gz0 + gz1) / 2]], speed: 1, visible: false });
  // and along its inner edge past the drop-in point, where the deck has gone: a rail and its guard
  b.entity({ type: 'mover', s: [0.2, 2.6, gz1 - z0 - 14], path: [[inner - 0.1, gy + 1.3, (z0 + 14 + gz1) / 2]], speed: 1, visible: false });
  b.decor('box', [inner - 0.1, gy + 1.05, (z0 + 14 + gz1) / 2], [0.1, 0.1, gz1 - z0 - 14], 'dark');
  for (let pz = z0 + 22; pz < gz1; pz += 18) {
    // a pier standing where its arches fell, its head ragged
    const top = deck - 1.6;
    b.decor('box', [zn.x, (GROUND + top) / 2, pz], [DECK_W - 0.8, top - GROUND, 3.2], 'base');
    b.decor('box', [zn.x + 0.8, top + 0.5, pz - 0.4], [2.2, 1, 1.8], 'base', { r: [0, 0.3, 0.2] });
    b.decor('box', [zn.x, GROUND + 1.5, pz], [DECK_W + 0.4, 3, 4.6], 'dark');
    // the bracket under the gantry, from the pier's face
    b.decor(
      'box',
      [(zn.x - (DECK_W - 0.8) / 2 + inner - gw) / 2, gy - 0.65, pz],
      [Math.abs(zn.x - (DECK_W - 0.8) / 2 - (inner - gw)), 0.5, 0.8],
      'dark',
    );
    b.decor('box', [inner - gw / 2, gy - 2.2, pz], [gw * 0.9, 0.2, 0.2], 'dark', { r: [0, 0, 0.6] });
  }
  for (let k = 0; k < 6; k++)
    b.decor('box', [inner - gw + 0.1, gy + 0.55, gz0 + 1 + k * 13], [0.12, 1.1, 0.12], 'dark');
  // the workmen's things on it: crates, barrels, a hoist, lamps
  for (const [dx, dz, k] of [
    [1.2, 12, 'crate'],
    [2.2, 13, 'crate'],
    [-2.4, 20, 'barrel'],
    [1.8, 31, 'crate'],
    [-1.8, 37, 'barrel'],
    [2.4, 46, 'crate'],
    [-2, 58, 'crate'],
  ] as const)
    b.breakable(k, gcx + dx, gy, z0 + dz, { yaw: dz * 0.25 });
  b.decor('box', [gcx - 2.2, gy + 0.6, z0 + 27], [1.4, 1.2, 2], 'dark');
  wallLantern(zn, inner - 0.1, gy + 2.6, z0 + 18, -1);
  wallLantern(zn, inner - 0.1, gy + 2.6, z0 + 44, -1);
  const floor: [number, number][] = [
    [gcx - gw / 2 + 0.3, gz0 + 0.3],
    [gcx + gw / 2 - 0.3, gz0 + 0.3],
    [gcx + gw / 2 - 0.3, gz1 - 0.3],
    [gcx - gw / 2 + 0.3, gz1 - 0.3],
  ];
  zn.fight({
    id: FIGHT,
    floors: [{ id: 'gantry', y: gy, poly: floor }],
    trigger: { p: [gcx, gy + 1.5, z0 + 16], s: [gw, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [gcx - 1.5, gy, z0 + 26], yaw: 0, asleep: true, wake: 10 },
          { kind: 'stalker', p: [gcx + 1.6, gy, z0 + 30], yaw: 0, asleep: true, wake: 10 },
          { kind: 'stalker', p: [gcx, gy, z0 + 40], yaw: 0, asleep: true, wake: 12 },
        ],
      },
      { when: 1, delay: 1.5, spawns: [{ kind: 'stalker', p: [gcx + 1.2, gy, z0 + 50], yaw: 0 }] },
    ],
    obstacles: [{ p: [gcx - 2.2, gy + 0.6, z0 + 27], s: [1.4, 1.2, 2] }],
  });
  zn.comms({
    id: 'c1-03-gantry-2',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'More of them. Keep your back to the pier and let them come to you.',
  });
  zn.at(zn.x - 1.4, deck, z0 + 7, undefined, 1.2);
  zn.at(zn.x - 2.6, deck, z0 + 9, undefined, 0.9);
  zn.at(zn.x - DECK_W / 2 - 1.4, deck, z0 + 9.2, undefined, 0.9);
  zn.at(gcx + 1, gy, z0 + 11, undefined, 1.4);
  zn.checkpoint(z0 + 13, gcx - zn.x, gy, [gw, 5, 3]);
  zn.at(gcx, gy, z0 + 34, undefined, 1.6);
  zn.at(gcx, gy, gz1 - 3, undefined, 1.4);

  // ===== C. The sluice tower: up its ledges =========================================================
  zn.x = gcx;
  zn.y = gy;
  zn.z = gz1;
  lane(zn, 4, gw);
  b.prompt([zn.x, zn.y + 1.5, zn.z - 2], [gw, 4, 4], 'jump', 'Up the sluice tower: ledge to ledge');
  shaft(zn, { ledges: 5, w: 10 });
  // ===== D. The last slide into the upper sluice ===================================================
  shift(zn, -gcx, 10, 8);
  lane(zn, 6, DECK_W);
  aqueductPiers(zn, () => cascade(zn, 4, 20, { runout: 12 }));
  basin(zn);
  zn.goal({
    id: 'c1-03-sluice',
    kind: 'reach',
    label: 'Reach the upper sluice before the spans fall',
    p: [zn.x, zn.y + 1.5, zn.z - 10],
    s: [12, 4, 6],
  });
  zn.comms({
    id: 'c1-03-end',
    who: 'dess',
    on: 'goal:c1-03-sluice',
    text: 'You made the sluice. The upper city is ahead of you. It is very quiet up there.',
  });

  valley(zn, aq0, zn.z, { river: aq0 + 90 });
  hillTown(zn, -70, -16, zn.z - 50, zn.z + 60, zn.y - 1.4, { tower: true });
  hillTown(zn, 16, 80, zn.z - 50, zn.z + 60, zn.y - 1.4);
  hillTown(zn, -60, 60, zn.z + 60, zn.z + 160, zn.y + 8, { tower: true });
  zn.dressing = { density: 0, kerbs: true, flora: 0.6 };
  return zn.close({ w: 6 });
}

/**
 * The upper sluice's basin: the channel spills into a stone pool; a quay round it with the
 * sluice-keepers' stalls, washing, the sluice house's arcade, and the street on into the city.
 */
function basin(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const len = 34;
  b.plat(x, y, z0 + len / 2, 14, len);
  zn.checkpoint(z0 + 3, 0, y, [10, 5, 3]);
  // the pool either side of the quay's walk, its water lower
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * 9.5, y - 0.6, z0 + 12], [5, 0.1, 18], 'glass', { glow: 0.06 });
    b.decor('box', [x + e * 9.5, y - 1.2, z0 + 12], [5.4, 1.2, 18.4], 'base');
  }
  // keepers' stalls, jars, a cart, washing between the houses
  stall(zn, x - 5.2, y, z0 + 24, 2.8, 'glass');
  stall(zn, x + 5.2, y, z0 + 27, 2.6, 'alt');
  for (const [dx, dz, k] of [
    [4.6, 6, 'urn'],
    [5.2, 7, 'urn'],
    [-5, 9, 'barrel'],
    [-4.4, 16, 'crate'],
    [4.8, 18, 'bench'],
    [-5.6, 30, 'lamp'],
    [5.6, 31, 'lamp'],
  ] as const)
    b.breakable(k, x + dx, y, z0 + dz, { yaw: k === 'bench' ? Math.PI / 2 : 0 });
  washing(zn, x - 6.8, z0 + 21, x + 6.8, z0 + 20, y + 4.6, 8);
  for (const [side, zz, d] of [
    [1, z0 + 18, 10],
    [1, z0 + 29, 12],
    [-1, z0 + 18, 12],
    [-1, z0 + 31, 10],
  ] as const)
    houseOn(zn, y - 1.4, {
      x: x + side * 12.2,
      z0: zz,
      z1: zz + d,
      w: 10,
      top: y + 8 + (d % 3),
      faces: side > 0 ? 'r' : 'l',
      rows: 2,
      chimney: true,
    });
  // the sluice house's front: its gates over the pool, the gold sluice lamps
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * 9.5, y + 2.5, z0 + 2.6], [5.6, 5, 1.2], 'base');
    b.decor('box', [x + e * 9.5, y + 1.3, z0 + 3.25], [3, 2.4, 0.12], 'alt');
    b.decor('box', [x + e * 7, y + 5.4, z0 + 3.3], [0.3, 0.4, 0.3], 'accent', { glow: 0.9 });
  }
  zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
  void AQ;
}

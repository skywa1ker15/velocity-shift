/**
 * 1-4 THE UNDERCROFT — zone 2: the painted galleries (length pass).
 *
 * Below the well stair the cisterns are older than anything above them: the first builders painted
 * their walls. Kite comes through the processional gallery, its walls covered in runners carrying
 * light through a city, the statues of its keepers standing in the dark between the columns (two
 * of them wake); through the painters' rooms, one opened through cracked plaster, where the gallery
 * keeper's lamp-stone still sits on its plinth, and the inner gate that only takes it back; the
 * reliquary where the gallery's guards still stand (Stalkers only: the first shield is further
 * down, in the flooded galleries); up the painters' scaffold past the great mural; then the old
 * race, its culverts surging harder than the ones further down, and the long run of grates.
 */
import { carryKey, grates, lightShaft, undercroft, vaultHall } from '../../kit/cistern';
import { wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { descent } from '../../kit/shaft';
import { giantSteps } from '../../kit/traverse';
import { rooms } from '../../kit/rooms';
import { aqueductPiers, channel } from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './well';

/**
 * A mural on a wall along Z at x (facing `side`: +1 faces +X): a painted ground, a city's skyline,
 * the runners carrying a light along it, the sun over one end. `k` varies it.
 */
function mural(zn: Zone, x: number, y: number, z: number, side: 1 | -1, len: number, k: number) {
  const b = zn.b;
  const px = x + side * 0.03;
  b.decor('box', [px, y + 2.2, z], [0.04, 3, len], 'alt');
  b.decor('box', [px + side * 0.01, y + 0.75, z], [0.04, 0.12, len], 'dark');
  b.decor('box', [px + side * 0.01, y + 3.75, z], [0.04, 0.12, len], 'dark');
  // the skyline: towers and domes in a row
  for (let i = 0; i < Math.floor(len / 1.2); i++) {
    const hgt = 0.4 + ((i * 7 + k * 3) % 5) * 0.18;
    b.decor(
      'box',
      [px + side * 0.02, y + 1.2 + hgt / 2, z - len / 2 + 0.6 + i * 1.2],
      [0.03, hgt, 0.8],
      'base',
    );
  }
  // the runners, each carrying a light, strung out along it
  for (let i = 0; i < 4; i++) {
    const rz = z - len / 2 + 1.6 + i * ((len - 3.2) / 3);
    b.decor('box', [px + side * 0.03, y + 2.5, rz], [0.03, 0.7, 0.22], 'dark', { r: [0.3, 0, 0] });
    b.decor('box', [px + side * 0.03, y + 2.95, rz + 0.1], [0.03, 0.22, 0.2], 'dark');
    b.decor('box', [px + side * 0.03, y + 2.65, rz + 0.35], [0.03, 0.12, 0.12], 'accent', { glow: 0.5 });
  }
  // the sun over the city, where the light they carry comes from
  const fz = z + (k % 2 ? 1 : -1) * (len / 2 - 0.8);
  b.decor('orb', [px + side * 0.04, y + 3.3, fz], [0.05, 0.6, 0.6], 'accent', { glow: 0.7 });
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-04-e', seed: 1405, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The processional gallery: the murals, the keepers in the dark ==========================
  zn.z -= 6;
  {
    const g = vaultHall(zn, 40, { w: 14, h: 5.5, columns: [-3.8, 3.8], bay: 8, light: [12, 30] });
    for (let k = 0; k < 4; k++) {
      mural(zn, g.x - 7, g.y, g.z0 + 6 + k * 9.4, 1, 7.6, k);
      mural(zn, g.x + 7, g.y, g.z0 + 6 + k * 9.4, -1, 7.6, k + 1);
    }
    zn.fight({
      id: 'c1-04-processional',
      floors: [g.floor],
      obstacles: g.obstacles,
      trigger: { p: [g.x, g.y + 1.5, g.z0 + 8], s: [14, 4, 3] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [g.x - 5.5, g.y, g.z0 + 16], yaw: 0, asleep: true, wake: 8 },
            { kind: 'stalker', p: [g.x + 5.5, g.y, g.z0 + 22], yaw: 0, asleep: true, wake: 8 },
          ],
        },
        {
          when: 0,
          delay: 2,
          spawns: [
            { kind: 'stalker', p: [g.x - 5.5, g.y, g.z0 + 34], yaw: 0 },
            { kind: 'stalker', p: [g.x + 5.5, g.y, g.z0 + 36], yaw: 0, from: 'standard' },
          ],
        },
      ],
    });
    // the keepers who did not wake: statues on plinths between the columns
    for (const [dx, dz] of [
      [-5.6, 28],
      [5.6, 10],
    ] as const) {
      b.decor('box', [g.x + dx, g.y + 0.4, g.z0 + dz], [1.2, 0.8, 1.2], 'base');
      b.decor('box', [g.x + dx, g.y + 1.6, g.z0 + dz], [0.7, 1.6, 0.5], 'base');
      b.decor('orb', [g.x + dx, g.y + 2.65, g.z0 + dz], [0.45, 0.5, 0.45], 'base');
    }
  }

  // ===== B. The painters' rooms: cracked plaster, the lamp-stone, the inner gate, the reliquary ======
  {
    const KEY = 'c1-04-lampstone';
    lane(zn, 4, 6);
    const rs = rooms(zn, {
      rooms: [
        { id: 'studio', x: 0, z: 6, w: 10, d: 11, h: 4.6 },
        { id: 'store', x: 0, z: 19, w: 12, d: 13, h: 4.6 },
        { id: 'reliquary', x: 0, z: 35, w: 16, d: 17, h: 5.2 },
      ],
      doors: [
        { room: 'studio', side: 's', w: 3.4, h: 3.4 },
        { room: 'reliquary', side: 'n', w: 3.4, h: 3.6 },
      ],
      connect: [
        { a: 'studio', b: 'store', side: 'n', kind: 'cracked' },
        { a: 'store', b: 'reliquary', side: 'n', w: 3.2, h: 3.4, kind: 'gate', event: KEY },
      ],
    });
    const st = rs.room('studio'),
      so = rs.room('store'),
      rl = rs.room('reliquary');
    // the studio: pots of pigment, a half-finished panel, trestles
    mural(zn, st.x - 5, st.y, st.z, 1, 8, 2);
    for (let k = 0; k < 3; k++) b.breakable('urn', st.x + 3.8, st.y, st.z - 3 + k * 2.2, { scale: 0.7 });
    b.decor('box', [st.x + 3.2, st.y + 0.8, st.z + 3.2], [2.4, 0.1, 1], 'dark');
    // the store: the lamp-stone on its plinth by the right wall, its socket beside the inner gate
    carryKey(zn, so.at(-4, -2), so.at(2.6, 5.6, 1.4), KEY);
    for (let k = 0; k < 4; k++) b.breakable('crate', so.x + 5, so.y, so.z - 4.5 + k * 2.4, { yaw: k * 0.4 });
    wallLantern(zn, so.x - 6, so.y + 3, so.z + 3, 1);
    // the reliquary: niches of old lamps, the gallery's guard
    for (let k = 0; k < 4; k++) {
      b.decor('box', [rl.x - 7.9, rl.y + 2, rl.z - 6 + k * 4], [0.2, 1.6, 1.2], 'dark');
      b.decor('orb', [rl.x - 7.7, rl.y + 2.1, rl.z - 6 + k * 4], [0.4, 0.5, 0.4], 'accent', { glow: 0.3 });
    }
    mural(zn, rl.x + 8, rl.y, rl.z, -1, 12, 3);
    lightShaft(zn, rl.x, rl.y, rl.z, rl.y + 9, { w: 2.2, lean: 0.05 });
    zn.fight({
      id: 'c1-04-reliquary',
      floors: [
        {
          id: 'reliquary',
          y: rl.y,
          poly: [
            [rl.x - 7.5, rl.z - 8],
            [rl.x + 7.5, rl.z - 8],
            [rl.x + 7.5, rl.z + 8],
            [rl.x - 7.5, rl.z + 8],
          ],
        },
      ],
      trigger: { p: [rl.x, rl.y + 1.5, rl.z - 6.5], s: [6, 4, 3] },
      barriers: [{ p: [rl.x, rl.y + 1.8, rl.z + 8.75], s: [3.4, 3.6, 0.5] }],
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [rl.x, rl.y, rl.z + 4], yaw: 0, asleep: true, wake: 10 },
            { kind: 'stalker', p: [rl.x - 5, rl.y, rl.z + 1], yaw: 0, asleep: true, wake: 9 },
            { kind: 'stalker', p: [rl.x + 5, rl.y, rl.z + 5], yaw: 0, asleep: true, wake: 9 },
          ],
        },
        {
          when: 1,
          delay: 2.5,
          spawns: [
            { kind: 'stalker', p: [rl.x - 5, rl.y, rl.z + 7], yaw: 0 },
            { kind: 'stalker', p: [rl.x + 5, rl.y, rl.z - 5], yaw: 0 },
          ],
        },
        {
          when: 0,
          delay: 2.5,
          spawns: [
            { kind: 'stalker', p: [rl.x - 4, rl.y, rl.z + 6], yaw: 0 },
            { kind: 'stalker', p: [rl.x + 4, rl.y, rl.z + 6], yaw: 0, from: 'hard' },
          ],
        },
      ],
    });
    // the line: in, cut through the plaster, to the lamp-stone, to its socket, wait for the gate,
    // into the reliquary and out
    zn.at(st.x, st.y, st.z - 6.5, undefined, 1);
    zn.at(st.x, st.y, st.z + 1.5, 'x', 1);
    zn.at(st.x, st.y, st.z + 7, undefined, 1);
    zn.at(...so.at(-1.5, -4), 'nx', 1.2);
    zn.at(...so.at(-4, -2.4), undefined, 0.6);
    zn.at(...so.at(1.2, 4.6), 'until:' + KEY, 0.8);
    zn.at(...so.at(0, 7), undefined, 1);
    zn.at(...rl.at(-2, -4), undefined, 1.2);
    zn.at(...rl.at(-1, 7.6), undefined, 1);
    zn.at(...rl.door('n', 0, 1.2), undefined, 1);
    zn.z = rl.z + 17 / 2 + 0.5;
    lane(zn, 6, 6, { cp: true });
  }

  // ===== B2. The great mural: up the painters' scaffold, along the high walk past it, and down ========
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    undercroft(zn, () => giantSteps(zn, 3, { w: 8, depth: 5 }), { h: 8 });
    const w0 = zn.z;
    undercroft(zn, () => lane(zn, 20, 5, { mat: 'alt' }), { h: 4 });
    // the great mural on the left wall, from the floor below to the walk: a city carried on the
    // backs of runners, the light passed from hand to hand
    for (let k = 0; k < 3; k++) mural(zn, x + 6.5, y + k * 3, (z0 + zn.z) / 2, -1, zn.z - z0 - 4, k);
    for (let k = 0; k < 5; k++) b.decor('box', [x + 3, zn.y + 0.5, w0 + 2 + k * 4], [0.12, 1, 0.12], 'dark');
    b.decor('box', [x + 3, zn.y + 1, w0 + 10], [0.08, 0.08, 20], 'dark');
    undercroft(zn, () => descent(zn, { ledges: 2, w: 10 }), { h: 6 });
  }

  // ===== C. The old race: its culverts surge harder here ==============================================
  undercroft(
    zn,
    () =>
      aqueductPiers(zn, () => {
        const z0 = zn.z;
        channel(zn, 50, {
          cp: true,
          surges: [
            { at: 10, from: -1, rest: 2.2 },
            { at: 20, from: 1, rest: 2.2, phase: 1.1 },
            { at: 30, from: -1, rest: 2.2, phase: 0.4 },
            { at: 40, from: 1, rest: 2.2, phase: 1.6 },
          ],
          line: false,
        });
        zn.pt(0, 0, z0 + 3, 'g', 1.2);
        zn.pt(0, 0, z0 + 14, 'g', 1.2);
        zn.pt(0, 0, z0 + 24, 'g', 1.2);
        zn.pt(0, 0, z0 + 34, 'g', 1.2);
        zn.pt(0, 0, z0 + 49);
      }),
    { water: 7, h: 6, w: 18 },
  );

  // ===== D. The long grates over the sump ===============================================================
  undercroft(zn, () => grates(zn, 7, { w: 6, len: 3.6, drop: 9, delay: 0.8 }), { h: 6 });
  undercroft(zn, () => lane(zn, 12, 8, { cp: true }));
  void c;
  zn.dressing = { density: 0, kerbs: true, groundPlane: false };
  return zn.close({ w: 5 });
}

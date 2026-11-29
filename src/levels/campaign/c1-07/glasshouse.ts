/**
 * 1-7 SABLE — zone 3: the glasshouse.
 *
 * The bishop's winter garden under the cathedral: a great iron-ribbed glasshouse, planters and a
 * dry basin for cover, the dusk coming through its panes. Kite drops in after her and Sable is
 * waiting in the middle of it. A duel built on her tells (combat/kinds/sable.ts); at half her
 * strength she yields, says her piece, and leaves up through the lantern. The far doors open.
 */
import { arena } from '../../kit/arena';
import { orchardTree, planter, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressDusk, GROUND } from './dusk';

export const DUEL = 'c1-07-duel';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-07-c', seed: 1703, ground: GROUND });
  const b = zn.b;

  // ===== A. The potting yard, in by the side door ======================================================
  {
    // (a long yard of cold frames and potting benches: the way in runs down the middle of it)
    const z0 = zn.z - 6;
    b.plat(zn.x, zn.y, z0 + 22, 10, 44);
    zn.pt(0, 0, z0 + 14);
    zn.pt(0, 0, z0 + 28);
    zn.pt(0, 0, z0 + 40);
    zn.z = z0 + 44;
    b.breakable('crate', zn.x - 3.8, zn.y, z0 + 5, { yaw: 0.3 });
    b.breakable('urn', zn.x + 3.9, zn.y, z0 + 9);
    planter(zn, zn.x - 3.9, zn.y, z0 + 11, 1.4, 3);
    planter(zn, zn.x + 3.9, zn.y, z0 + 21, 1.4, 4);
    planter(zn, zn.x - 3.9, zn.y, z0 + 31, 1.4, 5);
    for (const z of [z0 + 16, z0 + 26, z0 + 36])
      for (const sx of [-1, 1])
        b.decor('box', [zn.x + sx * 4.6, zn.y + 0.45, z], [0.8, 0.9, 3.2], 'glass', { glow: 0.12 });
  }

  // ===== B. The glasshouse floor: the duel ===============================================================
  const a = arena(zn, {
    fight: DUEL,
    w: 30,
    d: 32,
    wallH: 6,
    exitGate: `goal:${DUEL}`,
    floorMat: 'base',
    wallMat: 'glass',
    cover: [
      { x: -9, z: -7, w: 4.6, d: 1.4, h: 0.9, mat: 'base' },
      { x: 9, z: 7, w: 4.6, d: 1.4, h: 0.9, mat: 'base' },
      { x: -8, z: 9, w: 1.8, d: 1.8, h: 1.2, mat: 'alt' },
      { x: 8, z: -9, w: 1.8, d: 1.8, h: 1.2, mat: 'alt' },
    ],
    waves: [{ spawns: [{ kind: 'sable', x: 0, z: 3, yaw: 0 }] }],
    line: [
      [0, -12],
      [0, 0, undefined, 1.4],
      [0, 12, undefined, 1.4],
    ],
  });
  // her part, and where she leaves to: up through the lantern over the middle
  const sp = a.fight.waves[0].spawns[0];
  sp.role = 'duel';
  sp.line = [[a.x, a.y + 13, a.z + 2, 'exit']];
  // the glasshouse above the court: iron ribs over the walls, glass vaults, the lantern
  for (let k = -3; k <= 3; k++) {
    const z = a.z + k * 5;
    b.decor('box', [a.x, a.y + 10.5, z], [31.4, 0.4, 0.4], 'dark');
    for (const sx of [-1, 1]) b.decor('box', [a.x + sx * 15.6, a.y + 8.2, z], [0.4, 4.8, 0.4], 'dark');
  }
  for (const sx of [-1, 1])
    b.decor('box', [a.x + sx * 7.8, a.y + 9.2, a.z], [16, 0.1, 32], 'glass', {
      r: [0, 0, sx * -0.32],
      glow: 0.18,
    });
  b.decor('orb', [a.x, a.y + 12.5, a.z + 2], [7, 3, 7], 'glass', { glow: 0.3 });
  b.decor('ring', [a.x, a.y + 11, a.z + 2], [3.6, 0.3, 3.6], 'accent', { glow: 0.8, r: [Math.PI / 2, 0, 0] });
  // a dry basin in the middle, and the winter trees in their beds
  b.decor('ring', [a.x, a.y + 0.2, a.z + 2], [3, 0.4, 3], 'base', { r: [Math.PI / 2, 0, 0] });
  orchardTree(zn, a.x - 11, a.y, a.z - 12, 4.2, 1);
  orchardTree(zn, a.x + 11, a.y, a.z + 12, 4.6, 2);
  orchardTree(zn, a.x + 11.5, a.y, a.z - 13, 3.8, 3);
  planter(zn, a.x - 12.6, a.y, a.z + 4, 1.4, 8);
  planter(zn, a.x + 12.6, a.y, a.z - 2, 1.4, 8);
  for (const sx of [-14.4, 14.4]) {
    wallLantern(zn, a.x + sx, a.y + 3.4, a.z - 8, sx > 0 ? -1 : 1);
    wallLantern(zn, a.x + sx, a.y + 3.4, a.z + 8, sx > 0 ? -1 : 1);
  }
  zn.goal({ id: DUEL, kind: 'clear', fight: DUEL, label: 'Survive the duel' });
  zn.goal({
    id: 'c1-07-untouched',
    kind: 'clear',
    fight: DUEL,
    untouched: true,
    optional: true,
    label: 'Take no damage in the duel',
  });
  zn.comms({
    id: 'c1-07-duel',
    who: 'sable',
    on: `fight:${DUEL}:start`,
    text: 'You run well, for a courier. Let us see you fight.',
  });
  zn.comms({
    id: 'c1-07-yield',
    who: 'sable',
    on: `boss:${DUEL}:yield`,
    text: 'Enough. Go home, runner. While there is still a home.',
  });
  zn.comms({
    id: 'c1-07-gone',
    who: 'dess',
    on: `fight:${DUEL}:clear`,
    text: 'She is gone. Whoever she is, she is not Relay. Keep going.',
  });

  // ===== C. Out through the orangery ======================================================================
  lane(zn, 34, 10, { cp: true });

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.45,
    details: ['expanse'],
    flora: 1.2,
  };
  dressDusk(zn, { aqueduct: 70 });
  return zn.close({ w: 6 });
}

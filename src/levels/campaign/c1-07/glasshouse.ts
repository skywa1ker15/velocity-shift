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
import { flight, lane } from '../../kit/joins';
import { roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressDusk, GROUND } from './dusk';

export const DUEL = 'c1-07-duel';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-07-c', seed: 1703, ground: GROUND });
  const b = zn.b;

  // ===== A0. length: in through the glasshouse's upper gallery; its floor of glass gives way ==============
  {
    const z0 = zn.z - 6;
    zn.z = z0;
    lane(zn, 10, 8);
    const y = zn.y,
      x = zn.x;
    let z = zn.z;
    // the glass floor: panes between iron ribs over the palm beds far below
    for (let k = 0; k < 6; k++) {
      b.entity({ type: 'collapse', p: [x, y - 0.15, z + 2.5], s: [5, 0.3, 5], delay: 0.85, mat: 'glass' });
      z += 5;
      if (k < 5) {
        b.solid({ p: [x, y - 0.2, z + 0.3], s: [6.4, 0.4, 0.6], mat: 'dark' });
        z += 0.6;
      }
    }
    for (const sx of [-1, 1]) {
      b.solid({ p: [x + sx * 3.2, y - 0.2, (zn.z + z) / 2], s: [0.6, 0.6, z - zn.z], mat: 'dark' });
      b.decor('box', [x + sx * 3.2, y + 3, (zn.z + z) / 2], [0.1, 6, z - zn.z], 'glass', { glow: 0.12 });
    }
    for (let k = 0; k < 4; k++) orchardTree(zn, x + (k % 2 ? 6 : -6), y - 9, zn.z + 4 + k * 7, 7, k + 2);
    zn.pt(0, 0, z - 1, undefined, 1.2);
    zn.z = z;
    lane(zn, 8, 8, { cp: true });
    // along the fern house's roof ribs, glass either side, then down its iron stair, and the ramp of
    // the glass roof to the potting yard
    const r0 = zn.z;
    const tops = roofRun(zn, 4, { w: 1.8, h: 1.4, len: 6, gap: 2.4, floorW: 8, mat: 'dark' });
    for (const tz of tops)
      for (const sx of [-1, 1])
        b.decor('box', [zn.x + sx * 2, zn.y + 0.9, tz], [2, 0.06, 5.6], 'glass', {
          glow: 0.15,
          r: [0, 0, sx * 0.5],
        });
    void r0;
    flight(zn, -4, 6, 3);
    zn.course.collapseRun(3);
    zn.course.chute(4, 18);
  }

  // ===== A. The potting yard, in by the side door ======================================================
  {
    // (a long yard of cold frames and potting benches: the way in runs down the middle of it)
    const z0 = zn.z;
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

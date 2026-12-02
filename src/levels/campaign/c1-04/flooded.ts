/**
 * 1-4 THE UNDERCROFT — zone 2: the flooded galleries.
 *
 * The middle level of the cisterns, half under water. A walkway over the dark water where the
 * old culverts still surge across it (wait for the burst, then go), the domed cistern where the
 * first Bulwark stands guard with two statues, and the gallery stair. Behind a cracked wall beside
 * the stair is the flooded culvert: wade straight through under the gallery (the level's second
 * optional objective) instead of climbing round. Then up between the cistern's walls to the door
 * of the hub.
 */
import { arena } from '../../kit/arena';
import { grates, lightShaft, undercroft, vaultHall } from '../../kit/cistern';
import { planter, wallLantern } from '../../kit/halcyon';
import { flight, lane } from '../../kit/joins';
import { rooms } from '../../kit/rooms';
import { canyon, descent } from '../../kit/shaft';
import { giantSteps } from '../../kit/traverse';
import { aqueductPiers, channel } from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './well';

const FIGHT = 'c1-04-bulwark';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-04-b', seed: 1402, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The gallery's mouth ===================================================================
  {
    const z0 = zn.z - 6;
    zn.z = z0;
    vaultHall(zn, 22, { w: 12, h: 5, columns: [-3.6, 3.6], bay: 6, light: [12], cp: false });
    b.breakable('barrel', -4.8, 0, z0 + 6, {});
    b.breakable('crate', 4.8, 0, z0 + 9, {});
    b.breakable('crate', 4.4, 0, z0 + 10.1, { scale: 0.8 });
  }

  // ===== B. The surging walkway over the dark water ===============================================
  undercroft(
    zn,
    () =>
      aqueductPiers(zn, () => {
        const z0 = zn.z;
        channel(zn, 46, {
          cp: true,
          surges: [
            { at: 12, from: 1, rest: 2.8 },
            { at: 24, from: -1, rest: 2.8, phase: 1.4 },
            { at: 36, from: 1, rest: 2.8, phase: 0.6 },
          ],
          line: false,
        });
        zn.pt(0, 0, z0 + 4, 'g', 1.2);
        zn.pt(0, 0, z0 + 16, 'g', 1.2);
        zn.pt(0, 0, z0 + 28, 'g', 1.2);
        zn.pt(0, 0, z0 + 45);
      }),
    { water: 7, h: 6, w: 18 },
  );

  // ===== C. The domed cistern: the first Bulwark =====================================================
  lane(zn, 8, 8);
  const a = arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 30,
    wallH: 8,
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: -6, w: 1.4, d: 1.4, h: 6.5, mat: 'base' },
      { x: 7, z: -6, w: 1.4, d: 1.4, h: 6.5, mat: 'base' },
      { x: -4, z: 7, w: 1.4, d: 1.4, h: 6.5, mat: 'base' },
      { x: 7, z: 7, w: 1.4, d: 1.4, h: 6.5, mat: 'base' },
      { x: 0, z: 1, w: 5, d: 1.2, h: 1.2 },
    ],
    raised: [{ id: 'cistern-step', x: -9, z: 11, w: 8, d: 6, h: 1.5, steps: 's' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -8, z: 4, asleep: true, wake: 10 },
          { kind: 'stalker', x: 8, z: 9, asleep: true, wake: 10 },
          { kind: 'bulwark', x: 0, z: 11, asleep: true, wake: 13 },
        ],
      },
      { when: 1, delay: 1.5, spawns: [{ kind: 'stalker', x: -9, z: 11, on: 'cistern-step' }] },
      {
        // length: two more come down from the cistern's step as the guard falls
        when: 0,
        delay: 2,
        spawns: [
          { kind: 'stalker', x: -11, z: 12, on: 'cistern-step' },
          { kind: 'stalker', x: -7, z: 12.5, on: 'cistern-step' },
        ],
      },
    ],
    line: [
      [-3, -11],
      [-3, 0, undefined, 1.4],
      [-2, 12, undefined, 1.4],
    ],
  });
  undercroftOver(zn, a.x, a.y, a.z, 30, 32, 8.5);
  lightShaft(zn, a.x + 2, a.y, a.z - 2, a.y + 13, { w: 3.4, lean: 0.08 });
  for (const sx of [-13.6, 13.6]) {
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z - 8, sx > 0 ? -1 : 1);
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z + 8, sx > 0 ? -1 : 1);
    planter(zn, a.x + sx * 0.92, a.y, a.z - 12, 1.4, 3);
  }
  for (const [x, z, k] of [
    [-12, -2, 'urn'],
    [12, 3, 'urn'],
    [11.5, -10, 'barrel'],
    [-11.5, 12.5, 'crate'],
  ] as const)
    b.breakable(k, a.x + x, a.y, a.z + z, {});
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Get past the cistern guard' });
  zn.comms({
    id: 'c1-04-bulwark',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'That one carries a shield. Do not hit the shield. Get round it, or slide past and cut.',
  });

  // ===== D. The gallery stair, and the flooded culvert under it (the shortcut) ======================
  lane(zn, 6, 10, { cp: true });
  {
    const z0 = zn.z,
      y = zn.y;
    // the culvert: a long flooded room on the left, a cracked wall at its near end
    const rs = rooms(zn, {
      rooms: [{ id: 'culvert', x: 9, z: 26, w: 5, d: 44, h: 3.6, floorMat: 'dark' }],
      doors: [
        { room: 'culvert', side: 's', kind: 'cracked' },
        { room: 'culvert', side: 'n', w: 3.4, h: 3.2 },
      ],
    });
    const cv = rs.room('culvert');
    // the yard before its cracked wall
    b.plat((zn.x + 5.05 + cv.x + 3) / 2, y, z0 - 1.25, cv.x + 3 - zn.x - 5.05, 9.5);
    b.decor('box', [cv.x, cv.y + 0.35, cv.z], [4.6, 0.06, 43], 'glass', { glow: 0.06 });
    for (let k = 0; k < 4; k++) wallLantern(zn, cv.x + 2.5, cv.y + 2.6, cv.z - 15 + k * 10, -1);
    zn.goal({
      id: 'c1-04-shortcut',
      kind: 'reach',
      optional: true,
      label: 'Take the flooded shortcut',
      p: [cv.x, cv.y + 1.2, cv.z],
      s: [4, 2.4, 10],
    });
    zn.secret('c1-04-culvert', [cv.x, cv.y + 1.2, cv.z + 12], [4, 2.4, 8]);
    zn.alternative(
      [
        [zn.x + 5, y, z0 + 1, undefined, 1],
        [cv.x, y, z0 + 2.6, 'x', 0.8],
        [cv.x, y, z0 + 5.5, 'nx', 1],
        [cv.x, y, cv.z, undefined, 1.4],
        [cv.x, y, cv.z + 24, undefined, 1.2],
        [zn.x + 2.5, y, cv.z + 27, undefined, 1.4],
      ],
      () => {
        // the main line: up the gallery stair, along the gallery, down its far well
        undercroft(zn, () => giantSteps(zn, 3, { w: 7 }), { h: 7, w: 10 });
        undercroft(zn, () => lane(zn, 8, 7), { h: 5, w: 10 });
        descent(zn, { ledges: 2, w: 8 });
      },
    );
    // (the descent's way out lands level with the culvert's far door)
    if (Math.abs(zn.y - y) > 0.01)
      throw new Error('flooded: the gallery must come back to the culvert level');
    // the culvert's far door opens onto the landing beside the descent's way out
    const cEnd = cv.z + 22 + 0.5;
    // (it stops where the next lane starts: that lane is wider than the descent, so running on
    // would bury the landing's corner in it)
    b.plat((zn.x + 4.05 + cv.x + 3) / 2, y, (cEnd + zn.z) / 2, cv.x + 3 - zn.x - 4.05, zn.z - cEnd);
  }

  // ===== E. Up between the cistern's walls to the hub's door ========================================
  undercroft(zn, () => lane(zn, 10, 8, { cp: true }));
  undercroft(zn, () => canyon(zn, 3), { h: 9 });
  undercroft(zn, () => flight(zn, -3, 8, 4));
  // ===== F. The grates over the sump, and the last gallery: two more statues in the dark ==============
  undercroft(zn, () => grates(zn, 5, { w: 6, len: 4, drop: 8 }), { h: 6 });
  {
    const g = vaultHall(zn, 34, { w: 14, h: 5, columns: [-4, 4], bay: 7, light: [17], channels: [-6, 6] });
    zn.fight({
      id: 'c1-04-sump',
      floors: [g.floor],
      trigger: { p: [g.x, g.y + 1.5, g.z0 + 6], s: [14, 4, 3] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [g.x - 5.8, g.y, g.z0 + 18], yaw: 0, asleep: true, wake: 9 },
            { kind: 'stalker', p: [g.x + 5.8, g.y, g.z0 + 24], yaw: 0, asleep: true, wake: 9 },
          ],
        },
        {
          // length: the sump's keeper, a shield, and the statue behind it, from the far end of the hall
          when: 0,
          delay: 2,
          spawns: [
            { kind: 'bulwark', p: [g.x, g.y, g.z0 + 31], yaw: 0 },
            { kind: 'stalker', p: [g.x - 5.8, g.y, g.z0 + 31], yaw: 0 },
          ],
        },
      ],
      obstacles: g.obstacles,
    });
    for (const [x, z, k] of [
      [-6, 4, 'urn'],
      [6, 9, 'barrel'],
      [6.2, 10, 'crate'],
      [-6.1, 30, 'urn'],
    ] as const)
      b.breakable(k, g.x + x, g.y, g.z0 + z, {});
  }
  undercroft(zn, () => lane(zn, 14, 8, { cp: true }));
  void c;
  zn.dressing = { density: 0, kerbs: true, groundPlane: false };
  return zn.close({ w: 5 });
}

/** A vault over an arena (its walls are already there). */
function undercroftOver(zn: Zone, x: number, y: number, z: number, w: number, d: number, h: number) {
  zn.b.decor('box', [x, y + h + 3.2, z], [w + 2, 0.6, d + 2], 'base');
  for (let k = -2; k <= 2; k++)
    zn.b.decor(
      'box',
      [x + k * (w / 5), y + h + 1.2 + (2 - Math.abs(k)) * 0.8, z],
      [w / 5 + 0.3, 0.5, d],
      'base',
      {
        r: [0, 0, -k * 0.18],
      },
    );
}

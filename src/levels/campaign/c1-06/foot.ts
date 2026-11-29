/**
 * 1-6 SIGNAL CLIMB — zone 1: the spire's foot.
 *
 * The relay spire: two hundred metres of sandstone with its array of dishes, and every junction in
 * it tripped. Kite climbs the outside. From the foot terrace up the scaffold blocks, along the east
 * face to the first service lift, round the north face where statues stand on the narrow ledge and
 * the wind comes out of the vents in gusts, over the west face's scaffold (it will not hold you
 * long), to the first junction. Then round again, higher, and across the gap on the arm of a dish.
 */
import { stall, wallLantern } from '../../kit/halcyon';
import {
  climbSteps,
  cpAt,
  dish,
  dishArm,
  dropScaffold,
  faceBox,
  faces,
  gust,
  hut,
  junction,
  ledge,
  lift,
  spireCore,
  wp,
} from '../../kit/spire';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { townBelow } from './town';

export const S = 10;
const W = 3;
const FIGHT = 'c1-06-ledge-1';
const J1 = 'c1-06-junction-1';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-06-a', seed: 1601, ground: -14, start: [13, 0, -21] });
  const b = zn.b;
  const [F0, F1, F2, F3] = faces(S);
  spireCore(zn, S, 40, { from: -2 });
  zn.campaign.killY = -10;

  zn.comms({
    id: 'c1-06-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The spire can still call for help, if someone resets three junctions by hand. Up you go.',
  });

  // ===== the foot terrace, and up the scaffold blocks on the south face =============================
  zn.noSupport.add(b.solid({ ...faceBox(F0, -6, 26, 0.05, 13, -1, 0), mat: 'base' }));
  b.decor('box', [0, -7, -16.5], [32, 12, 13], 'base');
  for (const [x, z, k] of [
    [-15, -23, 'crate'],
    [-14.2, -22.8, 'crate'],
    [15.4, -12, 'barrel'],
    [15.2, -11, 'urn'],
    [-15.4, -11.5, 'urn'],
  ] as const)
    b.breakable(k, x, 0, z, {});
  stall(zn, -15, 0, -18, 2.6, 'alt');
  hut(zn, F0, 4, 0, 4);
  wallLantern(zn, -10.1, 3, -14, -1);
  // round the foot terrace past the stalls and the hut, then back to the scaffold blocks
  zn.at(-13, 0, -21, undefined, 1.4);
  zn.at(-13, 0, -15.5, undefined, 1.4);
  zn.at(-6, 0, -15.5, undefined, 1.2);
  wp(zn, F0, 6, 4, 0, undefined, 1.4);
  b.prompt([2, 1.5, -13], [6, 4, 4], 'jump', 'Up the scaffold: run at each block and jump');
  climbSteps(zn, F0, 12, 0, 2, { w: W, last: 5.5 });

  // ===== the east face: the ledge, the first lift ====================================================
  ledge(zn, F1, 0, 8.45, 4, W);
  cpAt(zn, F1, 2, W / 2, 4);
  wp(zn, F1, 1.5, W / 2, 4, undefined, 1.2);
  lift(zn, F1, 11, 4, 16, { off: 3 });
  ledge(zn, F1, 13.6, 2 * S + W, 16, W);
  cpAt(zn, F1, 18, W / 2, 16);

  // ===== the north face: statues on the narrow ledge, the gusts ======================================
  ledge(zn, F2, 0, 12, 16, W + 0.6, { parapet: true });
  ledge(zn, F2, 12, 2 * S + W, 16, W + 0.6);
  {
    const fl: [number, number][] = [
      [S - 0.3, S + 0.3],
      [S - 0.3, S + W + 0.3],
      [S - 12 + 0.3, S + W + 0.3],
      [S - 12 + 0.3, S + 0.3],
    ];
    zn.fight({
      id: FIGHT,
      floors: [{ id: 'north-ledge', y: 16, poly: fl }],
      trigger: { p: [S - 2, 17.5, S + 1.8], s: [3, 4, 3.6] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [2, 16, S + 1.8], yaw: -Math.PI / 2, asleep: true, wake: 8 },
            { kind: 'stalker', p: [-1, 16, S + 1.8], yaw: -Math.PI / 2, asleep: true, wake: 10 },
          ],
        },
      ],
    });
  }
  wp(zn, F2, 3, 1.8, 16, undefined, 1.4);
  wp(zn, F2, 12, 1.8, 16, undefined, 1.4);
  gust(zn, F2, 17.5, 16, W + 0.6, { rest: 3 });
  wp(zn, F2, 12.5, 1.8, 16, 'g', 1.2);
  wp(zn, F2, 22, 1.8, 16, undefined, 1.2);
  zn.comms({
    id: 'c1-06-wind',
    who: 'dess',
    at: { p: [S - 12, 17.5, S + 1.8], s: [3, 4, 4] },
    text: 'Those vents breathe out every few seconds. When the pennants stir, wait.',
  });

  // ===== the west face: the scaffold that will not hold, the first junction ===========================
  ledge(zn, F3, 0, 4, 16, W);
  wp(zn, F3, 2, W / 2, 16, undefined, 1.2);
  cpAt(zn, F3, 1.5, W / 2, 16);
  const sEnd = dropScaffold(zn, F3, 4, 16, 4, { w: W - 0.2 });
  ledge(zn, F3, sEnd, 2 * S + W, 16, W);
  junction(zn, F3, 19, 16, J1);
  wp(zn, F3, sEnd + 0.6, W / 2, 16, 'x', 1);
  wp(zn, F3, 21.5, W / 2, 16, 'nx', 1.2);
  wp(zn, F3, 22.5, W / 2, 16, undefined, 1.2);
  zn.goal({ id: J1, kind: 'switches', ids: [J1], label: 'Reset the three array junctions' });
  zn.comms({
    id: 'c1-06-j1',
    who: 'dess',
    on: 'goal:' + J1,
    text: 'One junction reset. I can hear the array humming. Two more, higher up.',
  });

  // ===== round again, higher: blocks up the south face, the dish arm over the east face's gap =========
  ledge(zn, F0, 0, 6, 16, W);
  wp(zn, F0, 3, W / 2, 16, undefined, 1.2);
  climbSteps(zn, F0, 10, 16, 3, { w: W, depth: 4.5, last: 4 });
  ledge(zn, F1, 0, 5, 22, W);
  ledge(zn, F1, 14.5, 2 * S + W, 22, W);
  b.prompt(
    [S + W / 2, 23.5, -S + 1.5],
    [W, 4, 3],
    'jump',
    'Wait at the edge for the arm, step on, ride it over',
  );
  // the arm turns about a mast standing out from the face; it sweeps over the gap
  // (its deck rides half a metre under the ledges, so it never cuts through them)
  dishArm(zn, [S + 11, 21.5, -S + 10], 10, { speed: 0.42, phase: Math.PI });
  b.decor('box', [S + 5.5, 15.2, 0], [11, 0.5, 0.6], 'dark');
  cpAt(zn, F1, 2, W / 2, 22);
  wp(zn, F1, 3.5, 1.6, 22, undefined, 1.2);
  wp(zn, F1, 4.6, 1.9, 22, 'w', 0.8);
  wp(zn, F1, 6.2, 2.4, 21.5, 'w', 0.5);
  wp(zn, F1, 13.6, 2.4, 21.5, undefined, 1.2);
  wp(zn, F1, 17, W / 2, 22, undefined, 1.2);
  dish(zn, S + 6, 30, -S + 2, Math.PI / 2, 5);
  zn.comms({
    id: 'c1-06-dish',
    who: 'dess',
    at: { p: [S + W / 2, 23.5, -S + 1], s: [W, 4, 3] },
    text: 'The dish arms still turn. Wait for one, ride it over.',
  });

  // ===== the north face again, higher: two vents; up the west face's blocks; its scaffold ===============
  ledge(zn, F2, 0, 2 * S + W, 22, W + 0.4);
  cpAt(zn, F2, 1.5, W / 2, 22);
  gust(zn, F2, 7, 22, W + 0.4, { rest: 2.4 });
  gust(zn, F2, 15.5, 22, W + 0.4, { rest: 2.4, phase: 1.2 });
  wp(zn, F2, 2.5, 1.6, 22, 'g', 1.2);
  wp(zn, F2, 11, 1.6, 22, 'g', 1.2);
  wp(zn, F2, 12.5, 1.6, 22, undefined, 1.2);
  wp(zn, F2, 21.5, 1.6, 22, undefined, 1.2);
  ledge(zn, F3, 0, 4, 22, W);
  wp(zn, F3, 1.5, W / 2, 22, undefined, 1.2);
  climbSteps(zn, F3, 7, 22, 2, { w: W, depth: 4.5, last: 1.5 });
  const s2 = dropScaffold(zn, F3, 13, 26, 2, { w: W - 0.2 });
  ledge(zn, F3, s2, 2 * S + W, 26, W);
  wp(zn, F3, s2 + 1.5, W / 2, 26, undefined, 1.2);
  // the exit: at the west face's far end
  zn.x = -S - W / 2;
  zn.y = 26;
  zn.z = -S + 1;
  townBelow(zn, 26);
  zn.dressing = { density: 0, kerbs: true };
  return zn.close({ w: W - 0.2 });
}

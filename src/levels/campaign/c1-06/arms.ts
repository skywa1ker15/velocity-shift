/**
 * 1-6 SIGNAL CLIMB — zone 2: the dish arms.
 *
 * Halfway up, seventy metres over the roofs, the array's dishes turn on their arms. Across the
 * south face's gap on one; the east face's ledge where the vents gust in turns; the north face's
 * scaffold, which drops away under you; three statues on the west ledge round the second junction;
 * and up the last blocks to the next stage.
 */
import {
  climbSteps,
  cpAt,
  dish,
  dishArm,
  dropScaffold,
  faces,
  gust,
  junction,
  ledge,
  spireCore,
  wp,
} from '../../kit/spire';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { S } from './foot';
import { townBelow } from './town';

const W = 3;
const FIGHT = 'c1-06-ledge-2';
const J2 = 'c1-06-junction-2';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-06-b', seed: 1602, ground: -70, start: [-S - W / 2, -0.8, S - 6] });
  const b = zn.b;
  const [F0, F1, F2, F3] = faces(S);
  spireCore(zn, S, 30, { from: -12 });
  zn.campaign.killY = -12;

  // ===== the south face: across the gap on a dish arm ================================================
  // the zone starts round the corner on the west face's ledge
  ledge(zn, F3, 4, 2 * S + W, -0.8, W);
  wp(zn, F3, 7, W / 2, -0.8, undefined, 1.2);
  wp(zn, F3, 2 * S, W / 2, -0.8, undefined, 1.2);
  ledge(zn, F0, 0, 6, 0, W);
  wp(zn, F0, 4, 1.6, 0, undefined, 1.2);
  dishArm(zn, [0, -0.5, -S - 11], 10, { speed: 0.48, phase: 0.6 });
  b.decor('box', [0, -6.8, -S - 5.5], [0.6, 0.5, 11], 'dark');
  wp(zn, F0, 4.6, 1.9, 0, 'w', 0.8);
  wp(zn, F0, 6.2, 2.4, -0.5, 'w', 0.5);
  wp(zn, F0, 13.6, 2.4, -0.5, undefined, 1.2);
  ledge(zn, F0, 14.5, 2 * S + W, 0, W);
  wp(zn, F0, 15.5, W / 2, 0, undefined, 1.2);
  wp(zn, F0, 21.5, W / 2, 0, undefined, 1.2);
  dish(zn, -S + 4, 7, -S - 7, Math.PI, 5);

  // ===== the east face: the vents ======================================================================
  ledge(zn, F1, 0, 2 * S + W, 0, W + 0.4);
  cpAt(zn, F1, 4.5, W / 2, 0);
  gust(zn, F1, 7, 0, W + 0.4, { rest: 2.6 });
  gust(zn, F1, 15, 0, W + 0.4, { rest: 2.6, phase: 1.3 });
  wp(zn, F1, 2.5, 1.6, 0, 'g', 1.2);
  wp(zn, F1, 4.5, 1.6, 0, undefined, 1.2);
  wp(zn, F1, 10.5, 1.6, 0, 'g', 1.2);
  wp(zn, F1, 12.5, 1.6, 0, undefined, 1.2);
  wp(zn, F1, 21, 1.6, 0, undefined, 1.2);
  // niches in the face to shelter in (decoration on the face)
  for (const a of [4, 11.5, 18.5]) {
    const p = [S + 0.05, 1.6, -S + a] as const;
    b.decor('box', [p[0], p[1], p[2]], [0.1, 3.2, 1.6], 'dark');
  }

  // ===== the north face: up the blocks, the scaffold that drops ======================================
  ledge(zn, F2, 0, 4, 0, W);
  wp(zn, F2, 1, W / 2, 0, undefined, 1.2);
  climbSteps(zn, F2, 7, 0, 2, { w: W, depth: 4.5, last: 2.5 });
  const s0 = 7 + 4.5 + 2.5;
  const sEnd = dropScaffold(zn, F2, s0, 4, 2, { w: W - 0.2 });
  ledge(zn, F2, sEnd, 2 * S + W, 4, W);
  wp(zn, F2, sEnd + 1.6, W / 2, 4, undefined, 1.2);
  cpAt(zn, F2, sEnd + 2, W / 2, 4);

  // ===== the west face: three statues on the ledge, the second junction ================================
  ledge(zn, F3, 0, 2 * S + W, 4, W + 0.8, { parapet: true });
  zn.fight({
    id: FIGHT,
    floors: [
      {
        id: 'west-ledge',
        y: 4,
        poly: [
          [-S - 0.3, S - 0.3],
          [-S - W - 0.5, S - 0.3],
          [-S - W - 0.5, -S - W + 0.3],
          [-S - 0.3, -S - W + 0.3],
        ],
      },
    ],
    trigger: { p: [-S - 1.9, 5.5, S - 2], s: [3.8, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [-S - 2, 4, 2], yaw: 0, asleep: true, wake: 3.5 },
          { kind: 'stalker', p: [-S - 2, 4, -4], yaw: 0, asleep: true, wake: 3.5 },
        ],
      },
      { when: 1, delay: 2, spawns: [{ kind: 'stalker', p: [-S - 2, 4, -9], yaw: 0 }] },
    ],
  });
  wp(zn, F3, 3, 1.9, 4, undefined, 1.4);
  wp(zn, F3, 12, 1.9, 4, undefined, 1.4);
  junction(zn, F3, 17, 4, J2);
  wp(zn, F3, 14.5, W / 2, 4, 'x', 1);
  wp(zn, F3, 20, W / 2, 4, 'nx', 1.2);
  zn.goal({ id: J2, kind: 'switches', ids: [J2], label: 'Reset the three array junctions (1/3)' });
  zn.comms({
    id: 'c1-06-j2',
    who: 'dess',
    on: 'goal:' + J2,
    text: 'Second junction. The array is half awake. One more, at the crown.',
  });

  // ===== up the south face again to the next stage ===================================================
  ledge(zn, F0, 0, 6, 4, W);
  wp(zn, F0, 3, W / 2, 4, undefined, 1.2);
  climbSteps(zn, F0, 10, 4, 3, { w: W, depth: 4.5, last: 4 });
  // ===== round again: the east face's long ledge and its vent, the north face's blocks ================
  ledge(zn, F1, 0, 2 * S + W, 10, W + 0.4);
  cpAt(zn, F1, 1, W / 2, 10);
  gust(zn, F1, 12, 10, W + 0.4, { rest: 2.4, phase: 0.7 });
  wp(zn, F1, 6.5, 1.6, 10, 'g', 1.2);
  wp(zn, F1, 8.5, 1.6, 10, undefined, 1.2);
  wp(zn, F1, 21, 1.6, 10, undefined, 1.2);
  ledge(zn, F2, 0, 5, 10, W);
  wp(zn, F2, 2, W / 2, 10, undefined, 1.2);
  climbSteps(zn, F2, 8, 10, 2, { w: W, depth: 5, last: 5 });
  ledge(zn, F2, 18, 2 * S + W, 14, W);
  wp(zn, F2, 21, W / 2, 14, undefined, 1.2);
  // ===== the west face: a second dish arm over its gap ==================================================
  ledge(zn, F3, 0, 5, 14, W);
  cpAt(zn, F3, 1.5, W / 2, 14);
  dishArm(zn, [-S - 11, 13.5, S - 10], 10, { speed: 0.45, phase: 2.2 });
  b.decor('box', [-S - 5.5, 7.2, 0], [11, 0.5, 0.6], 'dark');
  wp(zn, F3, 3.5, 1.6, 14, undefined, 1.2);
  wp(zn, F3, 4.6, 1.9, 14, 'w', 0.8);
  wp(zn, F3, 6.2, 2.4, 13.5, 'w', 0.5);
  wp(zn, F3, 13.6, 2.4, 13.5, undefined, 1.2);
  ledge(zn, F3, 14.5, 2 * S + W, 14, W);
  wp(zn, F3, 17, W / 2, 14, undefined, 1.2);
  zn.x = -S - W / 2;
  zn.y = 14;
  zn.z = -S + 1;
  townBelow(zn, 14);
  zn.dressing = { density: 0, kerbs: true };
  return zn.close({ w: W - 0.2 });
}

/**
 * 1-6 SIGNAL CLIMB — zone 3: the array ring (length pass).
 *
 * Between the dish arms and the crown, the spire wears its array: the main ring of dishes on their
 * turning arms, and the junctions that drive them hung out on islands of scaffold that only the
 * arms reach. The second junction is out on one: ride the south arm out to it, reset it, and climb
 * from the island. Then the east ledge, where the array's keepers have been stopped where they
 * stood and wake as Kite passes; the north arm over the north face's gap, the vents beyond it; up
 * the west face; the south face's scaffold that drops away, and the last arm, over the widest gap,
 * to the lift up; the last keepers on the west ledge; the great dish over the south face's gap; and
 * the blocks to the stage where the crown's stair begins.
 */
import {
  climbSteps,
  cpAt,
  dish,
  dishArm,
  dropScaffold,
  faces,
  gust,
  hut,
  junction,
  ledge,
  lift,
  spireCore,
  wp,
  type Face,
} from '../../kit/spire';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { S } from './foot';
import { townBelow } from './town';

const W = 3;
const J2 = 'c1-06-junction-2';
const FIGHT = 'c1-06-keepers';
const FIGHT2 = 'c1-06-feeds';

/**
 * Across a gap on a dish arm (the proven geometry of the arms zone): the arm's mast stands 11 m out
 * from the face at `m` along it; the ledge ends 4 m short of it, the next begins 4.5 m past it. Wait
 * at the ledge's end for the deck, step on, ride it round, step off.
 */
function armCrossing(zn: Zone, f: Face, m: number, y: number, o: { speed?: number; phase?: number } = {}) {
  const b = zn.b;
  const mast = [f.o[0] + f.u[0] * m + f.n[0] * 11, y - 0.5, f.o[1] + f.u[1] * m + f.n[1] * 11] as [
    number,
    number,
    number,
  ];
  dishArm(zn, mast, 10, { speed: o.speed ?? 0.46, phase: o.phase ?? 0 });
  // the arm's cable stay back to the face (decoration, under the deck's sweep)
  const mid = [(mast[0] + f.o[0] + f.u[0] * m) / 2, y - 6.8, (mast[2] + f.o[1] + f.u[1] * m) / 2] as const;
  b.decor('box', [mid[0], mid[1], mid[2]], f.u[0] !== 0 ? [0.6, 0.5, 11] : [11, 0.5, 0.6], 'dark');
  wp(zn, f, m - 6, 1.6, y, undefined, 1.2);
  wp(zn, f, m - 5.4, 1.9, y, 'w', 0.8);
  wp(zn, f, m - 3.8, 2.4, y - 0.5, 'w', 0.5);
  wp(zn, f, m + 3.6, 2.4, y - 0.5, undefined, 1.2);
  wp(zn, f, m + 5.5, W / 2, y, undefined, 1.2);
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-06-d', seed: 1604, ground: -105, start: [-S - W / 2, 0, S - 4] });
  const b = zn.b;
  const [F0, F1, F2, F3] = faces(S);
  spireCore(zn, S, 40, { from: -12 });
  zn.campaign.killY = -12;

  // ===== the west face, round to the south =========================================================
  ledge(zn, F3, 2, 2 * S + W, 0, W);
  wp(zn, F3, 5, W / 2, 0, undefined, 1.2);
  wp(zn, F3, 2 * S, W / 2, 0, undefined, 1.2);

  // ===== the south face: out to the junction island on the arm ======================================
  ledge(zn, F0, 0, 3, 0, W);
  cpAt(zn, F0, 1, W / 2, 0);
  armCrossing(zn, F0, 7, 0, { phase: 3.0 });
  // the island: scaffold decking on outriggers, the junction cabinet, the climb off it
  ledge(zn, F0, 11.5, 2 * S + W, 0, W, { mat: 'dark' });
  junction(zn, F0, 16, 0, J2);
  wp(zn, F0, 14.4, W / 2, 0, 'x', 1);
  wp(zn, F0, 17.4, W / 2, 0, 'nx', 1);
  wp(zn, F0, 21.5, W / 2, 0, undefined, 1.2);
  zn.goal({ id: J2, kind: 'switches', ids: [J2], label: 'Reset the three array junctions (1/3)' });
  // (moved here from the dish arms with its junction)
  zn.comms({
    id: 'c1-06-j2',
    who: 'dess',
    on: 'goal:' + J2,
    text: 'Second junction. The array is half awake. One more, at the crown.',
  });
  // round the corner, the junction's own service lift up off the island
  ledge(zn, F1, 0, 4.4, 0, W, { mat: 'dark' });
  lift(zn, F1, 7, 0, 4, { off: 4 });
  dish(zn, -S + 2, 6, -S - 6, Math.PI, 5);

  // ===== the east face: the keepers on their ledge ==================================================
  ledge(zn, F1, 9.6, 2 * S + W, 4, W + 0.8, { parapet: true });
  cpAt(zn, F1, 11, W / 2, 4);
  zn.fight({
    id: FIGHT,
    floors: [
      {
        id: 'east-ledge',
        y: 4,
        poly: [
          [S + 0.3, -S + 9.9],
          [S + W + 0.5, -S + 9.9],
          [S + W + 0.5, S + W - 0.6],
          [S + 0.3, S + W - 0.6],
        ],
      },
    ],
    trigger: { p: [S + 1.9, 5.5, -S + 12], s: [3.8, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [S + 2, 4, -S + 15], yaw: Math.PI, asleep: true, wake: 4 },
          { kind: 'stalker', p: [S + 2, 4, -S + 18], yaw: Math.PI, asleep: true, wake: 4 },
        ],
      },
      {
        when: 0,
        delay: 1.5,
        spawns: [
          { kind: 'bulwark', p: [S + 2, 4, S], yaw: Math.PI },
          { kind: 'stalker', p: [S + 2, 4, S + 1.5], yaw: Math.PI, from: 'hard' },
        ],
      },
      {
        when: 0,
        delay: 1.5,
        spawns: [
          { kind: 'stalker', p: [S + 2, 4, -S + 11], yaw: Math.PI },
          { kind: 'bulwark', p: [S + 2, 4, S - 2], yaw: Math.PI },
          { kind: 'stalker', p: [S + 2.6, 4, S + 1], yaw: Math.PI },
        ],
      },
    ],
  });
  wp(zn, F1, 13, 1.9, 4, undefined, 1.4);
  wp(zn, F1, 21, W / 2, 4, undefined, 1.2);

  // ===== the north face: the north arm over the gap, the vents ==========================================
  ledge(zn, F2, 0, 8, 4, W);
  cpAt(zn, F2, 1.5, W / 2, 4);
  armCrossing(zn, F2, 12, 4, { phase: 2.6, speed: 0.5 });
  ledge(zn, F2, 16.5, 2 * S + W, 4, W + 0.4);
  gust(zn, F2, 20.5, 4, W + 0.4, { rest: 2.6, phase: 0.4 });
  wp(zn, F2, 18.4, 1.6, 4, 'g', 1.2);
  wp(zn, F2, 22, 1.6, 4, undefined, 1.2);

  // ===== the west face: up the blocks ===================================================================
  ledge(zn, F3, 0, 6, 4, W);
  wp(zn, F3, 3, W / 2, 4, undefined, 1.2);
  climbSteps(zn, F3, 9, 4, 3, { w: W, depth: 4.5, last: 5 });
  wp(zn, F3, 21.5, W / 2, 10, undefined, 1.2);

  // ===== the south face: the scaffold that drops, the widest arm ===========================================
  ledge(zn, F0, 0, 4, 10, W);
  cpAt(zn, F0, 1.5, W / 2, 10);
  const sEnd = dropScaffold(zn, F0, 4, 10, 2, { w: W - 0.2 });
  ledge(zn, F0, sEnd, sEnd + 2.4, 10, W);
  wp(zn, F0, sEnd + 1, W / 2, 10, undefined, 1.2);
  // (the ledge before the arm: it ends 4 m short of the mast)
  armCrossing(zn, F0, sEnd + 2.4 + 4, 10, { phase: 0.2, speed: 0.42 });
  ledge(zn, F0, sEnd + 2.4 + 8.5, 2 * S + W, 10, W);

  // ===== the east face: the vents in turn ==================================================================
  ledge(zn, F1, 0, 2 * S + W, 10, W + 0.4);
  cpAt(zn, F1, 1.5, W / 2, 10);
  gust(zn, F1, 8, 10, W + 0.4, { rest: 2.4, phase: 0.9 });
  gust(zn, F1, 16, 10, W + 0.4, { rest: 2.4, phase: 2.1 });
  wp(zn, F1, 3.5, 1.6, 10, 'g', 1.2);
  wp(zn, F1, 5.5, 1.6, 10, undefined, 1.2);
  wp(zn, F1, 11.5, 1.6, 10, 'g', 1.2);
  wp(zn, F1, 13.5, 1.6, 10, undefined, 1.2);
  wp(zn, F1, 21.5, W / 2, 10, undefined, 1.2);

  // ===== the north face: the service lift up to the array's top ring =========================================
  ledge(zn, F2, 0, 7.4, 10, W);
  wp(zn, F2, 2, W / 2, 10, undefined, 1.2);
  lift(zn, F2, 10, 10, 16, { off: 4 });
  ledge(zn, F2, 12.6, 2 * S + W, 16, W);
  wp(zn, F2, 21.5, W / 2, 16, undefined, 1.2);

  // ===== the west face: the array's last keepers, by its feed cabinets ======================================
  ledge(zn, F3, 0, 2 * S + W, 16, W + 0.8, { parapet: true });
  cpAt(zn, F3, 1.5, W / 2, 16);
  zn.fight({
    id: FIGHT2,
    floors: [
      {
        id: 'west-ledge',
        y: 16,
        poly: [
          [-S - 0.3, S - 0.6],
          [-S - W - 0.5, S - 0.6],
          [-S - W - 0.5, -S - W + 0.6],
          [-S - 0.3, -S - W + 0.6],
        ],
      },
    ],
    trigger: { p: [-S - 1.9, 17.5, S - 3], s: [3.8, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'bulwark', p: [-S - 2, 16, -2], yaw: 0, asleep: true, wake: 6 },
          { kind: 'stalker', p: [-S - 2, 16, 3], yaw: 0, asleep: true, wake: 5 },
        ],
      },
      { when: 0, delay: 1.5, spawns: [{ kind: 'stalker', p: [-S - 2, 16, -9], yaw: 0 }] },
    ],
  });
  for (const a of [6, 13]) {
    const c = [F3.o[0] + F3.n[0] * 0.3, 17.2, F3.o[1] + F3.u[1] * a] as const;
    b.decor('box', [c[0], c[1], c[2]], [0.6, 2.4, 1.6], 'dark');
    b.decor('box', [c[0] - 0.32, c[1] + 0.6, c[2]], [0.06, 0.3, 0.3], 'accent', { glow: 0.8 });
  }
  wp(zn, F3, 3, 1.9, 16, undefined, 1.4);
  wp(zn, F3, 12, 1.9, 16, undefined, 1.4);
  wp(zn, F3, 21, W / 2, 16, undefined, 1.2);

  // ===== the south face: the great dish, over the gap where the scaffold has gone ===========================
  ledge(zn, F0, 0, 6, 16, W);
  cpAt(zn, F0, 1.5, W / 2, 16);
  armCrossing(zn, F0, 10, 16, { phase: 3.4, speed: 0.4 });
  ledge(zn, F0, 14.5, 2 * S + W, 16, W);
  dish(zn, -S + 10, 23, -S - 13, Math.PI, 7);

  // ===== the east face: up the last blocks; the north and west faces to the crown's stair ======================
  ledge(zn, F1, 0, 5, 16, W);
  wp(zn, F1, 2, W / 2, 16, undefined, 1.2);
  climbSteps(zn, F1, 8, 16, 3, { w: W, depth: 4.5, last: 6 });
  ledge(zn, F2, 0, 2 * S + W, 22, W + 0.4);
  cpAt(zn, F2, 1.5, W / 2, 22);
  gust(zn, F2, 8, 22, W + 0.4, { rest: 2.4, phase: 0.3 });
  gust(zn, F2, 16, 22, W + 0.4, { rest: 2.4, phase: 1.5 });
  wp(zn, F2, 3, W / 2, 22, undefined, 1.2);
  wp(zn, F2, 4.5, 1.6, 22, 'g', 1.2);
  wp(zn, F2, 6.5, 1.6, 22, undefined, 1.2);
  wp(zn, F2, 12.5, 1.6, 22, 'g', 1.2);
  wp(zn, F2, 14.5, 1.6, 22, undefined, 1.2);
  wp(zn, F2, 21.5, W / 2, 22, undefined, 1.2);
  // the last arm of the ring, over the west face's gap to the crown's stair
  ledge(zn, F3, 0, 4, 22, W);
  cpAt(zn, F3, 1.5, W / 2, 22);
  armCrossing(zn, F3, 8, 22, { phase: 1.9, speed: 0.44 });
  ledge(zn, F3, 12.5, 2 * S, 22, W);
  dish(zn, S + 3, 30, S + 3, Math.PI / 2, 6);
  dish(zn, -S - 3, 28, -S - 2, -Math.PI / 2, 5);

  zn.x = -S - W / 2;
  zn.y = 22;
  zn.z = -S + 3;
  townBelow(zn, 22);
  zn.dressing = { density: 0, kerbs: true };
  return zn.close({ w: W - 0.2 });
}

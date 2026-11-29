/**
 * 1-6 SIGNAL CLIMB — zone 3: the crown.
 *
 * The top of the spire, two hundred metres up, the sun going down behind the hills. Up the blocks,
 * the last service lift (or the scaffold beside it, for anyone who wants the top without a lift),
 * the north gallery with the maintenance hut (the keeper's log is inside) and its vents, up the
 * west face to the third junction, and out onto the crown. The highest dish turns there on its long
 * arm, out over the city; the level's shard is on its far side: ride the arm all the way round.
 */
import type { Pt } from '../../kit/zone';
import {
  climbSteps,
  cpAt,
  dish,
  dishArm,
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
const J3 = 'c1-06-junction-3';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-06-c', seed: 1603, ground: -140, start: [-6, 0, -S - W / 2] });
  const b = zn.b;
  const [F0, F1, F2, F3] = faces(S);
  spireCore(zn, S, 16 - 0.6, { from: -14 });
  zn.campaign.killY = -12;
  zn.comms({
    id: 'c1-06-top',
    who: 'dess',
    on: 'zone:start',
    text: 'Last stretch. The third junction is just under the crown. Do not look down.',
  });

  // ===== the south face: the last blocks ==============================================================
  ledge(zn, F0, -1, 9, 0, W);
  wp(zn, F0, 4, W / 2, 0, undefined, 1.2);
  climbSteps(zn, F0, 12, 0, 2, { w: W, depth: 5.5, last: 5.5 });

  // ===== the east face: the last lift, or the scaffold beside it =========================================
  ledge(zn, F1, 0, 7.4, 4, W);
  cpAt(zn, F1, 1, W / 2, 4);
  ledge(zn, F1, 12.6, 2 * S + W, 10, W);
  // the scaffold lane outside the lift, three blocks up (for the top without a lift)
  const Fo: Face = { o: [S + W + 0.05, -S], u: F1.u, n: F1.n };
  ledge(zn, Fo, 0, 7.5, 4, 2.8, { rail: false });
  const n0 = zn.course.bot.length;
  wp(zn, F1, 2, W / 2, 4, undefined, 1.2);
  wp(zn, Fo, 2.5, 1.4, 4, undefined, 1.2);
  climbSteps(zn, Fo, 7.5, 4, 3, { w: 2.8, depth: 5, last: 5 });
  wp(zn, Fo, 21, 1.4, 10, undefined, 1.2);
  wp(zn, F1, 21.5, W / 2, 10, undefined, 1.2);
  const climbPts = zn.course.bot.splice(n0) as Pt[];
  b.trigger([Fo.o[0] + 1.4, 11.5, -S + 20.5], [2.8, 3, 3], 'c1-06-climbed');
  zn.alternative(climbPts, () => {
    wp(zn, F1, 2, W / 2, 4, undefined, 1.2);
    lift(zn, F1, 10, 4, 10, { off: 4 });
    wp(zn, F1, 21.5, W / 2, 10, undefined, 1.2);
  });
  zn.goal({
    id: 'c1-06-no-lift',
    kind: 'switches',
    ids: ['c1-06-climbed'],
    optional: true,
    label: 'Reach the top without using a lift',
  });

  // ===== the north gallery: the maintenance hut, the vents ================================================
  ledge(zn, F2, 0, 12.4, 10, 6, { parapet: true });
  ledge(zn, F2, 12.4, 2 * S + W, 10, 6);
  cpAt(zn, F2, 1.5, 4.5, 10, 6);
  zn.fight({
    id: 'c1-06-gallery',
    floors: [
      {
        id: 'north-gallery',
        y: 10,
        poly: [
          [S - 0.3, S + 0.3],
          [S - 0.3, S + 5.6],
          [S - 12, S + 5.6],
          [S - 12, S + 0.3],
        ],
      },
    ],
    trigger: { p: [S - 1.5, 11.5, S + 3], s: [3, 4, 5.6] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [S - 7, 10, S + 4], yaw: -Math.PI / 2, asleep: true, wake: 9 },
          { kind: 'bulwark', p: [S - 10.5, 10, S + 3.2], yaw: -Math.PI / 2, asleep: true, wake: 11 },
        ],
      },
    ],
  });
  zn.comms({
    id: 'c1-06-gallery',
    who: 'dess',
    on: 'fight:c1-06-gallery:start',
    text: 'A shield on the gallery. Up here there is nowhere to run round it. Be clever.',
  });
  hut(zn, F2, 9, 10, 2.8);
  zn.page('c1-06-log', ...at3(F2, 9, 1.4, 11));
  zn.goal({
    id: 'c1-06-log',
    kind: 'reach',
    optional: true,
    label: 'Find the maintenance log',
    p: at3(F2, 9, 1.4, 11.2),
    s: [3, 2.4, 2.4],
  });
  zn.secret('c1-06-hut', at3(F2, 9, 1.4, 11.2), [3, 2.4, 2.4]);
  wp(zn, F2, 3, 4.4, 10, undefined, 1.2);
  wp(zn, F2, 6.5, 4.4, 10, undefined, 1.4);
  zn.detour(at3p(F2, 7.5, 3.6, 10), at3p(F2, 9, 1.4, 10, 0.8), at3p(F2, 10.5, 3.6, 10));
  gust(zn, F2, 16, 10, 6, { rest: 2.6 });
  wp(zn, F2, 11.5, 4.4, 10, 'g', 1.2);
  wp(zn, F2, 22, 4.4, 10, undefined, 1.2);

  // ===== the west face: up to the third junction =========================================================
  ledge(zn, F3, 0, 6, 10, W);
  cpAt(zn, F3, 1, W / 2, 10);
  wp(zn, F3, 3, W / 2, 10, undefined, 1.2);
  climbSteps(zn, F3, 10, 10, 3, { w: W, depth: 4.5, last: 4 });
  junction(zn, F3, 21, 16, J3);
  wp(zn, F3, 19.5, W / 2, 16, 'x', 0.8);
  zn.goal({ id: J3, kind: 'switches', ids: [J3], label: 'Reset the three array junctions (2/3)' });
  zn.comms({
    id: 'c1-06-j3',
    who: 'dess',
    on: 'goal:' + J3,
    text: 'All three. The array is awake. Get to the crown and I will make the call.',
  });

  // ===== the crown: its gallery out over the city, the highest dish ========================================
  ledge(zn, F0, 0, 2 * S + W, 16, 10);
  cpAt(zn, F0, 2, 4, 16, 10);
  wp(zn, F0, 2, 3, 16, 'nx', 1.2);
  // the highest dish: its arm turns far out from the crown; the shard rides on its far side
  const piv = at3(F0, 11.5, 24, 15.3);
  dishArm(zn, piv, 12, { speed: 0.3, phase: 0.3, w: 3.4 });
  b.decor(
    'box',
    [piv[0], 15.4 - 3, (piv[2] + -S - 10) / 2],
    [0.8, 0.6, Math.abs(piv[2] - (-S - 10))],
    'dark',
  );
  const far = at3(F0, 11.5, 24 + 11.6, 15.3 + 1.4);
  zn.shard(far[0], far[1], far[2]);
  dish(zn, far[0], far[1] + 1.5, far[2] - 3, Math.PI, 6);
  zn.comms({
    id: 'c1-06-shard',
    who: 'dess',
    on: 'shard',
    text: 'You rode the dish for that? Kite. Hold on to it. Hold on to the rail too.',
  });
  // the shard route: wait at the gallery's edge, onto the arm's tip, round the whole turn, back
  zn.detour(
    at3p(F0, 11.5, 9.2, 16, 1),
    at3p(F0, 11.5, 9.6, 16, 0.6, 'w'),
    at3p(F0, 11.5, 12.1, 15.3, 0.6, 'w'),
    at3p(F0, 23.5, 24, 15.3, 1.2, 'w'),
    at3p(F0, 11.5, 35.6, 15.3, 1.2, 'w'),
    at3p(F0, -0.5, 24, 15.3, 1.2, 'w'),
    at3p(F0, 11.5, 12.4, 15.3, 1, 'j'),
    at3p(F0, 11.5, 8, 16, 1.2),
  );
  wp(zn, F0, 21.5, 4, 16, undefined, 1.2);
  dish(zn, -S - 3, 26, -S - 2, -Math.PI / 2, 7);
  dish(zn, S + 2, 24, S + 3, Math.PI / 2, 5);

  // round onto the east face's crown walk: the call goes out from there
  ledge(zn, F1, 0, 10, 16, W);
  wp(zn, F1, 3, W / 2, 16, undefined, 1.2);
  zn.goal({
    id: 'c1-06-crown',
    kind: 'reach',
    label: 'Climb to the crown',
    p: at3(F1, 6, W / 2, 17.5),
    s: [3, 3, 3],
  });
  zn.comms({
    id: 'c1-06-end',
    who: 'dess',
    on: 'goal:c1-06-crown',
    text: 'Calling now. Halcyon to the Relay, anyone. We are still moving.',
  });
  zn.x = S + W / 2;
  zn.y = 16;
  zn.z = -S + 8;
  townBelow(zn, 16);
  zn.dressing = { density: 0, kerbs: true };
  return zn.close({ w: W - 0.2 });
}

const at3 = (f: Face, a: number, out: number, y: number): [number, number, number] => [
  f.o[0] + f.u[0] * a + f.n[0] * out,
  y,
  f.o[1] + f.u[1] * a + f.n[1] * out,
];
const at3p = (f: Face, a: number, out: number, y: number, r?: number, act?: string): Pt => {
  const p = at3(f, a, out, y);
  return [p[0], p[1], p[2], act, r];
};

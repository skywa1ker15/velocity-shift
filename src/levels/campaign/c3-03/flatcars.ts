/**
 * 3-3 RAIL YARD — zone 2: the flatcars.
 *
 * The shipment's escort: Forgehands on the flatcars, turrets on the guard car. Turrets paint a
 * line before they fire: get out of it.
 */
import { arena } from '../../kit/arena';
import { rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

const FIGHT = 'c3-03-escort';

export function build() {
  const zn = open('c3-03-b', 3302);
  const b = zn.b,
    c = zn.course;
  c.gaps(2, 3.4);
  c.collapseRun(4);
  rail(zn, 26, { drop: 1 });
  lane(zn, 6, 10, { cp: true });

  const a = arena(zn, {
    fight: FIGHT,
    w: 24,
    d: 34,
    wallH: 1.4,
    floorMat: 'alt',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -5, z: -4, w: 3, d: 3, h: 1.8, mat: 'dark' },
      { x: 5, z: 3, w: 3, d: 3, h: 1.8, mat: 'dark' },
      { x: -3, z: 9, w: 3, d: 2, h: 1.8, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'turret', x: -8, z: 14 },
          { kind: 'turret', x: 8, z: 14 },
          { kind: 'stalker', x: 0, z: 6 },
        ],
      },
      { when: 0, delay: 0.8, spawns: [{ kind: 'forgehand', x: 0, z: 10 }] },
    ],
    line: [
      [-4, -12],
      [5, 0, undefined, 1.4],
      [-6, 12, undefined, 1.4],
      [0, 15, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Beat the escort' });
  zn.comms({
    id: 'c3-03-turrets',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Turrets. They paint a line before they fire. Step out of it.',
  });
  zn.comms({
    id: 'c3-03-escort-down',
    who: 'kite',
    on: `fight:${FIGHT}:clear`,
    text: 'Escort down. Now the couplings.',
  });
  // the flatcar sides and the wheels below
  for (const sx of [-1, 1])
    b.decor('box', [a.x + sx * (a.w / 2 + 0.3), a.y - 1.2, a.z], [0.6, 2, a.d], 'dark');
  for (let k = -2; k <= 2; k++) b.decor('box', [a.x, a.y - 2.2, a.z + k * 7], [a.w - 2, 1.4, 1.4], 'dark');
  lane(zn, 8, 24, { cp: true });
  rail(zn, 30, { drop: 2 });
  c.gaps(2, 3.6);
  lane(zn, 8, 10);
  return done(zn);
}

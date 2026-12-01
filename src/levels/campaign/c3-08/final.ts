/**
 * 3-8 PROVING GROUND — zone 3: the last two waves.
 *
 * The second floor of the chamber, fire lanes along its sides. Between the floors Sable drops
 * something into a fire lane: the shard, if you are quick.
 */
import { arena } from '../../kit/arena';
import { vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

const FIGHT = 'c3-08-final';

export function build() {
  const zn = open('c3-08-c', 3803);
  const b = zn.b,
    c = zn.course;
  c.gaps(3, 3.6);
  c.collapseRun(4);
  lift(zn, 6);
  // ===== The fire lane (the shard) =====================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const fx = x + 11;
    b.plat(fx, y - 1.2, z0 + 9, 5, 12, { mat: 'dark' });
    b.decor('box', [fx, y - 1.15, z0 + 9], [1, 0.04, 10], 'hazard', { glow: 0.6 });
    zn.shard(fx, y, z0 + 6);
    vent(zn, fx, y - 1.2, z0 + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [fx, y - 1.2, z0 + 6, undefined, 0.8],
        [fx, y - 1.2, z0 + 12, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 10),
    );
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 32,
    wallH: 1.8,
    floorMat: 'alt',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: 0, w: 2, d: 4, h: 1.8, mat: 'dark' },
      { x: 6, z: 6, w: 2, d: 4, h: 1.8, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'forgehand', x: -5, z: 8 },
          { kind: 'tinker', x: 5, z: 12 },
          { kind: 'turret', x: 12, z: 14 },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'stalker', x: -8, z: 12 },
          { kind: 'skimmer', x: 0, z: 12 },
          { kind: 'forgehand', x: 6, z: 10, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -12],
      [5, -1, undefined, 1.4],
      [-5, 9, undefined, 1.4],
      [0, 14, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 14, a.y + 2.6, a.z - 15],
    [a.x + 14, a.y + 10, a.z + 15],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Survive the last two waves' });
  zn.goal({
    id: 'clean-wave',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Survive the last two waves without a hit',
  });
  zn.comms({
    id: 'c3-08-done',
    who: 'sable',
    on: `fight:${FIGHT}:clear`,
    text: 'Good. Then come and see what the Regent makes of you.',
  });
  for (const sx of [-1, 1])
    b.decor('box', [a.x + sx * (a.w / 2 - 1), a.y + 0.03, a.z], [1.2, 0.04, a.d - 4], 'hazard', {
      glow: 0.5,
    });
  lane(zn, 8, 30, { cp: true });
  c.gaps(3, 3.6);
  lane(zn, 8, 10);
  return done(zn);
}

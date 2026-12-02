/**
 * 2-3 FERRYMAN'S RUN — zone 2: the blockade.
 *
 * Round the bend the Still have strung boarding lines from two bridges across the cut. Ride the
 * third barge through and cut the lines as you pass under them: every pair cut is a barge that gets
 * through (at least four lines for two barges; all eight and the whole convoy makes it). Drifting
 * mines bob along the jetties. Off the start jetty, a marker buoy: the shard sits on it.
 * Past the bridges, the wharf at the lock's foot, and the Lancers holding it.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, marenTown, piles } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { barge, canalCourse, footbridge } from './barge';

const GROUND = -2.2;
const FIGHT = 'c2-03-wharf';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-03-b', seed: 2302, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;
  zn.campaign.water = true;

  // ===== A. The jetty at the bend, the buoy ======================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 12, 12, 24, { mat: 'dark' });
    piles(zn, 0, -0.5, z0 + 12, 11, 23);
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    // the buoy off the jetty's left side: a float with a lamp, the shard on top
    const bx = -10.2,
      bz = z0 + 12;
    b.plat(bx, 0.4, bz, 3.6, 3.6, { mat: 'alt' });
    b.solid({ p: [bx, -0.9, bz], s: [2.6, 2.2, 2.6], mat: 'dark' });
    b.decor('box', [bx, 1.6, bz], [0.3, 2.4, 0.3], 'dark');
    b.decor('box', [bx, 3, bz], [0.5, 0.5, 0.5], 'hazard', { glow: 0.9 });
    zn.shard(bx, 1.5, bz + 0.6);
    zn.detour(
      [-1, 0, bz - 0.6],
      [-5.2, 0, bz - 0.3, 'j', 0.6],
      [bx + 0.4, 0.4, bz, undefined, 0.7],
      [bx + 1.2, 0.4, bz + 0.4, 'j', 0.6],
      [-4.2, 0, bz + 1.5],
    );
    gaslamp(zn, 5, 0, z0 + 8, 3.4, -1);
    zn.comms({
      id: 'c2-03-buoy',
      who: 'bram',
      at: { p: [0, 2, z0 + 8], s: [12, 4, 6] },
      text: 'That buoy was never ours. Something on it is glowing. Long jump, if you want it.',
    });
  }
  c.gaps(2, 3.2);
  {
    const z0 = zn.z;
    lane(zn, 10, 8, { cp: true, mat: 'dark' });
    piles(zn, zn.x, -0.5, z0 + 5, 7, 9);
    // drifting mines bobbing in the water either side of the jetty (keep off the edges)
    for (const [mx, mz, ph] of [
      [-6, z0 + 3, 0],
      [6, z0 + 7, 1.3],
    ] as const)
      b.entity({
        type: 'mover',
        ghost: true,
        lethal: true,
        s: [1.4, 1.4, 1.4],
        path: [
          [zn.x + mx, -0.6, mz],
          [zn.x + mx, -0.2, mz + 2],
        ],
        speed: 0.5,
        phase: ph,
        mat: 'hazard',
      });
  }

  // ===== B. The third barge, under the blockade bridges: cut the boarding lines ==================
  const RIDE = 66;
  {
    const z0 = zn.z;
    const x = zn.x;
    const moor = z0 + 6.05;
    const go = barge(zn, {
      id: 'c2-03-b3',
      path: [
        [x, 0, moor],
        [x, 0, moor + RIDE],
      ],
      speed: 4.5,
    });
    const arrive = 'c2-03-arrive-3';
    b.trigger([x - 1, 1.5, moor + RIDE + 0.6], [4, 3, 1], arrive);
    canalCourse(zn, x, z0, moor + RIDE + 8, 9);
    for (const e of [-1, 1]) b.decor('box', [x + e * 7, 0.2, moor + RIDE / 2], [1.4, 4.8, RIDE + 10], 'base');
    // the two blockade bridges: four lines hang from each, down to deck height
    let n = 0;
    for (const bz of [moor + 22, moor + 48]) {
      footbridge(zn, x, bz, 9, 0, 4.2);
      for (const [lx, lz] of [
        [-1.4, -0.9],
        [1.4, -0.9],
        [-1.4, 0.9],
        [1.4, 0.9],
      ] as const) {
        n++;
        b.breakable('chain', x + lx, 1.3, bz + lz, { id: `line-${n}`, hang: 3.1 });
      }
      b.decor('box', [x, 4.6, bz], [4, 0.3, 2.6], 'hazard', { glow: 0.3 });
    }
    b.prompt(
      [x, 1.5, moor - 4],
      [6, 3, 3],
      'look',
      'Boarding lines hang from the bridges. Cut them as you pass under',
    );
    zn.goal({
      id: 'lines',
      kind: 'destroy',
      tag: 'line',
      count: 4,
      label: 'Cut boarding lines (two barges through)',
    });
    zn.goal({
      id: 'convoy',
      kind: 'destroy',
      tag: 'line',
      count: 8,
      optional: true,
      label: 'Cut every line (all four barges)',
    });
    zn.at(x - 1, 0, moor - 2);
    zn.at(x - 1, 0, moor, `until:${go}`, 1.2);
    zn.at(x - 1, 0, moor + 0.5, `x+until:${arrive}`, 1.5);
    zn.at(x, 0, moor + 1, 'nx', 1.5);
    zn.z = moor + RIDE + 6;
    lane(zn, 10, 10, { cp: true, mat: 'dark' });
    // up the far bank's broken steps
    zn.course.gaps(2, 3.2);
    zn.course.stairs(3, 0.5);
    lane(zn, 8, 8, { mat: 'dark' });
    piles(zn, zn.x, -0.5, zn.z - 5, 9, 9);
  }

  // ===== C. The wharf at the lock's foot ============================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 30,
    wallH: 1.2,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    noCheckpoint: true,
    cover: [
      { x: -4, z: -2, w: 3, d: 3, h: 1.6, mat: 'alt' },
      { x: 6, z: 6, w: 2.6, d: 4, h: 1.6, mat: 'alt' },
    ],
    raised: [{ id: 'crane', x: -9, z: 9, w: 6, d: 6, h: 1.5, steps: 'l', mat: 'dark' }],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -9, z: 9, on: 'crane', asleep: true, wake: 18 },
          { kind: 'stalker', x: 3, z: 3, asleep: true, wake: 12 },
          { kind: 'stalker', x: -2, z: 8, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'lancer', x: 8, z: 12 },
          { kind: 'stalker', x: 0, z: 12, hardElite: true },
        ],
      },
    ],
    line: [
      [-4, -8],
      [4, 2, undefined, 1.4],
      [0, 12, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Take the wharf' });
  // overhaul phase 7: the crane's deck stands higher than the wharf's wall behind it: a railing on
  // that corner, so a jump off the crane in the fight does not carry the runner over into the canal
  b.solid({ p: [a.x - 8.7, a.y + 1.45, a.z + a.d / 2 - 0.6], s: [8, 2.8, 0.25], mat: 'dark' } as never);
  b.solid({ p: [a.x - a.w / 2 + 0.6, a.y + 1.45, a.z + 9], s: [0.25, 2.8, 8.6], mat: 'dark' } as never);
  piles(zn, a.x, a.y - 0.5, a.z, a.w + 2, a.d + 2);
  b.checkpoint(a.x, a.y, a.z - 12);
  for (const sx of [-12.2, 12.2]) gaslamp(zn, a.x + sx, a.y, a.z - 6, 3.2, sx > 0 ? -1 : 1);
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    piles(zn, zn.x, -0.5, z0 + 6, 7, 11);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.5 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: false,
    details: [],
  };
  marenTown(zn, { eaves: [6, 14], stilts: true, setback: 10 });
  return zn.close({ w: 8 });
}

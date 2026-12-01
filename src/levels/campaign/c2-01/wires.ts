/**
 * 2-1 RAINFALL DISTRICT — zone 2: the wire quarter.
 *
 * The middle district: a tram square under a web of wires, ringed by tenements. The first Lancers
 * stand on the square's balconies with Stalkers below: the lesson is the painted line (step off it,
 * or put a pillar between you and it) and the answer is to go up to them. Each balcony has a nest
 * lamp; smash all five (the fifth is on the signal box over the far gate) to silence the nests.
 * Beyond the square a tram girder drops toward the waterline.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { cable, gaslamp, lightningRod, marenTown, weed, wireRun } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -34;
const FIGHT = 'c2-01-square';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-01-b', seed: 2102, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  // ===== A. The approach: a covered walk into the square =========================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 12, 10, 24);
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    gaslamp(zn, -4.4, 0, z0 + 6, 3.4, 1);
    gaslamp(zn, 4.4, 0, z0 + 18, 3.4, -1);
    weed(zn, 4.6, 3.2, z0 + 10, 1.6, 4);
  }
  zn.comms({
    id: 'c2-01-lancers',
    who: 'dess',
    at: { p: [0, 2, 8], s: [10, 6, 6] },
    text: 'Lancers on the balconies. A line on you means a shot. Get off the line, or behind something.',
  });
  c.gaps(2);

  // ===== B. The tram square ======================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 32,
    d: 42,
    wallH: 6,
    exitGate: `goal:${FIGHT}`,
    cover: [
      // tram shelters and a kiosk: cover from the balconies
      { x: -6, z: -6, w: 1.2, d: 5, h: 2.6, mat: 'dark' },
      { x: 6, z: 2, w: 1.2, d: 5, h: 2.6, mat: 'dark' },
      { x: 0, z: 10, w: 4, d: 3, h: 2.4, mat: 'alt' },
      { x: -7, z: 13, w: 3, d: 1.2, h: 1.2 },
    ],
    raised: [
      { id: 'bal-1', x: -12.5, z: -8, w: 5, d: 8, h: 1.5, steps: 'l', mat: 'dark' },
      { id: 'bal-2', x: 12.5, z: -2, w: 5, d: 8, h: 1.5, steps: 'r', mat: 'dark' },
      { id: 'bal-3', x: -12.5, z: 10, w: 5, d: 8, h: 1.5, steps: 'l', mat: 'dark' },
      { id: 'bal-4', x: 12.5, z: 14, w: 5, d: 8, h: 1.5, steps: 'r', mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -13, z: -8, on: 'bal-1', asleep: true, wake: 18 },
          { kind: 'lancer', x: 13, z: 14, on: 'bal-4', asleep: true, wake: 18 },
          { kind: 'stalker', x: -3, z: 4, asleep: true, wake: 11 },
          { kind: 'stalker', x: 4, z: 9, asleep: true, wake: 11 },
        ],
      },
      {
        when: 1,
        delay: 1.5,
        spawns: [
          { kind: 'lancer', x: 13, z: -2, on: 'bal-2' },
          { kind: 'stalker', x: -6, z: 16 },
          { kind: 'stalker', x: 6, z: 18, hardElite: true },
        ],
      },
    ],
    line: [
      [-4, -14],
      [-4, 0, undefined, 1.4],
      [3, 16, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the tram square' });
  // the nest lamps: one on each balcony, the fifth on the signal box over the far gate
  const nests: [number, number, number][] = [
    [-14.2, -11, 1.5],
    [14.2, -5, 1.5],
    [-14.2, 13, 1.5],
    [14.2, 17, 1.5],
  ];
  nests.forEach(([x, z, up], k) => b.breakable('lamp', a.x + x, a.y + up, a.z + z, { id: `nest-${k + 1}` }));
  {
    // the signal box: a low cabin by the far gate, its roof a step up from the court
    const sx = a.x + 9,
      sz = a.z + 19;
    b.plat(sx, a.y + 1.1, sz, 4, 2.4, { mat: 'dark' });
    b.breakable('lamp', sx, a.y + 1.1, sz, { id: 'nest-5' });
  }
  zn.goal({
    id: 'nests',
    kind: 'destroy',
    tag: 'nest',
    count: 5,
    optional: true,
    label: 'Silence the Lancer nests',
  });
  // wires over the square, lamps on the walls, rain barrels by the shelters
  for (const k of [-1, 0, 1])
    cable(zn, [a.x - 16, a.y + 7.2, a.z + k * 12], [a.x + 16, a.y + 7.2, a.z + k * 12 + 3], 1.1, 8);
  for (const sx of [-15.6, 15.6])
    for (const sz of [-15, 3]) gaslamp(zn, a.x + sx * 0.92, a.y, a.z + sz, 3.4, sx > 0 ? -1 : 1);
  b.breakable('barrel', a.x - 7.6, a.y, a.z - 9.4);
  b.breakable('barrel', a.x + 7.5, a.y, a.z + 5.6);
  b.breakable('crate', a.x + 1.8, a.y, a.z + 12.6, { yaw: 0.3 });

  // ===== C. Out of the square: a rod yard, then the girder down ==================================
  {
    const z0 = zn.z;
    const LEN = 26;
    b.plat(zn.x, zn.y, z0 + LEN / 2, 14, LEN);
    zn.checkpoint(z0 + 3);
    lightningRod(zn, { id: 'c2-01-rod-4', x: zn.x + 3.2, y: zn.y, z: z0 + 10, rest: 3.2, phase: 0.6 });
    lightningRod(zn, { id: 'c2-01-rod-5', x: zn.x - 3.2, y: zn.y, z: z0 + 18, rest: 3.2, phase: 2.0 });
    zn.pt(-3.4, 0, z0 + 10);
    zn.pt(3.4, 0, z0 + 18);
    zn.pt(0, 0, z0 + LEN - 1);
    zn.z = z0 + LEN;
  }
  wireRun(zn, 34, { drop: 5 });
  zn.corner(-1, 12);
  c.gaps(2);
  {
    const z0 = zn.z;
    lane(zn, 14, 12, { cp: true });
    gaslamp(zn, zn.x + 5.2, zn.y, z0 + 7, 3.4, -1);
  }
  zn.comms({
    id: 'c2-01-quay',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 6], s: [12, 6, 6] },
    text: 'Waterline below. The ferry quay is at the bottom. Bram runs the boats, if he is still running them.',
  });

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 1 },
    only: { rooftops: ['mast'] },
    density: 0.3,
    details: ['metropolis'],
    flora: 0.4,
  };
  marenTown(zn, { eaves: [-1, 8], stilts: true });
  return zn.close({ w: 8 });
}

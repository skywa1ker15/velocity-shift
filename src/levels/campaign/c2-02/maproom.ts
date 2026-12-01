/**
 * 2-2 THE STACKS — zone 2: the map room and the reading court.
 *
 * The map room is flooded almost to its painted ceiling. Its water is a floor high enough to reach
 * the ceiling's coffers, and in one of them, behind the painted sea, is the shard: take it now,
 * before the second sluice takes the water down. Past the map room the reading court: Lancers on
 * the reading balconies, Stalkers on the floor.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, weed } from '../../kit/maren';
import { doorWall } from '../../kit/cistern';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { bookcases, floodedHall, sluice } from './hall';

const GROUND = -20;
const HIGH = 6.2;
const FIGHT = 'c2-02-court';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-02-b', seed: 2202, ground: GROUND, start: [0, HIGH, 0] });
  const b = zn.b;
  zn.campaign.wet = 0.6;

  // ===== A. The landing over the map room =========================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, HIGH, z0 + 6, 10, 12);
    zn.pt(0, 0, z0 + 10);
    zn.z = z0 + 12;
    gaslamp(zn, 3.8, HIGH, z0 + 3, 3, -1);
  }

  // ===== A2. The map stores: plan chests and fallen cases, a slide down a toppled bookcase ============
  {
    const c = zn.course;
    c.gaps(2, 3.4);
    giantSteps(zn, 2, { w: 8, mat: 'dark' });
    hurdleRun(zn, { pattern: 'sjsj' });
    c.stairs(4, -0.6);
    c.gaps(2, 3);
    const z0 = zn.z;
    b.plat(zn.x, zn.y, z0 + 4, 10, 8);
    zn.pt(0, 0, z0 + 7);
    zn.z = z0 + 8;
  }
  zn.checkpoint(zn.z - 3);
  // the map room's floor is HIGH under wherever the run has brought the line
  const yTop = zn.y;

  // ===== B. The map room: the shard in the ceiling, the second sluice ============================
  const DRAIN = 'c2-02-sluice-2';
  zn.y = yTop - HIGH;
  const F = zn.y;
  const room = floodedHall(zn, { len: 40, w: 22, high: HIGH, drain: DRAIN, h: 10, seed: 7 });
  {
    // the painted ceiling: a sea chart in glass and gold over the whole room, coffers in it
    b.decor('box', [room.x, F + 9.9, (room.z0 + room.z1) / 2], [21, 0.1, 39], 'glass', { glow: 0.12 });
    for (let k = 0; k < 6; k++)
      b.decor(
        'box',
        [room.x - 8 + k * 3.3, F + 9.85, room.z0 + 6 + ((k * 7) % 5) * 6],
        [1.6, 0.06, 0.2],
        'accent',
        { glow: 0.5 },
      );
    // the coffer with the shard: a shelf in the ceiling, reached by a jump from the high water
    const cx = room.x - 7,
      cz = room.z0 + 14;
    b.plat(cx, F + 8.0, cz, 3, 3, { mat: 'dark' });
    // the shelf stands on an iron column from the floor (under the water at first)
    b.solid({ p: [cx, F + 3.5, cz], s: [0.7, 7, 0.7], mat: 'dark' });
    zn.shard(cx, F + 9.0, cz);
    zn.detour(
      [room.x - 3, F + HIGH, cz - 3],
      [cx + 0.6, F + HIGH, cz, 'j', 0.8],
      [cx, F + 8.0, cz, undefined, 0.8],
      [room.x - 2, F + HIGH, cz + 5],
    );
    // the globe stand in the middle (under the water at first), map chests on the floor
    b.decor('orb', [room.x + 4, F + 2.4, (room.z0 + room.z1) / 2], [3, 3, 3], 'alt');
    b.decor('box', [room.x + 4, F + 0.6, (room.z0 + room.z1) / 2], [1.2, 1.2, 1.2], 'dark');
    zn.page('c2-02-card-3', room.x + 8, F + HIGH + 1, room.z0 + 4);
    // the far gallery and the sluice; the door out under it
    const gz = room.z1 - 2.5;
    b.plat(room.x, F + HIGH, gz, 22, 5, { mat: 'dark' });
    const at = sluice(zn, room.x - 6, F + HIGH, gz + 0.8, DRAIN);
    doorWall(
      zn,
      'x',
      room.z1 + 0.5,
      room.x - 12,
      room.x + 12,
      F,
      F + 10,
      1,
      [{ c: room.x, w: 4, sill: 0, h: 4 }],
      'base',
    );
    zn.at(room.x, F + HIGH, room.z0 + 2);
    zn.at(at[0] + 1.2, F + HIGH, at[2] - 1.4, 'x', 0.9);
    zn.at(at[0] - 1.4, F + HIGH, at[2] - 1.4, `until:${DRAIN}`, 0.9);
    zn.at(at[0] - 1.4, F + HIGH, at[2] - 1.6, 'nx', 0.9);
    zn.at(room.x - 2, F, gz - 7, 'w', 1.2);
    zn.at(room.x, F, room.z1 + 1.5);
    zn.x = room.x;
    zn.z = room.z1 + 1;
    zn.comms({
      id: 'c2-02-map',
      who: 'dess',
      at: { p: [room.x, F + HIGH + 2, room.z0 + 6], s: [20, 6, 6] },
      text: "A painted sea on the ceiling. Look up before you drain it: you won't reach it after.",
    });
  }

  // ===== C. The reading court ======================================================================
  {
    const z0 = zn.z;
    lane(zn, 8, 6, { cp: true, mat: 'dark' });
    weed(zn, zn.x - 2.4, 3, z0 + 4, 1.2);
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 36,
    wallH: 8,
    exitGate: `goal:${FIGHT}`,
    floorMat: 'dark',
    cover: [
      { x: -5, z: -4, w: 6, d: 1.4, h: 1.4, mat: 'alt' },
      { x: 5, z: 6, w: 6, d: 1.4, h: 1.4, mat: 'alt' },
      { x: 0, z: 0, w: 1.4, d: 1.4, h: 5, mat: 'base' },
    ],
    raised: [
      { id: 'bal-w', x: -11, z: 6, w: 5, d: 10, h: 1.5, steps: 'l', mat: 'dark' },
      { id: 'bal-e', x: 11, z: -6, w: 5, d: 10, h: 1.5, steps: 'r', mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -11.5, z: 7, on: 'bal-w', asleep: true, wake: 16 },
          { kind: 'stalker', x: -3, z: 6, asleep: true, wake: 10 },
          { kind: 'stalker', x: 4, z: -2, asleep: true, wake: 10 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'lancer', x: 11.5, z: -6, on: 'bal-e' },
          { kind: 'stalker', x: 0, z: 14, hardElite: true },
        ],
      },
    ],
    line: [
      [-3, -12],
      [3, 2, undefined, 1.4],
      [-2, 14, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the reading court' });
  for (const sx of [-13.4, 13.4])
    bookcases(zn, a.x + sx, a.y, a.z - 16, a.z + 16, 7, sx > 0 ? -1 : 1, sx > 0 ? 9 : 10);
  for (const sz of [-14, 14]) gaslamp(zn, a.x - 6, a.y, a.z + sz, 3.2, 1);
  zn.page('c2-02-card-4', a.x + 12, a.y + 1.5 + 1, a.z - 9);
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 3, zn.y, z0 + 6, 3, -1);
  }
  // out through the map stacks to the rotunda stair
  zn.course.stairs(3, 0.6);
  zn.course.gaps(2, 3.2);
  lane(zn, 10, 8, { mat: 'dark' });

  densify(zn);
  zn.dressing = { districts: { rooftops: 0.2 }, density: 0.1, kerbs: false, details: [] };
  return zn.close({ w: 6 });
}

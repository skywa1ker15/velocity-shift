/**
 * 2-9 ARCHIVE OF THE FIRST RUNNER — zone 2: the memory rooms.
 *
 * Four rooms, four of Voss's runs, each replayed by his echo over a dark pit: the stones rise just
 * ahead of him and sink a little after. Keep pace. Between the rooms, his logs on the reading desks.
 * In the third room a stone rises off the marked route, once: Voss went that way.
 */
import { readingDesk } from '../../kit/archive';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { echoRoom } from './echo';

const GROUND = -6;
const STEP = 12.2;

/** Stones in a line along the room, `STEP` apart: their offsets across and their heights. */
const line = (xs: number[], ys: number[]) => xs.map((x, i) => ({ x, y: ys[i], z: 4.5 + i * STEP }));

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-09-b', seed: 2902, ground: GROUND });
  const b = zn.b;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 6, 12, 12);
    zn.pt(0, 0, z0 + 11);
    zn.z = z0 + 12;
  }
  zn.comms({
    id: 'c2-09-echo',
    who: 'dess',
    at: { p: [0, 2, zn.z - 2], s: [12, 4, 3] },
    text: 'That light is a recording of a runner. The floor only holds where he ran. Keep up.',
  });

  // ===== Room 1: a straight line =================================================================
  echoRoom(zn, 'c2-09-r1', {
    beat: 'c2-09-beat-1',
    stones: line([0, 0.8, 0, -0.8, 0], [0, 0, 0.4, 0.8, 0.8]),
  });
  readingDesk(zn, zn.x - 3.5, zn.y, zn.z - 4, 'z');
  zn.page('c2-09-log-1', zn.x - 3.5, zn.y + 1, zn.z - 4);
  lane(zn, 10, 10);
  zn.course.gaps(2, 3.2);

  // ===== Room 2: the climb =========================================================================
  echoRoom(zn, 'c2-09-r2', {
    beat: 'c2-09-beat-2',
    stones: line([-0.8, 0, 0.8, 0, -0.8, 0], [0.6, 1.2, 1.8, 2.4, 3, 3]),
  });
  readingDesk(zn, zn.x + 3.5, zn.y, zn.z - 4, 'z');
  zn.page('c2-09-log-2', zn.x + 3.5, zn.y + 1, zn.z - 4);
  lane(zn, 10, 10);
  zn.course.gaps(2, 3.2);

  // ===== Room 3: the swerve, and where Voss went off the route ======================================
  const r3x = zn.x,
    r3y = zn.y,
    r3z = zn.z + 8;
  // where he left the route: a stone off to the left of the fourth, shown with it, and past it a
  // ledge with the shard and a beam along the pit's side to the end landing
  const s2z = r3z + 4.5 + 2 * STEP;
  const lx = r3x - 6.5,
    lz = s2z + 2 * STEP,
    ly = r3y - 0.4;
  const zEnd3 = r3z + 4.5 + 5 * STEP + 4.5 + 3.2;
  echoRoom(zn, 'c2-09-r3', {
    beat: 'c2-09-beat-3',
    speed: 9.8,
    stones: line([0.8, 1.6, 0.8, 0.4, -1, -0.2], [0, 0, 0, -0.4, -0.4, -0.4]),
    side: { x: -4.3, y: 0, z: 4.5 + 3 * STEP, w: 4, d: 9 },
    fork: {
      at: 2,
      pts: [
        [r3x - 1.2, r3y, s2z + 3.1, 'j', 0.6],
        [r3x - 4.6, r3y, s2z + STEP + 3.1, 'j', 0.6],
        [lx, ly, lz, undefined, 0.8],
        [lx, ly, lz + 2.4, undefined, 0.5],
        [lx, ly, zEnd3 - 1, undefined, 0.4],
        [r3x - 6.8, ly, zEnd3 + 1.5, undefined, 0.5],
        [r3x - 3, ly, zEnd3 + 3, undefined, 0.8],
        [r3x, ly, zEnd3 + 8, undefined, 1],
      ],
    },
  });
  {
    b.plat(lx, ly, lz, 4, 6, { mat: 'alt' });
    zn.shard(lx, ly + 1.2, lz);
    const bz0 = lz + 3.1,
      bz1 = zEnd3 - 0.3;
    b.plat(lx, ly, (bz0 + bz1) / 2, 1.2, bz1 - bz0, { mat: 'dark' });
    b.plat(r3x - 6.85, ly, zEnd3 + 1.5, 1.5, 3, { mat: 'dark' });
  }
  readingDesk(zn, zn.x - 3.5, zn.y, zn.z - 4, 'z');
  zn.page('c2-09-log-3', zn.x - 3.5, zn.y + 1, zn.z - 4);
  lane(zn, 10, 10);
  zn.course.gaps(2, 3.2);

  // ===== Room 4: the long one ======================================================================
  echoRoom(zn, 'c2-09-r4', {
    beat: 'c2-09-beat-4',
    speed: 10,
    stones: line([0, -0.8, 0, 0.8, 0, -0.8, 0], [0, 0.6, 1.2, 1.8, 1.2, 0.6, 0]),
  });
  zn.goal({
    id: 'rooms',
    kind: 'reach',
    p: [zn.x, zn.y + 1.5, zn.z - 3],
    s: [12, 3, 3],
    label: 'Follow the four echoes',
  });
  zn.goal({ id: 'echoes', kind: 'custom', optional: true, label: 'Beat every echo' });
  zn.goal({
    id: 'logs',
    kind: 'pages',
    ids: ['c2-09-log-1', 'c2-09-log-2', 'c2-09-log-3'],
    optional: true,
    label: "Find the First Runner's logs",
  });
  zn.campaign.relays ??= [];
  zn.campaign.relays.push({
    all: ['c2-09-beat-1', 'c2-09-beat-2', 'c2-09-beat-3', 'c2-09-beat-4'],
    fires: 'done:echoes',
  });
  lane(zn, 10, 10, { cp: true });

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}

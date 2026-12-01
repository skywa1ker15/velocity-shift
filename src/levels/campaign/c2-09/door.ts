/**
 * 2-9 ARCHIVE OF THE FIRST RUNNER — zone 1: the vault door.
 *
 * Under the high quarter, a sealed vault older than the Undertow. Down its long stair and through
 * the antechamber, where the Still's best wait at the door: they know what is inside.
 */
import { arena } from '../../kit/arena';
import { readingDesk } from '../../kit/archive';
import { vaultHall } from '../../kit/cistern';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -16;
const FIGHT = 'c2-09-door';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-09-a', seed: 2901, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c2-09-start',
    who: 'dess',
    on: 'zone:start',
    text: "This vault isn't on any of my maps. It's older than the Undertow.",
  });

  // ===== A. The long stair down ==================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.stairs(4, -0.8);
  c.gaps(3, 3.2);
  c.wallChain();
  c.stairs(3, -0.6);
  c.collapseRun(4);
  vaultHall(zn, 36, { lamps: true });

  // ===== B. The antechamber: an elite ambush at the door ==========================================
  {
    const z0 = zn.z;
    lane(zn, 8, 10, { cp: true });
    readingDesk(zn, zn.x + 3.5, zn.y, z0 + 4, 'z');
    zn.page('c2-09-plaque', zn.x + 3.5, zn.y + 1, z0 + 4);
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 28,
    wallH: 3,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: -2, w: 1.6, d: 1.6, h: 3, mat: 'dark' },
      { x: 6, z: -2, w: 1.6, d: 1.6, h: 3, mat: 'dark' },
      { x: -6, z: 8, w: 1.6, d: 1.6, h: 3, mat: 'dark' },
      { x: 6, z: 8, w: 1.6, d: 1.6, h: 3, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -3, z: 9, elite: true, asleep: true, wake: 11 },
          { kind: 'lancer', x: 4, z: 11, elite: true, asleep: true, wake: 20 },
        ],
      },
      {
        when: 0,
        delay: 1.4,
        spawns: [
          { kind: 'skimmer', x: 0, z: 12, elite: true },
          { kind: 'stalker', x: 0, z: 12, hardElite: true },
        ],
      },
    ],
    line: [
      [-3, -10],
      [0, 3, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 11, a.y + 2.6, a.z - 12],
    [a.x + 11, a.y + 9, a.z + 12],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Break the ambush at the vault door' });
  // the door itself, open now: a great round stone rolled aside
  b.decor('ring', [a.x - 9, a.y + 4, a.z + a.d / 2 + 1], [7, 7, 1.2], 'alt');

  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    zn.comms({
      id: 'c2-09-door',
      who: 'kite',
      at: { p: [zn.x, zn.y + 2, z0 + 3], s: [10, 4, 3] },
      text: "The door's carved with a runner. Someone ran here before the Undertow.",
    });
  }

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}

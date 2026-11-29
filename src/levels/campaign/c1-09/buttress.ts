/**
 * 1-9 THE LONG STAIR — zone 3: the Buttress Walk.
 *
 * Between the stacks and the crown the archive's inner stair has fallen, so the way on is outside,
 * on the Tower's own face at sunset with the city far below: along the cornice under the ledger
 * hoists, across the tops of the buttresses, up their stepped heads to the bell loft (where the
 * guardians that rang the hours stand among the frames, and a column held by a prop can be brought
 * down on them), over the loft's rotten walkway, and round the crown's buttresses wall to wall.
 */
import { arena, trapTopple } from '../../kit/arena';
import { lane } from '../../kit/joins';
import { beam } from '../../kit/machinery';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressTower, LEVEL } from './common';

const LOFT = `${LEVEL}-loft`;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-09-c', seed: 1904, ground: -55 });
  const b = zn.b,
    c = zn.course;

  // ===== A. The cornice under the ledger hoists ======================================================
  {
    zn.z -= 6;
    const z0 = zn.z;
    zn.at(zn.x, zn.y, z0 + 7);
    lane(zn, 12, 6, { cp: true });
    // the Tower's face beside the cornice: stone courses, slits, a hoist arm overhead
    b.decor('box', [zn.x - 4, zn.y + 9, z0 + 6], [2, 18, 12], 'base');
    b.decor('box', [zn.x - 2.9, zn.y + 4, z0 + 4], [0.1, 3, 0.5], 'glass', { glow: 0.8 });
  }
  hurdleRun(zn, {
    pattern: 'sjs',
    w: 6,
    mat: 'dark',
    dress: (kind, z, y) => {
      if (kind === 's') {
        // a hoist's beam out from the wall, its pulley and hook
        beam(zn, [zn.x - 4, y + 3.6, z], [zn.x + 3.4, y + 1.9, z], 0.4, 0.5, 'dark');
        b.decor('ring', [zn.x + 3, y + 1.4, z], [0.7, 0.14, 0.7], 'alt', { r: [Math.PI / 2, 0, 0] });
      } else b.decor('box', [zn.x, y + 0.85, z], [5.2, 0.1, 0.7], 'alt');
    },
  });
  // ===== B. Across the buttress tops, up their heads =============================================
  c.gaps(3, 3.4);
  giantSteps(zn, 3, { w: 7, depth: 5 });

  // ===== C. The bell loft ============================================================================
  const a = arena(zn, {
    fight: LOFT,
    w: 20,
    d: 18,
    wallH: 6,
    exitGate: `goal:${LOFT}`,
    cover: [
      { x: -5, z: -2, w: 1.2, d: 1.2, h: 4.6, mat: 'dark' },
      { x: 5, z: 2.5, w: 1.2, d: 1.2, h: 4.6, mat: 'dark' },
      { x: 0, z: 5.5, w: 4, d: 0.9, h: 1.1 },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -4, z: 3, asleep: true, wake: 9 },
          { kind: 'bulwark', x: 3, z: 6, asleep: true, wake: 9, hardElite: true },
          { kind: 'stalker', x: 6, z: -2, asleep: true, wake: 9 },
        ],
        when: 1,
        delay: 1.2,
      },
      {
        spawns: [
          { kind: 'stalker', x: -8, z: 7 },
          { kind: 'stalker', x: 8, z: 7 },
          { kind: 'stalker', x: 0, z: 8, from: 'hard' },
        ],
      },
    ],
    line: [
      [-3, -6],
      [-3, 2, undefined, 1.4],
      [-2, 7, undefined, 1.4],
    ],
  });
  trapTopple(zn, a, { id: 'loft-column', x: 7.5, z: -6, fall: 'n', h: 5.5 });
  // the bell frames: posts carrying beams, bells hung in them
  for (const z of [-4, 4]) {
    b.decor('box', [a.x, a.y + 5.4, a.z + z], [a.w - 0.5, 0.4, 0.4], 'dark');
    b.decor('orb', [a.x + (z > 0 ? 3 : -3), a.y + 4.2, a.z + z], [1.6, 1.9, 1.6], 'accent', { glow: 0.25 });
  }
  zn.goal({ id: LOFT, kind: 'clear', fight: LOFT, label: 'Clear the bell loft' });
  zn.comms({
    id: 'c1-09-loft',
    who: 'dess',
    on: `fight:${LOFT}:clear`,
    text: 'Nearly there. The crown stair is through the next door.',
  });

  // ===== D. Over the rotten walkway, round the crown's buttresses ======================================
  c.collapseRun(4);
  buttressWalls(zn);
  lane(zn, 10, 8, { cp: true });

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.3,
    flora: 0.2,
  };
  dressTower(zn, 50);
  return zn.close({ w: 6 });
}

/**
 * length: round the crown's buttresses on their walls: the section library's wall chain (the same
 * three walls, the same line), its landing walk carried back under the last wall, so a runner who
 * comes off the last wall early (high and fast by this point of the level) still lands on it.
 */
function buttressWalls(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    E = zn.z + 12;
  b.plat(x, y, zn.z + 6, 10, 12);
  zn.checkpoint(zn.z + 3);
  b.wall(x + 3, y - 2, E + 4, 0.8, 9, 16);
  b.wall(x - 3, y - 2, E + 18, 0.8, 9, 16);
  b.wall(x + 3, y - 2, E + 32, 0.8, 9, 16);
  b.plat(x, y, E + 48, 10, 32);
  zn.pt(1.7, 0, E - 4);
  zn.pt(1.7, 0, E - 1.1, 'j', 0.8);
  zn.pt(2.2, 1, E + 3);
  zn.pt(2.2, 1, E + 9, 'wj');
  zn.pt(-2.2, 1, E + 17);
  zn.pt(-2.2, 1, E + 23, 'wj');
  zn.pt(2.2, 1, E + 31);
  zn.pt(2.2, 1, E + 37, 'wj');
  zn.pt(0, 0, E + 54);
  zn.z = E + 64;
}

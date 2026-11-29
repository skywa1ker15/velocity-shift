/**
 * 1-10 GATEKEEPER — zone 1: the crown stair.
 *
 * The last of the Tower: the outside stair round its crown at dusk, the city far below. Terraces
 * and catch-the-lip ledges up the stonework, a gap where the stair has fallen, a wall-run along
 * the Tower's flank, the last steps. Over it all, on the crown, stands the colossus that guards
 * the gate: still, for now (drawn from the boss's own rig as a statue; see `still`).
 */
import { wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { giantSteps } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './tower';
import { ascent } from './ascent';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-10-a', seed: 11001, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c1-10-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The signal tower, Kite. Restart it from the crown and Halcyon can call for help.',
  });

  // ===== A. The stair head ===========================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 11, 12, 22);
    zn.pt(0, 0, z0 + 20);
    zn.z = z0 + 22;
    b.breakable('crate', -4.4, 0, z0 + 8, { yaw: 0.3 });
    b.breakable('barrel', 4.5, 0, z0 + 12);
    wallLantern(zn, -6.1, 2.6, z0 + 14, 1);
  }

  // ===== B. Up the stonework ============================================================================
  c.stairs(3);
  giantSteps(zn, 3, { w: 9 });
  c.gaps(2);

  // ===== C. Where the stair has fallen: along the Tower's flank ============================================
  c.wallChain();
  c.stairs(4);
  // length: the ascent to the crown (the buttress, the gargoyles, the belfry and its watch, the louvres)
  ascent(zn);
  {
    const z0 = zn.z;
    lane(zn, 26, 10, { cp: true });
    wallLantern(zn, zn.x - 5.1, zn.y + 2.6, z0 + 8, 1);
    wallLantern(zn, zn.x + 5.1, zn.y + 2.6, z0 + 16, -1);
  }
  // the Tower's flank beside the whole climb, rising to the crown
  b.decor(
    'box',
    [zn.x + 26, GROUND / 2 + zn.y / 2 + 14, zn.z / 2],
    [24, -GROUND + zn.y + 28, zn.z + 40],
    'base',
  );
  b.decor('box', [zn.x + 14.2, zn.y + 26, zn.z / 2], [0.8, 3, zn.z + 40], 'dark');
  zn.comms({
    id: 'c1-10-statue',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 10], s: [12, 6, 8] },
    text: 'Look up. The gate guardian. A hundred years it has stood there. Mind it.',
  });
  // the guardian on the crown above, still
  (zn.campaign.still ??= []).push({
    kind: 'gatekeeper',
    p: [zn.x + 6, zn.y + 30, zn.z + 70],
    yaw: 0,
    pose: 'statue',
  });

  zn.dressing = { density: 0.35, details: ['expanse'], flora: 0.5 };
  return zn.close({ w: 8 });
}

/**
 * 1-7 SABLE — zone 1: the bell roofs.
 *
 * Dusk over the upper town. Dess has seen something moving on the cathedral roofs that moves
 * like a runner. Kite crosses the bell roofs toward it: a terrace, roof gaps, a slide down a tiled
 * roof under the bell ropes, a wall-run between two belfries, the slates that slide, the chimney
 * forest, the scaffold round St. Rook's dome, the clothiers' lines, the steps up to the cathedral
 * quarter. The exit is a shift gate at the foot of the cathedral's roofs.
 */
import { awning, bellTower, planter, wallLantern, washing } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { giantSteps, hurdleRun, roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressDusk, GROUND } from './dusk';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-07-a', seed: 1701, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c1-07-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Kite, something is running the cathedral roofs. Not a Warden. Too fast for one.',
  });

  // ===== A. The belfry terrace =====================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 13, 14, 26);
    zn.pt(0, 0, z0 + 24);
    zn.z = z0 + 26;
    awning(zn, -6.8, 0, z0 + 12, 5, 2.8, 1, 'alt');
    b.breakable('bench', 5.4, 0, z0 + 9, { yaw: Math.PI / 2 });
    b.breakable('urn', -5.2, 0, z0 + 20);
    planter(zn, 5.6, 0, z0 + 18, 1.6, 4);
    washing(zn, -6.8, z0 + 3, 6.8, z0 + 3, 3.2, 2);
  }

  // ===== B. Roof gaps, then under the bell ropes ======================================================
  c.gaps(3);
  hurdleRun(zn, {
    pattern: 'sjs',
    w: 10,
    dress: (kind, z, y) => {
      if (kind === 's') {
        // a bell's yoke beam across the roof, its ropes hanging either side
        for (const sx of [-4.2, 4.2]) b.decor('box', [zn.x + sx, y + 2.4, z], [0.06, 2.6, 0.06], 'dark');
      } else b.decor('box', [zn.x, y + 0.84, z], [9.6, 0.08, 0.8], 'dark');
    },
  });

  // ===== C. Between two belfries: the wall-run ==========================================================
  c.wallChain();
  {
    const z0 = zn.z;
    bellTower(zn, zn.x + 9, z0 - 30, GROUND, 40, 5.5);
    bellTower(zn, zn.x - 9, z0 - 48, GROUND, 36, 5.5);
  }

  // ===== C2. length: the slate roofs toward the cathedral, the dome's scaffold ============================
  // the slates slide away under a runner who stops on them
  c.collapseRun(4);
  // the chimney forest: along the tops of the stacks over a roof too steep to stand on
  {
    const tops = roofRun(zn, 4, { w: 2.4, h: 2.4, len: 6.5, gap: 2.4, floorW: 10 });
    for (const tz of tops) {
      b.decor('box', [zn.x, zn.y + 2.55, tz - 2.2], [1.4, 0.3, 1.4], 'dark');
      b.decor('box', [zn.x + 0.7, zn.y + 3.1, tz - 2.2], [0.4, 0.8, 0.4], 'base');
    }
  }
  // the scaffold round the dome of St. Rook's: up its lifts, along its top walk, down the dome's lead
  {
    const z0 = zn.z;
    giantSteps(zn, 3, { w: 9 });
    lane(zn, 14, 6, { cp: true });
    for (let k = 0; k < 4; k++)
      for (const sx of [-1, 1])
        b.decor('box', [zn.x + sx * 3.2, zn.y - 4, z0 + 10 + k * 6], [0.16, 8, 0.16], 'dark');
    b.decor('orb', [zn.x - 16, zn.y - 2, zn.z - 8], [22, 14, 22], 'base');
    b.decor('box', [zn.x - 16, zn.y + 6, zn.z - 8], [1.2, 4, 1.2], 'accent', { glow: 0.6 });
    c.chute(6, 26);
  }
  // the clothiers' lines strung between the houses: under the sheets, over the baskets
  hurdleRun(zn, {
    pattern: 'jsjs',
    w: 10,
    dress: (kind, z, y) => {
      if (kind === 's') b.decor('box', [zn.x, y + 1.9, z + 0.4], [9.6, 1.2, 0.05], 'alt');
      else b.decor('box', [zn.x, y + 0.84, z], [9.6, 0.08, 0.8], 'dark');
    },
  });

  // ===== D. Down a tiled roof, then the steps up ===========================================================
  c.chute(5, 24);
  c.stairs(4);
  zn.comms({
    id: 'c1-07-seen',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 6], s: [12, 6, 8] },
    text: 'There. A runner, on the cathedral. Relay has nobody out there.',
  });
  lane(zn, 22, 10, { cp: true });
  wallLantern(zn, zn.x - 5.1, zn.y + 2.6, zn.z - 12, 1);
  wallLantern(zn, zn.x + 5.1, zn.y + 2.6, zn.z - 8, -1);

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.5,
    details: ['expanse', 'metropolis'],
    flora: 1,
  };
  dressDusk(zn);
  return zn.close({ w: 8 });
}

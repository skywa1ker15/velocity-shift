/**
 * 2-10 TIDEMOTHER — zone 4: the vortex (phase three).
 *
 * The pool drains in a whirlpool and the Tidemother goes down it. After it: down the vortex's
 * spiral of wet stone, and at the bottom its core, open in the split casing. Cut it.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gutterSlide } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { tideSpawn } from './pool';

const GROUND = -60;
const FIGHT = 'c2-10-core';
const CORE = 'c2-10-core-cut';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-10-d', seed: 21004, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  const zStart = zn.z - 6;

  {
    const z0 = zStart;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  zn.comms({
    id: 'c2-10-slide',
    who: 'dess',
    at: { p: [0, 2, zStart + 10], s: [12, 4, 3] },
    text: 'Slide it, Kite. Its core is at the bottom. It cannot hide it now.',
  });

  // ===== Down the whirlpool ===========================================================================
  gutterSlide(zn, 8, 26);
  c.gaps(2, 3.2);
  gutterSlide(zn, 8, 26);
  c.stairs(3, -0.8);
  c.collapseRun(4);

  // ===== The core ======================================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 12, 20, 24);
    zn.checkpoint(z0 + 3);
    // the split casing round the core: plates leaning out, the core lit inside
    for (const [dx, dz, r] of [
      [-6, 14, 0.4],
      [6, 14, -0.4],
      [0, 20, 0],
    ] as const)
      b.decor('box', [x + dx, y + 3, z0 + dz], [5, 6, 0.8], 'dark', { r: [0, r, 0.25 * Math.sign(dx || 1)] });
    b.decor('orb', [x, y + 2.6, z0 + 15], [2.2, 2.2, 2.2], 'accent', { glow: 1 });
    b.breakable('pylon', x, y, z0 + 13, { fires: CORE });
    zn.at(x + 1.4, y, z0 + 11, 'x', 0.8);
    zn.at(x - 1.4, y, z0 + 11, `until:${CORE}`, 0.8);
    zn.at(x + 4, y, z0 + 18, 'nx', 1.2);
    zn.at(x, y, z0 + 23, undefined, 1.2);
    const t = tideSpawn(x, y, z0 + 20, 'p3', [{ p: [x, y + 2.6, z0 + 15], ev: CORE }]);
    zn.fight({
      id: FIGHT,
      floors: [t.floor],
      trigger: { p: [x, y + 2, z0 + 4], s: [20, 4, 4] },
      waves: [{ spawns: [t.spawn] }],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Cut the Tidemother’s core' });
    zn.z = z0 + 24;
  }
  lane(zn, 10, 10, { cp: true });
  c.gaps(2, 3.2);
  lane(zn, 10, 10);

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}

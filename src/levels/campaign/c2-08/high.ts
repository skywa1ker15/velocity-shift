/**
 * 2-8 FLOOD LINE — zone 3: the high quarter.
 *
 * The last climb, the whole low town under water behind you: up the old market's giant terraces
 * and the bell-tower roofs to the high quarter, where the water has to stop.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, wireRun } from '../../kit/maren';
import { giantSteps } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { release, tide } from './tide';

const GROUND = -4;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-08-c', seed: 2803, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }

  // ===== A. The market terraces ====================================================================
  {
    const z0 = zn.z,
      y0 = zn.y;
    release(zn, 'c2-08-surge-4', zn.x, y0, z0 + 1, 12);
    giantSteps(zn, 4, { w: 12 });
    c.gaps(2, 3.2);
    c.stairs(3, 1);
    tide(zn, {
      x: zn.x,
      z: (z0 + zn.z) / 2,
      w: 40,
      d: zn.z - z0 + 6,
      from: y0 - 1,
      to: zn.y - 2.5,
      on: 'c2-08-surge-4',
      speed: 0.65,
    });
    zn.comms({
      id: 'c2-08-last',
      who: 'dess',
      at: { p: [zn.x, y0 + 2, z0 + 3], s: [12, 4, 3] },
      text: 'Last of it. The high quarter is above the old flood line. Keep climbing.',
    });
  }

  // ===== B. The bell roofs ===============================================================================
  wireRun(zn, 22, { drop: 0 });
  c.collapseRun(4);
  c.stairs(3, 0.8);

  // ===== C. The high quarter ===========================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 16, 20);
    zn.checkpoint(z0 + 3);
    gaslamp(zn, x - 6, y, z0 + 8, 3.4, 1);
    gaslamp(zn, x + 6, y, z0 + 8, 3.4, -1);
    zn.goal({ id: 'dry', kind: 'level', rule: 'no-deaths', optional: true, label: 'Never touch the water' });
    zn.goal({
      id: 'high',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 14],
      s: [12, 3, 3],
      label: 'Reach the high quarter',
    });
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    zn.comms({
      id: 'c2-08-safe',
      who: 'bram',
      at: { p: [x, y + 2, z0 + 14], s: [12, 4, 3] },
      text: "You're above it. Look back, Kite. That was Maren's whole low town.",
    });
  }
  lane(zn, 10, 10);

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.5 },
    only: { rooftops: ['mast'] },
    density: 0.2,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}

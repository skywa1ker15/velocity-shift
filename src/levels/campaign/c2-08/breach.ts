/**
 * 2-8 FLOOD LINE — zone 1: the breach.
 *
 * The barriers are down and the sea the stasis held back comes into Maren all at once. From the
 * harbour street, up through the first tenement's stairwell with the water climbing behind you,
 * and out across its roof.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, tenement, wireRun } from '../../kit/maren';
import { shaft } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { release, tide } from './tide';

const GROUND = -4;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-08-a', seed: 2801, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  zn.comms({
    id: 'c2-08-start',
    who: 'bram',
    on: 'zone:start',
    text: 'Everything the stasis held back is coming in at once. Get high, Kite. Now.',
  });

  // ===== A. The harbour street ====================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, -4.8, 0, z0 + 6, 3.4, 1);
    // the sea wall behind, the water already over it
    b.decor('box', [0, 1.2, z0 - 8], [40, 6, 2], 'dark');
    b.decor('box', [0, 2.6, z0 - 6.5], [40, 0.5, 3], 'glass', { glow: 0.15 });
  }
  {
    const z0 = zn.z,
      y0 = zn.y;
    release(zn, 'c2-08-surge-1', zn.x, y0, z0 + 1, 12);
    c.gaps(2, 3.2);
    c.stairs(3, 0.8);
    c.gaps(2, 3.2);
    tide(zn, {
      x: zn.x,
      z: (z0 + zn.z) / 2,
      w: 40,
      d: zn.z - z0 + 8,
      from: y0 - 1.6,
      to: y0 - 0.4,
      on: 'c2-08-surge-1',
      speed: 0.3,
    });
  }

  // ===== B. The first tenement: up its stairwell ahead of the water =================================
  {
    const z0 = zn.z;
    lane(zn, 8, 10);
    tenement(zn, {
      x: zn.x - 13,
      z0: zn.z,
      z1: zn.z + 14,
      w: 8,
      top: zn.y + 22,
      faces: 'lsn',
      water: GROUND,
      seed: 1,
    });
    tenement(zn, {
      x: zn.x + 13,
      z0: zn.z,
      z1: zn.z + 14,
      w: 8,
      top: zn.y + 18,
      faces: 'rsn',
      water: GROUND,
      seed: 2,
    });
    const zs = zn.z,
      y0 = zn.y;
    release(zn, 'c2-08-surge-2', zn.x, y0, zs - 1, 10);
    const s = shaft(zn, { w: 12, ledges: 9, wallMat: 'base', ledgeMat: 'dark' });
    tide(zn, {
      x: s.x,
      z: s.z,
      w: s.w,
      d: s.w,
      from: s.y0 - 0.5,
      to: s.y1 - 2.4,
      on: 'c2-08-surge-2',
      speed: 0.8,
    });
    zn.comms({
      id: 'c2-08-climb',
      who: 'dess',
      at: { p: [s.x, s.y0 + 2, s.z - s.w / 2 + 2], s: [s.w, 4, 3] },
      text: "It's coming up the stairwell behind you. Don't stop on a landing.",
    });
    void z0;
  }

  // ===== C. Across the roof ===========================================================================
  wireRun(zn, 24, { drop: 0 });
  c.gaps(2, 3.4);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x + 4.8, zn.y, z0 + 6, 3.4, -1);
  }

  c.stairs(3, 0.6);
  c.gaps(2, 3.2);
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

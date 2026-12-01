/**
 * 2-4 FROZEN WAVE — zone 3: the drowned arcade.
 *
 * Between the square and the wave's back runs the old shopping arcade, its glass roof broken by
 * the flood and the flood stopped inside it: shop signs, awnings and a whole café terrace hang in
 * the air. The floor is gone in places; the way is over what the water lifted. Stasis hangs in
 * the arcade's side bays.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, tenement } from '../../kit/maren';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { debris, waveFace } from './plated';

const GROUND = -26;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-04-d', seed: 2404, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The arcade's mouth ====================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 12, 12, 24);
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    for (let k = 0; k < 4; k++) b.decor('box', [0, 9, z0 + 3 + k * 6], [14, 0.3, 0.3], 'dark');
    gaslamp(zn, -4.8, 0, z0 + 8, 3.6, 1);
  }
  hurdleRun(zn, {
    pattern: 'sjsj',
    dress: (kind, z, y) => {
      // shop awnings stopped in mid-air to slide under; café chairs to vault
      if (kind === 's') b.decor('box', [zn.x, y + 2.6, z], [8, 0.2, 2], 'alt', { r: [0.25, 0, 0] });
    },
  });
  zn.checkpoint(zn.z - 2);

  // ===== B. Where the floor went: over the lifted café terrace ======================================
  {
    const z0 = zn.z;
    zn.pt(0, 0, z0 - 1, 'j', 0.6);
    const pieces: [number, number, number, number][] = [
      [0, 0, 6.5, 6],
      [-1, 0.4, 16, 6],
      [0.8, 0.8, 25.5, 6],
      [0, 1.2, 35, 6],
    ];
    for (const [dx, dy, dz, d] of pieces) {
      debris(zn, [zn.x + dx, zn.y + dy - 0.6, z0 + dz], [4.4, 1.2, d], 'alt', 'slab');
      zn.pt(dx, dy, z0 + dz, undefined, 0.8);
      zn.pt(dx, dy, z0 + dz + d / 2 - 0.5, 'j', 0.6);
    }
    // the café's tables and parasols hanging round the terrace slabs
    for (let k = 0; k < 6; k++)
      b.decor(
        'orb',
        [zn.x + (k % 2 ? 5 : -5), zn.y + 2 + (k % 3), z0 + 5 + k * 6],
        [1.6, 0.3, 1.6],
        k % 2 ? 'hazard' : 'alt',
      );
    zn.y += 1.2;
    zn.z = z0 + 41;
    waveFace(zn, -34, -10, zn.y - 12, z0 + 20, 26, -0.3);
  }
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x + 4.6, zn.y, z0 + 6, 3.6, -1);
  }
  // ===== C. The side bays: pockets either side, the arcade's upper gallery ===========================
  {
    const z0 = zn.z;
    const LEN = 30;
    b.plat(zn.x, zn.y, z0 + LEN / 2, 12, LEN);
    zn.checkpoint(z0 + 3);
    for (const [dx, dz] of [
      [3.5, 8],
      [-3.5, 15],
      [3.5, 22],
    ] as const)
      b.entity({ type: 'gravity', p: [zn.x + dx, zn.y + 2, z0 + dz], s: [5, 4, 5], scale: 0.75, slow: 2.6 });
    zn.pt(-3.4, 0, z0 + 8);
    zn.pt(3.4, 0, z0 + 15);
    zn.pt(-3.4, 0, z0 + 22);
    zn.pt(0, 0, z0 + LEN - 1);
    zn.z = z0 + LEN;
    for (let k = 0; k < 3; k++)
      tenement(zn, {
        x: zn.x + 14,
        z0: z0 + k * 10,
        z1: z0 + k * 10 + 8,
        w: 8,
        top: zn.y + 10,
        faces: 'rsn',
        water: GROUND,
        seed: k + 8,
      });
  }
  giantSteps(zn, 2, { w: 8 });
  c.wallChain();
  c.gaps(2, 3.2);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x - 4.6, zn.y, z0 + 6, 3.6, 1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.2,
    details: ['metropolis'],
    flora: 0.2,
  };
  return zn.close({ w: 8 });
}

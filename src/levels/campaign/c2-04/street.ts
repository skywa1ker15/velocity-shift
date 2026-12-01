/**
 * 2-4 FROZEN WAVE — zone 1: the still street.
 *
 * Kite comes down into lower Maren, where the flood stopped in the instant before it broke. The
 * street runs along the foot of the wave: a wall of glass water leaning out overhead, everything
 * it carried hanging in it. Nothing moves and there is no sound. Where the street has fallen away,
 * the way on is across the hanging debris. Stasis pockets hang in the air here and there: they
 * slow you right down, so go round them.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, tenement } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { debris, scene, waveFace } from './plated';

const GROUND = -26;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-04-a', seed: 2401, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c2-04-start',
    who: 'dess',
    on: 'zone:start',
    text: "Kite, I can't hear the rain on your line. I can't hear anything. Is it… stopped?",
  });

  // ===== A. The street at the wave's foot =========================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 18, 12, 36);
    zn.pt(0, 0, z0 + 34);
    zn.z = z0 + 36;
    waveFace(zn, 10, 40, -4, z0 + 18, 26, 0.3);
    for (let k = 0; k < 3; k++)
      tenement(zn, {
        x: -14,
        z0: z0 + k * 12,
        z1: z0 + k * 12 + 10,
        w: 8,
        top: 6 + k * 2,
        faces: 'lsn',
        water: GROUND,
        seed: k,
      });
    scene(zn, 'c2-04-scene-1', -4, 0, z0 + 12, 'table');
    gaslamp(zn, 4.8, 0, z0 + 6, 3.6, -1);
    gaslamp(zn, -4.8, 0, z0 + 26, 3.6, 1);
    // debris stopped in the air over the street (out of the way: overhead)
    debris(zn, [3, 6.5, z0 + 14], [2, 1.2, 3], 'alt', 'crate');
    debris(zn, [7, 9.5, z0 + 24], [1.6, 1.6, 1.6], 'alt', 'crate');
    b.prompt([0, 1.5, z0 + 8], [12, 4, 6], 'look', 'Nothing moves here. Not even the water');
  }

  // ===== B. Where the street fell away: across the hanging debris ===============================
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 2], [10, 4, 4], 'jump', 'The flood carried all this. Use it');
    // a run of hanging pieces over the drop, rising a little
    const pieces: [number, number, number, number, number, 'crate' | 'cart' | 'boat' | 'door' | 'slab'][] = [
      [0, 0, 6.5, 4, 6, 'cart'],
      [1.2, 0.5, 16, 3.6, 6, 'crate'],
      [-1, 1, 25.5, 4.4, 6, 'boat'],
      [1, 1.5, 35, 3.6, 6, 'door'],
      [-0.5, 2, 44.5, 4, 6, 'crate'],
    ];
    zn.pt(0, 0, z0 - 1, 'j', 0.6);
    for (const [dx, dy, dz, w, d, kind] of pieces) {
      debris(zn, [zn.x + dx, zn.y + dy - 0.6, z0 + dz], [w, 1.2, d], kind === 'boat' ? 'dark' : 'alt', kind);
      zn.pt(dx, dy, z0 + dz, undefined, 0.8);
      zn.pt(dx, dy, z0 + dz + d / 2 - 0.5, 'j', 0.6);
    }
    zn.y += 2;
    zn.z = z0 + 51;
    waveFace(zn, -40, -12, zn.y - 14, z0 + 18, 30, -0.25);
  }
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true });
    scene(zn, 'c2-04-scene-2', zn.x + 3.4, zn.y, z0 + 7, 'pram');
  }

  // ===== C. The pockets: stasis hanging in the lane ================================================
  {
    const z0 = zn.z;
    const LEN = 34;
    b.plat(zn.x, zn.y, z0 + LEN / 2, 14, LEN);
    zn.checkpoint(z0 + 3);
    // three pockets in a stagger: thread between them
    for (const [dx, dz] of [
      [-3.5, 9],
      [3.5, 17],
      [-3.5, 25],
    ] as const)
      b.entity({ type: 'gravity', p: [zn.x + dx, zn.y + 2, z0 + dz], s: [6, 4, 5], scale: 0.75, slow: 2.6 });
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 4],
      [14, 4, 4],
      'look',
      'Stasis hangs in the air like fog. Inside it you can barely move',
    );
    zn.pt(3.8, 0, z0 + 9);
    zn.pt(-3.8, 0, z0 + 17);
    zn.pt(3.8, 0, z0 + 25);
    zn.pt(0, 0, z0 + LEN - 1);
    zn.z = z0 + LEN;
  }
  c.stairs(3, 0.7);
  c.wallChain();
  c.gaps(3, 3.2);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x + 4.6, zn.y, z0 + 6, 3.6, -1);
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

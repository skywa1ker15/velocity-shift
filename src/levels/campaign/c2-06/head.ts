/**
 * 2-6 BLACKWATER DESCENT — zone 1: the drain head.
 *
 * The only way to the old city is down Maren's main drain: a shaft three hundred metres deep.
 * From the drain head, down the first wells ledge by ledge, to the first landing, where the
 * Skimmers that nest in the shaft come for you. Water pours down the shaft from broken mains:
 * step into a column and it carries you down slowly.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { descent } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver } from '../c2-05/works';
import { waterColumn, weedWall } from './drain';

const GROUND = -130;
const FIGHT = 'c2-06-landing';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-06-a', seed: 2601, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;

  zn.comms({
    id: 'c2-06-start',
    who: 'bram',
    on: 'zone:start',
    text: 'The main drain. Three hundred metres down to the old city. Nobody has been down in years.',
  });

  // ===== A. The drain head ==========================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, 4.8, 0, z0 + 6, 3.4, -1);
    b.prompt([0, 1.5, z0 + 12], [12, 4, 6], 'look', 'Down ledge by ledge. Water columns slow a fall');
  }
  c.gaps(2, 3);

  // ===== B. The first wells ===========================================================================
  const s1 = descent(zn, { w: 12, ledges: 6, wallMat: 'base', ledgeMat: 'dark' });
  weedWall(zn, s1.x - 5.8, s1.yTop - 2, s1.z - 5, 10);
  waterColumn(zn, s1.x + 4.2, s1.z, s1.yFoot, s1.yTop + 2, 1.2);
  {
    const z0 = zn.z;
    lane(zn, 10, 8, { mat: 'dark' });
    void z0;
  }
  const s2 = descent(zn, { w: 12, ledges: 6, wallMat: 'base', ledgeMat: 'dark' });
  waterColumn(zn, s2.x - 4.2, s2.z, s2.yFoot, s2.yTop + 2, 1.2);

  // ===== C. The first landing: Skimmers out of the dark ==============================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    const W = 24,
      D = 28;
    b.plat(x, y, z0 + D / 2, W, D, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    zn.fight({
      id: FIGHT,
      floors: [
        {
          id: 'landing',
          y,
          poly: [
            [x - W / 2 + 0.8, z0 + 1.5],
            [x + W / 2 - 0.8, z0 + 1.5],
            [x + W / 2 - 0.8, z0 + D - 1.5],
            [x - W / 2 + 0.8, z0 + D - 1.5],
          ],
        },
      ],
      air: airOver(x, y, z0 + D / 2, W, D, 2.6, 12),
      trigger: { p: [x, y + 2, z0 + 5], s: [W, 4, 4] },
      waves: [
        {
          spawns: [
            { kind: 'skimmer', p: [x - 5, y, z0 + 16] },
            { kind: 'skimmer', p: [x + 5, y, z0 + 20] },
          ],
        },
        {
          when: 0,
          delay: 1.2,
          spawns: [
            { kind: 'skimmer', p: [x, y, z0 + 22] },
            { kind: 'stalker', p: [x, y, z0 + 20], from: 'hard' },
          ],
        },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Drive off the Skimmers' });
    zn.comms({
      id: 'c2-06-skimmers',
      who: 'dess',
      on: `fight:${FIGHT}:start`,
      text: 'Skimmers nest in the shaft. They come out of the dark below you.',
    });
    for (const sx of [-W / 2 + 1, W / 2 - 1]) gaslamp(zn, x + sx, y, z0 + 8, 3.4, sx > 0 ? -1 : 1);
    zn.pt(0, 0, z0 + 8, undefined, 1.4);
    zn.pt(0, 0, z0 + D - 1, undefined, 1.2);
    zn.z = z0 + D;
  }
  const s3 = descent(zn, { w: 12, ledges: 8, wallMat: 'base', ledgeMat: 'dark' });
  waterColumn(zn, s3.x + 4.2, s3.z, s3.yFoot, s3.yTop + 2, 1.2);
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 3.4, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: true, details: [], groundPlane: false };
  return zn.close({ w: 6 });
}

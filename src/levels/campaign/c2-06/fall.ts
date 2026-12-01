/**
 * 2-6 BLACKWATER DESCENT — zone 2: the long fall.
 *
 * The middle of the shaft: deeper wells, ledges that give way under you, and halfway down, the
 * side culvert. A water column pours past its mouth: step off the landing into the column, ride it
 * down slowly and stop on the culvert's narrow ledge. The shard is on it.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { descent } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { waterColumn, weedWall } from './drain';

const GROUND = -150;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-06-b', seed: 2602, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;

  // ===== A. The pump gallery at the shaft's middle ==================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16, { mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  const s1 = descent(zn, { w: 12, ledges: 8, wallMat: 'base', ledgeMat: 'dark' });
  weedWall(zn, s1.x + 5.8, s1.yTop - 2, s1.z - 5, 10);
  waterColumn(zn, s1.x - 4.2, s1.z, s1.yFoot, s1.yTop + 2, 1.2);

  // ===== B. The failing ledges: a bridge of rusted grates over the drop ==============================
  c.collapseRun(5);
  zn.checkpoint(zn.z - 2);

  // ===== C. The culvert landing: the shard in the side culvert, behind the water ======================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'dark' });
    // off the landing's left edge, the column falls past the culvert's mouth to its narrow ledge
    const cx = x + 9.4,
      cz = z0 + 8;
    waterColumn(zn, cx, cz, y - 12, y + 6, 1.6);
    // the culvert's narrow ledge behind the water, four metres down, the shard on it
    b.plat(cx + 2.4, y - 4, cz, 2.4, 7, { mat: 'base' });
    zn.shard(cx + 2.6, y - 2.8, cz - 1.5);
    // the culvert's own outflow throws you back up: a geyser at the ledge's end
    b.entity({ type: 'jumppad', p: [cx + 2.4, y - 3.55, cz + 2.4], s: [2, 0.9, 1.8], v: [-6.5, 17.5, 0] });
    b.decor('box', [cx + 2.4, y - 3.97, cz + 2.4], [2.2, 0.04, 2], 'hazard', { glow: 0.3 });
    b.decor('box', [cx + 2.4, y - 1.5, cz + 2.4], [1.2, 5, 1.2], 'glass', { glow: 0.15 });
    zn.detour(
      [x + 4.6, y, cz - 1.5, undefined, 0.8],
      [x + 5.9, y, cz - 1.5, undefined, 0.6],
      [cx + 2.4, y - 4, cz - 1.5, undefined, 1.2],
      [cx + 2.4, y - 4, cz + 2.4, undefined, 0.6],
      [x + 3, y, cz + 2.4, 'w', 1.6],
      [x + 1, y, cz + 5, undefined, 1.2],
    );
    zn.comms({
      id: 'c2-06-culvert',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 6], s: [12, 4, 6] },
      text: "There's a culvert behind that water. Something in it is glowing. Ride the water down.",
    });
    gaslamp(zn, x - 4.8, y, z0 + 6, 3.4, 1);
    zn.pt(0, 0, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
  }
  const s2 = descent(zn, { w: 12, ledges: 8, wallMat: 'base', ledgeMat: 'dark' });
  waterColumn(zn, s2.x + 4.2, s2.z, s2.yFoot, s2.yTop + 2, 1.2);
  c.gaps(2, 3);
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 3.4, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: true, details: [], groundPlane: false };
  return zn.close({ w: 6 });
}

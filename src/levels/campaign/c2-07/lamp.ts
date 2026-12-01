/**
 * 2-7 LIGHTHOUSE PROTOCOL — zone 2: the lamp room.
 *
 * Into the lighthouse and up its tower, ledge by ledge round the inside. The keeper's log is on his
 * desk in the lamp room. Out on the gallery the Skimmers come at you round the lantern; the second
 * mirror stands on the gallery's end, and below it the second barrier blocks the stair down.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { shaft } from '../../kit/shaft';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver } from '../c2-05/works';
import { barrier, beamRay, mirrorTower } from './beam';

const GROUND = -4;
const FIGHT = 'c2-07-gallery';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-07-b', seed: 2702, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;

  // ===== A. The lighthouse's foot ============================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, 4.8, 0, z0 + 8, 3.4, -1);
  }
  c.gaps(2, 3.2);
  c.wallChain();

  // ===== B. Up the tower ===============================================================================
  const s = shaft(zn, { w: 12, ledges: 9, wallMat: 'base', ledgeMat: 'dark' });
  void s;

  // ===== C. The lamp room and the gallery: Skimmers round the lantern =================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    const W = 24,
      D = 26;
    b.plat(x, y, z0 + D / 2, W, D);
    zn.checkpoint(z0 + 3);
    // the lantern: a great glass lamp on its plinth in the middle (cover)
    b.solid({ p: [x, y + 1.2, z0 + 12], s: [4, 2.4, 4], mat: 'dark' });
    b.decor('orb', [x, y + 4, z0 + 12], [4, 4, 4], 'glass', { glow: 0.9 });
    b.decor('box', [x, y + 6.4, z0 + 12], [4.4, 0.6, 4.4], 'dark');
    // the keeper's desk and his log
    b.decor('box', [x + 8, y + 0.75, z0 + 4], [2.4, 0.1, 1.2], 'alt');
    zn.page('c2-07-log', x + 8, y + 1, z0 + 4);
    zn.goal({ id: 'log', kind: 'pages', ids: ['c2-07-log'], optional: true, label: "Find the keeper's log" });
    zn.fight({
      id: FIGHT,
      floors: [
        {
          id: 'gallery',
          y,
          poly: [
            [x - W / 2 + 0.8, z0 + 1.5],
            [x + W / 2 - 0.8, z0 + 1.5],
            [x + W / 2 - 0.8, z0 + D - 1.5],
            [x - W / 2 + 0.8, z0 + D - 1.5],
          ],
        },
      ],
      air: airOver(x, y, z0 + D / 2, W, D, 2.6, 11),
      obstacles: [{ p: [x, y + 1.2, z0 + 12], s: [4, 2.4, 4] }],
      trigger: { p: [x, y + 2, z0 + 5], s: [W, 4, 4] },
      waves: [
        {
          spawns: [
            { kind: 'skimmer', p: [x - 6, y, z0 + 14] },
            { kind: 'skimmer', p: [x + 6, y, z0 + 18] },
          ],
        },
        {
          when: 0,
          delay: 1.2,
          spawns: [
            { kind: 'skimmer', p: [x, y, z0 + 22], hardElite: true },
            { kind: 'stalker', p: [x - 6, y, z0 + 20] },
          ],
        },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the lamp gallery' });
    zn.comms({
      id: 'c2-07-lamp',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 3], s: [W, 4, 4] },
      text: 'Lamp room. The keeper left in a hurry. His log is still open.',
    });
    zn.pt(-4, 0, z0 + 8, undefined, 1.4);
    zn.pt(-4, 0, z0 + 18, undefined, 1.4);
    zn.pt(0, 0, z0 + D - 1, undefined, 1.2);
    zn.z = z0 + D;
  }

  // ===== D. The second mirror and its barrier ========================================================
  const M2 = 'c2-07-mirror-2';
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 12, 14, 24);
    zn.checkpoint(z0 + 3);
    const cut = mirrorTower(zn, M2, x + 5, y, z0 + 7, 6);
    barrier(zn, x - 7, x + 7, y, z0 + 19, 6, M2);
    beamRay(zn, [x, y + 6, z0 - 14], [x + 5, y + 7.6, z0 + 7], M2);
    beamRay(zn, [x + 5, y + 7.6, z0 + 7], [x + 5, y + 7.6, z0 + 19], M2);
    zn.goal({ id: 'barrier-2', kind: 'custom', label: 'Turn the second mirror' });
    zn.campaign.relays ??= [];
    zn.campaign.relays.push({ all: [M2], fires: 'done:barrier-2' });
    zn.at(cut[0] - 0.2, y, cut[2] - 2, 'x', 0.8);
    zn.at(cut[0] + 0.4, y, cut[2] + 1.6, `until:${M2}`, 0.8);
    zn.at(x, y, z0 + 15, 'nx', 1.2);
    zn.at(x, y, z0 + 23, undefined, 1.2);
    zn.z = z0 + 24;
  }
  c.chute(8, 28);
  c.stairs(3, -0.6);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    gaslamp(zn, zn.x - 4.8, zn.y, z0 + 6, 3.4, 1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.3 },
    only: { rooftops: ['mast'] },
    density: 0.1,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}

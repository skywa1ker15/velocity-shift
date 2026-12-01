/**
 * 2-10 TIDEMOTHER — zone 1: the amphitheatre steps.
 *
 * The storm at its worst over the drowned amphitheatre. Down its outer stair from the street,
 * Skimmers riding the wind, to the top tier, where the pool below is moving.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, wireRun } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver } from '../c2-05/works';

const GROUND = -14;
const FIGHT = 'c2-10-steps';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-10-a', seed: 21001, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  zn.comms({
    id: 'c2-10-start',
    who: 'bram',
    on: 'zone:start',
    text: "The old amphitheatre. The pumps' heart is down in its pool. So is the storm.",
  });

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, -4.8, 0, z0 + 6, 3.4, 1);
    gaslamp(zn, 4.8, 0, z0 + 12, 3.4, -1);
  }
  c.stairs(4, -0.8);
  c.gaps(2, 3.2);
  wireRun(zn, 22, { drop: 0 });

  // ===== The landing: Skimmers out of the rain ===================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    const W = 20,
      D = 24;
    b.plat(x, y, z0 + D / 2, W, D);
    zn.checkpoint(z0 + 3);
    b.solid({ p: [x - 4, y + 0.8, z0 + 10], s: [3, 1.6, 1.4], mat: 'dark' });
    b.solid({ p: [x + 4, y + 0.8, z0 + 16], s: [1.4, 1.6, 3], mat: 'dark' });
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
      air: airOver(x, y, z0 + D / 2, W, D, 2.6, 10),
      obstacles: [
        { p: [x - 4, y + 0.8, z0 + 10], s: [3, 1.6, 1.4] },
        { p: [x + 4, y + 0.8, z0 + 16], s: [1.4, 1.6, 3] },
      ],
      trigger: { p: [x, y + 2, z0 + 4], s: [W, 4, 4] },
      waves: [
        {
          spawns: [
            { kind: 'skimmer', p: [x - 5, y, z0 + 14] },
            { kind: 'skimmer', p: [x + 5, y, z0 + 18] },
          ],
        },
        {
          when: 0,
          delay: 1.2,
          spawns: [
            { kind: 'skimmer', p: [x, y, z0 + 20], hardElite: true },
            { kind: 'stalker', p: [x, y, z0 + 18] },
          ],
        },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the landing' });
    zn.pt(-3, 0, z0 + 8, undefined, 1.4);
    zn.pt(2, 0, z0 + 18, undefined, 1.4);
    zn.pt(0, 0, z0 + D - 1, undefined, 1.2);
    zn.z = z0 + D;
  }
  c.stairs(3, -0.8);
  c.collapseRun(4);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    zn.comms({
      id: 'c2-10-see',
      who: 'kite',
      at: { p: [zn.x, zn.y + 2, z0 + 4], s: [10, 4, 3] },
      text: "I can see it. It's coiled in the pool like a drowned engine.",
    });
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}

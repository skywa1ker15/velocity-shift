/**
 * 2-4 FROZEN WAVE — zone 3: the crest.
 *
 * The way to the pump works climbs the wave's back: up the stair streets to the second stasis
 * field and its keepers, then up through the hanging wreckage under the curl. At the top the
 * route turns back on itself over the line you came up: the crest, the wave's highest point, with
 * the shard caught in its spray. Down the far side, the pump works' gate.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { giantSteps } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { debris, scene, waveFace } from './plated';

const GROUND = -26;
const FIGHT = 'c2-04-field-2';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-04-c', seed: 2403, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The stair streets ======================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    scene(zn, 'c2-04-scene-5', -3.8, 0, z0 + 10, 'table');
  }
  c.stairs(4, 0.7);
  c.wallChain();

  // ===== B. The second field: the anchor on a stopped crane ========================================
  const ANCHOR = 'c2-04-anchor-2';
  {
    const z0 = zn.z;
    const W = 24,
      D = 30;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + D / 2, W, D);
    zn.checkpoint(z0 + 3);
    const az = z0 + 13;
    b.solid({ p: [x - 6, y + 0.6, az], s: [3, 1.2, 3], mat: 'dark' });
    b.decor('box', [x - 6, y + 4, az], [0.5, 6, 0.5], 'dark');
    b.decor('box', [x - 3, y + 7, az], [7, 0.5, 0.5], 'dark');
    b.breakable('pylon', x - 4, y, az - 2.6, { id: ANCHOR, scale: 2, fires: ANCHOR, ground: y });
    b.entity({
      type: 'gravity',
      p: [x, y + 3, z0 + 24],
      s: [W - 1, 6, 10],
      scale: 0.7,
      slow: 2.2,
      until: ANCHOR,
    });
    zn.fight({
      id: FIGHT,
      floors: [
        {
          id: 'yard',
          y,
          poly: [
            [x - W / 2 + 0.6, z0 + 2],
            [x + W / 2 - 0.6, z0 + 2],
            [x + W / 2 - 0.6, z0 + 18],
            [x - W / 2 + 0.6, z0 + 18],
          ],
        },
      ],
      trigger: { p: [x, y + 2, z0 + 5], s: [W, 4, 4] },
      obstacles: [{ p: [x - 6, y + 0.6, az], s: [3, 1.2, 3] }],
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [x - 2, y, z0 + 14], asleep: true, wake: 10 },
            { kind: 'stalker', p: [x + 6, y, z0 + 12], asleep: true, wake: 10 },
            { kind: 'stalker', p: [x + 2, y, z0 + 16], from: 'hard' },
          ],
        },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Deal with the keepers' });
    zn.goal({ id: 'anchor-2', kind: 'destroy', tag: ANCHOR, count: 1, label: 'Break the anchor' });
    gaslamp(zn, x + W / 2 - 1, y, z0 + 6, 3.6, -1);
    zn.at(x, y, z0 + 6, undefined, 1.4);
    zn.at(x - 2.4, y, az - 5, 'x', 0.8);
    zn.at(x - 2.2, y, az - 2.6, `until:${ANCHOR}`, 0.8);
    zn.at(x - 1.5, y, az + 4, 'nx', 1);
    zn.at(x, y, z0 + D - 1, undefined, 1.2);
    zn.z = z0 + D;
  }

  // ===== C. Up the frozen spray to the crest ===========================================================
  // (the water stopped as it climbed the wave's back: great steps of glass to catch and climb)
  giantSteps(zn, 3, { w: 8, mat: 'glass' });
  c.stairs(3, 0.7);
  zn.checkpoint(zn.z - 2);
  {
    const z0 = zn.z;
    const x = zn.x,
      cy = zn.y;
    // the crest walk: a long slab of frozen spray, and the shard on a spur above the line, reached
    // by doubling back from the walk's far end
    debris(zn, [x, cy - 0.5, z0 + 9], [5, 1, 18], 'base', 'slab');
    zn.pt(0, 0, z0 + 3, undefined, 1);
    // (the spur: spray frozen as it rose, standing on its own column of glass, high over the line)
    b.plat(x - 4.2, cy + 1, z0 + 9, 3.4, 8, { mat: 'glass' });
    zn.shard(x - 4.2, cy + 2.1, z0 + 7);
    zn.detour(
      [x - 1.4, cy, z0 + 13, undefined, 1],
      [x - 1.6, cy, z0 + 11.5, 'j', 0.6],
      [x - 4.2, cy + 1, z0 + 9.5, undefined, 1.2],
      [x - 4.2, cy + 1, z0 + 7, undefined, 1.2],
      [x - 4.2, cy + 1, z0 + 9, undefined, 1.2],
      [x - 0.8, cy, z0 + 9.5, undefined, 1.2],
      [x - 0.6, cy, z0 + 14, undefined, 1],
    );
    zn.pt(0, 0, z0 + 17, undefined, 1);
    waveFace(zn, x - 26, x + 26, cy - 16, z0 + 30, 22, 0.35);
    zn.comms({
      id: 'c2-04-crest',
      who: 'dess',
      at: { p: [x, cy + 2, z0 + 9], s: [6, 4, 8] },
      text: "Top of the wave. From up there you can see the pump works. And how far it's spread.",
    });
    zn.z = z0 + 18;
  }
  // ===== D. Down the back of the wave to the pump works' gate =======================================
  c.chute(6, 26);
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true });
    gaslamp(zn, zn.x + 4.6, zn.y, z0 + 7, 3.6, -1);
  }
  zn.goal({
    id: 'scenes',
    kind: 'pages',
    ids: ['c2-04-scene-1', 'c2-04-scene-2', 'c2-04-scene-3', 'c2-04-scene-4', 'c2-04-scene-5'],
    optional: true,
    label: 'Find the five frozen scenes',
  });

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

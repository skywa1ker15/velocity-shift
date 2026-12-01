/**
 * 2-8 FLOOD LINE — zone 2: the stairwells.
 *
 * Over the roofs into Tallow Row, where the Still hold the stairs against the flood they let in.
 * Through them and up the long outside stair of the next block with the water on your heels;
 * the residents who stayed wave from their balconies. The shard is in a flat off the fourth
 * landing, with the water seconds behind.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, tenement } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { release, resident, tide } from './tide';

const GROUND = -4;
const FIGHT = 'c2-08-stairs';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-08-b', seed: 2802, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  // ===== A. Tallow Row: the Still hold the stair ==============================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
    gaslamp(zn, 4.8, 0, z0 + 6, 3.4, -1);
  }
  const a = arena(zn, {
    fight: FIGHT,
    w: 24,
    d: 26,
    wallH: 1.2,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -5, z: -3, w: 3, d: 1.4, h: 1.4, mat: 'dark' },
      { x: 5, z: 4, w: 1.4, d: 3, h: 1.4, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -4, z: 6, asleep: true, wake: 11 },
          { kind: 'stalker', x: 4, z: 8, asleep: true, wake: 11 },
          { kind: 'lancer', x: 0, z: 11, asleep: true, wake: 20 },
        ],
      },
      { when: 1, delay: 1.2, spawns: [{ kind: 'stalker', x: 0, z: 10, hardElite: true }] },
    ],
    line: [
      [-3, -9],
      [3, 2, undefined, 1.4],
      [0, 11, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Break through the Still on the stair' });
  zn.comms({
    id: 'c2-08-still',
    who: 'kite',
    at: { p: [a.x, a.y + 2, a.z - a.d / 2 + 2], s: [a.w, 4, 3] },
    text: 'The Still are holding the stair. They want the flood to have us.',
  });
  resident(zn, 'c2-08-res-1', a.x + a.w / 2 + 3.2, a.y, a.z + 6, -Math.PI / 2);
  b.plat(a.x + a.w / 2 + 3.2, a.y, a.z + 6, 3, 4, { mat: 'alt' });

  // ===== B. The long stair, the flood behind ============================================================
  {
    const z0 = zn.z,
      y0 = zn.y;
    lane(zn, 6, 10, { cp: true });
    release(zn, 'c2-08-surge-3', zn.x, zn.y, zn.z - 1, 10);
    c.stairs(4, 1);
    // the fourth landing: the flat with the shard, across a gap to the right
    {
      const z = zn.z - 3,
        y = zn.y;
      const fx = zn.x + 9.2;
      b.plat(fx, y, z, 5, 6, { mat: 'alt' });
      b.decor('box', [fx + 2.2, y + 1.6, z], [0.4, 3.2, 6], 'base');
      b.decor('box', [fx, y + 3.3, z], [5, 0.3, 6], 'dark');
      b.decor('orb', [fx + 1, y + 2.2, z - 2], [0.3, 0.3, 0.3], 'accent', { glow: 1 });
      zn.shard(fx, y + 1.2, z + 1);
      zn.detour([zn.x + 3, y, z - 1], [fx, y, z + 1, undefined, 0.8], [zn.x + 2, y, z + 2, undefined, 1]);
    }
    c.stairs(4, 1);
    resident(zn, 'c2-08-res-2', zn.x - 9, zn.y, zn.z - 4, Math.PI / 2);
    b.plat(zn.x - 9, zn.y, zn.z - 4, 3, 4, { mat: 'alt' });
    c.wallChain();
    tide(zn, {
      x: zn.x,
      z: (z0 + zn.z) / 2,
      w: 40,
      d: zn.z - z0 + 6,
      from: y0 - 1,
      to: zn.y - 2.5,
      on: 'c2-08-surge-3',
      speed: 0.7,
    });
    tenement(zn, {
      x: zn.x - 16,
      z0: z0,
      z1: z0 + 16,
      w: 9,
      top: zn.y + 6,
      faces: 'rsn',
      water: GROUND,
      seed: 3,
    });
    tenement(zn, {
      x: zn.x + 17,
      z0: z0 + 18,
      z1: z0 + 32,
      w: 9,
      top: zn.y + 8,
      faces: 'lsn',
      water: GROUND,
      seed: 4,
    });
  }

  // ===== C. Out over the roofs ========================================================================
  c.gaps(2, 3.4);
  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    resident(zn, 'c2-08-res-3', zn.x + 8.6, zn.y, z0 + 6, -Math.PI / 2);
    b.plat(zn.x + 8.6, zn.y, z0 + 6, 3, 4, { mat: 'alt' });
    gaslamp(zn, zn.x - 4.8, zn.y, z0 + 6, 3.4, 1);
  }
  c.stairs(3, 0.6);
  c.gaps(2, 3.4);
  lane(zn, 10, 10);
  zn.goal({ id: 'rescue', kind: 'custom', optional: true, label: 'Rescue three residents' });
  zn.campaign.relays ??= [];
  zn.campaign.relays.push({ all: ['c2-08-res-1', 'c2-08-res-2', 'c2-08-res-3'], fires: 'done:rescue' });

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

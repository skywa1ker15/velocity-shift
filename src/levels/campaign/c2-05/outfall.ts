/**
 * 2-5 PUMP WORKS — zone 3: the outfall.
 *
 * The works empty into the sea through the outfall tunnels: run them between the surges (the
 * sluices still burst on a cycle), out onto the outfall apron where a Bulwark, a Lancer and the
 * Skimmers guard the last heart. Its own relief valve is on the apron's seaward wall: cut it first
 * and the heart overloads (the optional way).
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { cageLamp, pipe } from '../../kit/machinery';
import { gaslamp, weed } from '../../kit/maren';
import { channel } from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver, heart } from './works';

const GROUND = -18;
const FIGHT = 'c2-05-apron';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-05-c', seed: 2503, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.7;

  // ===== A. The outfall tunnels: channels with surges ===============================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16, { mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
    cageLamp(zn, -5.6, 3.4, z0 + 8);
    pipe(zn, [5.4, 3.6, z0], [5.4, 3.6, z0 + 16], 0.4, 'alt');
  }
  channel(zn, 60, {
    surges: [
      { at: 18, from: 1 },
      { at: 40, from: -1 },
    ],
    debris: [{ at: 28, kind: 's' }],
  });
  zn.checkpoint(zn.z - 3);
  c.stairs(3, 0.6);
  c.wallChain();

  // ===== B. The outfall apron: the last heart's guard ===============================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 32,
    d: 34,
    wallH: 2,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -8, z: -2, w: 3, d: 3, h: 1.8, mat: 'alt' },
      { x: 8, z: 6, w: 3, d: 3, h: 1.8, mat: 'alt' },
      { x: 0, z: 12, w: 6, d: 1.4, h: 1.4, mat: 'base' },
    ],
    raised: [{ id: 'sea-wall', x: 11, z: -9, w: 7, d: 6, h: 1.5, steps: 'r', mat: 'base' }],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 6, asleep: true, wake: 12 },
          { kind: 'skimmer', x: -6, z: 8, asleep: true, wake: 16 },
          { kind: 'lancer', x: 11, z: -9, on: 'sea-wall', asleep: true, wake: 20 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: 6, z: 12 },
          { kind: 'skimmer', x: -6, z: 14, from: 'hard' },
          { kind: 'stalker', x: 0, z: 14, hardElite: true },
        ],
      },
    ],
    line: [
      [-4, -10],
      [-5, 3, undefined, 1.4],
      [2, 13, undefined, 1.4],
    ],
  });
  a.fight.air = airOver(a.x, a.y, a.z, 32, 34);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the outfall apron' });
  for (const sx of [-15, 15]) gaslamp(zn, a.x + sx, a.y, a.z + 2, 3.4, sx > 0 ? -1 : 1);
  weed(zn, a.x - 15.6, a.y + 1.6, a.z - 8, 1.2, 4);

  // ===== C. The last heart, and its relief valve ===================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 12, 18, 24, { mat: 'dark' });
    zn.checkpoint(z0 + 2.5);
    heart(zn, 'heart-3', x, y, z0 + 13);
    zn.goal({
      id: 'heart-3',
      kind: 'destroy',
      tag: 'heart-3',
      count: 1,
      label: 'Destroy the last pump heart',
    });
    // the relief valve (optional: cut it before the heart and the heart blows itself apart)
    b.decor('box', [x + 7.5, y + 1.2, z0 + 6], [0.6, 2.4, 0.6], 'dark');
    b.breakable('chain', x + 7.5, y + 1.6, z0 + 6, { id: 'valve-3', fires: 'c2-05-overload' });
    zn.goal({
      id: 'overload',
      kind: 'destroy',
      tag: 'valve',
      count: 1,
      optional: true,
      label: 'Overload the last heart with its relief valve',
    });
    zn.at(x - 2.6, y, z0 + 9.6, 'x', 0.8);
    zn.at(x - 3.2, y, z0 + 11.4, 'until:goal:heart-3', 0.8);
    zn.at(x - 4, y, z0 + 20, 'nx', 1.2);
    zn.at(x, y, z0 + 23, undefined, 1.2);
    zn.z = z0 + 24;
  }
  zn.comms({
    id: 'c2-05-done',
    who: 'dess',
    on: 'goal:heart-3',
    text: "That's all three. The water's starting to move again. Now find the drain down to the old city.",
  });
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 3.6, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.2,
    kerbs: true,
    details: ['metropolis'],
  };
  return zn.close({ w: 8 });
}

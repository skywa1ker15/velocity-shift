/**
 * 2-5 PUMP WORKS — zone 2: the valve galleries.
 *
 * Up through the works on the steam: vents in the floor blow on a cycle and throw you up to the
 * next gallery. The galleries open on the pressure court, where Skimmers hunt over the gantries and
 * Stalkers hold the floor; behind it, the second heart. The foreman's office is on the way, and his
 * note is still pinned to the board.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { cageLamp, pipe, valveWheel } from '../../kit/machinery';
import { gaslamp } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver, engineRow, heart } from './works';

const GROUND = -18;
const FIGHT = 'c2-05-court';

/** A steam vent: a grate that throws the runner up `rise` metres (with a little forward carry). */
function vent(zn: Zone, x: number, y: number, z: number, rise: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.02, z], [2.4, 0.04, 2.4], 'dark');
  for (let i = -2; i <= 2; i++) b.decor('box', [x + i * 0.45, y + 0.05, z], [0.1, 0.05, 2.2], 'alt');
  b.decor('box', [x, y + 0.03, z], [2.8, 0.02, 2.8], 'hazard', { glow: 0.25 });
  b.entity({
    type: 'jumppad',
    p: [x, y + 0.45, z],
    s: [2.2, 0.9, 2.2],
    v: [0, Math.sqrt(2 * 28 * (rise + 0.8)), 4.5],
  });
  // the plume (decoration): a pale column over it
  b.decor('box', [x, y + 2.5, z], [1.4, 5, 1.4], 'glass', { glow: 0.12 });
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-05-b', seed: 2502, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.5;

  // ===== A. The engine room ==========================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 14, 14, 28, { mat: 'dark' });
    zn.pt(0, 0, z0 + 26);
    zn.z = z0 + 28;
    engineRow(zn, -5.2, 0, z0, z0 + 26, -1);
    cageLamp(zn, 6.6, 3.6, z0 + 10);
    b.prompt([0, 1.5, z0 + 12], [12, 4, 4], 'jump', 'Steam vents throw you up. Step on as it blows');
  }

  // ===== B. Up the vents, gallery by gallery =====================================================
  for (let k = 0; k < 3; k++) {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 5, 10, 10, { mat: 'dark' });
    vent(zn, x, y, z0 + 6, 4);
    // the next gallery: four metres up, overhanging the vent's landing
    b.plat(x, y + 4, z0 + 14, 10, 8, { mat: 'dark' });
    zn.pt(0, 0, z0 + 4);
    zn.pt(0, 0, z0 + 6, undefined, 0.6);
    zn.pt(0, 4, z0 + 13, undefined, 1.2);
    zn.y = y + 4;
    zn.z = z0 + 18;
    pipe(zn, [x + 4.6, y + 1, z0], [x + 4.6, y + 1, z0 + 18], 0.3, 'alt');
    if (k === 1) {
      // the foreman's office off the middle gallery: his note on the board
      b.plat(x - 8, y + 4, z0 + 14, 6, 6, { mat: 'base' });
      b.decor('box', [x - 10.8, y + 5.6, z0 + 14], [0.1, 1.4, 2.4], 'alt');
      zn.page('c2-05-note', x - 10.6, y + 5.5, z0 + 14);
      zn.goal({
        id: 'note',
        kind: 'pages',
        ids: ['c2-05-note'],
        optional: true,
        label: "Find the foreman's note",
      });
    }
  }
  zn.checkpoint(zn.z - 3);
  c.gaps(2, 3.2);
  c.wallChain();

  // ===== C. The pressure court ====================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 34,
    wallH: 8,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: -4, w: 2.6, d: 5, h: 2, mat: 'alt' },
      { x: 7, z: 5, w: 5, d: 2.6, h: 2, mat: 'alt' },
    ],
    raised: [{ id: 'gantry', x: -10, z: 10, w: 6, d: 8, h: 1.5, steps: 'l', mat: 'dark' }],
    waves: [
      {
        spawns: [
          { kind: 'skimmer', x: -5, z: 6, asleep: true, wake: 16 },
          { kind: 'skimmer', x: 6, z: 10, asleep: true, wake: 16 },
          { kind: 'stalker', x: 0, z: 4, asleep: true, wake: 11 },
          { kind: 'stalker', x: 4, z: 9, asleep: true, wake: 11 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: 0, z: 12, hardElite: true },
          { kind: 'lancer', x: -10, z: 10, on: 'gantry' },
        ],
      },
    ],
    line: [
      [-4, -10],
      [4, 2, undefined, 1.4],
      [0, 12, undefined, 1.4],
    ],
  });
  a.fight.air = airOver(a.x, a.y, a.z, 30, 34);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the pressure court' });
  for (const sx of [-14, 14]) gaslamp(zn, a.x + sx, a.y, a.z - 10, 3.4, sx > 0 ? -1 : 1);
  valveWheel(zn, a.x + 14.4, a.y + 1.6, a.z + 4, 'x', 0.5);

  // ===== D. The second heart ======================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 11, 16, 22, { mat: 'dark' });
    zn.checkpoint(z0 + 2.5);
    heart(zn, 'heart-2', x, y, z0 + 12);
    zn.goal({
      id: 'heart-2',
      kind: 'destroy',
      tag: 'heart-2',
      count: 1,
      label: 'Destroy the second pump heart',
    });
    zn.at(x - 2.6, y, z0 + 8.6, 'x', 0.8);
    zn.at(x - 3.2, y, z0 + 10.4, 'until:goal:heart-2', 0.8);
    zn.at(x - 4, y, z0 + 18, 'nx', 1.2);
    zn.at(x, y, z0 + 21, undefined, 1.2);
    zn.z = z0 + 22;
  }
  zn.comms({
    id: 'c2-05-two',
    who: 'dess',
    on: 'goal:heart-2',
    text: 'Two down. The last one is at the outfall, where it all goes into the sea.',
  });
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x - 3.6, zn.y, z0 + 6, 3.4, 1);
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

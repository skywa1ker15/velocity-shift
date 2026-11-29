/**
 * 1-2 STATUES DON'T BLINK — zone 3: the Orchard Court.
 *
 * Down the fallen roof, over the canal by the lifting bridge, up the long steps under the last
 * arcade to the largest court: an orchard of old trees, a pergola on a terrace, two columns by the
 * gate that can be brought down across the middle, and five Stalkers in two waves. Clearing it
 * (the third court) raises the aqueduct gate, the way out of the civic quarter.
 */
import { arena, trapTopple } from '../../kit/arena';
import { aqueduct, orchardTree, pergola, planter, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { gate } from '../../kit/parts';
import { shaft } from '../../kit/shaft';
import { hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { arcaded, dressCivic, GROUND } from './civic';
import { densify } from '../../kit/density';
import { espaliers } from './setpieces';

const FIGHT = 'c1-02-orchard';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-02-c', seed: 1203, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. Down the fallen roof, over the canal ====================================================
  zn.comms({
    id: 'c1-02-last',
    who: 'dess',
    on: 'zone:start',
    text: 'The orchard is the last court. Past it is the aqueduct gate, and it is shut.',
  });
  arcaded(zn, () => {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  });
  c.chute(6, 26);
  c.drawbridge();
  zn.corner(-1, 12);
  // the water tower's lift, up to the terraces
  shaft(zn, { mode: 'lift', height: 8, w: 9 });

  // ===== B. The long steps and the last arcade ======================================================
  arcaded(zn, () => c.stairs(4));
  arcaded(zn, () =>
    hurdleRun(zn, {
      pattern: 'js',
      w: 10,
      dress: (kind, z, y) => {
        if (kind === 's') {
          b.decor('box', [zn.x - 4.2, y + 0.5, z], [0.9, 1, 0.9], 'base');
          b.decor('box', [zn.x + 4.2, y + 0.5, z], [0.9, 1, 0.9], 'base');
        } else b.decor('box', [zn.x, y + 0.84, z], [9.6, 0.08, 0.8], 'dark');
      },
    }),
  );
  espaliers(zn); // length:
  arcaded(zn, () => lane(zn, 12, 12));

  // ===== C. The Orchard Court ========================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 38,
    d: 40,
    wallH: 7,
    exitGate: `goal:${FIGHT}`,
    cover: [
      // tree boles (the crowns are overhead), low walls, a well head
      { x: -11, z: -9, w: 0.9, d: 0.9, h: 3.4, mat: 'dark' },
      { x: 11, z: -9, w: 0.9, d: 0.9, h: 3.4, mat: 'dark' },
      { x: -11, z: 4, w: 0.9, d: 0.9, h: 3.4, mat: 'dark' },
      { x: 4, z: 6, w: 0.9, d: 0.9, h: 3.4, mat: 'dark' },
      { x: -4, z: -4, w: 6, d: 1.2, h: 1.3 },
      { x: 9, z: 0, w: 1.2, d: 6, h: 1.3 },
      { x: -3, z: 12, w: 2.4, d: 2.4, h: 1.1, mat: 'base' },
    ],
    raised: [{ id: 'terrace', x: 12, z: 13, w: 10, d: 9, h: 1.5, steps: 's' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -9, z: 10, asleep: true, wake: 13 },
          { kind: 'stalker', x: 0, z: 8, asleep: true, wake: 13 },
          { kind: 'stalker', x: 12, z: 13, on: 'terrace', asleep: true, wake: 13 },
        ],
      },
      {
        // two more come off their plinths by the far wall when the first three are nearly done
        spawns: [
          { kind: 'stalker', x: -14, z: 17 },
          { kind: 'stalker', x: 2, z: 17 },
        ],
        when: 1,
        delay: 1.5,
      },
    ],
    line: [
      [-7, -16],
      [-7, 0, undefined, 1.4],
      [-6.5, 15, undefined, 1.4],
    ],
  });
  for (const [tx, tz, i] of [
    [-11, -9, 0],
    [11, -9, 1],
    [-11, 4, 2],
    [4, 6, 3],
  ] as const)
    orchardTree(zn, a.x + tx, a.y, a.z + tz, 5.4, i);
  pergola(zn, a.x + 12, a.y + 1.5, a.z + 13, 8, 7);
  // two columns by the far gate: bring them down across the middle
  trapTopple(zn, a, { id: 'orchard-col-l', x: 6, z: 17, fall: 's', h: 8 });
  trapTopple(zn, a, { id: 'orchard-col-r', x: -15.5, z: -1, fall: 'l', h: 8 });
  for (const sx of [-18.6, 18.6]) {
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z - 12, sx > 0 ? -1 : 1);
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z + 2, sx > 0 ? -1 : 1);
  }
  planter(zn, a.x - 17, a.y, a.z - 16, 1.6, 5);
  planter(zn, a.x + 17, a.y, a.z - 16, 1.6, 5);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the Orchard Court' });
  zn.goal({
    id: 'c1-02-untouched',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear a court without being hit',
  });
  zn.comms({
    id: 'c1-02-five',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Three, and two more waking. Use the columns. Bring one down across them.',
  });
  zn.comms({
    id: 'c1-02-gate',
    who: 'dess',
    on: 'goals-done',
    text: 'All three courts are clear. The aqueduct gate is lifting. Go.',
  });

  // ===== D. The aqueduct gate =========================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 13, 12, 26);
    zn.checkpoint(z0 + 3);
    // the aqueduct crosses the way; its gate fills the arch and lifts when the courts are clear
    const gz = z0 + 16;
    for (const sx of [-1, 1]) {
      b.solid({ p: [x + sx * 5.2, y + 6, gz], s: [1.6, 12, 5], mat: 'base' });
      b.decor('box', [x + sx * 5.2, y + 12.3, gz], [2.2, 0.6, 5.6], 'dark');
    }
    zn.noSupport.add(b.solid({ p: [x, y + 9, gz], s: [8.8, 6, 5], mat: 'base' }));
    b.decor('box', [x, y + 5.8, gz - 2.56], [1.4, 0.7, 0.12], 'accent', { glow: 0.8 });
    gate(zn, x, y, gz, 8.8, 6, 'z', 'goals-done');
    aqueduct(zn, x - 160, gz, x - 6, gz, y + 12, 9, 5);
    aqueduct(zn, x + 6, gz, x + 160, gz, y + 12, 9, 5);
    zn.pt(0, 0, z0 + 10, 'hold', 1.2);
    zn.pt(0, 0, z0 + 24);
    zn.z = z0 + 26;
  }

  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.5,
    details: ['expanse', 'metropolis'],
    flora: 1.3,
  };
  dressCivic(zn, { aqueduct: 0 });
  return zn.close({ w: 8, gate: false });
}

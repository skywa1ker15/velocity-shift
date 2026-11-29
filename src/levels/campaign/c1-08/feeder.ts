/**
 * 1-8 LOCKDOWN — zone 3: the Feeder Line.
 *
 * The junction is up and the power runs north to the Tower along the feeder line: a conduit
 * trench whose floor panels spark as the current goes through them (time the crossing), the old
 * gantry over the cable yard that gives way behind the runner, a slide under the fallen main, and
 * the climb up the cable pylon's footings to the Tower's door.
 */
import { arena } from '../../kit/arena';
import { lane } from '../../kit/joins';
import { cableTray, cageLamp, pipe, railing } from '../../kit/machinery';
import { giantSteps, hurdleRun, roofRun } from '../../kit/traverse';
import { sparkPanel } from '../../kit/traps';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressPumps, GROUND } from './common';

const COURT = 'c1-08-forecourt';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-08-c', seed: 1803, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c1-08-feeder',
    who: 'dess',
    on: 'zone:start',
    text: 'Power is running up the feeder line. Follow it to the Tower. Mind the panels.',
  });

  // ===== A. The conduit trench: panels that spark as the current passes =============================
  {
    const z0 = zn.z;
    const len = 46;
    // (the floor runs on behind the spawn)
    zn.z -= 6;
    lane(zn, len + 6, 9, { cp: true });
    // the trench's walls with the conduit along them, lamps, a cable tray overhead
    for (const sx of [-1, 1]) {
      b.solid({ p: [zn.x + sx * 5, zn.y + 1.4, z0 + len / 2], s: [1, 2.8, len], mat: 'base' });
      pipe(
        zn,
        [zn.x + sx * 4.3, zn.y + 0.5, z0 + 0.5],
        [zn.x + sx * 4.3, zn.y + 0.5, z0 + len - 0.5],
        0.34,
        'alt',
        3,
      );
      pipe(
        zn,
        [zn.x + sx * 4.35, zn.y + 1.4, z0 + 0.5],
        [zn.x + sx * 4.35, zn.y + 1.4, z0 + len - 0.5],
        0.2,
        'dark',
        4,
      );
      for (let k = 0; k < 4; k++) cageLamp(zn, zn.x + sx * 4.3, zn.y + 2.3, z0 + 6 + k * 11);
    }
    cableTray(zn, 'z', z0 + 1, z0 + len - 1, zn.x, zn.y + 4.4);
    for (let z = z0 + 4; z < z0 + len; z += 7)
      b.decor('box', [zn.x, zn.y + 3.6, z], [10.6, 0.3, 0.3], 'dark');
    // five bands of panels across the trench, the current running up them one after another
    for (let k = 0; k < 5; k++) {
      const z = z0 + 9 + k * 7;
      for (const sx of [-1, 0, 1])
        sparkPanel(zn, {
          id: `feeder-${k}-${sx + 1}`,
          x: zn.x + sx * 2.9,
          y: zn.y,
          z,
          w: 2.7,
          d: 2.6,
          live: 1.2,
          rest: 3.6,
          phase: k * 0.9,
        });
    }
  }

  // ===== A2. The break in the trench: the conduit leaps it, so do you ===============================
  c.doubleGap();
  // ===== B. The cable yard gantry: it gives way behind you ============================================
  c.collapseRun(6);
  {
    // the cable yard below the gantry: drums of cable, a winch house
    const z1 = zn.z;
    for (let k = 0; k < 5; k++) {
      const z = z1 - 46 + k * 8;
      b.decor('pillar', [zn.x + (k % 2 ? 9 : -9), GROUND + 1.2, z], [2.4, 1.4, 2.4], 'alt', {
        r: [Math.PI / 2, 0, 0],
      });
    }
    railing(zn, zn.x - 3.1, z1 - 41, zn.x - 3.1, z1 - 15, zn.y);
  }

  // ===== C. Under the fallen main ===================================================================
  hurdleRun(zn, {
    pattern: 'sjs',
    w: 9,
    mat: 'dark',
    dress: (kind, z, y) => {
      if (kind === 's') pipe(zn, [zn.x - 4.6, y + 1.75, z], [zn.x + 4.6, y + 1.75, z], 0.6, 'alt', 2);
      else b.decor('box', [zn.x, y + 0.85, z], [8.4, 0.1, 0.7], 'alt');
    },
  });

  // ===== C2. Over the transformer yard: along the tops of the housings =============================
  {
    const tops = roofRun(zn, 4, { w: 3.2, h: 2.2, len: 8, gap: 2.4, floorW: 10 });
    for (const [k, z] of tops.entries()) {
      // each housing: iron sides, brass bushings on top, a lamp
      b.decor('box', [zn.x, zn.y + 1.1, z], [3.4, 2.0, 7.6], 'dark');
      for (const e of [-2.4, 0, 2.4])
        b.decor('pillar', [zn.x + 1.2, zn.y + 2.5, z + e], [0.4, 0.6, 0.4], 'alt');
      if (k % 2 === 0) cageLamp(zn, zn.x - 1.9, zn.y + 1.8, z);
      for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 4.4, zn.y + 0.6, z], [1, 1.2, 6], 'base');
    }
  }
  // ===== D. Up the pylon's footings to the Tower's door =============================================
  // the pylon's footings, stepping up to its first stage
  giantSteps(zn, 3, { w: 10, depth: 6 });
  {
    const z0 = zn.z;
    // the pylon itself, rising past the steps
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.decor('box', [zn.x + 9 + sx * 2.5, zn.y + 9, z0 - 10 + sz * 2.5], [0.5, 30, 0.5], 'dark');
    for (let h = 2; h < 26; h += 4) b.decor('box', [zn.x + 9, zn.y + h, z0 - 10], [5.6, 0.25, 5.6], 'dark');
    lane(zn, 8, 10, { cp: true });
  }

  // ===== E. The Tower's forecourt: its door guarded =================================================
  const a = arena(zn, {
    fight: COURT,
    w: 22,
    d: 20,
    wallH: 6.5,
    exitGate: `goal:${COURT}`,
    cover: [
      { x: -5, z: -2, w: 1.4, d: 1.4, h: 2.6, mat: 'base' },
      { x: 5, z: 3, w: 1.4, d: 1.4, h: 2.6, mat: 'base' },
      { x: 0, z: 6, w: 5, d: 1, h: 1.1 },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 7.5, asleep: true, wake: 10 },
          { kind: 'stalker', x: -7, z: 4, asleep: true, wake: 10, hardElite: true },
          { kind: 'stalker', x: 7, z: -3, asleep: true, wake: 10 },
        ],
      },
    ],
    line: [
      [-3, -6],
      [-3, 4, undefined, 1.4],
      [0, 9, undefined, 1.4],
    ],
  });
  zn.goal({ id: COURT, kind: 'clear', fight: COURT, label: "Clear the Tower's forecourt" });
  for (const sx of [-1, 1]) {
    cageLamp(zn, a.x + sx * (a.w / 2 - 0.4), a.y + 4, a.z);
    pipe(
      zn,
      [a.x + sx * (a.w / 2 - 0.35), a.y + 0.5, a.z - 9],
      [a.x + sx * (a.w / 2 - 0.35), a.y + 0.5, a.z + 9],
      0.34,
    );
  }
  lane(zn, 10, 10);
  b.decor('box', [zn.x, zn.y + 3, zn.z + 2.2], [12, 6, 1], 'base');

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.45,
    details: ['metropolis', 'expanse'],
    flora: 0.8,
  };
  dressPumps(zn);
  return zn.close({ w: 8 });
}

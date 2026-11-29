/**
 * 1-8 LOCKDOWN — zone 1: the Pump Quarter.
 *
 * Late afternoon over Halcyon's working underside. Kite comes down off the roofs into the pump
 * quarter: a pipe gallery (slide under the mains, vault the valve housings), the sluice channel
 * crossed on the cistern walls, then the pump yard, where three guardians stand among the engines
 * (a fuel drum by the Bulwark, sparking panels across the yard) and two more come over the wall.
 * Out of the yard by the sluice stair, down to the junction's door.
 */
import { arena } from '../../kit/arena';
import { flight, lane } from '../../kit/joins';
import { cageLamp, gauge, pipe, pumpEngine, railing, valveWheel } from '../../kit/machinery';
import { descent } from '../../kit/shaft';
import { giantSteps, hurdleRun, roofRun } from '../../kit/traverse';
import { blastDrums, sparkPanel } from '../../kit/traps';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressPumps, GROUND } from './common';

const FIGHT = 'c1-08-yard';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-08-a', seed: 1801, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The roof edge over the pump quarter =====================================================
  zn.comms({
    id: 'c1-08-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The junction under the pump quarter feeds the Tower. Get there before the statues do.',
  });
  {
    const z0 = zn.z;
    // (the floor runs on behind the spawn)
    zn.z -= 6;
    lane(zn, 22, 10);
    // a parapet with a pipe along it, chimney stacks, a water tank on legs
    for (const sx of [-1, 1]) {
      b.solid({ p: [zn.x + sx * 5.3, zn.y + 0.5, z0 + 8], s: [0.6, 1, 16], mat: 'base' });
      pipe(zn, [zn.x + sx * 4.6, zn.y + 0.35, z0 + 0.5], [zn.x + sx * 4.6, zn.y + 0.35, z0 + 15.5], 0.22);
    }
    b.decor('box', [zn.x - 3.4, zn.y + 1.2, z0 + 4], [1.2, 2.4, 1.2], 'base');
    b.decor('box', [zn.x - 3.4, zn.y + 2.5, z0 + 4], [1.5, 0.3, 1.5], 'dark');
    for (const sx of [-0.7, 0.7])
      for (const sz of [-0.7, 0.7])
        b.decor('box', [zn.x + 3.2 + sx, zn.y + 1.1, z0 + 11 + sz], [0.15, 2.2, 0.15], 'dark');
    b.decor('pillar', [zn.x + 3.2, zn.y + 3, z0 + 11], [2.2, 1.8, 2.2], 'alt');
    b.breakable('crate', zn.x + 3.4, zn.y, z0 + 6, { yaw: 0.2 });
    b.breakable('crate', zn.x + 3.0, zn.y + 0.9, z0 + 6.1, { yaw: 0.6, ground: zn.y + 0.9 });
    b.breakable('barrel', zn.x - 3.6, zn.y, z0 + 13, {});
  }

  // ===== B. The pipe gallery: slide under the mains, vault the valve housings ========================
  hurdleRun(zn, {
    pattern: 'sjsj',
    w: 9,
    mat: 'dark',
    dress: (kind, z, y) => {
      if (kind === 's') {
        // a pair of mains across the gallery, on trestles
        pipe(zn, [zn.x - 4.8, y + 1.75, z - 0.35], [zn.x + 4.8, y + 1.75, z - 0.35], 0.42, 'alt', 1.6);
        pipe(zn, [zn.x - 4.8, y + 2.55, z + 0.3], [zn.x + 4.8, y + 2.55, z + 0.3], 0.28, 'alt', 1.6);
        for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 4.75, y + 1.4, z], [0.5, 2.8, 1.8], 'base');
        valveWheel(zn, zn.x + 2, y + 2.6, z - 0.95, 'z');
      } else {
        // a valve housing: iron box, a wheel on top, gauges
        b.decor('box', [zn.x, y + 0.84, z], [8.6, 0.1, 0.8], 'alt');
        valveWheel(zn, zn.x - 2.5, y + 1.1, z, 'x', 0.28);
        gauge(zn, zn.x + 1.8, y + 0.5, z - 0.32, 'z', -1, z);
      }
    },
  });
  for (let k = 0; k < 4; k++) cageLamp(zn, zn.x + (k % 2 ? 4.3 : -4.3), zn.y + 3.2, zn.z - 8 - k * 10.5);

  // ===== C. The sluice channel: run the cistern walls over the water ==================================
  {
    const z0 = zn.z;
    c.wallChain();
    // the channel under the walls: dark water between stone banks, a footbridge far off
    b.decor('box', [zn.x, GROUND + 0.6, (z0 + zn.z) / 2], [12, 0.2, zn.z - z0 - 20], 'glass', { glow: 0.15 });
    for (const sx of [-1, 1])
      pipe(
        zn,
        [zn.x + sx * 5.6, zn.y - 1.2, z0 + 12],
        [zn.x + sx * 5.6, zn.y - 1.2, zn.z - 24],
        0.3,
        'alt',
        3,
      );
  }
  // the cistern: its footings stand out of the water
  c.gaps(3, 3.2);
  // up the stacked pipe crates and along the parked pump carts, then down the loading steps
  giantSteps(zn, 2, { w: 10, depth: 5 });
  {
    const tops = roofRun(zn, 3, { w: 3, h: 2, len: 8, gap: 2.2, floorW: 10 });
    for (const z of tops) {
      // a pump cart: an iron tank on a flatbed, wheels, a hand pump
      b.decor('pillar', [zn.x, zn.y + 1.2, z], [2.6, 7.4, 2.6], 'dark', { r: [Math.PI / 2, 0, 0] });
      for (const e of [-2.6, 2.6])
        for (const sx of [-1, 1])
          b.decor('ring', [zn.x + sx * 1.55, zn.y + 0.45, z + e], [0.9, 0.2, 0.9], 'alt', {
            r: [0, 0, Math.PI / 2],
          });
      valveWheel(zn, zn.x, zn.y + 2.6, z - 2, 'x', 0.3);
    }
  }
  flight(zn, -2.4, 9, 4);
  zn.corner(1, 12);

  // ===== D. The pump yard: three guardians among the engines, two more over the wall ==================
  const a = arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 26,
    wallH: 6,
    exitGate: `goal:${FIGHT}`,
    floorMat: 'base',
    cover: [
      { x: -7, z: -3, w: 3, d: 4.4, h: 2.2, mat: 'dark' },
      { x: 7.5, z: 4, w: 3, d: 4.4, h: 2.2, mat: 'dark' },
      { x: 0, z: 9, w: 6, d: 1, h: 1.2 },
    ],
    raised: [{ id: 'walk', x: 10.5, z: -7, w: 5, d: 8, h: 1.8, steps: 'r' }],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -6, z: 3, asleep: true, wake: 11 },
          { kind: 'bulwark', x: 2, z: 6, asleep: true, wake: 11, hardElite: true },
          { kind: 'stalker', x: 10.5, z: -7, on: 'walk', asleep: true, wake: 11 },
        ],
        when: 1,
        delay: 1.5,
      },
      {
        spawns: [
          { kind: 'stalker', x: -11, z: 10 },
          { kind: 'stalker', x: 11, z: 10, hardElite: true },
        ],
      },
    ],
    line: [
      [-3, -9],
      [-3, 2, undefined, 1.4],
      [-2, 11, undefined, 1.4],
    ],
  });
  // the engines (dressing round the cover), a fuel drum by the Bulwark's post, sparking panels
  pumpEngine(zn, a.x - 7, a.y, a.z - 3, 2.6, 4, 2.2);
  pumpEngine(zn, a.x + 7.5, a.y, a.z + 4, 2.6, 4, 2.2);
  blastDrums(zn, [a.fight], { id: 'yard-drum', x: a.x + 4.2, y: a.y, z: a.z + 8.2, r: 3.6 });
  sparkPanel(zn, { id: 'yard-spark-1', x: a.x + 3, y: a.y, z: a.z - 2, w: 3, d: 2.4, phase: 0 });
  sparkPanel(zn, { id: 'yard-spark-2', x: a.x - 3.2, y: a.y, z: a.z + 6, w: 2.4, d: 3, phase: 2.2 });
  railing(zn, a.x + 8, a.z - 11, a.x + 8, a.z - 3, a.y + 1.8);
  for (const sx of [-1, 1]) {
    cageLamp(zn, a.x + sx * (a.w / 2 - 0.4), a.y + 4.2, a.z - 6);
    cageLamp(zn, a.x + sx * (a.w / 2 - 0.4), a.y + 4.2, a.z + 6);
    pipe(
      zn,
      [a.x + sx * (a.w / 2 - 0.35), a.y + 0.6, a.z - 12],
      [a.x + sx * (a.w / 2 - 0.35), a.y + 0.6, a.z + 12],
      0.3,
    );
  }
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the pump yard' });
  zn.comms({
    id: 'c1-08-drum',
    who: 'dess',
    on: `fight:${FIGHT}:clear`,
    text: 'Fuel drums. Remember those. The junction is full of them. Down the sluice stair.',
  });

  // ===== E. The overflow: slide the spillway under the sluice beams ===================================
  c.chute(6, 26);
  // ===== F. The sluice stair down to the junction's door ===============================================
  descent(zn, { ledges: 2, w: 10 });
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true });
    for (const sx of [-1, 1]) {
      b.solid({ p: [zn.x + sx * 5.4, zn.y + 2.2, z0 + 7], s: [0.8, 4.4, 14], mat: 'base' });
      pipe(zn, [zn.x + sx * 4.7, zn.y + 3.4, z0 + 0.5], [zn.x + sx * 4.7, zn.y + 3.4, z0 + 13.5], 0.3);
      cageLamp(zn, zn.x + sx * 4.6, zn.y + 2.6, z0 + 7);
    }
  }

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.4,
    details: ['metropolis', 'expanse'],
    flora: 0.8,
  };
  dressPumps(zn);
  return zn.close({ w: 8 });
}

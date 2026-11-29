/**
 * 1-9 THE LONG STAIR — zone 1: the Archive Foot.
 *
 * The Tower's archive at the end of the day: Kite comes in by the registry hall (fallen shelving
 * across it) into the foot of the hollow tower, a well lined floor to sky with a century of
 * delivery ledgers, gold light falling from its slits. The stair climbs the walls flight by
 * flight: past the first reading room (the first seal-key, on its lectern), across a flight that
 * has fallen in, onto a landing where two guardians stand, and up to where the stair stops and a
 * ledger stack on rails carries the runner across the well to the next flight. Out at the top by
 * the north door, onto the bridge to the stacks.
 */
import {
  landing,
  ledgerBlock,
  readingDesk,
  slidingStack,
  stairFlight,
  towerWell,
  type Tower,
} from '../../kit/archive';
import { lane } from '../../kit/joins';
import { hurdleRun } from '../../kit/traverse';
import { Zone, type Pt } from '../../kit/zone';
import type { LevelData } from '../../types';
import { annex, type Annex } from './annex';
import { dressTower, GROUND, LEVEL, PAGES } from './common';

const SEAL = `${LEVEL}-seal-1`;
const FIGHT = `${LEVEL}-landing`;
const FIGHT2 = `${LEVEL}-turn`;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-09-a', seed: 1901, ground: GROUND.foot });
  const b = zn.b;

  // ===== A. The registry hall: fallen shelving across it ==============================================
  zn.comms({
    id: 'c1-09-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The Tower archive. A century of ledgers, and three seal-keys to open the crown door.',
  });
  const hallZ0 = zn.z - 6;
  {
    zn.z -= 6;
    lane(zn, 14, 9);
  }
  hurdleRun(zn, {
    pattern: 'sjs',
    w: 7.6,
    mat: 'dark',
    dress: (kind, z, y) => {
      if (kind === 's') {
        // a ledger stack fallen across the hall, leaning on the far wall
        b.decor('box', [zn.x, y + 2.3, z + 0.2], [8.6, 0.25, 1.2], 'alt');
        for (let i = 0; i < 6; i++)
          b.decor(
            'box',
            [zn.x - 3.6 + i * 1.45, y + 2.62, z + 0.2],
            [1.2, 0.38, 0.9],
            i % 2 ? 'base' : 'alt',
          );
      } else {
        // a heap of ledger crates
        for (const e of [-3, -1, 1, 3]) b.decor('box', [zn.x + e, y + 0.85, z], [1.7, 0.1, 0.8], 'alt');
      }
    },
  });
  // the floor has gone through into the cellars: across on what is left of the joists
  zn.course.gaps(3, 3.2);
  {
    // the hall's walls: shelving the whole way, a reading desk in each bay, lamps
    const z1 = zn.z;
    for (const sx of [-1, 1]) {
      b.solid({ p: [zn.x + sx * 5.2, zn.y + 3, (hallZ0 + z1) / 2], s: [1, 6, z1 - hallZ0], mat: 'base' });
      for (let z = hallZ0 + 3; z < z1 - 2; z += 6) {
        ledgerBlock(zn, zn.x + sx * 4.25, zn.y, z, 0.9, 3.2, 3.6);
      }
    }
    for (let z = hallZ0 + 6; z < z1 - 6; z += 12) readingDesk(zn, zn.x + 2.6, zn.y, z, 'z');
    b.solid({ p: [zn.x, zn.y + 6.2, (hallZ0 + z1) / 2], s: [11.4, 0.4, z1 - hallZ0], mat: 'dark' });
    lane(zn, 4, 9);
  }

  // ===== B. The tower ================================================================================
  const T = towerWell(zn, {
    W: 20,
    H: 36,
    above: 34,
    holes: [
      { side: 's', at: 0, y: 0, w: 4, h: 4.4 },
      { side: 'r', at: 8.6, y: 7, w: 2.4, h: 3.2 },
      { side: 'n', at: -8.6, y: 31.5, w: 2.6, h: 3.6 },
      { side: 'r', at: -3, y: 24, w: 0.6, h: 5, slit: true },
      { side: 's', at: -5, y: 26, w: 0.6, h: 4.6, slit: true },
      { side: 'r', at: 3, y: 15, w: 0.5, h: 4, slit: true },
    ],
  });
  const P = (x: number, z: number, up: number, act?: string, r?: number): Pt => {
    const q = T.at(x, z, up);
    return [q[0], q[1], q[2], act, r];
  };
  const go = (x: number, z: number, up: number, act?: string, r?: number) => {
    const p = P(x, z, up, act, r);
    zn.at(p[0], p[1], p[2], p[3], p[4]);
  };
  const L = 8.6,
    E = 7.2,
    FW = 2.8;
  const flight = (ax: number, az: number, ay: number, bx: number, bz: number, by: number, open: 1 | -1) =>
    stairFlight(zn, T.at(ax, az, ay), T.at(bx, bz, by), FW, open);
  const corner = (sx: number, sz: number, y: number, w = FW, d = FW) =>
    landing(zn, T.x + sx * (10 - w / 2), T.y + y, T.z + sz * (10 - d / 2), w, d, [
      [-sx * (w / 2 - 0.15), -sz * (d / 2 - 0.15)],
    ]);

  // the stair: eight flights round the walls, 3.5 m each
  stairFlight(zn, T.at(L, -6, 0), T.at(L, E, 3.5), FW, -1, 'alt', T.y); // F1, the left (east) wall
  corner(1, 1, 3.5);
  flight(E, L, 3.5, -E, L, 7, -1); // F2, the far wall
  corner(-1, 1, 7);
  // F3, the right (west) wall: its middle has fallen in
  const f3 = (z: number) => 7 + ((E - z) / (E + 4)) * 3.5;
  flight(-L, E, 7, -L, 1.7, f3(1.7), 1);
  flight(-L, -1.7, f3(-1.7), -L, -4, 10.5, 1);
  for (let k = 0; k < 4; k++)
    b.decor('box', T.at(-L + (k % 2 ? 0.6 : -0.5), 1.2 - k * 0.9, 0.3 + k * 0.4), [1.2, 0.3, 0.5], 'alt');
  // the guardians' landing, in the near-right corner
  landing(zn, T.x - 7, T.y + 10.5, T.z - 7, 6, 6, [[3 - 0.15, 3 - 0.15]]);
  flight(-4, -L, 10.5, E, -L, 14, 1); // F4, the near wall
  corner(1, -1, 14);
  flight(L, -E, 14, L, E, 17.5, -1); // F5, the left wall again
  corner(1, 1, 17.5);
  // the far wall's gallery stops short; a ledger stack on rails runs on across the well
  landing(zn, T.x + 4.8, T.y + 17.5, T.z + L, 4.8, FW);
  const stack = slidingStack(zn, {
    p: T.at(0.8, L, 17.5 - 3),
    s: [3, 3, 2.7],
    slide: [-6, 0, 0],
    move: 2.6,
    hold: 2.2,
    rest: 2.6,
  });
  landing(zn, T.x - 8.35, T.y + 17.5, T.z + L, 3.3, FW);
  flight(-L, E, 17.5, -L, -E, 21, 1); // F6
  corner(-1, -1, 21);
  flight(-E, -L, 21, E, -L, 24.5, 1); // F7
  corner(1, -1, 24.5);
  flight(L, -E, 24.5, L, E, 28, -1); // F8
  corner(1, 1, 28);
  flight(E, L, 28, -E, L, 31.5, -1); // F9, the far wall again
  corner(-1, 1, 31.5);
  // checkpoints up the climb (a fall from the stair costs one flight or two, never the climb)
  const cp = (x: number, z: number, up: number, yaw: number, s: [number, number, number] = [3, 3.2, 3]) =>
    b.checkpoint(T.x + x, T.y + up, T.z + z, yaw, s);
  cp(0, -8, 0, Math.PI, [5, 4, 3]);
  cp(-L, L - 0.4, 7, 0);
  cp(-7, -7, 10.5, -Math.PI / 2, [5, 3.2, 5]);
  cp(L, L - 0.4, 17.5, -Math.PI / 2);
  cp(L, -L + 0.4, 24.5, Math.PI);

  // ----- the first reading room, behind the right wall at the second landing ----------------------------
  const RX = T.x - 10 - T.t - 3.4,
    RZ = T.z + 8.2,
    RY = T.y + 7;
  let ann: Annex | undefined;
  {
    const rw = 6.8,
      rd = 6.4,
      rt = 0.5,
      rh = 3.8;
    b.plat(RX, RY, RZ, rw, rd, { h: 0.5, mat: 'base' });
    // length: the back wall is cracked through to the strongroom, where the seal-key is now kept
    ann = annex(zn, {
      id: `${LEVEL}-strong-1`,
      back: RX - rw / 2,
      z: RZ,
      y: RY,
      wall: { t: rt, h: rh, d: rd },
      seal: SEAL,
    });
    for (const sz of [-1, 1])
      b.solid({ p: [RX, RY + rh / 2, RZ + sz * (rd / 2 + rt / 2)], s: [rw, rh, rt], mat: 'base' });
    zn.noSupport.add(
      b.solid({ p: [RX - 0.25, RY + rh + 0.2, RZ], s: [rw + 0.5, 0.4, rd + 2 * rt], mat: 'dark' }),
    );
    for (const e of [-1, 1]) ledgerBlock(zn, RX - rw / 2 + 0.5, RY, RZ + e * 2.65, 0.9, 3.2, 1);
    readingDesk(zn, RX + 1, RY, RZ - 2, 'x');
    readingDesk(zn, RX + 1, RY, RZ + 2.1, 'x', false);
    zn.page(PAGES[0], RX + 2.6, RY + 1.1, RZ + 2.4);
  }

  // ----- the guardians on their landing -----------------------------------------------------------
  zn.fight({
    id: FIGHT,
    floors: [
      {
        id: 'landing',
        y: T.y + 10.5,
        poly: [
          [T.x - 9.6, T.z - 9.6],
          [T.x - 4.4, T.z - 9.6],
          [T.x - 4.4, T.z - 4.4],
          [T.x - 9.6, T.z - 4.4],
        ],
      },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: T.at(-5.6, -8.4, 10.5), yaw: 0, asleep: true, wake: 7, hardElite: true },
          { kind: 'stalker', p: T.at(-8.4, -5.8, 10.5), yaw: Math.PI / 2, asleep: true, wake: 7 },
        ],
        when: 0,
        delay: 1.2,
      },
      {
        spawns: [
          { kind: 'stalker', p: T.at(-5.2, -5.2, 10.5) },
          { kind: 'stalker', p: T.at(-8.6, -8.6, 10.5), elite: true },
          { kind: 'stalker', p: T.at(-6.4, -8.8, 10.5), from: 'hard' },
        ],
      },
    ],
  });
  // a second pair, higher up, on the landing where the stair turns along the near wall
  zn.fight({
    id: FIGHT2,
    floors: [
      {
        id: 'landing',
        y: T.y + 21,
        poly: [
          [T.x - 9.8, T.z - 9.8],
          [T.x - 7.4, T.z - 9.8],
          [T.x - 7.4, T.z - 7.4],
          [T.x - 9.8, T.z - 7.4],
        ],
      },
      {
        id: 'flight',
        y: T.y + 21,
        poly: [
          [T.x - 7.4, T.z - 9.8],
          [T.x - 4.4, T.z - 9.8],
          [T.x - 4.4, T.z - 7.4],
          [T.x - 7.4, T.z - 7.4],
        ],
      },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: T.at(-8.6, -8.6, 21), yaw: Math.PI, asleep: true, wake: 6 },
          { kind: 'stalker', p: T.at(-6.2, -8.6, 21), yaw: Math.PI, asleep: true, wake: 6, hardElite: true },
        ],
      },
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Get past the guardians on the stair' });
  zn.goal({ id: FIGHT2, kind: 'clear', fight: FIGHT2, label: 'Get past the guardians on the stair' });
  zn.goal({ id: SEAL, kind: 'destroy', tag: SEAL, count: 1, label: 'Take the first seal-key' });
  zn.comms({
    id: 'c1-09-key1',
    who: 'dess',
    on: `goal:${SEAL}`,
    text: 'That is one. The other two are higher up. Keep climbing.',
  });

  // ===== the line ========================================================================================
  go(0, -10.6, 0, undefined, 1.2);
  go(5.5, -8.4, 0, undefined, 1.2);
  go(L, -6.2, 0, undefined, 1.1);
  go(L, E - 0.4, 3.5);
  go(L - 0.4, L - 0.4, 3.5, undefined, 1);
  go(E - 0.4, L, 3.5);
  go(-E + 0.4, L, 7);
  go(-L + 0.6, L - 0.2, 7, undefined, 1);
  // into the reading room, cut the seal over the lectern, out again
  zn.at(T.x - 10 - T.t / 2, RY, RZ + 0.4, undefined, 0.9);
  zn.at(RX + 0.6, RY, RZ + 0.2, undefined, 0.8);
  zn.detour([RX + 2.2, RY, RZ + 2.0, undefined, 0.8], [RX + 0.6, RY, RZ + 0.2, undefined, 0.8]);
  for (const p of ann!.line) zn.at(p[0], p[1], p[2], p[3], p[4]);
  zn.at(T.x - 10 - T.t / 2 + 0.2, RY, RZ, undefined, 0.9);
  go(-L, E - 0.4, 7, undefined, 1);
  // F3 and its gap
  go(-L, 3.2, f3(3.2), 'j', 0.6);
  go(-L, -2.6, f3(-2.6), undefined, 1);
  go(-L + 0.4, -4.8, 10.5, undefined, 1);
  go(-7, -7, 10.5, undefined, 1.2);
  go(-4.4, -L, 10.5, undefined, 1);
  go(E - 0.4, -L, 14);
  go(L - 0.3, -L + 0.3, 14, undefined, 1);
  go(L, -E + 0.4, 14);
  go(L, E - 0.4, 17.5);
  go(L - 0.3, L - 0.2, 17.5, undefined, 1);
  // the stack: wait for it at the gallery's end, ride it across, step off
  go(3.0, L, 17.5, 'w', 0.6);
  go(0.8, L, 17.5, 'w', 0.6);
  go(-5.2, L, 17.5, undefined, 0.7);
  go(-L, L - 0.2, 17.5, undefined, 1);
  go(-L, E - 0.4, 17.5);
  go(-L, -E + 0.4, 21);
  go(-L + 0.3, -L + 0.3, 21, undefined, 1);
  go(-E + 0.4, -L, 21);
  go(E - 0.4, -L, 24.5);
  go(L - 0.3, -L + 0.3, 24.5, undefined, 1);
  go(L, -E + 0.4, 24.5);
  go(L, E - 0.4, 28);
  go(L - 0.4, L - 0.4, 28, undefined, 1);
  go(E - 0.4, L, 28);
  go(-E + 0.4, L, 31.5);
  go(-L, L, 31.5, undefined, 1);
  void stack;

  // ===== C. Out by the north door onto the bridge =========================================================
  zn.x = T.x - L;
  zn.y = T.y + 31.5;
  {
    const z0 = zn.z;
    lane(zn, 8, 4.4, { cp: true });
    for (const sx of [-1, 1]) {
      b.decor('box', [zn.x + sx * 2.3, zn.y + 0.55, z0 + 4], [0.25, 1.1, 8], 'base');
      for (let z = z0 + 1; z < z0 + 8; z += 2.2)
        b.decor('box', [zn.x + sx * 2.3, zn.y + 1.2, z], [0.4, 0.2, 0.4], 'dark');
    }
  }
  // the old timber bridge: its planks give way behind the runner
  zn.course.collapseRun(4);
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.3,
    details: ['metropolis'],
    flora: 0.4,
  };
  dressTower(zn, 2);
  return zn.close({ w: 4 });
}

export type { Tower };

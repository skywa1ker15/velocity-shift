/**
 * 1-9 THE LONG STAIR — zone 4: the Crown Stair.
 *
 * The top of the archive, under the crown. The third reading room is off the east wall; the crown
 * door in the north wall is barred, and a Bulwark stands guard in front of it with two Stalkers on
 * their plinths. In the north-west corner the old lift shaft comes up through the floor: its car
 * stuck between floors, its gate jammed. The only way into the car is down the shaft from above,
 * from the landing the stair reaches: onto its roof, in through the hatch. Inside, the shard; the
 * gate gives from inside. Through the crown door the crown stair climbs on to the top.
 */
import {
  holedWall,
  landing,
  ledgerBlock,
  liftCar,
  readingDesk,
  stairFlight,
  towerWell,
} from '../../kit/archive';
import { lane } from '../../kit/joins';
import { gate } from '../../kit/parts';
import { giantSteps, roofRun } from '../../kit/traverse';
import { Zone, type Pt } from '../../kit/zone';
import type { LevelData } from '../../types';
import { annex, type Annex } from './annex';
import { dressTower, GROUND, LEVEL, OPT_LEDGERS, PAGES } from './common';

const SEAL = `${LEVEL}-seal-3`;
const GUARD = `${LEVEL}-guard`;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-09-d', seed: 1903, ground: GROUND.crown });
  const b = zn.b;

  // ===== A. The last bridge: broken in the middle ====================================================
  {
    zn.z -= 6;
    const z0 = zn.z;
    zn.at(zn.x, zn.y, z0 + 7);
    lane(zn, 10, 4.4, { cp: true });
    for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 2.3, zn.y + 0.55, z0 + 5], [0.25, 1.1, 10], 'base');
  }
  zn.course.doubleGap();
  lane(zn, 6, 6);

  // ===== B. Under the crown ==========================================================================
  const T = towerWell(zn, {
    W: 20,
    H: 14,
    above: 22,
    holes: [
      { side: 's', at: 0, y: 0, w: 4, h: 4.4 },
      { side: 'r', at: -4.4, y: 0, w: 2.4, h: 3.2 },
      { side: 'n', at: 4, y: 0, w: 3, h: 4.2 },
      { side: 'r', at: -3, y: 6, w: 0.6, h: 5, slit: true },
      { side: 'n', at: -1.5, y: 7, w: 0.6, h: 5, slit: true },
    ],
    shelves: 10,
  });
  const P = (x: number, z: number, up: number, act?: string, r?: number): Pt => {
    const q = T.at(x, z, up);
    return [q[0], q[1], q[2], act, r];
  };
  const go = (x: number, z: number, up: number, act?: string, r?: number) => {
    const p = P(x, z, up, act, r);
    zn.at(p[0], p[1], p[2], p[3], p[4]);
  };

  // ----- the lift shaft in the north-west corner, its car stuck between floors ------------------------
  const CX = -7.2,
    CZ = 7.2,
    CY = 1.2,
    CW = 5.6,
    CH = 3.2;
  {
    // the shaft's own two walls (the tower's walls are its other two), rising to the upper landing
    const sh = 9;
    holedWall(zn, 'x', T.z + 4.2, T.x - 10, T.x - 4.4, T.y, sh, 0.4, [
      { u: T.x + CX, y: CY, w: 1.9, h: 2.3 },
    ]);
    b.solid({ p: T.at(-4.2, 7.1, sh / 2), s: [0.4, sh, 5.8], mat: 'base' });
    // the jammed gate in the shaft's south wall, level with the car's floor: it gives from inside
    // (the wall is cut round it; the gate is the only thing in the opening)
  }
  liftCar(zn, T.x + CX, T.y + CY, T.z + CZ, CW, CH, 's');
  // (on the floor of the car by its gate: whoever leaves by the gate passes it)
  zn.shard(T.x + CX, T.y + CY + 0.9, T.z + 5.6);
  // ----- the stair up to the shaft's top: the left wall, then along the far wall ------------------
  const L = 8.6,
    FW = 2.8;
  stairFlight(zn, T.at(L, -7.2, 0), T.at(L, 4, 4.5), FW, -1, 'alt', T.y);
  landing(zn, T.x + L, T.y + 4.5, T.z + 7, FW, 6, [[-1.25, -2.85]]);
  stairFlight(zn, T.at(7.2, L, 4.5), T.at(-1.2, L, 9), FW, -1);
  // the upper landing beside the shaft, level with its walls' tops
  landing(zn, T.x - 2.6, T.y + 9, T.z + L, 2.8, FW, [[-1.25, -1.25]]);
  zn.page(PAGES[2], T.x - 2.4, T.y + 10.1, T.z + 7.8);

  // ----- the third reading room, behind the right wall ------------------------------------------------
  const RX = T.x - 10 - T.t - 3,
    RZ = T.z - 4.4,
    RY = T.y;
  let ann: Annex | undefined;
  {
    const rw = 6,
      rd = 6,
      rt = 0.5,
      rh = 3.8;
    b.plat(RX, RY, RZ, rw, rd, { h: 1, mat: 'base' });
    // length: the back wall is cracked through to the strongroom, where the seal-key is now kept
    ann = annex(zn, {
      id: `${LEVEL}-strong-3`,
      back: RX - rw / 2,
      z: RZ,
      y: RY,
      wall: { t: rt, h: rh, d: rd },
      seal: SEAL,
    });
    for (const sz of [-1, 1])
      b.solid({ p: [RX, RY + rh / 2, RZ + sz * (rd / 2 + rt / 2)], s: [rw, rh, rt], mat: 'base' });
    zn.noSupport.add(
      b.solid({ p: [RX - 0.25, RY + rh + 0.2, RZ], s: [rw + rt, 0.4, rd + 2 * rt], mat: 'dark' }),
    );
    for (const e of [-1, 1]) ledgerBlock(zn, RX - 2.3, RY, RZ + e * 2.5, 0.9, 3.2, 0.9);
    readingDesk(zn, RX + 0.8, RY, RZ + 1.8, 'x');
  }

  // ----- the guard on the crown door ----------------------------------------------------------------
  zn.fight({
    id: GUARD,
    floors: [
      {
        id: 'hall',
        y: T.y,
        poly: [
          [T.x - 3.4, T.z - 9.4],
          [T.x + 6.8, T.z - 9.4],
          [T.x + 6.8, T.z + 9.4],
          [T.x - 3.4, T.z + 9.4],
        ],
      },
      {
        id: 'west',
        y: T.y,
        poly: [
          [T.x - 9.4, T.z - 9.4],
          [T.x - 3, T.z - 9.4],
          [T.x - 3, T.z + 3.8],
          [T.x - 9.4, T.z + 3.8],
        ],
      },
    ],
    trigger: { p: T.at(3, 4.5, 2), s: [8, 4, 5] },
    waves: [
      {
        spawns: [
          { kind: 'bulwark', p: T.at(4, 6.8, 0), yaw: 0, elite: true, asleep: true, wake: 3.5 },
          { kind: 'stalker', p: T.at(0, 3.6, 0), yaw: 0, asleep: true, wake: 4.5 },
          { kind: 'stalker', p: T.at(3.6, 1.4, 0), yaw: 0, asleep: true, wake: 4.5 },
        ],
        when: 1,
        delay: 1.2,
      },
      {
        spawns: [
          { kind: 'stalker', p: T.at(-6.5, -4, 0), hardElite: true },
          { kind: 'stalker', p: T.at(5.5, -5, 0) },
          { kind: 'stalker', p: T.at(0, -6, 0), from: 'hard' },
        ],
        when: 0,
        delay: 1,
      },
      {
        spawns: [
          { kind: 'stalker', p: T.at(-2, 8.5, 0), elite: true },
          { kind: 'stalker', p: T.at(6, 8.5, 0) },
        ],
      },
    ],
    barriers: [{ p: T.at(0, -10 - T.t / 2, 2.2), s: [4, 4.4, T.t] }],
  });
  // plinths where the two Stalkers stood, the crown door's frame, its bar
  for (const [x, z] of [
    [0, 3.6],
    [3.6, 1.4],
  ])
    b.decor('box', T.at(x, z, 0.05), [1.4, 0.1, 1.4], 'dark');
  gate(zn, T.x + 4, T.y, T.z + 10 + T.t / 2, 3, 4.2, 'z', 'goals-done');
  zn.goal({ id: SEAL, kind: 'destroy', tag: SEAL, count: 1, label: 'Take the third seal-key' });
  zn.goal({ id: GUARD, kind: 'clear', fight: GUARD, label: 'Get past the guard on the crown door' });
  zn.goal({ id: OPT_LEDGERS, kind: 'pages', ids: PAGES, optional: true, label: 'Find the ledger pages' });
  zn.comms({
    id: 'c1-09-guard',
    who: 'dess',
    at: { p: T.at(0, -9, 2), s: [5, 4, 3] },
    text: 'A Bulwark on the crown door. Of course there is.',
  });
  zn.comms({
    id: 'c1-09-crown',
    who: 'dess',
    on: 'goals-done',
    text: 'Three keys. The crown door is open. The relay is at the very top.',
  });
  // the car's gate (inside the shaft's south wall, at the car's door): it gives when the shard is taken
  gate(zn, T.x + CX, T.y + CY, T.z + 4.2, 1.9, 2.3, 'z', 'shard');

  // ===== the line ======================================================================================
  go(0, -10.6, 0, undefined, 1.2);
  // the shard route: up the stair, onto the upper landing, down the shaft onto the car, in by the
  // hatch, the shard; out by the gate, which has given
  zn.detour(
    P(5.6, -8, 0, undefined, 1),
    P(L, -7, 0, undefined, 1),
    P(L, 3.6, 4.5, undefined, 1),
    P(L - 0.3, L - 0.2, 4.5, undefined, 1),
    P(6.8, L, 4.5, undefined, 1),
    P(-0.8, L, 9, undefined, 1),
    P(-2.6, 7.9, 9, undefined, 0.8),
    P(-4.6, 7.9, 9, undefined, 0.6),
    P(-6.2, 7.9, CY + CH + 0.3, undefined, 0.6),
    P(CX, CZ, CY, undefined, 0.35),
    P(CX, 5.4, CY, undefined, 0.6),
    P(CX, 2.6, 0, undefined, 0.9),
    P(-2, -1, 0, undefined, 1.2),
  );
  // the reading room, then the guard
  go(-5.5, -6.5, 0, undefined, 1.2);
  go(-9.6, RZ - T.z, 0, undefined, 0.9);
  zn.at(T.x - 10 - T.t - 0.6, RY, RZ - 0.6, undefined, 0.8);
  for (const p of ann!.line) zn.at(p[0], p[1], p[2], p[3], p[4]);
  zn.at(T.x - 10 - T.t / 2, RY, RZ, undefined, 0.9);
  go(-3, -3, 0, undefined, 1.2);
  go(4, 0, 0, 'hold', 1.4);
  go(4, 9.2, 0, undefined, 1);
  b.checkpoint(T.x, T.y, T.z - 8.4, Math.PI, [5, 4, 3]);
  b.checkpoint(T.x - 8.6, T.y, T.z - 4.4, Math.PI / 2, [2.4, 3.6, 3]);

  // ===== C. The crown stair: up the last of the tower to the relay's platform ==========================
  zn.x = T.x + 4;
  zn.y = T.y;
  lane(zn, 8, 5, { cp: true });
  giantSteps(zn, 3, { w: 6, depth: 5 });
  // along the bell frames on the crown's shoulder, then the last steps to the relay platform
  {
    // length: (the shoulder's leads are wide: a runner carrying a lot of speed by now lands on them)
    const tops = roofRun(zn, 3, { w: 2.6, h: 2, len: 7, gap: 2.4, floorW: 14 });
    for (const z of tops) {
      for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 1.6, zn.y + 3.4, z], [0.3, 3, 0.3], 'dark');
      b.decor('box', [zn.x, zn.y + 4.9, z], [3.6, 0.3, 0.4], 'dark');
      b.decor('orb', [zn.x, zn.y + 3.7, z], [1.3, 1.5, 1.3], 'accent', { glow: 0.3 });
    }
  }
  giantSteps(zn, 2, { w: 14, depth: 5 });
  lane(zn, 10, 14);
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.2,
    flora: 0.2,
  };
  dressTower(zn, 64);
  return zn.close({ w: 6 });
}

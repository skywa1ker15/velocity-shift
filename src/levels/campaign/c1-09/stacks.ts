/**
 * 1-9 THE LONG STAIR — zone 2: the Stacks.
 *
 * Halfway up, the tower's floor is the stacks: rows of ledger shelving on rails that still slide
 * shut and open on their own, and anything caught between two closing stacks is crushed. Two
 * pairs of guardians patrol the aisles along the walls, walking their rounds; the stacks hide a
 * runner who crosses the rows at the right moment, or the pairs can be fought. Past the rows, the
 * second reading room and its seal-key; then up, either on the ledger lift (a stack that rises to
 * the gallery and sinks back) or by the broken goods-lift shaft behind the north wall, the quick
 * way, a climb of maintenance ledges.
 */
import type { FightDef } from '../../../campaign/contract';
import {
  landing,
  ledgerBlock,
  lectern,
  liftClimb,
  readingDesk,
  slidingStack,
  towerWell,
} from '../../kit/archive';
import { lane } from '../../kit/joins';
import { hurdleRun } from '../../kit/traverse';
import { Zone, type Pt } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressTower, GROUND, LEVEL, OPT_UNSEEN, PAGES } from './common';

const SEAL = `${LEVEL}-seal-2`;
const PAT_W = `${LEVEL}-patrol-w`;
const PAT_E = `${LEVEL}-patrol-e`;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-09-b', seed: 1902, ground: GROUND.stacks });
  const b = zn.b;

  zn.comms({
    id: 'c1-09-stacks',
    who: 'dess',
    on: 'zone:start',
    text: 'The stacks still move on their own. Do not get caught between two of them.',
  });
  // ===== A. The bridge in ============================================================================
  {
    zn.z -= 6;
    const z0 = zn.z;
    lane(zn, 10, 4.4, { cp: true });
    for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 2.3, zn.y + 0.55, z0 + 5], [0.25, 1.1, 10], 'base');
  }
  // the bridge's far half is heaped with ledger crates fallen from a hoist: over and under
  hurdleRun(zn, {
    pattern: 'jsj',
    w: 5,
    mat: 'alt',
    dress: (kind, z, y) => {
      if (kind === 's') b.decor('box', [zn.x, y + 2.6, z], [5.6, 0.4, 0.5], 'dark');
      else b.decor('box', [zn.x, y + 0.85, z], [4.2, 0.1, 0.7], 'dark');
    },
  });

  // ===== B. The stacks floor ===========================================================================
  const T = towerWell(zn, {
    W: 20,
    H: 16,
    above: 40,
    floor: false,
    holes: [
      { side: 's', at: 0, y: 0, w: 4, h: 4.4 },
      { side: 'n', at: 3.5, y: 0, w: 2.4, h: 3.2 },
      { side: 'n', at: -6, y: 0, w: 3, h: 3.6 },
      { side: 'n', at: -2.7, y: 10, w: 2.2, h: 3.4 },
      { side: 'n', at: 2, y: 10, w: 2.6, h: 3.6 },
      { side: 'r', at: -4, y: 9, w: 0.6, h: 5, slit: true },
      { side: 'l', at: 3, y: 10, w: 0.6, h: 4.4, slit: true },
    ],
    shelves: 9,
  });
  const P = (x: number, z: number, up: number, act?: string, r?: number): Pt => {
    const q = T.at(x, z, up);
    return [q[0], q[1], q[2], act, r];
  };
  const go = (x: number, z: number, up: number, act?: string, r?: number) => {
    const p = P(x, z, up, act, r);
    zn.at(p[0], p[1], p[2], p[3], p[4]);
  };
  // the floor; the ledger lift stands on it in the north-east corner
  const LX = 6,
    LZ = 8.5,
    LW = 2.6;
  b.plat(T.x, T.y, T.z, 20 + 2 * T.t, 20 + 2 * T.t, { h: 1, mat: 'base' });

  // ----- the rows: pairs of stacks that slide shut across the middle and open again ---------------------
  const rows: { z: number; id: string }[] = [];
  const CYCLE = { move: 1.0, hold: 1.4, rest: 3.0 };
  for (const [k, rz] of [-4, 0, 4].entries()) {
    let first = '';
    for (const sx of [-1, 1]) {
      const st = slidingStack(zn, {
        p: T.at(sx * 4.1, rz, 0),
        s: [5.8, 3.2, 2.2],
        slide: [-sx * 1.2, 0, 0],
        ...CYCLE,
        delay: k * 1.4,
      });
      if (!first) first = st.id;
    }
    rows.push({ z: rz, id: first });
  }
  // fixed stacks against the walls at the rows' ends, and along the north aisle
  for (const rz of [-4, 0, 4])
    for (const sx of [-1, 1]) b.decor('box', T.at(sx * 7.05, rz, 0.02), [0.1, 0.04, 2.2], 'dark');
  ledgerBlock(zn, T.x - 9, T.y, T.z + 8.2, 1.6, 3, 3);
  // screens of fixed stacks: either side of the way in from the door, and at the north aisle's
  // ends (the side aisles cannot see down them)
  for (const sx of [-1, 1]) {
    ledgerBlock(zn, T.x + sx * 4.4, T.y, T.z - 8.25, 4.4, 3.2, 1.5);
    ledgerBlock(zn, T.x + sx * 6.1, T.y, T.z + 6.2, 2.2, 3.2, 1.6);
  }
  readingDesk(zn, T.x - 1, T.y, T.z + 7.4, 'x');

  // ----- the patrols: a pair down each side aisle, walking their rounds -------------------------------
  const strips: FightDef['floors'] = [
    { id: 'west', y: T.y, poly: rect(T.x - 9.4, T.z - 9.4, T.x - 7.2, T.z + 6) },
    { id: 'east', y: T.y, poly: rect(T.x + 7.2, T.z - 9.4, T.x + 9.4, T.z + 6) },
    // (the aisles between the rows, where the pairs can follow a runner they have seen)
    { id: 'aisle-s', y: T.y, poly: rect(T.x - 9.4, T.z - 2.8, T.x + 9.4, T.z - 1.2) },
    { id: 'aisle-n', y: T.y, poly: rect(T.x - 9.4, T.z + 1.2, T.x + 9.4, T.z + 2.8) },
  ];
  const pair = (id: string, sx: number, phase: number) => {
    const xs = T.x + sx * 8.3;
    const round: [number, number, number][] = [
      [xs, T.y, T.z + 5],
      [xs, T.y, T.z - 8],
    ];
    zn.fight({
      id,
      floors: strips,
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [xs, T.y, T.z + 5 - phase], yaw: 0, patrol: round },
            { kind: 'stalker', p: [xs, T.y, T.z + 3.6 - phase], yaw: 0, patrol: round, hardElite: true },
          ],
        },
      ],
    });
  };
  pair(PAT_W, -1, 0);
  pair(PAT_E, 1, 6);
  zn.goal({
    id: OPT_UNSEEN,
    kind: 'unseen',
    fights: [PAT_W, PAT_E],
    p: T.at(3.5, 8.6, 1.5),
    s: [3, 3, 2.4],
    optional: true,
    label: 'Pass every patrol unseen',
  });
  zn.comms({
    id: 'c1-09-pairs',
    who: 'dess',
    on: `fight:${PAT_W}:start`,
    text: 'Pairs on patrol. Stay behind the stacks and they never need to know.',
  });

  // ----- the second reading room, behind the north wall ----------------------------------------------
  const RX = T.x + 3.5,
    RZ = T.z + 10 + T.t + 2.8,
    RY = T.y;
  {
    const rw = 6,
      rd = 5.6,
      rt = 0.5,
      rh = 3.8;
    b.plat(RX, RY, RZ, rw, rd, { h: 1, mat: 'base' });
    b.solid({ p: [RX, RY + rh / 2, RZ + rd / 2 + rt / 2], s: [rw + 2 * rt, rh, rt], mat: 'base' });
    for (const sx of [-1, 1])
      b.solid({ p: [RX + sx * (rw / 2 + rt / 2), RY + rh / 2, RZ], s: [rt, rh, rd], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [RX, RY + rh + 0.2, RZ], s: [rw + 2 * rt, 0.4, rd + rt], mat: 'dark' }));
    ledgerBlock(zn, RX - 2.3, RY, RZ, 0.9, 3.2, 4);
    readingDesk(zn, RX + 1.5, RY, RZ - 1.2, 'z');
    lectern(zn, RX, RY, RZ + 1.6);
    b.breakable('seal', RX, RY, RZ + 1.6, { id: SEAL });
  }
  zn.goal({ id: SEAL, kind: 'destroy', tag: SEAL, count: 1, label: 'Take the second seal-key' });

  // ----- the ledger lift (the long way up) -------------------------------------------------------------
  const lift = slidingStack(zn, {
    p: T.at(LX, LZ, 0.02),
    s: [LW - 0.1, 1.18, LW - 0.1],
    slide: [0, 8.8, 0],
    move: 3.4,
    hold: 2.4,
    rest: 3.2,
  });
  // the north gallery at the top, and the way out
  landing(zn, T.x + 0.15, T.y + 10, T.z + 8.8, 9.1, 2.4, [[-4.4, -1.05]]);

  // ----- the goods-lift shaft behind the north wall (the quick way up) -------------------------------
  const SX = T.x - 6,
    SW = 9,
    SZ = T.z + 10 + T.t + SW / 2;
  {
    const H = 16;
    b.plat(SX, T.y, SZ, SW + 1, SW, { h: 1, mat: 'base' });
    b.solid({ p: [SX - SW / 2 - 0.4, T.y + H / 2, SZ], s: [0.8, H, SW], mat: 'base' });
    b.solid({ p: [SX + SW / 2 + 0.4, T.y + H / 2, SZ], s: [0.8, H, SW], mat: 'base' });
    b.solid({ p: [SX, T.y + H / 2, SZ + SW / 2 + 0.4], s: [SW + 1.6, H, 0.8], mat: 'base' });
  }

  // ===== the line ======================================================================================
  go(0, -10.6, 0, undefined, 1.2);
  // through the middle of each row while it is open (with time to spare before it shuts): the
  // wait is at the waypoint before the row
  const row = (k: number) => `phase:${rows[k].id}:3.45:4.6`;
  const crossRows = (from = 0) => {
    if (from <= 0) go(0, -6.6, 0, row(0), 0.6);
    if (from <= 1) go(0, -2.0, 0, row(1), 0.6);
    go(0, 2.0, 0, row(2), 0.6);
    go(0, 6.4, 0, undefined, 0.8);
  };
  const readingRoom = () => {
    go(3.5, 8.6, 0, undefined, 0.9);
    zn.at(RX, RY, T.z + 10 + T.t + 0.6, 'x', 0.8);
    zn.at(RX, RY, RZ + 0.4, undefined, 0.7);
    zn.at(RX, RY, T.z + 10 + T.t / 2, 'nx', 0.9);
  };
  // the main line takes the patrols on, then crosses, the room, and rides the lift; the shard route
  // slips past them unseen, takes the key, goes back for them, and climbs the shaft
  const fights: Pt[] = [
    P(0, -6.6, 0, row(0), 0.6),
    P(0, -2.0, 0, undefined, 0.8),
    P(-7.6, -2.0, 0, `until:fight:${PAT_W}:start`, 1),
    P(-2, -2.0, 0, undefined, 1),
    P(7.6, -2.0, 0, `until:fight:${PAT_E}:start`, 1),
  ];
  const sneak: Pt[] = [];
  {
    // (built once to read its waypoints, then dropped from the main line)
    const n = zn.course.bot.length;
    crossRows();
    readingRoom();
    sneak.push(...(zn.course.bot.splice(n) as Pt[]));
  }
  const shaft: Pt[] = [];
  {
    const n = zn.course.bot.length;
    zn.at(SX, T.y, T.z + 10 + T.t / 2, undefined, 0.9);
    const climb = liftClimb(zn, SX, SZ, T.y, SW, 5);
    // a ledger page left on a ledge by whoever last came this way
    const l2 = climb.ledges[2];
    zn.page(PAGES[1], l2.x, l2.y + 1.1, l2.z);
    zn.at(T.x - 2.7, T.y + 10, T.z + 10 + T.t / 2, undefined, 0.9);
    shaft.push(...(zn.course.bot.splice(n) as Pt[]));
  }
  zn.alternative(
    [
      ...sneak,
      // back for the pairs, from behind: the west pair from the north aisle, the east one across
      // the south aisle, then back through the rows
      P(0, 8.2, 0, undefined, 1),
      P(-8.3, 8.4, 0, undefined, 1),
      P(-8.3, 6.6, 0, `until:fight:${PAT_W}:start`, 1),
      P(-8.3, -2.0, 0, undefined, 1),
      P(7.6, -2.0, 0, `until:fight:${PAT_E}:start`, 1),
      P(0, -2.0, 0, row(1), 0.6),
      P(0, 2.0, 0, row(2), 0.6),
      P(0, 6.4, 0, undefined, 0.8),
      P(-6, 8.8, 0, undefined, 1),
      ...shaft,
      P(0.8, 8.8, 10, undefined, 1),
    ],
    () => {
      for (const p of fights) zn.at(p[0], p[1], p[2], p[3], p[4]);
      crossRows(1);
      readingRoom();
      // the ledger lift: onto it at the floor, up with it, off onto the gallery
      go(LX - 3.4, LZ, 0, 'w2', 0.6);
      go(LX - 2.1, LZ, 0, 'j', 0.6);
      go(LX, LZ, 1.2, 'w', 0.6);
      go(LX, LZ, 10, undefined, 0.5);
      go(LX - 2, LZ + 0.3, 10, undefined, 0.8);
      go(0.8, 8.8, 10, undefined, 1);
    },
  );
  void lift;
  go(2, 9.6, 10, undefined, 0.9);
  // checkpoints: in at the door, at the reading room, at the top
  b.checkpoint(T.x, T.y, T.z - 8.4, Math.PI, [5, 4, 3]);
  b.checkpoint(T.x + 3.5, T.y, T.z + 8, Math.PI, [3, 4, 2.4]);
  b.checkpoint(T.x + 1, T.y + 10, T.z + 8.8, Math.PI, [6, 3, 2.4]);

  // ===== C. Out across the bridge to the crown stair ====================================================
  zn.x = T.x + 2;
  zn.y = T.y + 10;
  {
    const z0 = zn.z;
    lane(zn, 12, 4.4, { cp: true });
    for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 2.3, zn.y + 0.55, z0 + 6], [0.25, 1.1, 12], 'base');
  }
  // round the outside of the next stage: its buttresses are the way, one wall after another
  zn.course.wallChain();
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.2,
    flora: 0.2,
  };
  dressTower(zn, 34);
  return zn.close({ w: 4 });
}

const rect = (x0: number, z0: number, x1: number, z1: number): [number, number][] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

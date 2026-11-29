/**
 * 1-8 LOCKDOWN — zone 2: the Junction Hall.
 *
 * The junction that feeds the Tower: a twelve-sided machine hall, humming, lit by its core. Dess
 * needs four minutes to reboot it, and everything that has woken in the quarter comes for the
 * core. Four waves, each its own fight (a death restarts only the running one): a Stalker rush, a
 * Bulwark push, then (after the core vents, its floor plate sinking into the pit for a few seconds
 * and showing what lies under it) a bigger rush and a mixed last wave. The room fights back if the
 * runner lets it: fuel drums by the side doors, a crane's load over the north door, steam grates on
 * the way in from the side doors, sparking panels on a cycle, and three coolant lines that repair
 * the core when cut.
 */
import type { EnemySpawn, FightDef } from '../../../campaign/contract';
import { at, junctionHall } from '../../kit/junction';
import { cageLamp, gauge, pipe, pumpEngine, valveWheel } from '../../kit/machinery';
import { lane } from '../../kit/joins';
import { blastDrums, craneDrop, sparkPanel, steamGrate } from '../../kit/traps';
import { Zone, type Pt } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressPumps, GROUND, LEVEL, OPT_CORE, OPT_TRAPS } from './common';

export const HALL_ID = LEVEL;
export const WAVES = [1, 2, 3, 4].map((n) => `${LEVEL}-w${n}`);

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-08-b', seed: 1802, ground: GROUND });
  const b = zn.b;

  // ===== A. The vestibule: valve wall, gauges, the hum through the door ============================
  zn.comms({
    id: 'c1-08-junction',
    who: 'dess',
    on: 'zone:start',
    text: 'That is the junction core. Four minutes to reboot. Everything that wakes will come for it.',
  });
  {
    const z0 = zn.z,
      L = 22;
    // (the floor runs on behind the spawn)
    zn.z -= 6;
    zn.at(zn.x, zn.y, z0 + 1);
    lane(zn, L + 6, 9);
    for (const sx of [-1, 1]) {
      // the valve gallery's walls: valve banks and gauges under a cable run, lamps between
      b.solid({ p: [zn.x + sx * 5, zn.y + 2.6, z0 + L / 2], s: [1, 5.2, L], mat: 'base' });
      pipe(zn, [zn.x + sx * 4.3, zn.y + 1.2, z0 + 0.5], [zn.x + sx * 4.3, zn.y + 1.2, z0 + L - 0.5], 0.2);
      pipe(
        zn,
        [zn.x + sx * 4.3, zn.y + 2.0, z0 + 0.5],
        [zn.x + sx * 4.3, zn.y + 2.0, z0 + L - 0.5],
        0.14,
        'dark',
      );
      for (let k = 2.5; k < L; k += 5) {
        valveWheel(zn, zn.x + sx * 4.05, zn.y + 1.2, z0 + k, 'x', 0.3);
        gauge(zn, zn.x + sx * 4.5, zn.y + 3, z0 + k, 'x', sx > 0 ? -1 : 1, k);
      }
      for (let k = 5; k < L; k += 8) cageLamp(zn, zn.x + sx * 4.2, zn.y + 4.1, z0 + k);
    }
    b.solid({ p: [zn.x, zn.y + 5.4, z0 + L / 2], s: [11, 0.4, L], mat: 'dark' });
    b.breakable('crate', zn.x + 3.2, zn.y, z0 + 3, { yaw: 0.3 });
    b.breakable('barrel', zn.x - 3.3, zn.y, z0 + 16.5, {});
  }

  // ===== B. The hall ================================================================================
  const hall = junctionHall(zn, {
    id: HALL_ID,
    coreHealth: 44,
    ventOn: `fight:${WAVES[1]}:clear`,
    ventFor: 10,
  });
  const core = hall.target.id;
  const R = hall.R;
  const A = (x: number, z: number, up = 0) => hall.at(x, z, up);
  const S = (
    kind: 'stalker' | 'bulwark',
    p: [number, number, number],
    siege: boolean,
    more: Partial<EnemySpawn> = {},
  ) => at(kind, p, siege ? core : undefined, more);
  const ar = hall.arrive,
    pc = hall.perch;
  // hard: these come perfected, and a few more come at all
  const HE = { hardElite: true },
    HO = { from: 'hard' as const };

  // the waves (standard counts; difficulty changes how hard each enemy is, not how many)
  const w1 = hall.wave(
    1,
    [
      [
        S('stalker', ar('l', 0), true),
        S('stalker', ar('l', 1), false, HE),
        S('stalker', ar('r', 0), true),
        S('stalker', ar('r', 1), false, HE),
        S('stalker', ar('n', 0), true),
        S('stalker', ar('n', 1), false),
      ],
      [
        S('stalker', ar('l', 0), true),
        S('stalker', ar('r', 0), false),
        S('stalker', pc('n', 1), false),
        S('stalker', pc('l', 0), false, HO),
      ],
    ],
    { when: 2, delay: 1 },
  );
  w1.trigger = { p: A(0, -6.5, 2.5), s: [12, 5, 4] };
  hall.wave(
    2,
    [
      [
        S('bulwark', ar('l', 0), true, HE),
        S('bulwark', ar('r', 0), true),
        S('stalker', pc('n', 0), false, HE),
        S('stalker', pc('n', 2), false),
        S('stalker', pc('r', 0), false, HO),
      ],
      [
        S('stalker', ar('n', 0), true),
        S('stalker', ar('n', 1), false),
        S('stalker', pc('l', 1), false),
        S('stalker', pc('r', 1), false),
      ],
      [S('bulwark', ar('n', 0), true), S('stalker', ar('r', 0), true), S('stalker', ar('l', 1), false)],
    ],
    { after: { fight: WAVES[0], delay: 8 }, when: 2, delay: 1 },
  );
  hall.wave(
    3,
    [
      [
        S('stalker', ar('l', 0), true),
        S('stalker', ar('l', 1), false, { elite: true }),
        S('stalker', ar('r', 0), true),
        S('stalker', ar('r', 1), false),
        S('stalker', ar('n', 0), true),
        S('stalker', pc('l', 0), false, HE),
        S('stalker', pc('r', 2), false, HE),
        S('stalker', pc('n', 1), false, HO),
      ],
      [
        S('stalker', ar('n', 0), true),
        S('stalker', ar('n', 1), false, { elite: true }),
        S('stalker', ar('l', 0), false),
        S('stalker', ar('r', 1), true),
      ],
    ],
    { after: { fight: WAVES[1], delay: 16 }, when: 3, delay: 1 },
  );
  hall.wave(
    4,
    [
      [
        S('bulwark', ar('n', 0), true, HE),
        S('bulwark', ar('l', 0), true, HE),
        S('stalker', ar('r', 0), true),
        S('stalker', ar('r', 1), false, HE),
        S('stalker', pc('n', 1), false, { elite: true }),
      ],
      [
        S('bulwark', ar('r', 0), true, { elite: true }),
        S('stalker', pc('l', 0), false),
        S('stalker', pc('r', 2), false, { elite: true }),
        S('stalker', ar('n', 0), true),
      ],
      [S('stalker', pc('n', 0), false), S('stalker', ar('l', 0), true), S('stalker', ar('r', 1), true)],
    ],
    { after: { fight: WAVES[2], delay: 8 }, when: 2, delay: 1.5 },
  );
  const fights = (zn.campaign.fights ?? []) as FightDef[];

  // ----- the room as a weapon ----------------------------------------------------------------------
  const traps = [
    blastDrums(zn, fights, { id: 'drums-l', ...xyz(A(R - 0.9, -2.9)), r: 4, yaw: Math.PI / 2 }),
    blastDrums(zn, fights, { id: 'drums-r', ...xyz(A(-(R - 0.9), 2.9)), r: 4, yaw: -Math.PI / 2 }),
    craneDrop(zn, fights, {
      id: 'crane',
      ...xyz(A(0, R - 3.4)),
      height: 7.6,
      beam: { axis: 'x', from: hall.x - 7, to: hall.x + 7, y: hall.y + 10.6 },
      tie: A(-3.7, R - 1.1),
      w: 3,
    }),
    steamGrate(zn, fights, { id: 'steam-l', ...xyz(A(7.6, 0)), w: 3, d: 3.4, valve: A(4.4, -3.4) }),
    steamGrate(zn, fights, { id: 'steam-r', ...xyz(A(-7.6, 0)), w: 3, d: 3.4, valve: A(-4.4, 3.4) }),
  ];
  for (const [k, deg] of [45, 135, 225, 315].entries()) {
    const th = (deg * Math.PI) / 180;
    sparkPanel(zn, {
      id: `spark-${deg}`,
      ...xyz(A(Math.cos(th) * 9.4, Math.sin(th) * 9.4)),
      w: 2.4,
      d: 2.4,
      phase: k * 1.3,
    });
  }
  // the coolant lines: a valve at the wall, a main in a floor channel to the core. Cutting the
  // valve floods the core with coolant (health back).
  const repairs: { event: string; amount: number }[] = [];
  for (const [k, deg] of [210, 330, 75].entries()) {
    const th = (deg * Math.PI) / 180;
    const c = Math.cos(th),
      s = Math.sin(th);
    const vx = hall.x + c * (R - 0.9),
      vz = hall.z + s * (R - 0.9);
    const event = `${LEVEL}-coolant-${k + 1}`;
    b.decor('box', [vx, hall.y + 1, vz], [0.9, 2, 0.9], 'dark', { r: [0, -th, 0] });
    b.breakable('conduit', vx - c * 0.7, hall.y, vz - s * 0.7, {
      id: event,
      fires: event,
      ground: hall.y,
      yaw: -th + Math.PI / 2,
    });
    b.decor('box', [vx - c * 0.7, hall.y + 0.015, vz - s * 0.7], [1.4, 0.03, 1.4], 'glass', { glow: 0.5 });
    // the main, sunk in a grated channel across the floor
    const r0 = R - 1.6,
      r1 = 3.2;
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const a0 = r0 - ((r0 - r1) * i) / segs,
        a1 = r0 - ((r0 - r1) * (i + 1)) / segs;
      b.decor(
        'box',
        [hall.x + (c * (a0 + a1)) / 2, hall.y + 0.01, hall.z + (s * (a0 + a1)) / 2],
        [0.8, 0.02, Math.abs(a0 - a1) - 0.08],
        'dark',
        {
          r: [0, Math.atan2(c, s), 0],
        },
      );
    }
    pipe(
      zn,
      [hall.x + c * (R - 1.2), hall.y + 2.2, hall.z + s * (R - 1.2)],
      [hall.x + c * (R - 1.2), hall.y + 5, hall.z + s * (R - 1.2)],
      0.24,
    );
    repairs.push({ event, amount: 10 });
  }
  hall.target.repair = repairs;
  hall.target.held = { frac: 0.5, event: `done:${OPT_CORE}`, fights: WAVES };

  // ----- goals and the story ------------------------------------------------------------------------
  WAVES.forEach((f, i) =>
    zn.goal({ id: f, kind: 'clear', fight: f, label: `Hold the junction: wave ${i + 1} of 4` }),
  );
  zn.goal({ id: `${LEVEL}-defend`, kind: 'defend', target: core, label: 'Keep the core alive' });
  zn.goal({ id: OPT_CORE, kind: 'custom', optional: true, label: 'Keep the core above half' });
  zn.goal({
    id: OPT_TRAPS,
    kind: 'switches',
    ids: traps.map((t) => t.event),
    optional: true,
    label: 'Use every trap',
  });
  zn.comms({
    id: 'c1-08-room',
    who: 'dess',
    on: `fight:${WAVES[0]}:clear`,
    text: 'Drums by the side doors, a crane over the north. Cut a coolant line if it runs hot.',
  });
  zn.comms({
    id: 'c1-08-vent',
    who: 'dess',
    on: `fight:${WAVES[1]}:clear`,
    text: 'It is venting. Two minutes left. Whatever is under that plate, be quick about it.',
  });
  zn.comms({
    id: 'c1-08-last',
    who: 'dess',
    on: `fight:${WAVES[2]}:clear`,
    text: 'Last push. Hold it, Kite.',
  });
  zn.comms({
    id: 'c1-08-up',
    who: 'dess',
    on: 'goals-done',
    text: 'Junction is up. The Tower has power. North tunnel, go.',
  });

  // ----- the shard: in the niche in the pit's wall, under the floor by the core's plate ------------
  const pit = hall.pit;
  const mid = (pit.inner + pit.outer) / 2;
  zn.shard(pit.niche[0], pit.niche[1], pit.niche[2]);

  // ----- the line ---------------------------------------------------------------------------------------
  const Y = hall.y;
  const P = (x: number, z: number, up: number, act?: string, r?: number): Pt => {
    const q = A(x, z, up);
    return [q[0], q[1], q[2], act, r];
  };
  // the shard route waits out the first two waves, drops onto the sunk plate, goes round the core's
  // foot to the bracket, waits on the plate for it to rise, and takes up the defence again
  zn.alternative(
    [
      P(0, -R + 6.6, 0, `until:fight:${WAVES[1]}:clear`, 1.2),
      P(0, -pit.outer - 0.9, 0, 'w', 0.8),
      P(0, -mid, -1.7, undefined, 0.7),
      P(mid, -mid, -1.7, undefined, 0.7),
      P(mid, 0, -1.7, undefined, 0.7),
      P(mid, mid, -1.7, undefined, 0.7),
      P(0.2, pit.outer - 0.45, -1.7, 'w', 0.5),
      P(0.2, mid, 0, undefined, 0.8),
      P(0, pit.outer + 2.4, 0, undefined, 1.2),
      P(-6, 2, 0, undefined, 1.4),
      P(-4, -5.5, 0, undefined, 1.4),
      P(0, -6.5, 0, 'hold', 1.4),
    ],
    () => zn.at(hall.x, Y, hall.z - 6.5, 'hold', 1.4),
  );
  // out round the core to the north tunnel
  zn.at(hall.x + 6, Y, hall.z - 2, undefined, 1.4);
  zn.at(hall.x + 4.5, Y, hall.z + 7, undefined, 1.4);
  zn.at(hall.x, Y, hall.z + R + 2, undefined, 1.4);
  zn.at(hall.x, Y, hall.z + R + 8.5, undefined, 1.4);

  // ===== C. Out: the feeder room past the blast door =================================================
  {
    const z0 = zn.z;
    const L = 26;
    lane(zn, L, 9, { cp: true });
    pumpEngine(zn, zn.x + 3.2, zn.y, z0 + 9, 2.2, 3.4, 2.4);
    pumpEngine(zn, zn.x - 3.2, zn.y, z0 + 19, 2.2, 3.4, 2.4);
    for (const sx of [-1, 1]) {
      b.solid({ p: [zn.x + sx * 5, zn.y + 3, z0 + L / 2], s: [1, 6, L], mat: 'base' });
      for (let k = 4; k < L; k += 8) cageLamp(zn, zn.x + sx * 4.2, zn.y + 4.2, z0 + k);
      pipe(zn, [zn.x + sx * 4.3, zn.y + 0.6, z0 + 0.5], [zn.x + sx * 4.3, zn.y + 0.6, z0 + L - 0.5], 0.26);
    }
  }

  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.25,
    details: ['metropolis'],
    flora: 0.6,
  };
  dressPumps(zn, { setback: 30 });
  return zn.close({ w: 8 });
}

const xyz = (p: [number, number, number]) => ({ x: p[0], y: p[1], z: p[2] });

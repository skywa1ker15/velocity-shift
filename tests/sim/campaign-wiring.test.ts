/**
 * What joins the campaign's layers: fight data the combat simulation reads from the level (floor
 * outlines in any winding, traps, cover), through the real simulation.
 */
import { describe, expect, test } from 'vitest';
import type { FightDef } from '../../src/campaign/contract';
import { Arena, normaliseFloor } from '../../src/combat/Arena';
import { fightOf, makeArena, place, spawnOf, square } from './combat-arena';

const area = (poly: [number, number][]) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

describe('floor outlines are put in order in one place', () => {
  const sq = square(0, 0, 5);
  const reversed = sq.slice().reverse();

  test('either winding gives the same outline, running with positive area in (x, z)', () => {
    const a = normaliseFloor(sq),
      b = normaliseFloor(reversed);
    expect(area(a)).toBeGreaterThan(0);
    expect(area(b)).toBeGreaterThan(0);
    expect(area(a)).toBeCloseTo(100, 9);
    expect(new Set(b.map((p) => p.join()))).toEqual(new Set(a.map((p) => p.join())));
  });

  test('a repeated closing vertex, repeated vertices and corners on a straight edge are dropped', () => {
    const messy: [number, number][] = [
      [-5, -5],
      [-5, -5],
      [0, -5],
      [5, -5],
      [5, 5],
      [-5, 5],
      [-5, 0],
      [-5, -5],
    ];
    const n = normaliseFloor(messy);
    expect(n).toHaveLength(4);
    expect(area(n)).toBeCloseTo(100, 9);
    expect(
      normaliseFloor([
        [0, 0],
        [1, 0],
        [2, 0],
      ]),
    ).toEqual([]);
    expect(
      normaliseFloor([
        [0, 0],
        [1, 1],
      ]),
    ).toEqual([]);
  });

  test('the arena reads every form the same way: inside is inside, edges hold, routes join', () => {
    const forms: [number, number][][] = [sq, reversed, [...sq, sq[0]], [sq[0], [0, -5], sq[1], sq[2], sq[3]]];
    for (const poly of forms) {
      const def: FightDef = {
        id: 'f',
        floors: [
          { id: 'a', y: 0, poly },
          { id: 'b', y: 0, poly: square(10, 0, 5) },
        ],
        waves: [{ spawns: [] }],
      };
      const ar = new Arena(def);
      expect(ar.depth(0, 0, 0)).toBeCloseTo(5, 9);
      expect(ar.depth(0, 7, 0)).toBeLessThan(0);
      const out = { x: 0, z: 0, hit: false };
      ar.confine(0, 0, -5.5, 0.4, out);
      expect(out.hit).toBe(true);
      expect(out.z).toBeCloseTo(-4.6, 6);
      // the two floors touch along x = 5: one can be walked from the other
      expect(ar.route(0, 1)).not.toBeNull();
    }
  });
});

describe('traps: the scenery falls on enemies', () => {
  const trapFight = (elite = false): FightDef =>
    fightOf(
      'court',
      [
        spawnOf('stalker', -2, 14, { asleep: true, wake: 1 }),
        spawnOf('stalker', 2, 15, { asleep: true, wake: 1, elite }),
        spawnOf('stalker', 9, 20, { asleep: true, wake: 1 }),
      ],
      {
        traps: [
          {
            id: 'lamp',
            kind: 'drop',
            event: 'trap-lamp',
            delay: 1.25,
            area: { p: [0, 1.2, 14.5], s: [6, 2.4, 6] },
          },
        ],
      },
    );

  test('its event sets it off; after the delay everyone under it falls, as environment kills', async () => {
    const a = await makeArena({ fights: [trapFight()] });
    a.d.sim.fire('trap-lamp');
    a.d.run(1.0);
    // not yet: the lamp is still falling
    expect(a.enemies()).toHaveLength(3);
    a.d.run(0.4);
    expect(a.enemies()).toHaveLength(1);
    expect(a.first().pos.x).toBeGreaterThan(5);
    expect(a.combat.envKills).toBe(2);
    expect(a.combat.defeated.standard).toBe(2);
    const deaths = a.log.enemy.filter((e) => e.type === 'death');
    expect(deaths.map((e) => e.by)).toEqual(['env', 'env']);
    // being hit by it is being found: the fight is on
    expect(a.combat.fightState('court')).toBe('active');
  });

  test('once per attempt: the same event again does nothing', async () => {
    const a = await makeArena({ fights: [trapFight()] });
    a.d.sim.fire('trap-lamp');
    a.d.run(1.4);
    a.d.sim.events.emit('event', { name: 'trap-lamp' });
    a.d.run(1.4);
    expect(a.combat.envKills).toBe(2);
  });

  test('by default it defeats a standard enemy; an elite survives it, badly hurt', async () => {
    const a = await makeArena({ fights: [trapFight(true)] });
    a.d.sim.fire('trap-lamp');
    a.d.run(1.4);
    const elite = a.enemies().find((e) => e.elite)!;
    expect(elite).toBeDefined();
    expect(elite.health).toBeLessThan(elite.maxHealth);
    expect(a.combat.envKills).toBe(1);
  });
});

describe('cover: enemies walk round obstacles', () => {
  test('a Stalker after a runner behind a wall goes round it, never through it', async () => {
    const wall = {
      p: [0, 0.65, 10] as [number, number, number],
      s: [8, 1.3, 1.2] as [number, number, number],
    };
    const a = await makeArena({
      fights: [
        fightOf('court', [spawnOf('stalker', 0, 20, { yaw: Math.PI })], {
          obstacles: [wall],
          trigger: { p: [0, 2, 6], s: [20, 4, 4] },
        }),
      ],
      build: (b) => b.solid({ p: wall.p, s: wall.s, mat: 'alt' }),
    });
    place(a, 0, 6.5);
    const st = a.first('stalker');
    let inside = 0,
      closest = Infinity;
    for (let i = 0; i < 120 * 6; i++) {
      a.d.tick();
      const e = st;
      if (!e.alive) break;
      const r = e.def.radius - 0.02;
      if (
        Math.abs(e.pos.x - wall.p[0]) < wall.s[0] / 2 + r &&
        Math.abs(e.pos.z - wall.p[2]) < wall.s[2] / 2 + r
      )
        inside++;
      closest = Math.min(closest, Math.hypot(e.pos.x - a.d.pl.pos.x, e.pos.z - a.d.pl.pos.z));
    }
    expect(inside).toBe(0);
    // it came round and reached the runner
    expect(closest).toBeLessThan(5.5);
  });

  test('steering finds the shorter way round, and none is needed in the open', () => {
    const ar = new Arena({
      id: 'f',
      floors: [{ id: 'a', y: 0, poly: square(0, 0, 12) }],
      obstacles: [{ p: [1.5, 0.6, 0], s: [6, 1.2, 1] }],
      waves: [{ spawns: [] }],
    });
    const out = { x: 0, z: 0 };
    expect(ar.steer(0, -8, -5, -8, 5, 0.4, out)).toBe(false);
    expect(ar.steer(0, 0, -5, 0, 5, 0.4, out)).toBe(true);
    // the box reaches further to +x: round its -x end
    expect(out.x).toBeLessThan(-1.5);
    // a cover standing on a higher floor is not in this floor's way
    const raised = new Arena({
      id: 'g',
      floors: [{ id: 'a', y: 3, poly: square(0, 0, 12) }],
      obstacles: [{ p: [1.5, 0.6, 0], s: [6, 1.2, 1] }],
      waves: [{ spawns: [] }],
    });
    expect(raised.steer(0, 0, -5, 0, 5, 0.4, out)).toBe(false);
  });
});

// ----- enemy state for the views ------------------------------------------------------------------
import { buildZone, CampaignSession, zoneMeta } from '../../src/campaign/runtime';
import { KIND_SPECS } from '../../src/character/enemies/spec';
import { mason } from '../../src/combat/kinds/mason';
import { skitter } from '../../src/combat/kinds/skitter';
import { bulwark } from '../../src/combat/kinds/bulwark';
import { stalker } from '../../src/combat/kinds/stalker';
import { reachOfAttack } from '../../src/combat/types';
import { routeSlots } from '../../src/evolution/slots';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import { campaignZones, zonesOf } from '../../src/levels/campaign';
import type { LevelData } from '../../src/levels/types';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { FWD, yawTo } from './combat-arena';

describe("what the enemy views read is the simulation's", () => {
  test("the reach of every simulated attack, and the view's table agrees with it", () => {
    for (const k of [stalker, bulwark, skitter, mason]) {
      const spec = KIND_SPECS[k.kind as 'stalker' | 'bulwark' | 'skitter' | 'mason'];
      for (const a of Object.values(k.attacks)) {
        const r = reachOfAttack(k, a);
        const t = spec.attacks[a.id];
        expect(t, `${k.kind} ${a.id}`).toBeDefined();
        expect(t.shape).toBe(r.shape);
        expect(t.range).toBeCloseTo(r.range, 2);
        expect(t.width).toBeCloseTo(r.width, 2);
      }
    }
  });

  test('reach is set through a wind-up and its delivery, and only then; statues hold their alert', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0, asleep: true, wake: 12 })], {}, 14, 0)],
    });
    a.combat.runner.invuln = 1e9;
    const e = a.first();
    let woke = -1,
      acted = -1,
      t = 0,
      maxStep = 0;
    for (let i = 0; i < 120 * 6; i++) {
      a.d.tick();
      t += 1 / 120;
      if (woke < 0 && e.phase === 'alert') woke = t;
      if (woke >= 0 && acted < 0 && e.phase !== 'alert') acted = t;
      if (e.phase === 'windup' || e.phase === 'attack')
        expect(e.reach).toEqual(reachOfAttack(stalker, stalker.attacks[e.attack]));
      if (!e.attack) expect(e.reach).toBeNull();
      // prevPos is where it stood at the end of the last tick (views interpolate between them)
      maxStep = Math.max(maxStep, Math.hypot(e.pos.x - e.prevPos.x, e.pos.z - e.prevPos.z));
    }
    expect(woke).toBeGreaterThan(0);
    expect(acted - woke).toBeGreaterThanOrEqual(0.7 - 1e-6);
    // never more than a rush's step in one tick: no jumps for a view to draw
    expect(maxStep).toBeLessThan(16 / 120 + 0.09);
  });

  test('a statue struck awake wakes and holds its alert first; a blocked hit says so; defeats fall away from the blow', async () => {
    const a = await makeArena({
      fights: [
        fightOf('f', [spawnOf('stalker', 0, 2.5, { asleep: true, wake: 0.1 })], {}, 14, 0),
        // (a fight of its own, so its start does not wake the statue)
        fightOf('g', [spawnOf('bulwark', 6, 6, { yaw: yawTo(6, 6, 0, 0) })], {}, 14, 0),
      ],
    });
    a.combat.runner.invuln = 1e9;
    const [st, bw] = a.enemies();
    const p = a.d.pl.pos;
    const b = { ...newBlowFrom(p), damage: 1 };
    a.combat.strike(st, b);
    expect(st.phase).toBe('alert');
    expect(st.phaseDur).toBeGreaterThanOrEqual(0.7);
    expect(a.log.enemy.some((x) => x.type === 'wake' && x.id === st.id)).toBe(true);
    a.combat.strike(st, b);
    const death = a.log.enemy.find((x) => x.type === 'death' && x.id === st.id)!;
    // away from the runner (the Stalker stands on +Z of them)
    expect(death.dir!.z).toBeGreaterThan(0.5);
    // the Bulwark's raised shield takes a light cut from the front
    a.d.until(() => bw.guardUp, {}, 4);
    a.combat.strike(bw, newBlowFrom(p));
    const hit = a.log.enemy.filter((x) => x.type === 'hit' && x.id === bw.id).pop()!;
    expect(hit.blocked).toBe(true);
    expect(hit.damage).toBe(0);
  });
});

function newBlowFrom(p: { x: number; y: number; z: number }) {
  return { ...newBlow(), fx: p.x, fy: p.y + 1.6, fz: p.z };
}
import { newBlow } from '../../src/combat/types';

// ----- Evolve in zones ------------------------------------------------------------------------------
describe('Evolve runs through a campaign level', () => {
  const strip = (extra?: (b: LevelBuilder) => void): LevelData => {
    const b = new LevelBuilder();
    b.spawnCheckpoint(0, 0, 0, FWD);
    b.plat(0, 0, 30, 10, 70, { dress: false });
    b.data.finish = { p: [0, 3, 58], s: [10, 6, 3] };
    b.bot([0, 0, 6], [0, 0, 30], [0, 0, 56]);
    extra?.(b);
    b.data.campaign = { ground: -20 };
    return b.data;
  };
  const run = (sim: Simulation, after?: () => void) => {
    const inp = emptyInput();
    inp.yaw = FWD;
    inp.moveZ = 1;
    for (let i = 0; i < 120 * 20 && !sim.stats.finished; i++) {
      sim.tick(inp);
      after?.();
    }
  };

  test('what was gained in one zone is still held in the next', async () => {
    await initPhysics();
    const entry = (id: string) => ({ id, load: async () => ({ build: () => strip() }) });
    const s = new CampaignSession('c1-00', [entry('a'), entry('b')]);
    const open = async () => {
      const data = (await s.entry.load()).build();
      const sim = new Simulation(zoneMeta('c1-00', s.zone, s.entry, data), data, {
        evolve: { seed: 3, slots: [] },
        campaign: s.simOptions(),
      });
      s.enter(sim, data);
      return sim;
    };
    const a = await open();
    a.evo!.grant('stride');
    a.evo!.grant('stride');
    a.evo!.addFlux(30);
    a.evo!.power.haste = 6;
    run(a, () => s.tick());
    expect(a.stats.finished).toBe(true);
    const flux = a.evo!.flux;
    s.completeZone();
    a.dispose();
    const b = await open();
    expect(b.evo!.level('stride')).toBe(2);
    expect(b.evo!.flux).toBe(flux);
    expect(b.evo!.power.haste).toBeGreaterThan(0);
    b.dispose();
  });

  test('power-ups an author places in a zone are picked up by running through them', async () => {
    await initPhysics();
    const data = strip((b) => (b.data.powerups = [{ kind: 'haste', p: [0, 1, 20] }]));
    const sim = new Simulation(
      zoneMeta('c1-00', 0, { id: 'p', load: async () => ({ build: () => data }) }, data),
      data,
      {
        evolve: { seed: 3, slots: [] },
      },
    );
    let got = 0;
    sim.evo!.events.on('power', () => got++);
    run(sim);
    expect(got).toBe(1);
    sim.dispose();
  });

  test('every built zone seeds its collectibles along its own line, on its ground, out of its fights', async () => {
    for (const id of Object.keys(campaignZones))
      for (const entry of zonesOf(id)) {
        const d = await buildZone(entry);
        const slots = routeSlots(d);
        // (five or more: the run pass takes some of the line for its pockets and power-ups)
        expect(slots.length, entry.id).toBeGreaterThanOrEqual(5);
        for (const s of slots) {
          // on the line: near one of its waypoints' segments
          const near = d.bot.some(
            (w) => Math.hypot(w.p[0] - s.p[0], w.p[2] - s.p[2]) < 40 && Math.abs(w.p[1] + 0.9 - s.p[1]) < 0.4,
          );
          expect(near, `${entry.id} [${s.p}]`).toBe(true);
        }
        // the same data gives the same slots
        expect(routeSlots(await buildZone(entry))).toEqual(slots);
      }
  });
});

describe('the campaign autopilot', () => {
  test('stopped dead by something newly across its line (a toppled column), it jumps it', async () => {
    await initPhysics();
    const b = new LevelBuilder();
    b.spawnCheckpoint(0, 0, 0, FWD);
    b.plat(0, 0, 30, 10, 70, { dress: false });
    b.data.finish = { p: [0, 3, 58], s: [10, 6, 3] };
    b.bot([0, 0, 6], [0, 0, 56]);
    // a fallen column lying across the whole floor, as a trap leaves one
    b.solid({ p: [0, 0.5, 30], s: [10, 1, 1.1], mat: 'base' });
    b.data.campaign = { ground: -20 };
    const data = b.data;
    const sim = new Simulation(
      zoneMeta('c1-00', 0, { id: 'j', load: async () => ({ build: () => data }) }, data),
      data,
    );
    const r = runCampaignBot(sim, 30);
    expect(r.finished).toBe(true);
    sim.dispose();
  });
});
import { runCampaignBot } from '../../src/campaign/runtime';

/**
 * Sable (combat/kinds/sable.ts): the duel on a bare floor and the chase in 1-7's real cathedral
 * zone, through the real Simulation and zone runtime. Her tells, her own parry, the yield at half
 * strength (she leaves; she is never cut down), the chase meter restarting the section when Kite
 * falls too far behind, the 'close' objective, and a human-limited player on standard and hard.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, CampaignSession, zoneMeta } from '../../src/campaign/runtime';
import { CampaignBot } from '../../src/campaign/runtime/CampaignBot';
import { buildSable } from '../../src/character/bosses/sableModel';
import { sableAct, sableState, YIELD_AT } from '../../src/combat/kinds/sable';
import { Simulation } from '../../src/gameplay/Simulation';
import { sourceZones as zonesOf } from './source-levels';
import { zonesOf as runZones } from '../../src/levels/campaign';
import { mergedLevelId } from '../../src/campaign/levels';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { makeArena, square } from './combat-arena';

interface Duel {
  won: boolean;
  time: number;
  pips: number;
  downs: number;
  parried: number;
  landed: number;
  tells: { attack: string; seconds: number }[];
  yielded: boolean;
  minHealth: number;
  maxHealth: number;
  oneHit: boolean;
  phases: string[];
}

async function duel(o: { difficulty?: Difficulty; human?: number } = {}): Promise<Duel> {
  const a = await makeArena({
    fights: [
      {
        id: 'duel',
        floors: [{ id: 'f', y: 0, poly: square(0, 12, 11) }],
        trigger: { p: [0, 1, 4], s: [20, 4, 4] },
        waves: [
          {
            spawns: [
              { kind: 'sable', p: [0, 0, 14], yaw: Math.PI, role: 'duel', line: [[0, 14, 30, 'exit']] },
            ],
          },
        ],
      },
    ],
    spawn: [0, 0, 0],
    options: { difficulty: o.difficulty ?? 'standard' },
  });
  const sim = a.d.sim;
  sim.data.bot = [{ p: [0, 0, 3] }, { p: [0, 0, 5], act: 'hold' }];
  const bot = new CampaignBot(sim, null, o.human !== undefined ? { human: { seed: o.human } } : {});
  const r: Duel = {
    won: false,
    time: 0,
    pips: 0,
    downs: 0,
    parried: 0,
    landed: 0,
    tells: [],
    yielded: false,
    minHealth: Infinity,
    maxHealth: 0,
    oneHit: false,
    phases: [],
  };
  let before = a.combat.integrity;
  sim.events.on('integrity', (e) => {
    if (e.type === 'damage') {
      r.pips += before - e.pips;
      if (before === a.combat.maxIntegrity && e.pips === 0) r.oneHit = true;
    }
    if (e.type === 'down') r.downs++;
    before = e.pips;
  });
  sim.events.on('enemy', (e) => {
    if (e.kind !== 'sable') return;
    if (e.type === 'hit') {
      if (e.blocked) r.parried++;
      else r.landed++;
    }
    if (e.type === 'tell') r.tells.push({ attack: e.attack ?? '', seconds: e.seconds ?? 0 });
  });
  sim.events.on('event', (e) => {
    if (e.name === 'boss:duel:yield') {
      r.yielded = true;
      // (after this she is taken out of the fight by the story, not by damage)
      r.minHealth = a.combat.enemies.find((x) => x.kind === 'sable')?.health ?? 0;
    }
    if (e.name.startsWith('boss:duel:')) r.phases.push(e.name.slice(10));
  });
  for (let t = 0; t < 120 * 240; t++) {
    sim.tick(bot.step());
    const s = a.combat.enemies.find((e) => e.kind === 'sable');
    if (s) {
      if (!r.yielded) r.minHealth = Math.min(r.minHealth, s.health);
      r.maxHealth = s.maxHealth;
    }
    if (a.combat.fights[0].state === 'clear') {
      r.won = true;
      break;
    }
  }
  r.time = sim.runTime;
  return r;
}

/** 1-7's cathedral zone (her chase), with the zone runtime, a session and an autopilot. */
async function chaseZone(difficulty: Difficulty = 'standard') {
  await initPhysics();
  const zs = zonesOf('c1-07');
  // (overhaul phase 1: 1-7 is the first half of run 1-4)
  const session = new CampaignSession(mergedLevelId('c1-07'), runZones(mergedLevelId('c1-07')), {
    difficulty,
  });
  const entry = zs[1];
  const data = await buildZone(entry);
  const sim = new Simulation(zoneMeta('c1-07', 1, entry, data), data, {
    evolve: { seed: 7, slots: [] },
    campaign: { difficulty, weapons: ['edge'], weapon: 'edge' },
  });
  const zone = session.enter(sim, data);
  return { sim, zone, session };
}

describe('Sable', () => {
  it('her figure is her own: a full skinned runner figure with a coat, a braid and her blade, in budget', () => {
    const m = buildSable(),
      m2 = buildSable();
    const names = m.bones.map((b) => b.name);
    for (const n of [
      'hips',
      'chest',
      'head',
      'braid',
      'mantle',
      'blade',
      'tailL1',
      'tailR2',
      'flapL',
      'thighR',
      'armUL',
    ])
      expect(names, n).toContain(n);
    expect(m.triangles).toBeGreaterThan(1500);
    expect(m.triangles).toBeLessThan(9000);
    const p1 = m.geometry.getAttribute('position').array,
      p2 = m2.geometry.getAttribute('position').array;
    expect(Array.from(p1)).toEqual(Array.from(p2));
  });

  it('the duel: every move told, her guard parries blows from the front, and at half strength she yields and leaves', async () => {
    const r = await duel();
    expect(r.won).toBe(true);
    expect(r.yielded).toBe(true);
    // she is never cut down below half: the duel ends by story
    expect(r.minHealth).toBeGreaterThanOrEqual(Math.floor(r.maxHealth * YIELD_AT) - 1);
    expect(r.tells.length).toBeGreaterThan(3);
    for (const t of r.tells) expect(t.seconds, t.attack).toBeGreaterThanOrEqual(0.4);
    expect(r.parried).toBeGreaterThan(0);
    expect(r.oneHit).toBe(false);
  }, 300_000);

  it('the chase: standing still, the meter runs out and the section restarts with her back on her line', async () => {
    const { sim, zone } = await chaseZone();
    const bot = new CampaignBot(sim, zone, {});
    const sable = () => sim.combat!.enemies.find((e) => e.kind === 'sable');
    // run up to where she starts, until she is off
    let t = 0;
    for (; t < 120 * 40 && !(sable() && sableState(sable()!)?.mode === 'run'); t++) {
      sim.tick(bot.step());
      zone.tick();
    }
    expect(sableState(sable()!)!.mode).toBe('run');
    const deaths: string[] = [];
    const lost: string[] = [];
    sim.events.on('death', (d) => deaths.push(d.reason));
    sim.events.on('event', (e) => e.name.endsWith(':lost') && lost.push(e.name));
    // then stop: she runs on, the gap opens past the most allowed
    const still = emptyInput();
    let gapMax = 0;
    for (let i = 0; i < 120 * 30 && !deaths.length; i++) {
      sim.tick(still);
      zone.tick();
      gapMax = Math.max(gapMax, sable()?.boss?.chase?.gap ?? 0);
    }
    expect(deaths).toEqual(['chase']);
    expect(lost).toHaveLength(1);
    expect(gapMax).toBeGreaterThan(20);
    // back at the checkpoint: she is waiting on her line again, and the chase can be run from there
    for (let i = 0; i < 120 * 3; i++) {
      sim.tick(still);
      zone.tick();
    }
    expect(sim.dead).toBe(false);
    const st = sableState(sable()!)!;
    expect(['wait', 'run']).toContain(st.mode);
    for (let i = 0; i < 120 * 150 && !sim.stats.finished; i++) {
      sim.tick(bot.step());
      zone.tick();
    }
    expect(sim.stats.finished).toBe(true);
  }, 300_000);

  it('the chase: the autopilot keeps close enough for the objective; she cuts the bridge and drops the load behind her', async () => {
    const { sim, zone } = await chaseZone();
    const bot = new CampaignBot(sim, zone, {});
    const events = new Set<string>();
    const acts = new Set<string>();
    sim.events.on('event', (e) => events.add(e.name));
    for (let t = 0; t < 120 * 150 && !sim.stats.finished; t++) {
      sim.tick(bot.step());
      zone.tick();
      const s = sim.combat!.enemies.find((e) => e.kind === 'sable');
      if (s) acts.add(sableAct(s));
    }
    expect(sim.stats.finished).toBe(true);
    for (const n of [
      'boss:c1-07:run',
      'boss:c1-07:bridge',
      'boss:c1-07:drop',
      'boss:c1-07:shift',
      'done:c1-07-close',
    ])
      expect([...events], n).toContain(n);
    // she ran the line as a runner does: running, jumping, along a wall
    for (const a of ['run', 'jump']) expect([...acts], a).toContain(a);
  }, 300_000);

  it('a human-limited player beats her duel on standard most of the time and loses pips doing it; hard costs more', async () => {
    const rows: string[] = [];
    const sum: Record<string, { wins: number; pips: number; downs: number; n: number }> = {};
    for (const difficulty of ['standard', 'hard'] as const) {
      const s = (sum[difficulty] = { wins: 0, pips: 0, downs: 0, n: 0 });
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const r = await duel({ difficulty, human: seed });
        s.n++;
        if (r.won) s.wins++;
        s.pips += r.pips;
        s.downs += r.downs;
        expect(r.oneHit).toBe(false);
        rows.push(
          `${difficulty} seed ${seed}: won=${r.won} t=${r.time.toFixed(0)}s pips=${r.pips} downs=${r.downs} parried=${r.parried} landed=${r.landed}`,
        );
      }
      rows.push(
        `${difficulty}: won ${s.wins}/${s.n}, mean pips ${(s.pips / s.n).toFixed(1)}, downs ${s.downs}`,
      );
    }
    console.log('[sable human-limits]\n' + rows.join('\n'));
    expect(sum.standard.wins).toBeGreaterThanOrEqual(6);
    expect(sum.standard.pips / sum.standard.n).toBeGreaterThanOrEqual(0.75);
    expect(sum.hard.pips + 4 * sum.hard.downs).toBeGreaterThan(sum.standard.pips + 4 * sum.standard.downs);
  }, 1_200_000);
});

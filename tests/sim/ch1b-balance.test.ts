/**
 * Authoring tool (not a regression test): the balance table for 1-8 and 1-9. Every fight of every
 * zone, played from the zone's start by the campaign autopilot with the human-limits fighter,
 * seeds 1..SEEDS, on standard and hard. `CH1B_BALANCE=1 npx vitest run tests/sim/ch1b-balance.test.ts`
 */
import { expect, test } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { Simulation } from '../../src/gameplay/Simulation';
import { zonesOf } from '../../src/levels/campaign';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { driveZone } from './campaign-run';

test.skipIf(!process.env.CH1B_BALANCE)(
  'ch1b balance table',
  async () => {
    await initPhysics();
    const seeds = Number(process.env.SEEDS ?? 6);
    const rows: string[] = ['fight | difficulty | won | pips lost per fight | downs'];
    for (const level of (process.env.LEVELS ?? 'c1-08,c1-09').split(',')) {
      const entries = zonesOf(level);
      for (let z = 0; z < entries.length; z++) {
        const probe = await buildZone(entries[z]);
        if (!probe.campaign?.fights?.length) continue;
        for (const difficulty of ['standard', 'hard'] as Difficulty[]) {
          const tally = new Map<string, { runs: number; wins: number; pips: number; downs: number }>();
          for (let seed = 1; seed <= seeds; seed++) {
            const data = await buildZone(entries[z]);
            const sim = new Simulation(zoneMeta(level, z, entries[z], data), data, {
              evolve: { seed: 7, slots: [] },
              campaign: { difficulty, weapons: ['edge'], weapon: 'edge' },
            });
            const zone = new ZoneRuntime(sim, data);
            const r = driveZone(sim, zone, () => zone.tick(), 400, false, { human: { seed } });
            for (const f of r.fights) {
              const t = tally.get(f.id) ?? { runs: 0, wins: 0, pips: 0, downs: 0 };
              t.runs++;
              if (f.state === 'clear' && f.downs === 0) t.wins++;
              t.pips += f.pips;
              t.downs += f.downs;
              tally.set(f.id, t);
            }
            sim.dispose();
          }
          for (const [id, t] of tally)
            rows.push(
              `${id} | ${difficulty} | ${t.wins}/${t.runs} | ${(t.pips / t.runs).toFixed(2)} | ${t.downs}`,
            );
        }
      }
    }
    console.log(rows.join('\n'));
    expect(rows.length).toBeGreaterThan(1);
  },
  3_600_000,
);

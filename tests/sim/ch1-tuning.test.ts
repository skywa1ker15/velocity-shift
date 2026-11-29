/**
 * Authoring tool (not a regression test): the Chapter 1 tuning table. Every fight of every zone of
 * the chosen levels, played from the checkpoint before the zone's first fight by the campaign
 * autopilot: the perfect fighter once, and the human-limits fighter with seeds 1..SEEDS, on each
 * difficulty. Prints one row per fight and difficulty and writes the rows as JSON.
 *
 * `TUNE=1 LEVELS=c1-01,c1-02 SEEDS=6 DIFFS=story,standard,hard OUT=/tmp/tune/x.json \
 *   npx vitest run tests/sim/ch1-tuning.test.ts`
 */
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { DIFFICULTY } from '../../src/combat/config';
import type { CombatBotOpts } from '../../src/combat/CombatBot';
import { Simulation } from '../../src/gameplay/Simulation';
import { zonesOf } from '../../src/levels/campaign';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { driveZone, type FightRun } from './campaign-run';

export interface TuneRow {
  fight: string;
  difficulty: Difficulty;
  perfect: { won: number; runs: number; pips: number; downs: number };
  human: {
    won: number;
    runs: number;
    pips: number;
    downs: number;
    worst: number;
    seconds: number;
    tells: number;
  };
}

async function playZone(
  level: string,
  z: number,
  difficulty: Difficulty,
  fighter: CombatBotOpts,
): Promise<{ fights: FightRun[]; worst: number; tells: Map<string, number> }> {
  const entry = zonesOf(level)[z];
  const data = await buildZone(entry);
  const sim = new Simulation(zoneMeta(level, z, entry, data), data, {
    evolve: { seed: 7, slots: [] },
    campaign: { difficulty, weapons: ['edge'], weapon: 'edge' },
  });
  const zone = new ZoneRuntime(sim, data);
  const f0 = data.campaign!.fights![0];
  const at = f0.trigger?.p ?? f0.waves[0].spawns[0].p;
  const nearestWp = (p: readonly number[]) => {
    let k = 0,
      bd = Infinity;
    data.bot.forEach((w, i) => {
      const d = Math.hypot(w.p[0] - p[0], w.p[1] - p[1], w.p[2] - p[2]);
      if (d < bd) {
        bd = d;
        k = i;
      }
    });
    return k;
  };
  const wpFight = nearestWp(at);
  let best = 0,
    bw = -1;
  data.checkpoints.forEach((c, i) => {
    const w = nearestWp(c.p);
    if (w < wpFight && w > bw) {
      bw = w;
      best = i;
    }
  });
  sim.checkpoint = best;
  sim.restartFromCheckpoint();
  // the most pips one blow took
  let worst = 0;
  let before = sim.combat?.integrity ?? 5;
  const off = sim.events.on('integrity', (e) => {
    if (e.type === 'damage') worst = Math.max(worst, before - e.pips);
    before = e.pips;
  });
  // wind-ups started while each fight ran
  const tells = new Map<string, number>();
  let active = '';
  const offF = sim.events.on('fight', (e) => {
    if (e.type === 'start') active = e.id;
    else if (e.type === 'clear' || e.type === 'reset') active = '';
  });
  const offT = sim.events.on('enemy', (e) => {
    if (e.type === 'tell' && active) tells.set(active, (tells.get(active) ?? 0) + 1);
  });
  const r = driveZone(sim, zone, () => zone.tick(), Number(process.env.ZONE_SECONDS ?? 400), false, fighter);
  if (process.env.TUNE_LOG && !fighter.human)
    writeFileSync(`/tmp/tune/log-${level}-${z}-${difficulty}.txt`, r.log.join('\n'));
  off();
  offF();
  offT();
  sim.dispose();
  return { fights: r.fights, worst, tells };
}

test.skipIf(!process.env.TUNE)(
  'chapter 1 tuning table',
  async () => {
    await initPhysics();
    // trial values while tuning: TUNE_JSON='{"hard":{"cooldown":0.5}}' (merged over config.ts)
    if (process.env.TUNE_JSON)
      for (const [d, v] of Object.entries(JSON.parse(process.env.TUNE_JSON) as Record<string, object>))
        Object.assign(DIFFICULTY[d as Difficulty], v);
    const seeds = Number(process.env.SEEDS ?? 6);
    const diffs = (process.env.DIFFS ?? 'story,standard,hard').split(',') as Difficulty[];
    const out: TuneRow[] = [];
    const lines: string[] = ['fight | diff | perfect won, pips, downs | human won, pips/fight, downs, worst'];
    for (const level of (process.env.LEVELS ?? 'c1-01').split(',')) {
      const entries = zonesOf(level);
      for (let z = 0; z < entries.length; z++) {
        const probe = await buildZone(entries[z]);
        if (!probe.campaign?.fights?.length) continue;
        for (const difficulty of diffs) {
          const rows = new Map<string, TuneRow>();
          const row = (id: string) => {
            let r = rows.get(id);
            if (!r) {
              r = {
                fight: id,
                difficulty,
                perfect: { won: 0, runs: 0, pips: 0, downs: 0 },
                human: { won: 0, runs: 0, pips: 0, downs: 0, worst: 0, seconds: 0, tells: 0 },
              };
              rows.set(id, r);
            }
            return r;
          };
          if (!process.env.NO_PERFECT) {
            const p = await playZone(level, z, difficulty, {});
            for (const f of p.fights) {
              const r = row(f.id).perfect;
              r.runs++;
              if (f.state === 'clear' && f.downs === 0) r.won++;
              r.pips += f.pips;
              r.downs += f.downs;
            }
          }
          for (let seed = 1; seed <= seeds; seed++) {
            const h = await playZone(level, z, difficulty, { human: { seed } });
            for (const f of h.fights) {
              const r = row(f.id).human;
              r.runs++;
              if (f.state === 'clear' && f.downs === 0) r.won++;
              r.pips += f.pips;
              r.downs += f.downs;
              r.worst = Math.max(r.worst, h.worst);
              r.seconds += f.seconds;
              r.tells += h.tells.get(f.id) ?? 0;
            }
          }
          for (const r of rows.values()) {
            out.push(r);
            const p = r.perfect,
              h = r.human;
            const line = `${r.fight} | ${difficulty} | ${p.won}/${p.runs}, ${p.pips}, ${p.downs} | ${h.won}/${h.runs}, ${(h.pips / Math.max(1, h.runs)).toFixed(2)}, ${h.downs}, ${h.worst}`;
            lines.push(line);
            console.log(line);
          }
        }
      }
    }
    console.log(lines.join('\n'));
    if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
    expect(out.length).toBeGreaterThan(0);
  },
  7_200_000,
);

/**
 * How fair the campaign's fights are, measured with two test players through the real
 * simulation: the perfect combat bot, and one with a player's limits (a quarter-second reaction,
 * some dodges misjudged: late, the wrong way, or not at all; a slower hand on the view). General:
 * every fight of every built level is measured.
 *
 * Always: on standard, the human-limits player wins most fights (cleared without going down)
 * while taking some damage. With FIGHT_REPORT=1: the full table (story, standard, hard; the
 * perfect bot and eight human seeds), printed for the balance pass.
 */
import { beforeAll, describe, expect, test } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import type { CombatBotOpts } from '../../src/combat/CombatBot';
import { Simulation } from '../../src/gameplay/Simulation';
import { campaignZones, zonesOf } from '../../src/levels/campaign';
import type { LevelData } from '../../src/levels/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { driveZone, type FightRun } from './campaign-run';

interface FightZone {
  levelId: string;
  zone: number;
  data: () => Promise<LevelData>;
}

/** Every zone of every built level that holds a fight. */
async function fightZones(): Promise<FightZone[]> {
  const out: FightZone[] = [];
  for (const levelId of Object.keys(campaignZones)) {
    const entries = zonesOf(levelId);
    for (let z = 0; z < entries.length; z++) {
      const d = await buildZone(entries[z]);
      if (d.campaign?.fights?.length) out.push({ levelId, zone: z, data: () => buildZone(entries[z]) });
    }
  }
  return out;
}

/**
 * Play one zone's fights: from the checkpoint before its first fight to the end of the zone, the
 * campaign autopilot fighting with `fighter`. Returns each fight's outcome.
 */
async function playFights(
  fz: FightZone,
  difficulty: Difficulty,
  fighter: CombatBotOpts,
): Promise<FightRun[]> {
  const data = await fz.data();
  const entry = zonesOf(fz.levelId)[fz.zone];
  const sim = new Simulation(zoneMeta(fz.levelId, fz.zone, entry, data), data, {
    evolve: { seed: 7, slots: [] },
    campaign: { difficulty, weapons: ['edge'], weapon: 'edge' },
  });
  const zone = new ZoneRuntime(sim, data);
  // the last checkpoint before the first fight's way in, along the main line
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
  const seen: Record<string, number> = {};
  const offE = sim.events.on('enemy', (e) => (seen[e.type] = (seen[e.type] ?? 0) + 1));
  // ch1b: (a survival's four waves, with the pauses between them, take longer than one court)
  const r = driveZone(sim, zone, () => zone.tick(), 300, false, fighter);
  offE();
  if (process.env.FIGHT_LOG) console.log(`${fz.levelId}/${fz.zone} enemy events ${JSON.stringify(seen)}`);
  if (process.env.FIGHT_LOG) console.log(`${fz.levelId}/${fz.zone} cp ${best}\n` + r.log.join('\n'));
  sim.dispose();
  return r.fights;
}

const human = (seed: number): CombatBotOpts => ({ human: { seed } });

interface Tally {
  runs: number;
  wins: number;
  pips: number;
  downs: number;
}
const tally = (): Tally => ({ runs: 0, wins: 0, pips: 0, downs: 0 });
const add = (t: Tally, f: FightRun) => {
  t.runs++;
  if (f.state === 'clear' && f.downs === 0) t.wins++;
  t.pips += f.pips;
  t.downs += f.downs;
};

let zones: FightZone[] = [];
beforeAll(async () => {
  await initPhysics();
  zones = await fightZones();
}, 120_000);

describe('fights against a player with human limits', () => {
  test('on standard the human-limits player wins most fights, taking some damage', async () => {
    const all = tally();
    const lines: string[] = [];
    const lost: string[] = [];
    for (const fz of zones) {
      const per = new Map<string, Tally>();
      for (const seed of [1, 2, 3]) {
        for (const f of await playFights(fz, 'standard', human(seed))) {
          // (no tasks: a fight the runner ran past before it began, like 1-8's later waves, was
          // never fought, so it is neither won nor lost)
          if (f.state === 'idle' && f.downs === 0) continue;
          if (!per.has(f.id)) per.set(f.id, tally());
          add(per.get(f.id)!, f);
          add(all, f);
        }
      }
      for (const [id, t] of per) {
        lines.push(`${id}: won ${t.wins}/${t.runs}, pips lost ${(t.pips / t.runs).toFixed(1)} a fight`);
        // every fight is winnable by a human-limits player (at least once in three)
        if (t.wins < 1) lost.push(id);
      }
    }
    console.log('standard, human limits (seeds 1-3):\n  ' + lines.join('\n  '));
    (await import('node:fs')).writeFileSync('/tmp/fights-human.txt', lines.join('\n'));
    expect(lost, 'fights never won').toEqual([]);
    expect(all.runs).toBeGreaterThan(0);
    // most of the time, and not for free
    expect(all.wins / all.runs).toBeGreaterThanOrEqual(0.6);
    expect(all.pips).toBeGreaterThan(0);
  }, 900_000);
});

describe.skipIf(!process.env.FIGHT_REPORT)('fight report (FIGHT_REPORT=1)', () => {
  test('win rates and pips lost per fight, both players, every difficulty', async () => {
    const rows: string[] = [
      'fight | difficulty | perfect: won, pips | human (8 seeds): won, pips/fight, downs',
    ];
    for (const fz of zones)
      for (const difficulty of ['story', 'standard', 'hard'] as Difficulty[]) {
        const perfect = new Map<string, Tally>(),
          hum = new Map<string, Tally>();
        for (const f of await playFights(fz, difficulty, {}))
          add(perfect.get(f.id) ?? perfect.set(f.id, tally()).get(f.id)!, f);
        for (let seed = 1; seed <= 8; seed++)
          for (const f of await playFights(fz, difficulty, human(seed)))
            add(hum.get(f.id) ?? hum.set(f.id, tally()).get(f.id)!, f);
        for (const [id, p] of perfect) {
          const h = hum.get(id)!;
          rows.push(
            `${id} | ${difficulty} | ${p.wins}/${p.runs}, ${p.pips} | ${h.wins}/${h.runs}, ${(h.pips / h.runs).toFixed(1)}, ${h.downs}`,
          );
        }
      }
    console.log(rows.join('\n'));
  }, 3_600_000);
});

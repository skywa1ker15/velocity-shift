/**
 * Shared runner for campaign zones and levels in headless tests: builds a zone the way the game
 * does, runs the campaign autopilot through the real simulation with the zone runtime ticking
 * after it, and reports what happened.
 */
import { CampaignBot, CampaignSession, buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import type { LevelResult, ZoneEntry } from '../../src/campaign/contract';
import { Simulation } from '../../src/gameplay/Simulation';
import type { LevelData, LevelMeta } from '../../src/levels/types';
import { moveStateNames } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';

export interface ZoneRun {
  finished: boolean;
  time: number;
  deaths: number;
  stuck: boolean;
  log: string[];
  sim: Simulation;
  zone: ZoneRuntime;
  lastIndex: number;
}

const fmt = (p: { x: number; y: number; z: number }) =>
  `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`;

/** A LevelMeta for a zone built outside a registry (kit tests). */
export function metaFor(data: LevelData, id = 'kit'): LevelMeta {
  const entry: ZoneEntry = { id, load: async () => ({ build: () => data }) };
  return zoneMeta('c1-00', 0, entry, data);
}

/**
 * Drive one zone to its exit with the campaign bot. `route`: 'main' (the bot's line) or 'shard'
 * (the zone's shard route).
 */
export function driveZone(
  sim: Simulation,
  zone: ZoneRuntime,
  tick: () => void,
  maxSeconds = 240,
  verbose = false,
): ZoneRun {
  const bot = new CampaignBot(sim, zone);
  const log: string[] = [];
  const pl = sim.player;
  const offs = [
    sim.events.on('death', (d) =>
      log.push(
        `DEATH ${d.reason} t=${sim.runTime.toFixed(2)} at ${fmt(pl.pos)} wp=${bot.index} state=${moveStateNames[pl.state]} spd=${pl.speed.toFixed(1)}`,
      ),
    ),
    sim.events.on('checkpoint', (c) => log.push(`checkpoint ${c.index} t=${c.time.toFixed(2)}`)),
    sim.events.on('campaign', (e) =>
      log.push(`campaign ${JSON.stringify(e).slice(0, 110)} t=${sim.runTime.toFixed(2)}`),
    ),
  ];
  const max = Math.round(maxSeconds * 120);
  let stuck = false,
    lastWp = -1;
  for (let t = 0; t < max && !sim.stats.finished && sim.stats.deaths < 8; t++) {
    sim.tick(bot.step());
    tick();
    if (verbose && bot.index !== lastWp) {
      lastWp = bot.index;
      log.push(
        `  wp ${bot.index} t=${sim.runTime.toFixed(2)} pos ${fmt(pl.pos)} spd=${pl.speed.toFixed(1)} ${moveStateNames[pl.state]}`,
      );
    }
    if (bot.stuckTicks > 120 * 25) {
      stuck = true;
      const next = sim.data.bot[bot.index];
      log.push(
        `STUCK at wp ${bot.index}/${sim.data.bot.length} → ${next ? `[${next.p.map((v) => v.toFixed(1))}] ${next.act ?? ''}` : 'end'} pos ${fmt(pl.pos)} state=${moveStateNames[pl.state]}`,
      );
      break;
    }
  }
  for (const f of offs) f();
  const st = sim.stats;
  log.push(
    `RESULT finished=${st.finished} time=${sim.runTime.toFixed(2)} deaths=${st.deaths} wp=${bot.index}/${sim.data.bot.length} goalsDone=${zone.goalsDone} shard=${zone.shard}`,
  );
  return {
    finished: st.finished,
    time: sim.runTime,
    deaths: st.deaths,
    stuck,
    log,
    sim,
    zone,
    lastIndex: bot.index,
  };
}

/** Run one zone's data on its own (kit tests and single-zone checks). */
export async function runZoneData(
  data: LevelData,
  route: 'main' | 'shard' = 'main',
  maxSeconds = 240,
  verbose = false,
) {
  await initPhysics();
  const d: LevelData =
    route === 'shard' && data.campaign?.shardRoute ? { ...data, bot: data.campaign.shardRoute } : data;
  const sim = new Simulation(metaFor(d), d, {
    evolve: { seed: 7, slots: [] },
    campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' },
  });
  const zone = new ZoneRuntime(sim, d);
  const r = driveZone(sim, zone, () => zone.tick(), maxSeconds, verbose);
  return r;
}

export interface LevelRun {
  result: LevelResult | null;
  zones: {
    id: string;
    finished: boolean;
    time: number;
    deaths: number;
    log: string[];
    goalsDone: boolean;
    shard: boolean;
    wallRuns: number;
  }[];
  session: CampaignSession;
}

/** Play a whole level through a session: every zone in order, carrying the run's state. */
export async function runLevel(
  levelId: string,
  zones: readonly ZoneEntry[],
  route: 'main' | 'shard' = 'main',
  maxSeconds = 300,
): Promise<LevelRun> {
  await initPhysics();
  const session = new CampaignSession(levelId, zones);
  const out: LevelRun = { result: null, zones: [], session };
  for (;;) {
    const entry = session.entry;
    const built = await buildZone(entry);
    const data: LevelData =
      route === 'shard' && built.campaign?.shardRoute ? { ...built, bot: built.campaign.shardRoute } : built;
    const sim = new Simulation(zoneMeta(levelId, session.zone, entry, data), data, {
      evolve: { seed: 7, slots: [] },
      campaign: session.simOptions(),
    });
    const zone = session.enter(sim, data);
    const r = driveZone(sim, zone, () => session.tick(), maxSeconds);
    out.zones.push({
      id: entry.id,
      finished: r.finished,
      time: r.time,
      deaths: r.deaths,
      log: r.log,
      goalsDone: zone.goalsDone,
      shard: zone.shard,
      wallRuns: sim.stats.wallRuns,
    });
    if (!r.finished) {
      sim.dispose();
      break;
    }
    const next = session.completeZone();
    sim.dispose();
    if (next === 'done') {
      out.result = session.result;
      break;
    }
  }
  return out;
}

/**
 * Shared runner for campaign zones and levels in headless tests: builds a zone the way the game
 * does, runs the campaign autopilot through the real simulation with the zone runtime ticking
 * after it, and reports what happened.
 */
import { CampaignBot, CampaignSession, buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import type { Difficulty, LevelResult, ZoneEntry } from '../../src/campaign/contract';
import type { CombatBotOpts } from '../../src/combat/CombatBot';
import { Simulation } from '../../src/gameplay/Simulation';
import type { LevelData, LevelMeta } from '../../src/levels/types';
import { moveStateNames } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';

/** One fight as the autopilot played it. */
export interface FightRun {
  id: string;
  state: 'idle' | 'active' | 'clear';
  /** Pips lost while it ran, seconds it took (start to clear), times the runner went down in it. */
  pips: number;
  seconds: number;
  downs: number;
}

export interface ZoneRun {
  finished: boolean;
  /** Seconds the autopilot spent fighting, and each fight's outcome. */
  fightSeconds: number;
  fights: FightRun[];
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
  fighter: CombatBotOpts = {},
): ZoneRun {
  const bot = new CampaignBot(sim, zone, fighter);
  const cb = sim.combat;
  const fights = new Map<string, FightRun & { t0: number; lost0: number }>();
  for (const f of cb?.fights ?? [])
    fights.set(f.id, { id: f.id, state: 'idle', pips: 0, seconds: 0, downs: 0, t0: -1, lost0: 0 });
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
    sim.events.on('fight', (e) => {
      const f = fights.get(e.id);
      if (!f || !cb) return;
      log.push(`fight ${e.type} ${e.id} t=${sim.runTime.toFixed(2)} pips=${cb.integrity}`);
      if (e.type === 'start') {
        f.t0 = sim.runTime;
        f.lost0 = cb.damageTaken;
      } else if (e.type === 'clear') {
        f.seconds += sim.runTime - f.t0;
        f.pips += cb.damageTaken - f.lost0;
      } else if (e.type === 'reset' && f.t0 >= 0) {
        // the runner went down: the lost attempt's pips and time still count against the fight
        f.downs++;
        f.seconds += sim.runTime - f.t0;
        f.pips += cb.damageTaken - f.lost0;
        f.t0 = -1;
      }
    }),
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
  for (const f of fights.values()) f.state = cb?.fightState(f.id) ?? 'idle';
  return {
    finished: st.finished,
    fightSeconds: bot.fightTicks / 120,
    fights: [...fights.values()].map(({ id, state, pips, seconds, downs }) => ({
      id,
      state,
      pips,
      seconds,
      downs,
    })),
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
    fightSeconds: number;
    fights: FightRun[];
    /** Enemies the zone holds, and how many the run defeated. */
    enemies: number;
    defeated: number;
  }[];
  session: CampaignSession;
}

export interface LevelRunOpts {
  difficulty?: Difficulty;
  /** The fighter's limits (default: the perfect combat bot). */
  fighter?: CombatBotOpts;
  /** Log every waypoint reached (debugging a run). */
  verbose?: boolean;
}

/** Play a whole level through a session: every zone in order, carrying the run's state. */
export async function runLevel(
  levelId: string,
  zones: readonly ZoneEntry[],
  route: 'main' | 'shard' = 'main',
  maxSeconds = 300,
  o: LevelRunOpts = {},
): Promise<LevelRun> {
  await initPhysics();
  const session = new CampaignSession(levelId, zones, { difficulty: o.difficulty ?? 'standard' });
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
    const r = driveZone(sim, zone, () => session.tick(), maxSeconds, o.verbose ?? false, o.fighter);
    const cb = sim.combat!;
    out.zones.push({
      fightSeconds: r.fightSeconds,
      fights: r.fights,
      enemies: cb.enemyTotal.standard + cb.enemyTotal.elite,
      defeated: cb.defeated.standard + cb.defeated.elite,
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

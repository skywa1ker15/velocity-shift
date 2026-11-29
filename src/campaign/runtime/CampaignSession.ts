/**
 * A run through one campaign level: its zones in order, and everything the run carries from one
 * zone to the next.
 *
 * A zone is an ordinary level with its own simulation. Reaching a zone's exit with its goals done
 * "shifts" the runner to the next zone; the session banks what the zone's simulation counted and
 * hands the next one what the runner carries: Integrity, the weapon in hand, the shard, secrets
 * and pages. The level's time is the sum of the zones' own clocks, so the shift itself (and the
 * load behind it) never counts. Finishing the last zone produces the contract's `LevelResult`.
 *
 * Headless and deterministic. The game (app/Game.ts) drives one of these in the browser; the
 * completion tests (tests/sim) drive one directly.
 */
import type { Simulation } from '../../gameplay/Simulation';
import type { LevelData, LevelMeta } from '../../levels/types';
import type { CampaignSimOptions, Difficulty, LevelResult, WeaponId, ZoneEntry } from '../contract';
import { ZoneRuntime, type Objective } from './ZoneRuntime';

export interface CampaignStart {
  difficulty?: Difficulty;
  /** Weapons the runner owns, and the one in hand (defaults: the sword). */
  weapons?: WeaponId[];
  weapon?: WeaponId;
}

/** Running totals of a level (see LevelResult). */
interface Totals {
  seconds: number;
  deaths: number;
  falls: number;
  damageTaken: number;
  standard: number;
  elite: number;
  enemies: number;
  envKills: number;
  weapons: Set<WeaponId>;
  moves: Set<string>;
  bestChain: number;
  broken: number;
  objects: number;
  optional: Set<string>;
}

const newTotals = (): Totals => ({
  seconds: 0,
  deaths: 0,
  falls: 0,
  damageTaken: 0,
  standard: 0,
  elite: 0,
  enemies: 0,
  envKills: 0,
  weapons: new Set(),
  moves: new Set(),
  bestChain: 0,
  broken: 0,
  objects: 0,
  optional: new Set(),
});

/** What the HUD and the debug hooks read (plain data, safe to hand to the UI store). */
export interface CampaignSnapshot {
  levelId: string;
  /** Zone index (0-based), how many zones, and the current zone's id and title. */
  zone: number;
  zones: number;
  zoneId: string;
  zoneTitle: string;
  /** Level time so far in seconds (zones' own clocks; shifts do not count). */
  seconds: number;
  objective: Objective | null;
  goals: { id: string; label: string; optional: boolean; done: boolean; progress: number; of: number }[];
  /** The exit of the current zone is open. */
  exitOpen: boolean;
  shard: boolean;
  secrets: string[];
  pages: string[];
  integrity: number | null;
  maxIntegrity: number | null;
  weapon: WeaponId;
  deaths: number;
  falls: number;
}

/** Chapter defaults for a zone that names no look or music of its own. */
const CHAPTER_ENV: Record<string, string> = { c1: 'halcyon' };
const CHAPTER_MUSIC: Record<string, string> = { c1: 'awakening' };

/**
 * The look (universe) a chapter's zones are shown in. Chapter 1 uses the base hand-drawn look,
 * the only one that shows a zone's own environment preset (every other universe brings its own
 * palette, sky and light and ignores the preset's). To try the design's "painted treatment" on
 * Halcyon instead, set c1 to 'painted' here: the Halcyon presets' colours then no longer apply.
 */
const CHAPTER_UNIVERSE: Record<string, string> = { c1: 'anime' };
export const chapterUniverse = (levelId: string): string => CHAPTER_UNIVERSE[levelId.slice(0, 2)] ?? 'anime';

/** The id a zone's simulation runs under (never a course id, never saved as a course record). */
export const zoneSimId = (levelId: string, zone: number) => `${levelId}/z${zone + 1}`;

/**
 * The `LevelMeta` a zone's simulation runs under. Zones carry no medals or course objectives; the
 * spawn is the zone's first checkpoint.
 */
export function zoneMeta(levelId: string, zone: number, entry: ZoneEntry, data: LevelData): LevelMeta {
  const cp = data.checkpoints[0];
  if (!cp) throw new Error(`campaign zone ${entry.id} has no spawn checkpoint`);
  const chapter = levelId.slice(0, 2);
  const c = data.campaign ?? {};
  let lowest = Infinity;
  for (const s of data.solids) if (s.collide !== false) lowest = Math.min(lowest, s.p[1] - s.s[1] / 2);
  const killY = c.killY ?? (c.ground !== undefined ? c.ground + 1.5 : lowest - 25);
  return {
    id: zoneSimId(levelId, zone),
    index: zone,
    name: entry.title ?? entry.id,
    subtitle: levelId,
    description: '',
    env: entry.env ?? CHAPTER_ENV[chapter] ?? 'training',
    music: entry.music ?? CHAPTER_MUSIC[chapter] ?? 'awakening',
    spawn: { p: [cp.p[0], cp.p[1], cp.p[2]], yaw: cp.yaw },
    killY,
    medals: { bronze: 4, silver: 3, gold: 2, platinum: 1 },
    objectives: [],
    seed: hash(entry.id),
  };
}

const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 0x7fffffff;
};

/** Build a zone's level data from its registry entry (zones are hand-authored: nothing is composed onto them). */
export async function buildZone(entry: ZoneEntry): Promise<LevelData> {
  const data = (await entry.load()).build();
  if (!data.campaign) data.campaign = {};
  return data;
}

export class CampaignSession {
  /** Index of the zone being played. */
  zone = 0;
  /** The current zone's runtime (null between zones). */
  runtime: ZoneRuntime | null = null;
  /** Set when the last zone is finished. */
  result: LevelResult | null = null;

  readonly difficulty: Difficulty;
  readonly weapons: WeaponId[];
  weapon: WeaponId;
  /** Integrity carried between zones (undefined: full). */
  integrity: number | undefined = undefined;
  shard = false;
  readonly secrets: string[] = [];
  readonly pages: string[] = [];
  readonly comms: string[] = [];

  private totals = newTotals();
  private sim: Simulation | null = null;
  private data: LevelData | null = null;
  private off: (() => void)[] = [];
  /** Time and counts of the current zone lost to a zone restart (a failed defence): still owed. */
  private owed = 0;

  constructor(
    readonly levelId: string,
    readonly zones: readonly ZoneEntry[],
    private readonly start: CampaignStart = {},
  ) {
    if (!zones.length) throw new Error(`campaign level ${levelId} has no zones`);
    this.difficulty = start.difficulty ?? 'standard';
    this.weapons = [...(start.weapons ?? ['edge'])];
    this.weapon = start.weapon ?? this.weapons[0] ?? 'edge';
  }

  get entry(): ZoneEntry {
    return this.zones[this.zone];
  }
  get last(): boolean {
    return this.zone >= this.zones.length - 1;
  }

  /** What the next zone's Simulation is given (SimOptions.campaign). */
  simOptions(): CampaignSimOptions {
    return {
      difficulty: this.difficulty,
      integrity: this.integrity,
      weapons: [...this.weapons],
      weapon: this.weapon,
    };
  }

  /** Attach to the freshly built simulation of the current zone. */
  enter(sim: Simulation, data: LevelData): ZoneRuntime {
    this.leave();
    this.sim = sim;
    this.data = data;
    this.owed = 0;
    this.runtime = new ZoneRuntime(sim, data, {
      shard: this.shard,
      secrets: this.secrets,
      pages: this.pages,
      comms: this.comms,
    });
    const t = this.totals;
    this.off.push(
      sim.events.on('death', ({ reason }) => {
        // falls respawn the runner as on the courses; anything else is a death
        if (reason === 'void') t.falls++;
        else t.deaths++;
      }),
      sim.events.on('enemy', (e) => {
        if (e.type === 'death' && e.by === 'env') t.envKills++;
        if ((e.type === 'hit' || e.type === 'death') && e.by && e.by !== 'env' && e.by !== 'body')
          t.weapons.add(e.by);
      }),
      sim.events.on('weapon', (w) => {
        this.weapon = w.to;
      }),
    );
    // past the first zone the run is already under way: the clock does not wait for a key
    if (this.zone > 0 && !sim.stats.started) {
      sim.stats.started = true;
      sim.events.emit('start', {});
    }
    return this.runtime;
  }

  /** Advance the zone runtime one tick. Call straight after `sim.tick()`. */
  tick() {
    const rt = this.runtime,
      sim = this.sim;
    if (!rt || !sim) return;
    rt.tick();
    if (rt.failedGoal) this.restartZone();
  }

  /** Level time so far: finished zones plus the current zone's clock. */
  get seconds(): number {
    return this.totals.seconds + this.owed + (this.sim?.runTime ?? 0);
  }

  /**
   * The current zone's exit was reached (the simulation's `finish` event). Banks the zone and
   * moves on: returns 'next' when another zone follows (build it, then `enter`), or 'done' with
   * `result` set.
   */
  completeZone(): 'next' | 'done' {
    const sim = this.sim,
      rt = this.runtime,
      data = this.data;
    if (!sim || !rt || !data) throw new Error('campaign: no zone is running');
    this.bank(sim, rt, data);
    this.leave();
    if (!this.last) {
      this.zone++;
      return 'next';
    }
    const t = this.totals;
    this.result = {
      levelId: this.levelId,
      difficulty: this.difficulty,
      seconds: t.seconds,
      deaths: t.deaths,
      falls: t.falls,
      damageTaken: t.damageTaken,
      enemies: { standard: t.standard, elite: t.elite, total: t.enemies },
      envKills: t.envKills,
      weaponsUsed: [...t.weapons],
      moveKinds: t.moves.size,
      bestChain: t.bestChain,
      // INTEGRATOR: ranged weapons do not exist yet; when one does, count its shots here (the
      // contract has no event for a shot fired).
      shots: { fired: 0, hit: 0 },
      objects: { broken: t.broken, total: t.objects },
      shard: this.shard,
      optionalDone: [...t.optional],
      secretsFound: [...this.secrets],
      pagesFound: [...this.pages],
    };
    return 'done';
  }

  private bank(sim: Simulation, rt: ZoneRuntime, data: LevelData) {
    const t = this.totals,
      st = sim.stats;
    t.seconds += sim.runTime + this.owed;
    this.owed = 0;
    const combat = sim.combat;
    if (combat) {
      t.damageTaken += combat.damageTaken;
      t.standard += combat.defeated.standard;
      t.elite += combat.defeated.elite;
      this.integrity = combat.integrity;
      this.weapon = combat.weapon;
    }
    for (const f of data.campaign?.fights ?? []) for (const w of f.waves) t.enemies += w.spawns.length;
    if (st.slashes > 0) t.weapons.add('edge');
    if (st.jumps) t.moves.add('jump');
    if (st.doubleJumps) t.moves.add('doubleJump');
    if (st.dashes) t.moves.add('dash');
    if (st.slides) t.moves.add('slide');
    if (st.wallRuns) t.moves.add('wallRun');
    if (st.wallJumps) t.moves.add('wallJump');
    if (st.vaults) t.moves.add('vault');
    if (st.airCuts) t.moves.add('airCut');
    if (st.wallCuts) t.moves.add('wallCut');
    t.bestChain = Math.max(t.bestChain, st.bestCombo);
    t.broken += st.cuts + st.smashes;
    t.objects += data.breakables.length;
    for (const id of rt.optionalDone) t.optional.add(id);
    this.shard = this.shard || rt.shard;
    for (const id of rt.secrets) if (!this.secrets.includes(id)) this.secrets.push(id);
    for (const id of rt.pages) if (!this.pages.includes(id)) this.pages.push(id);
    for (const id of rt.commsShown) if (!this.comms.includes(id)) this.comms.push(id);
  }

  /**
   * A defence was lost: the zone starts again from its first checkpoint with what the runner
   * carried in. The time already spent in it still counts.
   */
  private restartZone() {
    const sim = this.sim,
      data = this.data;
    if (!sim || !data) return;
    this.owed += sim.runTime;
    this.totals.deaths++;
    const started = sim.stats.started;
    this.runtime?.dispose();
    sim.restart();
    if (started) sim.stats.started = true;
    this.runtime = new ZoneRuntime(sim, data, {
      shard: this.shard,
      secrets: this.secrets,
      pages: this.pages,
      comms: this.comms,
    });
  }

  /** Detach from the current zone's simulation (it is about to be disposed). */
  leave() {
    for (const f of this.off) f();
    this.off.length = 0;
    this.runtime?.dispose();
    this.runtime = null;
    this.sim = null;
    this.data = null;
  }

  /** Tests and debug: move to zone `n` (0-based), keeping what the run carries. Build it, then `enter`. */
  jumpTo(n: number) {
    this.leave();
    this.result = null;
    this.zone = Math.max(0, Math.min(this.zones.length - 1, Math.round(n)));
  }

  /** A fresh session for the same level (a level restart). */
  restarted(): CampaignSession {
    this.leave();
    return new CampaignSession(this.levelId, this.zones, this.start);
  }

  snapshot(): CampaignSnapshot {
    const rt = this.runtime,
      combat = this.sim?.combat ?? null;
    return {
      levelId: this.levelId,
      zone: this.zone,
      zones: this.zones.length,
      zoneId: this.entry.id,
      zoneTitle: this.entry.title ?? this.entry.id,
      seconds: this.seconds,
      objective: rt?.objective ?? null,
      goals:
        rt?.goals.map((g) => ({
          id: g.def.id,
          label: g.def.label,
          optional: !!g.def.optional,
          done: g.done,
          progress: g.progress,
          of: g.of,
        })) ?? [],
      exitOpen: rt?.goalsDone ?? false,
      shard: this.shard || !!rt?.shard,
      secrets: [...this.secrets, ...(rt?.secrets.filter((s) => !this.secrets.includes(s)) ?? [])],
      pages: [...this.pages, ...(rt?.pages.filter((p) => !this.pages.includes(p)) ?? [])],
      integrity: combat ? combat.integrity : (this.integrity ?? null),
      maxIntegrity: combat ? combat.maxIntegrity : null,
      weapon: combat ? combat.weapon : this.weapon,
      deaths: this.totals.deaths,
      falls: this.totals.falls,
    };
  }
}

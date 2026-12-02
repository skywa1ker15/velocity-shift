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
import { SLAM } from '../../combat/weapons/breaker';
import type { CombatSim } from '../../combat/Combat';
import type { EvoCarry } from '../../evolution/Evolution';
import type { Simulation } from '../../gameplay/Simulation';
import type { LevelData, LevelMeta } from '../../levels/types';
import type { CampaignSimOptions, Difficulty, GoalDef, LevelResult, WeaponId, ZoneEntry } from '../contract';
import { ZoneRuntime, type Objective } from './ZoneRuntime';
// story: the comms' words come from the chapter's story module
import { applyStory } from '../story';

export interface CampaignStart {
  difficulty?: Difficulty;
  /** Weapons the runner owns, and the one in hand (defaults: the sword). */
  weapons?: WeaponId[];
  weapon?: WeaponId;
  // wiring: the level's shard is already owned (found on an earlier run): it is marked `taken` in
  // its zone (not drawn, not picked up, not reported as found on this run).
  shardOwned?: boolean;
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
  shotsFired: number;
  shotsHit: number;
  moves: Set<string>;
  bestChain: number;
  broken: number;
  objects: number;
  optional: Set<string>;
  kills: Record<string, number>;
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
  shotsFired: 0,
  shotsHit: 0,
  moves: new Set(),
  bestChain: 0,
  broken: 0,
  objects: 0,
  optional: new Set(),
  kills: {},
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
  goals: {
    id: string;
    label: string;
    optional: boolean;
    done: boolean;
    // wiring: a spoiled optional goal (`untouched` after a hit) or a lost defence
    failed: boolean;
    progress: number;
    of: number;
  }[];
  /** The exit of the current zone is open. */
  exitOpen: boolean;
  shard: boolean;
  secrets: string[];
  pages: string[];
  integrity: number | null;
  maxIntegrity: number | null;
  weapon: WeaponId;
  // chapter 2 (maren): whole charges in the Arc Caster's cell (null or absent when it is not on the rack)
  cell?: number | null;
  // chapter 3 (emberlock): the Breaker's Slam, 0..1 ready (1: ready; null or absent off the rack)
  slam?: number | null;
  deaths: number;
  falls: number;
  // wiring: pips lost in the level so far
  damageTaken: number;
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
/**
 * A chapter's home is its own look ('anime' draws the zone's own environment, its chapter's family
 * of skies and palettes). Overhaul phase 5: the world still shifts as the runner goes on, but only
 * among universes that belong to the chapter, so a chapter keeps its identity: Halcyon's city goes
 * comic-book and neon; Maren's harbour to watercolour and ink; Emberlock's foundry to comic, voxel
 * and the Bloom; the Glass Wilds to facets, the Bloom and watercolour; the Still to ink, watercolour
 * and facets; and the Tear, where the worlds collide, to every one of them.
 */
export const CHAPTER_SHIFTS: Record<string, readonly string[]> = {
  c1: ['anime', 'comic', 'neon'],
  c2: ['anime', 'painted', 'ink'],
  c3: ['anime', 'comic', 'voxel', 'psyche'],
  c4: ['anime', 'lowpoly', 'psyche', 'painted'],
  c5: ['anime', 'ink', 'painted', 'lowpoly'],
  c6: ['anime', 'synth', 'corrupt', 'neon', 'voxel', 'psyche', 'comic', 'ink', 'painted', 'lowpoly'],
};
export const chapterUniverse = (levelId: string): string => CHAPTER_UNIVERSE[levelId.slice(0, 2)] ?? 'anime';
export const chapterShifts = (levelId: string): readonly string[] =>
  CHAPTER_SHIFTS[levelId.slice(0, 2)] ?? CHAPTER_SHIFTS.c1;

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
  // story: the zone's comms in their final words (campaign/story; the level places them by id)
  applyStory(entry.id, data);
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
  /** Evolve's state carried between zones (abilities, Flux, running power-ups); undefined: fresh. */
  evo: EvoCarry | undefined = undefined;
  readonly secrets: string[] = [];
  readonly pages: string[] = [];
  readonly comms: string[] = [];

  private totals = newTotals();
  // bosses: the level-wide optional rules met in the zones played so far
  private readonly levelRules: GoalDef[] = [];
  /** Pages each zone holds, by zone index, as the zones are built (for CompleteContext.pagesTotal). */
  private readonly zonePages = new Map<number, number>();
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
    this.zonePages.set(this.zone, data.campaign?.pages?.length ?? 0);
    // a shard already owned, or already picked up earlier in this run, is not there any more
    const sh = data.campaign?.shard;
    if (sh && (this.shard || this.start.shardOwned)) sh.taken = true;
    this.sim = sim;
    this.data = data;
    this.owed = 0;
    this.runtime = new ZoneRuntime(sim, data, {
      shard: this.shard,
      secrets: this.secrets,
      pages: this.pages,
      comms: this.comms,
    });
    // Evolve runs on through the level: what was gained in earlier zones is still held
    if (this.evo) sim.evo?.restore(this.evo);
    const t = this.totals;
    this.off.push(
      sim.events.on('death', ({ reason }) => {
        // falls are the combat layer's count (they respawn the runner and cost no pip); anything
        // else is a death (going down to zero Integrity among them)
        if (reason !== 'void') t.deaths++;
      }),
      sim.events.on('weapon', (w) => {
        this.weapon = w.to;
      }),
      // a weapon used at all counts (not only one that hits an enemy), and each of its moves is
      // a move kind of its own for the rank's variety
      sim.events.on('weaponUse', (e) => {
        t.weapons.add(e.weapon);
        t.moves.add(e.weapon + ':' + e.move);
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

  /** Pages in the whole level, once every zone has been built in this run (else undefined). */
  get pagesTotal(): number | undefined {
    if (this.zonePages.size < this.zones.length) return undefined;
    let n = 0;
    for (const v of this.zonePages.values()) n += v;
    return n;
  }

  /** The shard is held in this run (picked up in a finished zone or the current one). */
  get shardHeld(): boolean {
    return this.shard || !!this.runtime?.shard;
  }

  /** Pages found in this run so far, the current zone's included. */
  get pagesHeld(): string[] {
    return [...this.pages, ...(this.runtime?.pages.filter((p) => !this.pages.includes(p)) ?? [])];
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
      const src = (id: string) => /^c\d-\d\d-/.exec(id)?.[0];
      const from = src(this.entry.id);
      this.zone++;
      // overhaul phase 7: a run of chapters 1 to 3 is two of the old levels back to back. Each one's
      // routes were built for an Evolve that starts fresh with it (a Spring carried in throws the
      // runner over the roofs and stones it was laid out for), so Evolve starts again where the
      // second one begins
      if (from && src(this.entry.id) && src(this.entry.id) !== from) this.evo = undefined;
      return 'next';
    }
    const t = this.totals;
    // bosses: level-wide optional rules (no falls, no deaths, under a time), judged on the totals
    for (const g of this.levelRules) {
      if (g.kind !== 'level') continue;
      const ok =
        g.rule === 'no-falls'
          ? t.falls === 0
          : g.rule === 'no-deaths'
            ? t.deaths === 0
            : t.seconds < (g.seconds ?? Infinity);
      if (ok) t.optional.add(/^c\d-\d\d-/.test(g.id) ? g.id : `${this.levelId.slice(0, 5)}-${g.id}`);
    }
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
      shots: { fired: t.shotsFired, hit: t.shotsHit },
      objects: { broken: t.broken, total: t.objects },
      shard: this.shard,
      optionalDone: [...t.optional],
      secretsFound: [...this.secrets],
      pagesFound: [...this.pages],
      kills: { ...t.kills },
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
      this.bankCombat(combat);
      t.standard += combat.defeated.standard;
      t.elite += combat.defeated.elite;
      t.envKills += combat.envKills;
      for (const [k, n] of Object.entries(combat.defeatedByKind)) t.kills[k] = (t.kills[k] ?? 0) + n;
      for (const w of combat.weaponsUsed) t.weapons.add(w);
      this.integrity = combat.integrity;
      this.weapon = combat.weapon;
    }
    if (sim.evo) this.evo = temperCarry(sim.evo.carry());
    // every enemy the zone holds (its fights' waves), whether or not the runner beat them all
    if (combat) t.enemies += combat.enemyTotal.standard + combat.enemyTotal.elite;
    else for (const f of data.campaign?.fights ?? []) for (const w of f.waves) t.enemies += w.spawns.length;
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
    t.broken += st.cuts + st.smashes + (st.weaponCuts ?? 0); // ch1-polish: the Fangs' cuts too
    t.objects += data.breakables.length;
    // an optional goal written without its level's prefix is scored under the level it was written
    // for ('manifest' in zone c3-01-b is 'c3-01-manifest'); runs keep those ids
    const src = /^c\d-\d\d/.exec(this.entry.id)?.[0];
    for (const id of rt.optionalDone) t.optional.add(/^c\d-\d\d-/.test(id) || !src ? id : `${src}-${id}`);
    // bosses: the zone's level-wide rules are judged when the level is done
    for (const g of data.campaign?.goals ?? [])
      if (g.kind === 'level') {
        // overhaul phase 7 (audit item 16): scored under the old level the zone was written for, as
        // its other optional goals are (a run's id would never match its metadata)
        const rule = /^c\d-\d\d-/.test(g.id) || !src ? g : { ...g, id: `${src}-${g.id}` };
        if (!this.levelRules.some((o) => o.id === rule.id)) this.levelRules.push(rule);
      }
    this.shard = this.shard || rt.shard;
    for (const id of rt.secrets) if (!this.secrets.includes(id)) this.secrets.push(id);
    for (const id of rt.pages) if (!this.pages.includes(id)) this.pages.push(id);
    for (const id of rt.commsShown) if (!this.comms.includes(id)) this.comms.push(id);
  }

  /** What the combat layer counted that a zone restart would wipe: falls, pips lost, shots. */
  private bankCombat(c: CombatSim) {
    const t = this.totals;
    t.falls += c.falls;
    t.damageTaken += c.damageTaken;
    t.shotsFired += c.shots.fired;
    t.shotsHit += c.shots.hit;
  }

  /**
   * A defence was lost: the zone starts again from its first checkpoint with what the runner
   * carried in. The time already spent in it still counts, and so do its falls and the pips lost.
   */
  private restartZone() {
    const sim = this.sim,
      data = this.data;
    if (!sim || !data) return;
    if (sim.combat) this.bankCombat(sim.combat);
    this.owed += sim.runTime;
    this.totals.deaths++;
    const started = sim.stats.started;
    this.runtime?.dispose();
    sim.restart();
    if (started) sim.stats.started = true;
    if (this.evo) sim.evo?.restore(this.evo);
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

  /** A fresh session for the same level (a level restart), with `start` changed where given. */
  restarted(start: Partial<CampaignStart> = {}): CampaignSession {
    this.leave();
    return new CampaignSession(this.levelId, this.zones, { ...this.start, ...start });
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
          failed: g.failed,
          progress: g.progress,
          of: g.of,
        })) ?? [],
      exitOpen: rt?.goalsDone ?? false,
      shard: this.shardHeld,
      secrets: [...this.secrets, ...(rt?.secrets.filter((s) => !this.secrets.includes(s)) ?? [])],
      pages: this.pagesHeld,
      integrity: combat ? combat.integrity : (this.integrity ?? null),
      maxIntegrity: combat ? combat.maxIntegrity : null,
      weapon: combat ? combat.weapon : this.weapon,
      cell: casterCell(combat),
      slam: breakerSlam(combat), // chapter 3 (emberlock)
      deaths: this.totals.deaths,
      falls: this.totals.falls + (combat?.falls ?? 0),
      damageTaken: this.totals.damageTaken + (combat?.damageTaken ?? 0),
    };
  }
}

// ----- progression: Evolve between zones ---------------------------------------------------------
/**
 * How many ability levels Evolve carries from one zone of a level into the next. Inside a zone it
 * grows as it always has; across a long level it no longer snowballs into an unstoppable last
 * zone: what crosses the shift is capped just under the third Evolve stage, trimmed from the
 * abilities raised furthest (so the build keeps its breadth). Synergies, Flux, running power-ups and
 * the run's statistics carry unchanged.
 */
export const EVO_CARRY_CAP = 10;

export function temperCarry(c: EvoCarry, cap = EVO_CARRY_CAP): EvoCarry {
  const levels = { ...c.levels };
  const total = () => Object.values(levels).reduce((n: number, v) => n + (v ?? 0), 0);
  let guard = 64;
  while (total() > cap && guard-- > 0) {
    let top: string | null = null;
    for (const [id, v] of Object.entries(levels))
      if ((v ?? 0) > 0 && (!top || (v ?? 0) >= (levels[top as keyof typeof levels] ?? 0))) top = id;
    if (!top) break;
    levels[top as keyof typeof levels] = (levels[top as keyof typeof levels] ?? 0) - 1;
  }
  return { ...c, levels };
}

// chapter 3 (emberlock): how ready the Breaker's Slam is, for the HUD (stepped to tenths)
function breakerSlam(
  combat: { rack: { weaponOf(id: 'breaker'): unknown } } | null | undefined,
): number | null {
  const w = combat?.rack.weaponOf('breaker') as { cooldown: number } | undefined;
  return w ? Math.round((1 - Math.min(1, w.cooldown / SLAM.cooldown)) * 10) / 10 : null;
}

// chapter 2 (maren): whole charges in the Arc Caster's cell, for the HUD
function casterCell(combat: { rack: { weaponOf(id: 'caster'): unknown } } | null | undefined): number | null {
  const w = combat?.rack.weaponOf('caster') as { charges: number } | undefined;
  return w ? Math.floor(w.charges + 1e-6) : null;
}

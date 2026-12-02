/**
 * The campaign contract: the types shared between the campaign's layers.
 *
 * Owner: the integrator. Additive changes only (mark them `// <area>:`), never rename or remove.
 *
 * Who writes and who reads:
 *  - Level authors (levels/campaign) write `ZoneCampaign` data on each zone's LevelData.
 *  - The combat simulation (src/combat) runs `FightDef`s and publishes `EnemyState`s and events.
 *  - The zone runtime (campaign/runtime) runs goals, pickups, exits and the run's totals.
 *  - Presentation (enemy views, HUD, effects) only reads.
 *
 * A campaign level is an ordered list of zones. Each zone is an ordinary `LevelData` (built by the
 * same builders, simulated by the same `Simulation`) with a `campaign` block. The existing courses
 * have no `campaign` block, so nothing here can touch them.
 *
 * Design source of truth: docs/campaign/01..08.
 */
import type { Vec3Tuple } from '../core/math';
import type { LevelData } from '../levels/types';

// ----- identity -------------------------------------------------------------------------------
export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6;
/** The seven weapons: the sword, then one per chapter (docs/campaign/04). */
export type WeaponId = 'edge' | 'fangs' | 'caster' | 'breaker' | 'lash' | 'gauntlets' | 'line';
export const WEAPON_IDS: readonly WeaponId[] = [
  'edge',
  'fangs',
  'caster',
  'breaker',
  'lash',
  'gauntlets',
  'line',
];
/** The weapon each chapter's Keystone becomes. */
export const CHAPTER_WEAPON: Record<ChapterId, WeaponId> = {
  1: 'fangs',
  2: 'caster',
  3: 'breaker',
  4: 'lash',
  5: 'gauntlets',
  6: 'line',
};
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S' | 'S+';
export const RANKS: readonly Rank[] = ['D', 'C', 'B', 'A', 'S', 'S+'];
/** What a level is (docs/campaign/03), and which rank weighting it uses (docs/campaign/05). */
export type LevelKind =
  'traversal' | 'combat' | 'exploration' | 'puzzle' | 'chase' | 'survival' | 'mixed' | 'boss';
export type RankKind = 'traversal' | 'combat' | 'exploration' | 'mixed' | 'boss';
export type Difficulty = 'story' | 'standard' | 'hard';

/** Level ids are 'c<chapter>-<two digits>', e.g. 'c1-01' .. 'c6-05'. */
export const levelId = (chapter: ChapterId, index: number) => `c${chapter}-${String(index).padStart(2, '0')}`;

// ----- zones ----------------------------------------------------------------------------------
/** One zone of a campaign level: its own lazy chunk, built into an ordinary LevelData. */
export interface ZoneEntry {
  id: string;
  load: () => Promise<{ build(): LevelData }>;
  /** Environment preset and music for this zone (default: the chapter's). */
  env?: string;
  music?: string;
  // levels: the zone's name for the HUD and the loading line ("Laundry Terraces").
  title?: string;
}

/** The campaign block of a zone's LevelData. Everything is optional: a zone can be a plain run. */
export interface ZoneCampaign {
  /** The run pass (levels/campaign/spice.ts) has been applied. */
  spiced?: boolean;
  /** Enemy encounters in this zone. */
  fights?: FightDef[];
  /**
   * What must be done before the zone's exit opens. The exit is the zone's `finish` volume.
   * Empty or absent: reaching the exit is enough.
   */
  goals?: GoalDef[];
  /** The level's Keystone shard, if it is in this zone. */
  shard?: {
    p: Vec3Tuple;
    // enemy-view: optional. True when this shard is already owned (found on an earlier run, or
    // earlier in this run before the zone was rebuilt): the view then draws nothing. Set by
    // whoever builds the zone's LevelData for play; absent means "still there".
    taken?: boolean;
  };
  /** Secret areas (entering the box finds it) and collectible story pages. */
  secrets?: { id: string; p: Vec3Tuple; s: Vec3Tuple }[];
  pages?: { id: string; p: Vec3Tuple }[];
  /** Story captions (docs/campaign/01): shown once when their cue fires. */
  comms?: CommsCue[];
  /** A second bot route that collects the shard and rejoins the main line (for the completion tests). */
  shardRoute?: LevelData['bot'];
  // levels: the height of the zone's ground (streets, water, the pit floor). Everything that
  // stands must reach it, directly or through what it stands on (the completion tests check).
  ground?: number;
  // levels: falling below this height is a fall (default: `ground` + 1.5, else the lowest solid - 25).
  killY?: number;
  // ch1b: objects the zone's enemies attack, which the runner defends (a `defend` goal names one by
  // id). The combat simulation keeps their health; see DefendTargetDef.
  targets?: DefendTargetDef[];
  // ch1b: floor panels that spark on a cycle: live while the entity `entity` (a mover) stands at the
  // top of its travel. A live panel costs a runner on it a pip and stings an enemy on it.
  sparks?: SparkDef[];
  // chapter 2 (maren): optional. Level events that fire once all of their `all` events have fired.
  relays?: { all: string[]; fires: string }[];
  // chapter 2 (maren): optional. 0 … 1: wet slate underfoot (slides run longer, evolution/Evolution).
  wet?: number;
  // chapter 2 (maren): optional. The ground is water (dressing lays a dark water plane, not a street).
  water?: boolean;
  // bosses: optional. A boss drawn standing still in this zone, with no enemy and no collision: the
  // Gatekeeper as the statue over the crown stair, or frozen mid-fall once the Stall has taken it.
  // `p` is where its feet stand, `yaw` its facing (0 = -Z); presentation only.
  still?: { kind: EnemyKind; p: Vec3Tuple; yaw: number; pose: 'statue' | 'fallen'; turn?: number }[];
}

// ch1b: a defended object (1-8's junction core). Enemies whose spawn has `siege` set to its id go for
// it instead of the runner until the runner comes close or strikes them. When its health reaches 0
// the runner goes down (the current wave starts over, the target back at its health when that wave
// began). Level events in `repair` give health back (cutting a coolant line).
export interface DefendTargetDef {
  id: string;
  /** Centre of its foot, its radius (where enemies strike it) and height. */
  p: Vec3Tuple;
  r: number;
  h: number;
  health: number;
  repair?: { event: string; amount: number }[];
  /**
   * Fired as a level event once every fight in `fights` is clear, if the target never fell below
   * `frac` of its health while they ran (an optional goal can wait on it: `done:<goal id>`).
   */
  held?: { frac: number; event: string; fights: string[] };
}

// ch1b: a sparking floor panel (see ZoneCampaign.sparks). `p`/`s`: the box it covers.
export interface SparkDef {
  id: string;
  entity: string;
  p: Vec3Tuple;
  s: Vec3Tuple;
  // chapter 2 (maren): optional. 'rod': a lightning rod (the strike is drawn from the sky down to
  // `top`, the rod's tip) rather than a floor panel.
  look?: 'rod';
  top?: number;
}

export interface CommsCue {
  id: string;
  who: 'dess' | 'sable' | 'curator' | 'bram' | 'chorus' | 'kite';
  /** At most 20 words. */
  text: string;
  /** Fires on entering this box, or on a named event ('fight:<id>:clear', 'goal:<id>', 'shard', 'zone:start'). */
  at?: { p: Vec3Tuple; s: Vec3Tuple };
  on?: string;
}

// ----- goals ----------------------------------------------------------------------------------
/** A step the zone asks for. `label` is the HUD objective line. The zone runtime owns these. */
// levels: `untouched` on a `clear` goal — it only counts if no Integrity was lost between the fight's
// start and its clear.
export type GoalDef = { id: string; label: string; optional?: boolean } & (
  | { kind: 'clear'; fight: string; untouched?: boolean }
  | { kind: 'destroy'; tag: string; count: number }
  | { kind: 'reach'; p: Vec3Tuple; s: Vec3Tuple }
  | { kind: 'survive'; seconds: number; fight?: string }
  | { kind: 'defend'; target: string }
  | { kind: 'switches'; ids: string[] }
  | { kind: 'custom' }
  // ch1b: done when the runner enters the box while every listed fight is still idle (nobody has
  // noticed them); spoiled for the attempt as soon as one starts.
  | { kind: 'unseen'; fights: string[]; p: Vec3Tuple; s: Vec3Tuple }
  // ch1b: done once every listed story page is held (found in this zone or carried in).
  | { kind: 'pages'; ids: string[] }
  // bosses: a level-wide rule, judged by the campaign session when the level's last zone is done
  // (always optional): no falls in any zone, no deaths, or the level finished under `seconds`.
  | { kind: 'level'; rule: 'no-falls' | 'no-deaths' | 'under'; seconds?: number }
);

// ----- fights and enemies ---------------------------------------------------------------------
export type EnemyKind =
  | 'stalker'
  | 'bulwark'
  // progression: Chapter 1's small fast pack hunter and its heavy slammer
  | 'skitter'
  | 'mason'
  | 'lancer'
  | 'skimmer'
  | 'forgehand'
  | 'tinker'
  | 'turret'
  | 'shardback'
  | 'bloomcaster'
  | 'null'
  | 'echo'
  | 'archivist'
  // mini-bosses and bosses
  | 'sable'
  | 'gatekeeper'
  | 'tidemother'
  | 'anvil'
  | 'chorus'
  | 'seedling'
  | 'prime'
  | 'curator';

export interface EnemySpawn {
  kind: EnemyKind;
  p: Vec3Tuple;
  yaw?: number;
  /** A "perfected" or elite variant. */
  elite?: boolean;
  /** Stands as a statue until the runner comes within `wake` metres (default 9) or the fight starts. */
  asleep?: boolean;
  wake?: number;
  // ch1b: goes for this defended target (ZoneCampaign.targets id) instead of the runner, until the
  // runner comes within arm's reach of it or strikes it.
  siege?: string;
  // ch1b: a patrol. While unaware it walks these points in a loop (on its fight's floors), and goes
  // back to walking them when the runner gets away.
  patrol?: Vec3Tuple[];
  // ch1b: on hard it comes as its perfected (elite) variant.
  hardElite?: boolean;
  // ch1b: only there on this difficulty and harder (a fight that is fuller on hard).
  from?: Difficulty;
  // bosses: optional. A scripted part for a boss or mini-boss in this fight, read by its kind
  // ('chase': Sable runs her line ahead of the runner; 'duel': she fights). Ordinary kinds ignore it.
  role?: string;
  // bosses: optional. The route a scripted runner takes (Sable's chase line), absolute points with
  // an optional move tag per point: 'j' a jump to the next point, 'w' a wall-run to it, 's' a slide,
  // 'cp' a section start (a restart after falling behind begins at the section of the runner's
  // checkpoint), 'wait' a short pause, 'end' where she waits for the runner. A tag 'fire:<event>'
  // fires a level event as she passes (a bridge she cuts behind her).
  line?: [number, number, number, string?][];
  // bosses: optional. `false`: not counted among the zone's enemies or its defeats (Sable leaving
  // a chase is an escape, not a kill).
  tally?: false;
}

/** An enemy encounter, as a level author writes it. The combat simulation runs it. */
export interface FightDef {
  id: string;
  /**
   * Where ground enemies may walk: convex polygons in XZ (counter-clockwise) at height `y`.
   * Enemies never leave their fight's floors.
   */
  // wiring: either winding is accepted, and a repeated closing vertex or collinear points are
  // dropped: combat/Arena.ts `normaliseFloor` is the one place outlines are put in order.
  floors: { id: string; y: number; poly: [number, number][] }[];
  /** Jump links between floors (enemies hop from `a` to `b`). */
  links?: { from: string; to: string; a: Vec3Tuple; b: Vec3Tuple }[];
  /** Box [min, max] flyers stay inside. */
  air?: [Vec3Tuple, Vec3Tuple];
  /** The fight starts when the runner enters this box. Absent: enemies are simply there (ambient). */
  trigger?: { p: Vec3Tuple; s: Vec3Tuple };
  waves: {
    spawns: EnemySpawn[];
    /** The next wave arrives when this many of the current wave remain (default 0), after `delay` seconds. */
    when?: number;
    delay?: number;
  }[];
  /** Barriers that close while the fight runs and open when it is cleared (boxes: centre, size). */
  barriers?: { p: Vec3Tuple; s: Vec3Tuple }[];
  // ch1b: a wave of a sequence: the fight starts `delay` seconds after fight `fight` is cleared (and,
  // when the runner goes down while it runs, `delay` seconds after they are back). Its enemies are not
  // there before: its first wave arrives when it starts.
  after?: { fight: string; delay: number };
  // levels: the scenery as a weapon (docs/campaign/03): things in this fight's space that can be
  // dropped or toppled on enemies.
  traps?: TrapDef[];
  // levels: solid things standing on this fight's floors (cover, plinths, a fountain), as boxes
  // (centre, size). A hint: enemies should steer round them (floors are convex and have no holes).
  obstacles?: { p: Vec3Tuple; s: Vec3Tuple }[];
}

// levels: an environment trap. The level builds the moving parts as ordinary entities that start
// on the level event `event` (cutting a chain or a brace fires it; see BreakableDef.fires). The
// combat simulation should hurt every enemy inside `area` `delay` seconds after `event` fires
// (`by: 'env'`), once per attempt. `damage` defaults to a defeat for standard enemies.
export interface TrapDef {
  id: string;
  // ch1b: 'blast' (a fuel drum that blows: the drum itself is the moving part), 'steam' (a floor
  // grate that vents), 'crane' (a hoist's load let go).
  kind: 'drop' | 'topple' | 'blast' | 'steam' | 'crane';
  event: string;
  delay: number;
  area: { p: Vec3Tuple; s: Vec3Tuple };
  damage?: number;
}

export type EnemyPhase =
  'asleep' | 'idle' | 'alert' | 'pursue' | 'circle' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dead';

// enemy-view: the area an attack covers on the ground, measured from the enemy's position along
// its facing. Presentation draws the wind-up's ground marker from it.
//  - 'lane': a straight strip `range` metres long and `width` metres wide (a lunge, a charge)
//  - 'arc':  a sector of radius `range`, `width` radians wide in total, centred on the facing
//  - 'ring': a circle of radius `range` round the enemy; `width` is the band's thickness in metres
export interface AttackReach {
  shape: 'lane' | 'arc' | 'ring';
  range: number;
  width: number;
}

/** What presentation may read about an enemy. Written only by the combat simulation. */
export interface EnemyState {
  readonly id: number;
  readonly kind: EnemyKind;
  readonly elite: boolean;
  readonly fight: string;
  readonly pos: { x: number; y: number; z: number };
  readonly prevPos: { x: number; y: number; z: number };
  /** Facing (radians, 0 = -Z, as for the runner). */
  readonly yaw: number;
  readonly phase: EnemyPhase;
  /** Seconds in the current phase, and its planned length (0 when open-ended). */
  readonly phaseT: number;
  readonly phaseDur: number;
  /** The attack being wound up or delivered ('lunge', 'bash', …); '' otherwise. */
  // combat: it stays set through the recovery that follows the attack (phase 'recover').
  readonly attack: string;
  readonly health: number;
  readonly maxHealth: number;
  /** 0..1 shield or armour remaining (1 when the kind has none). */
  readonly guard: number;
  readonly alive: boolean;
  // combat: what a view also needs to animate. The combat simulation always sets these; they are
  // optional only so that hand-written states (tests, previews) written before them still compile.
  /** Velocity in m/s (gait, lean). */
  readonly vel?: { x: number; y: number; z: number };
  /** A shield or parry guard is raised right now: light blows from the front are stopped. */
  readonly guardUp?: boolean;
  /** 0 on the ground; 0..1 through a jump across a link or a drop-in. */
  readonly hop?: number;
  /** Seconds since it spawned (arrival animation). */
  readonly age?: number;
  /** Where the attack being wound up or delivered is aimed (valid while `attack` is set). */
  readonly aim?: { x: number; y: number; z: number };
  /** Boss stage, counted from 0 (always 0 for ordinary enemies). */
  readonly stage?: number;
  // enemy-view: optional. The reach of the attack being wound up or delivered (null / absent
  // otherwise). When absent, presentation falls back to its own table per kind and attack id
  // (character/enemies/spec.ts), which is only right if the simulation uses the same numbers.
  readonly reach?: AttackReach | null;
  // bosses: optional. What a boss or mini-boss shows (the boss bar, seal markers, its view); absent
  // or null on ordinary enemies.
  readonly boss?: BossState | null;
}

// bosses: a boss's published state. Written only by the combat simulation (the boss's kind).
export interface BossState {
  /** The name on the bar ('The Gatekeeper', 'Sable'). */
  readonly name: string;
  /** What it is doing, for its view and the HUD: 'intro', 'fight', 'chase', 'rest', 'stagger', 'roar', 'leaving', 'fallen'. */
  readonly mode: string;
  /** Seconds in this mode. */
  readonly modeT: number;
  /** The fight's phase (0-based) and how many it has. */
  readonly phase: number;
  readonly phases: number;
  /** 0..1 through the current phase (the bar), and over the whole fight. */
  readonly progress: number;
  readonly total: number;
  /** What to do next, in a few words ('Cut the ankle seals'). */
  readonly next: string;
  /** What can be struck now and what has been: seals, ropes, the crown (world positions). */
  readonly targets: readonly {
    readonly tag: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly open: boolean;
    readonly done: boolean;
  }[];
  /** A chase: metres behind, the most allowed, and whether the meter is running out. */
  readonly chase?: { readonly gap: number; readonly max: number; readonly warn: number } | null;
  /** The body's pose this tick and the last (a boss whose parts are terrain: joint values, see its rig). */
  readonly joints?: ArrayLike<number>;
  readonly prevJoints?: ArrayLike<number>;
  /**
   * Overhaul phase 3: where an attack is about to land (or is landing), for the view to mark on
   * the ground. `fill` 0..1 through the wind-up (1 while it is out). `dodge` says how to beat it:
   * 'jump' (a wave or ring along the ground), 'move' (marked floor: step off it).
   */
  readonly tells?: readonly BossTell[];
  /** Seconds left in an opening: the boss is spent and does not attack (break its targets now). */
  readonly opening?: number;
}

export interface BossTell {
  readonly shape: 'lane' | 'sector' | 'sweep';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly r0: number;
  readonly r1: number;
  readonly half: number;
  readonly fill: number;
  readonly dodge: 'jump' | 'move';
  /** The attack is out now (not a wind-up). */
  readonly live: boolean;
}

/** Simulation events the combat layer emits (merged into SimEvents). */
export interface CombatSimEvents {
  enemy: {
    type: 'spawn' | 'wake' | 'alert' | 'tell' | 'attack' | 'hit' | 'stagger' | 'guardBreak' | 'death';
    id: number;
    kind: EnemyKind;
    at: { x: number; y: number; z: number };
    /** For 'hit' and 'death': what did it, and the direction of the blow. */
    by?: WeaponId | 'env' | 'body';
    dir?: { x: number; y: number; z: number };
    damage?: number;
    // enemy-view: optional, for 'hit': true when the shield or armour took the blow (guard was
    // spent, not health). Presentation shows a blocked hit differently from a landed one. When
    // absent, a hit with `damage` of 0 is read as blocked.
    blocked?: boolean;
    /** For 'tell' and 'attack': the attack id. */
    attack?: string;
    // combat: for 'hit': the blow was heavy.
    heavy?: boolean;
    // combat: for 'tell': how long the wind-up lasts, in seconds (always at least 0.4).
    seconds?: number;
  };
  integrity: {
    type: 'damage' | 'heal' | 'down';
    pips: number;
    max: number;
    /** Where the blow came from (for the direction marker). */
    from?: { x: number; y: number; z: number };
    // combat: pips lost or returned by this event, and whether the hit was a heavy one.
    amount?: number;
    heavy?: boolean;
  };
  fight: { type: 'start' | 'wave' | 'clear' | 'reset'; id: string; wave?: number };
  weapon: { type: 'switch'; from: WeaponId; to: WeaponId };
  // ch1b: a defended target was struck, repaired, put back (its wave started over) or lost.
  target: {
    type: 'hit' | 'repair' | 'restore' | 'lost';
    id: string;
    health: number;
    max: number;
    at?: { x: number; y: number; z: number };
  };
  // fangs: a weapon other than the sword began an attack, and which move it was ('cut', 'flurry',
  // 'crossfall', …). For statistics: `weaponsUsed` and move variety (LevelResult.moveKinds).
  weaponUse: { weapon: WeaponId; move: string; air: boolean };
  // fangs: a weapon's blow glanced off what it cannot cut: a raised shield, armour, or a stone or
  // metal object. `enemy` is the enemy's id (0 for an object), `index` the breakable's (-1 for an
  // enemy). Presentation shows a glance (spark, ring) instead of a hit.
  glance: {
    weapon: WeaponId;
    on: 'shield' | 'armour' | 'stone' | 'metal';
    at: { x: number; y: number; z: number };
    dir: { x: number; y: number; z: number };
    enemy: number;
    index: number;
  };
}

/** Simulation events the zone runtime emits (merged into SimEvents). */
export interface CampaignSimEvents {
  campaign:
    | { type: 'shard' }
    | { type: 'secret' | 'page'; id: string }
    | { type: 'goal'; id: string; done: number; of: number }
    | { type: 'goals-done' }
    | { type: 'comms'; cue: CommsCue }
    // levels: a `defend` goal was lost (the zone restarts from its first checkpoint).
    // wiring: also sent when an optional `untouched` clear goal is spoiled by a hit during its
    // fight (nothing restarts; the goal can be taken again on the fight's next attempt).
    | { type: 'goal-failed'; id: string };
}

/** Passed to the Simulation for a campaign zone (SimOptions.campaign). Absent for courses. */
export interface CampaignSimOptions {
  difficulty: Difficulty;
  /** Integrity carried in from the previous zone (default: full). */
  integrity?: number;
  /** Weapons the runner owns, and the one in hand. */
  weapons: WeaponId[];
  weapon: WeaponId;
}

/** What presentation and the zone runtime may read about combat. Provided by the combat simulation. */
export interface CombatView {
  readonly integrity: number;
  readonly maxIntegrity: number;
  readonly enemies: readonly EnemyState[];
  readonly weapon: WeaponId;
  /** 'idle' before it starts, 'active' while it runs, 'clear' when done. */
  fightState(id: string): 'idle' | 'active' | 'clear';
  /** Enemies defeated so far in this zone (standard, elite). */
  readonly defeated: { standard: number; elite: number };
  /** Pips lost in this zone. */
  readonly damageTaken: number;
  // combat: the rest of what a level result needs. The combat simulation always sets these; they
  // are optional only so that stand-in views written before them still compile.
  /** Falls out of the world in this zone (they cost no pip but count against the rank). */
  readonly falls?: number;
  /** Enemies defeated by the environment (dropped or exploding objects, traps). */
  readonly envKills?: number;
  /** Weapons that have struck an enemy in this zone. */
  readonly weaponsUsed?: readonly WeaponId[];
  /** Enemies this zone holds in all its fights and waves (standard, elite). */
  readonly enemyTotal?: { standard: number; elite: number };
  // wiring: ranged shots fired in this zone and how many struck an enemy (LevelResult.shots).
  readonly shots?: { readonly fired: number; readonly hit: number };
  // ch1b: the zone's defended targets (health now, its maximum, the lowest it has been this attempt).
  readonly defended?: readonly {
    readonly id: string;
    readonly health: number;
    readonly max: number;
    readonly lowest: number;
  }[];
}

// ----- a run through a level ------------------------------------------------------------------
/** What a finished level reports to progression (campaign/progression decides rank and rewards). */
export interface LevelResult {
  levelId: string;
  difficulty: Difficulty;
  seconds: number;
  deaths: number;
  falls: number;
  damageTaken: number;
  enemies: { standard: number; elite: number; total: number };
  /** Kills made with the environment (traps, presses, beams). */
  envKills: number;
  /** Distinct weapons and distinct move kinds used; longest chain. */
  weaponsUsed: WeaponId[];
  moveKinds: number;
  bestChain: number;
  /** Ranged shots fired and landed (0, 0 when none were fired). */
  shots: { fired: number; hit: number };
  objects: { broken: number; total: number };
  shard: boolean;
  optionalDone: string[];
  secretsFound: string[];
  pagesFound: string[];
  /** progression: defeats by enemy kind over the whole level (achievements and lifetime stats). */
  kills?: Partial<Record<EnemyKind, number>>;
}

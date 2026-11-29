/**
 * The combat simulation of one campaign zone: the runner's Integrity and weapon rack, the zone's
 * fights, and every enemy in them. It exists only when the zone's level data has a `campaign`
 * block (Simulation creates it), runs on the simulation's fixed tick, and is deterministic: seeded
 * choices only, no wall clock.
 *
 * What is shared by every enemy lives here: the phases (asleep, idle, alert, pursue, circle,
 * windup, attack, recover, stagger, dead), senses, attack tokens, telegraphed attacks, blows and
 * their reactions, separation and the leash to the fight's floors. What differs lives in the kind
 * (combat/kinds/*): its numbers, its attacks, and what it decides while engaged.
 *
 * Presentation reads this through the contract's `CombatView` and the `enemy`, `integrity`,
 * `fight` and `weapon` simulation events. Level scripts and the destruction cascade may call
 * `damageArea`, `hurtRunner`, `healRunner` and `startFight`.
 */
import type {
  CampaignSimOptions,
  CombatSimEvents,
  CombatView,
  Difficulty,
  EnemyKind,
  EnemyPhase,
  EnemySpawn,
  TrapDef,
  WeaponId,
  ZoneCampaign,
} from '../campaign/contract';
import { SIM_DT } from '../core/loop';
import { makeRng } from '../core/math';
import type { Simulation } from '../gameplay/Simulation';
import { Slash, type SwordHit, type SwordTarget } from '../gameplay/Sword';
import type { MovementController } from '../movement/MovementController';
import { MoveState, type InputFrame, type RayHit } from '../movement/types';
import {
  CORPSE_TIME,
  DIFFICULTY,
  EDGE_DAMAGE,
  IMPACT,
  INTEGRITY_MAX,
  KNOCK,
  LEAD_ANGLE,
  LEAD_MAX,
  MIN_TELL,
  NOISE_SPEED,
  POISE_DECAY,
  SENSE_EVERY,
  STAGGER_FADE,
  STAGGER_GUARD,
  THINK_BUDGET,
  TOKENS,
  type DifficultyTuning,
  type TokenKind,
} from './config';
import { Defence } from './defence'; // ch1b:
import { Enemy } from './Enemy';
import { Fight } from './Fight';
import { Integrity } from './Integrity';
import { enemyKind } from './kinds';
import { newBlow, type AttackDef, type Blow, type BlowResult } from './types';
import { WeaponRack } from './Weapon';
import './weapons';

/** The runner's body radius (movementConfig.radius), and how hard a raised shield pushes them back. */
const RUNNER_R = 0.35;
const SHOVE = 6;
const _lead = { x: 0, z: 0 };
/** A statue that wakes stays in 'alert' at least this long (seconds) before it acts. */
const WAKE_HOLD = 0.7;
/** Cut points for a blade cut that lands on an enemy, and for the one that defeats it. */
const ENEMY_POINTS = { cut: 40, defeat: 80 } as const;
/** The soft body: below this speed (m/s) a runner overlapping an enemy is eased off it, at most this hard (m/s). */
const SOFT_SLOW = 3.5;
const SOFT_PUSH = 1.6;
/** How far an enemy in the runner's way is moved aside per tick (m). */
const SHOULDER = 0.08;

export interface AreaOpts {
  /** Health taken (default 2). */
  damage?: number;
  /** Heavy: staggers and knocks back (default true). */
  heavy?: boolean;
  /** What did it, for the kill tally (default 'env'). */
  by?: Blow['by'];
  /** Ignores raised guards (default true: a blast is not parried by a shield). */
  pierce?: boolean;
  /** Extra knockback in m/s. */
  knock?: number;
  /** With `pierce: false`: points taken off a raised guard it lands on (a maul's ring breaks shields). */
  guardDamage?: number;
  /** Also hurts the runner if they stand in it. */
  runner?: 'light' | 'heavy';
  /** Only enemies this accepts (a moving cut that strikes each enemy once, a cone). */
  only?: (e: Enemy) => boolean;
}

type EnemyEvent = CombatSimEvents['enemy'];

export class CombatSim implements CombatView {
  readonly player: MovementController;
  readonly difficulty: Difficulty;
  readonly tune: DifficultyTuning;
  /** The runner's Integrity. */
  readonly runner: Integrity;
  readonly rack: WeaponRack;
  readonly fights: Fight[] = [];
  /** Every enemy that exists now, in spawn order (defeated ones stay for CORPSE_TIME, phase 'dead'). */
  readonly enemies: Enemy[] = [];
  /** What the sword's sweep may cut: one sphere per living enemy hit zone (stable slots, null when free). */
  readonly targets: (SwordTarget | null)[] = [];
  readonly defeated = { standard: 0, elite: 0 };
  /** progression: defeats by enemy kind (and 'elite' for perfected ones), for the lifetime stats. */
  readonly defeatedByKind: Record<string, number> = {};
  readonly enemyTotal = { standard: 0, elite: 0 };
  readonly weaponsUsed: WeaponId[] = [];
  /** Enemy kinds this zone asks for that do not exist yet (they are not spawned or counted). */
  readonly unbuilt: EnemyKind[] = [];
  falls = 0;
  envKills = 0;
  /** Ranged shots fired in this zone, and how many struck an enemy (weapons count them: `shot`). */
  readonly shots = { fired: 0, hit: 0 };
  /** Times the runner went down to zero Integrity in this zone. */
  downs = 0;
  /** Combat clock (world time: it slows with the world). */
  time = 0;
  /** How fast the runner's heading is turning (rad/s, smoothed): enemies read circling from it. */
  runnerTurn = 0;
  private runnerHeading = NaN;
  /** Enemies that may think at once. */
  budget = THINK_BUDGET;

  private slotOwner: (Enemy | null)[] = [];
  private slotZone: number[] = [];
  private nextId = 1;
  private tickN = 0;
  private held: Record<TokenKind, number> = { melee: 0, ranged: 0 };
  private tokenGap = 0;
  private readonly res: BlowResult = {
    hit: false,
    damage: 0,
    blocked: false,
    staggered: false,
    guardBroke: false,
    killed: false,
  };
  private readonly blow: Blow = newBlow();
  private readonly ray = {} as RayHit;
  private offDeath: () => void;
  private offEvent: () => void;
  /** ch1b: defended targets, patrols and sparking panels (combat/defence.ts). */
  readonly defence: Defence;
  /** ch1-polish: the fight whose trap entry last landed, by shared event; fights starting over. */
  private readonly trapUsedBy = new Map<string, Fight>();
  private readonly trapRetry = new Set<string>();
  /** ch1-polish: traps whose event several fights share (a hall's waves), by event. */
  private readonly trapShared = new Map<
    string,
    { def: TrapDef; fight: Fight; at: number; done: boolean }[]
  >();
  private offFight: () => void;
  /** The fights' traps: when each is due to land (-1: not set off) and whether it has this attempt. */
  private readonly traps: { def: TrapDef; fight: Fight; at: number; done: boolean }[] = [];

  constructor(
    readonly sim: Simulation,
    zone: ZoneCampaign,
    opts: CampaignSimOptions,
  ) {
    this.player = sim.player;
    this.difficulty = opts.difficulty in DIFFICULTY ? opts.difficulty : 'standard';
    this.tune = DIFFICULTY[this.difficulty];
    this.runner = new Integrity(this.tune, opts.integrity ?? INTEGRITY_MAX);
    this.rack = new WeaponRack({ sim, player: sim.player, combat: this }, opts.weapons, opts.weapon, (e) =>
      sim.events.emit('weapon', e),
    );
    this.defence = new Defence(this, zone); // ch1b:
    (zone.fights ?? []).forEach((def, i) => this.fights.push(new Fight(this, def, i)));
    for (const f of this.fights)
      for (const w of f.def.waves)
        for (const sp of w.spawns) {
          if (!this.present(sp)) continue; // ch1b: not on this difficulty
          if (!enemyKind(sp.kind)) {
            if (!this.unbuilt.includes(sp.kind)) this.unbuilt.push(sp.kind);
          } else if (sp.tally === false)
            continue; // bosses: an escape, not an enemy to beat
          else if (this.eliteOf(sp)) this.enemyTotal.elite++;
          else this.enemyTotal.standard++;
        }
    // a fall out of the world costs no pip, but it is counted
    this.offDeath = sim.events.on('death', ({ reason }) => {
      if (reason === 'void') this.falls++;
    });
    // the scenery as a weapon: a trap lands `delay` seconds after the level event that sets it off
    for (const f of this.fights)
      for (const def of f.def.traps ?? []) this.traps.push({ def, fight: f, at: -1, done: false });
    this.offEvent = this.traps.length
      ? sim.events.on('event', ({ name }) => {
          // ch1-polish: a trap shared by several fights (a hall's waves) is sprung for the fight that
          // is running (or, before any runs, for the first that has it), not once for each
          const shared = this.trapShared.get(name);
          const pick = shared
            ? (shared.find((t) => t.fight.state === 'active' && !t.done) ?? shared.find((t) => !t.done))
            : null;
          for (const t of this.traps)
            if (t.def.event === name && !t.done && t.at < 0 && (!pick || t === pick))
              t.at = this.time + Math.max(0, t.def.delay);
        })
      : () => {};
    // ch1-polish: traps shared by several fights are set again for each one as it starts
    for (const t of this.traps) {
      const n = this.traps.filter((q) => q.def.event === t.def.event);
      if (n.length > 1) this.trapShared.set(t.def.event, n);
    }
    this.offFight = this.trapShared.size
      ? sim.events.on('fight', (e) => {
          if (e.type === 'start') this.rearmShared(e.id);
          else if (e.type === 'reset') this.trapRetry.add(e.id);
        })
      : () => {};
  }

  dispose() {
    this.offDeath();
    this.offEvent();
    this.offFight(); // ch1-polish:
    this.defence.dispose(); // ch1b:
    for (const f of this.fights) f.openBarriers();
  }

  // ----- CombatView -----------------------------------------------------------------------------
  get integrity() {
    return this.runner.pips;
  }
  get maxIntegrity() {
    return this.runner.max;
  }
  get weapon(): WeaponId {
    return this.rack.current;
  }
  get damageTaken() {
    return this.runner.lost;
  }
  // ch1b: the zone's defended targets (CombatView.defended).
  get defended() {
    return this.defence.targets;
  }
  fightState(id: string): 'idle' | 'active' | 'clear' {
    return this.fight(id)?.state ?? 'idle';
  }

  fight(id: string): Fight | undefined {
    for (const f of this.fights) if (f.id === id) return f;
    return undefined;
  }
  enemy(id: number): Enemy | undefined {
    for (const e of this.enemies) if (e.id === id) return e;
    return undefined;
  }

  // ----- lifecycle ------------------------------------------------------------------------------
  /** A full level restart: Integrity as carried in, every fight as if never seen. */
  restart() {
    this.runner.restart();
    this.falls = 0;
    this.runnerTurn = 0;
    this.runnerHeading = NaN;
    this.shots.fired = this.shots.hit = 0;
    this.downs = 0;
    this.time = 0;
    this.tickN = 0;
    this.tokenGap = 0;
    this.weaponsUsed.length = 0;
    this.defence.restart(); // ch1b:
    for (const f of this.fights) f.restart();
    this.held.melee = this.held.ranged = 0;
    this.rack.restart();
  }

  /** The runner is put back at a checkpoint: running fights start over; down means full Integrity. */
  respawn() {
    if (this.runner.down) {
      this.runner.refill();
      this.emitIntegrity('heal', this.runner.max);
    }
    for (const f of this.fights) f.reset();
    this.held.melee = this.held.ranged = 0;
    this.rack.respawn();
  }

  /** One simulation tick (called by Simulation right after the runner has moved). */
  tick(inp: InputFrame) {
    // weapons first: the blade sweeps the enemies where they stood at the end of the last tick
    this.rack.tick(inp);
    const dt = this.sim.dt;
    this.time += dt;
    this.tickN++;
    if (this.tokenGap > 0) this.tokenGap -= dt;
    this.readRunner(dt);
    for (let i = 0; i < this.fights.length; i++) this.fights[i].update(dt);
    this.defence.tick(); // ch1b:
    for (let i = 0; i < this.traps.length; i++) {
      const t = this.traps[i];
      if (t.at < 0 || this.time < t.at) continue;
      t.at = -1;
      t.done = true;
      if (this.trapShared.has(t.def.event)) this.trapUsedBy.set(t.def.event, t.fight); // ch1-polish:
      this.springTrap(t.def);
    }

    const es = this.enemies;
    // the thinking budget: the earliest engaged enemies act, the rest hold and wait their turn
    let engaged = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const on = e.phase !== 'asleep' && e.phase !== 'idle';
      e.thinking = !on || engaged < this.budget;
      if (on) engaged++;
    }
    for (let i = 0; i < es.length; i++) this.tickEnemy(es[i], dt);
    this.settle();

    if (this.runner.tick(SIM_DT)) this.emitIntegrity('heal', 1);

    // defeated enemies leave once their break-apart has had its time
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i];
      if (e.alive || e.phaseT < CORPSE_TIME) continue;
      this.freeSlots(e);
      es.splice(i, 1);
    }
  }

  // ----- the runner -----------------------------------------------------------------------------
  /** Follow the runner's turning (what a watching enemy reads: a runner going round and round). */
  private readRunner(dt: number) {
    const v = this.player.vel;
    const sp = Math.hypot(v.x, v.z);
    if (sp < 3 || dt <= 0) {
      this.runnerHeading = NaN;
      this.runnerTurn *= 0.9;
      return;
    }
    const h = Math.atan2(v.z, v.x);
    if (!Number.isNaN(this.runnerHeading)) {
      let d = h - this.runnerHeading;
      if (d > Math.PI) d -= 2 * Math.PI;
      else if (d < -Math.PI) d += 2 * Math.PI;
      const w = Math.max(-4, Math.min(4, d / dt));
      this.runnerTurn += (w - this.runnerTurn) * Math.min(1, dt * 6);
    }
    this.runnerHeading = h;
  }

  /**
   * Hurt the runner (an enemy's attack, or a level hazard). `fx..fz` is where the blow came from;
   * `knock` pushes them away from it and `lift` throws them into the air. Returns true if a pip
   * was lost (false during the invulnerability window after a hit).
   */
  hurtRunner(heavy: boolean, fx: number, fy: number, fz: number, knock = 0, lift = 0): boolean {
    const sim = this.sim;
    if (sim.dead || sim.stats.finished) return false;
    const n = this.runner.hurt(heavy);
    if (n <= 0) return false;
    sim.events.emit('integrity', {
      type: 'damage',
      pips: this.runner.pips,
      max: this.runner.max,
      from: { x: fx, y: fy, z: fz },
      amount: n,
      heavy,
    });
    if (this.runner.down) {
      this.downs++;
      this.emitIntegrity('down', n);
      sim.kill('integrity');
      if (!sim.dead) {
        // something else saved them: one pip, and a moment to get clear
        this.runner.pips = 1;
        this.runner.invuln = 1;
      }
      return true;
    }
    if (knock > 0) {
      const pl = this.player;
      const dx = pl.pos.x - fx,
        dz = pl.pos.z - fz;
      const l = Math.hypot(dx, dz);
      if (l > 0.05) {
        if (lift > 0) pl.launch((dx / l) * knock, lift, (dz / l) * knock, false);
        else pl.impulse(dx / l, 0, dz / l, 0, knock);
      }
    }
    return true;
  }

  /** A ranged weapon let a shot go (`hit` false), or one of its shots struck an enemy (`hit` true). */
  shot(hit: boolean) {
    if (hit) this.shots.hit++;
    else this.shots.fired++;
  }

  /** Give the runner pips back (pickups, scripts). */
  healRunner(n: number) {
    const got = this.runner.heal(n);
    if (got > 0) this.emitIntegrity('heal', got);
    return got;
  }

  // ----- environment damage -----------------------------------------------------------------------
  /**
   * Something dropped or exploded here: every enemy within `radius` of the point takes a blow.
   * Defeats are counted as environment kills. For level scripts and the destruction cascade.
   * Returns how many enemies it reached.
   */
  damageArea(x: number, y: number, z: number, radius: number, o: AreaOpts = {}): number {
    // its own blow: a defeat here may set off another blast from inside an event
    const b = newBlow();
    b.by = o.by ?? 'env';
    b.damage = o.damage ?? 2;
    b.heavy = o.heavy ?? true;
    b.pierce = o.pierce ?? true;
    b.guardDamage = o.guardDamage ?? -1;
    b.knock = o.knock ?? 0;
    b.zone = 0;
    b.fx = x;
    b.fy = y;
    b.fz = z;
    let n = 0;
    const es = this.enemies.slice();
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const dx = e.pos.x - x,
        dy = e.pos.y + e.def.hitY - y,
        dz = e.pos.z - z;
      const d = Math.hypot(dx, dy, dz);
      if (d > radius + e.def.radius) continue;
      if (o.only && !o.only(e)) continue;
      const l = d || 1;
      b.dx = dx / l;
      b.dy = dy / l;
      b.dz = dz / l;
      this.strike(e, b);
      n++;
    }
    if (o.runner) {
      const pl = this.player;
      const d = Math.hypot(pl.pos.x - x, pl.pos.y + pl.height / 2 - y, pl.pos.z - z);
      if (d <= radius + RUNNER_R) this.hurtRunner(o.runner === 'heavy', x, y, z, 5, 0);
    }
    return n;
  }

  /**
   * A trap lands: every enemy inside its area takes the blow, counted as the environment's. With
   * no `damage` given it defeats any standard enemy (an elite of the kind survives, badly hurt).
   */
  springTrap(def: TrapDef): number {
    const a = def.area;
    const b = newBlow();
    b.by = 'env';
    b.heavy = true;
    b.pierce = true;
    b.knock = 4;
    b.fx = a.p[0];
    b.fy = a.p[1] + a.s[1] / 2;
    b.fz = a.p[2];
    let n = 0;
    const es = this.enemies.slice();
    for (const e of es) {
      if (!e.alive) continue;
      const r = e.def.radius;
      if (
        Math.abs(e.pos.x - a.p[0]) > a.s[0] / 2 + r ||
        Math.abs(e.pos.z - a.p[2]) > a.s[2] / 2 + r ||
        e.pos.y > a.p[1] + a.s[1] / 2 ||
        e.pos.y + e.def.height < a.p[1] - a.s[1] / 2
      )
        continue;
      b.damage = def.damage ?? e.def.health;
      // down and away from the middle of what fell
      const dx = e.pos.x - a.p[0],
        dz = e.pos.z - a.p[2];
      const l = Math.hypot(dx, dz) || 1;
      b.dx = (dx / l) * 0.4;
      b.dy = -0.9;
      b.dz = (dz / l) * 0.4;
      this.strike(e, b);
      n++;
    }
    return n;
  }

  /**
   * ch1-polish: fight `id` has started. A trap it shares with other fights (the same chain or drum,
   * one wave after another) that was used up by an earlier one is set again for it: its trigger is
   * put back and its mechanism reset (Simulation.rearmEvent), so each wave has the hall's traps.
   */
  private rearmShared(id: string) {
    const retry = this.trapRetry.delete(id);
    for (const [event, list] of this.trapShared) {
      const mine = list.find((t) => t.fight.id === id);
      if (!mine) continue;
      // a trap on its fuse lands as it would
      if (list.some((t) => t.at >= 0)) continue;
      // set again only when an earlier wave used it up (not when it was this fight's own trap that
      // set it going), or when this wave starts over after the runner went down
      const by = this.trapUsedBy.get(event);
      if (!by || (by === mine.fight && !retry) || (by !== mine.fight && by.state !== 'clear')) continue;
      for (const t of list) {
        t.done = t !== mine;
        t.at = -1;
      }
      this.trapUsedBy.delete(event);
      this.sim.rearmEvent(event);
    }
  }

  /** A fight starts over: its traps can be set off again (if the level puts them back). */
  rearmTraps(f: Fight) {
    for (const t of this.traps)
      if (t.fight === f) {
        t.done = false;
        t.at = -1;
      }
  }

  /** Start a fight from a script (as if its trigger had been entered). */
  startFight(id: string) {
    this.fight(id)?.start();
  }

  // ----- blows ------------------------------------------------------------------------------------
  /** The sword cut something in `targets`: turn the cut into a blow. */
  readonly onSwordHit = (h: SwordHit) => {
    const e = this.slotOwner[h.target];
    if (!e) return;
    const pl = this.player,
      sw = this.sim.sword;
    // as presentation reads it: the combo's closing vertical, aerial cuts and quick-draws are heavy
    const heavy = h.kind === Slash.Vertical || h.kind === Slash.Aerial || sw.pose.fromSheath;
    const b = this.blow;
    b.by = 'edge';
    b.heavy = heavy;
    b.damage = heavy ? EDGE_DAMAGE.heavy : EDGE_DAMAGE.light;
    b.pierce = false;
    b.guardDamage = -1;
    b.knock = 0;
    b.zone = this.slotZone[h.target];
    b.fx = pl.pos.x;
    b.fy = pl.pos.y + pl.height - 0.16;
    b.fz = pl.pos.z;
    b.dx = h.tx;
    b.dy = h.ty;
    b.dz = h.tz;
    const r = this.strike(e, b);
    // a cut that lands (not one a shield stops) is part of the sword's chain, as a cut object is
    if (r.hit && !r.blocked && r.damage > 0)
      this.sim.landCut(r.killed ? ENEMY_POINTS.defeat : ENEMY_POINTS.cut);
  };

  /**
   * Land a blow on an enemy: guard, damage, stagger, knockback, defeat. Any weapon (and the
   * environment) goes through here. The result object is reused: read it before the next strike.
   */
  strike(e: Enemy, b: Blow): BlowResult {
    const r = this.res;
    r.hit = r.blocked = r.staggered = r.guardBroke = r.killed = false;
    r.damage = 0;
    if (!e.alive) return r;
    r.hit = true;
    r.damage = b.damage;
    const def = e.def,
      g = def.guard;
    // a raised guard: light blows from the front stop on it; heavy ones get through and wear it
    // down, but the guard takes the force of them (no stagger, no knockback) until it breaks
    const guarded = !!g && e.guardUp && !b.pierce && this.frontal(e, b.fx, b.fz, g.arc);
    if (g && guarded) {
      const wear = b.guardDamage >= 0 ? b.guardDamage : b.heavy ? 1 : 0;
      if (!b.heavy) {
        r.damage = 0;
        r.blocked = true;
      }
      if (wear > 0 && e.guardPts > 0) {
        e.guardPts = Math.max(0, e.guardPts - wear);
        e.guard = e.guardPts / g.points;
        if (e.guardPts <= 0) r.guardBroke = true;
      }
    }
    def.resolve?.(e, b, r, this);
    // (listeners may strike again from inside an event: keep our own copy of how this one went)
    const damage = r.damage,
      blocked = r.blocked,
      guardBroke = r.guardBroke;
    if (b.by !== 'env' && b.by !== 'body' && !this.weaponsUsed.includes(b.by)) this.weaponsUsed.push(b.by);
    const fx = b.fx,
      fz = b.fz,
      heavy = b.heavy,
      knock = b.knock;

    // being struck is being found: the fight is on
    // ch1b: struck by the runner, a besieger turns on them
    if (b.by !== 'env') e.siege = -1;
    const unaware = !e.aware;
    const statue = e.phase === 'asleep';
    e.aware = true;
    if (e.owner.state === 'idle') e.owner.start();
    if (damage > 0) e.health -= damage;
    const killed = e.health <= 0;
    let stagger = 0;
    if (!killed) {
      if (guardBroke && g) stagger = g.breakStagger;
      // poise: an elite gathering itself for an attack shrugs off light blows; one just recovered
      // from a stagger cannot be staggered again yet (heavy blows and a broken guard still can)
      const steady = (e.elite && e.phase === 'windup' && !heavy) || (e.staggerGuard > 0 && !heavy);
      // struck while steady, it answers: its next attack comes at once (mashing the blade is
      // punished, not rewarded)
      if (steady && !guarded && e.phase !== 'windup') e.attackCd = Math.min(e.attackCd, 0.15);
      if (!guarded && !steady) {
        e.poise += heavy ? IMPACT.heavy : IMPACT.light;
        if (e.poise >= def.poise) {
          // staggers close together get shorter
          const fade = e.staggerChain > 0 ? Math.pow(STAGGER_FADE, e.staggerChain) : 1;
          stagger = Math.max(stagger, (heavy ? def.heavyStagger : def.staggerTime) * fade);
        }
        // knocked away from where the blow came from
        const dx = e.pos.x - fx,
          dz = e.pos.z - fz;
        const l = Math.hypot(dx, dz);
        if (l > 0.05) {
          const k = ((heavy ? KNOCK.heavy : KNOCK.light) + knock) / def.mass / l;
          e.kbx += dx * k;
          e.kbz += dz * k;
        }
      }
    }
    this.emitEnemy('hit', e, {
      by: b.by,
      dir: { x: b.dx, y: b.dy, z: b.dz },
      damage,
      heavy,
      blocked,
    });
    if (killed) this.kill(e, b.by, b.dx, b.dy, b.dz, damage, fx, fz);
    else {
      if (guardBroke) this.emitEnemy('guardBreak', e);
      // a statue struck awake comes to its senses first (the wake, then the held alert): it is
      // not knocked straight from stone into a stagger
      if (statue) this.alert(e, 0);
      else if (stagger > 0) this.stagger(e, stagger);
      else if (unaware && e.phase === 'idle') this.alert(e, 0);
    }
    r.hit = true;
    r.damage = damage;
    r.blocked = blocked;
    r.guardBroke = guardBroke;
    r.staggered = stagger > 0;
    r.killed = killed;
    return r;
  }

  /** Is the point (x, z) inside the arc of half-angle `arc` in front of the enemy? */
  frontal(e: Enemy, x: number, z: number, arc: number): boolean {
    return e.angleTo(x, z) <= arc;
  }

  private kill(
    e: Enemy,
    by: Blow['by'],
    dx: number,
    dy: number,
    dz: number,
    damage: number,
    fx = e.pos.x - dx,
    fz = e.pos.z - dz,
  ) {
    if (!e.alive) return;
    e.alive = false;
    e.health = 0;
    e.guardUp = false;
    this.dropToken(e);
    e.attack = '';
    e.siegeAtk = false; // ch1b:
    this.setPhase(e, 'dead', CORPSE_TIME);
    for (const z of e.zones) if (z.slot >= 0) this.targets[z.slot] = null;
    const f = e.owner;
    f.alive--;
    // bosses: one that leaves (Sable at the end of a chase) is not a defeat
    if (e.spawn.tally === false) {
      this.emitEnemy('death', e, { by, dir: { x: dx, y: 0, z: dz }, damage });
      return;
    }
    f.kills.byKind[e.def.kind] = (f.kills.byKind[e.def.kind] ?? 0) + 1;
    this.defeatedByKind[e.def.kind] = (this.defeatedByKind[e.def.kind] ?? 0) + 1;
    if (e.elite) {
      f.kills.elite++;
      this.defeated.elite++;
    } else {
      f.kills.standard++;
      this.defeated.standard++;
    }
    if (by === 'env') {
      f.kills.env++;
      this.envKills++;
    }
    // it falls away from where the blow came from, carried a little along the blow's travel
    let ax = e.pos.x - fx,
      az = e.pos.z - fz;
    const al = Math.hypot(ax, az);
    if (al > 1e-3) {
      ax /= al;
      az /= al;
    } else {
      ax = dx;
      az = dz;
    }
    let ux = ax + dx * 0.5,
      uz = az + dz * 0.5;
    const ul = Math.hypot(ux, uz);
    if (ul > 1e-4) {
      ux /= ul;
      uz /= ul;
    } else {
      ux = -e.fx;
      uz = -e.fz;
    }
    this.emitEnemy('death', e, { by, dir: { x: ux, y: Math.max(-1, Math.min(1, dy)) * 0.3, z: uz }, damage });
  }

  /** Put an enemy into a stagger (interrupts whatever it was doing, attack included). */
  stagger(e: Enemy, seconds: number) {
    if (!e.alive) return;
    this.dropToken(e);
    e.attack = '';
    e.siegeAtk = false; // ch1b:
    e.hitDone = false;
    e.poise = 0;
    e.staggerChain++;
    e.staggerFade = STAGGER_GUARD * 3;
    this.setPhase(e, 'stagger', seconds);
    this.emitEnemy('stagger', e);
  }

  // ----- phases, tokens, attacks: the kinds' toolbox --------------------------------------------
  setPhase(e: Enemy, phase: EnemyPhase, dur = 0) {
    e.phase = phase;
    e.phaseT = 0;
    e.phaseDur = dur;
  }

  /**
   * Ask for an attack token. At most two enemies attack in melee and one fires at once; whoever
   * has waited longest goes first. Call it every tick you want one; true means you hold it.
   */
  takeToken(e: Enemy, kind: TokenKind): boolean {
    if (e.token === kind) return true;
    if (e.wantSince < 0 || e.wantTick < this.tickN - 1 || e.wantKind !== kind) e.wantSince = this.time;
    e.wantKind = kind;
    e.wantTick = this.tickN;
    // ch1-polish: the difficulty may allow fewer melee attackers at once (never more)
    const cap = kind === 'melee' ? Math.min(TOKENS.melee, this.tune.melee) : TOKENS[kind];
    if (this.held[kind] >= cap || this.tokenGap > 0) return false;
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const o = es[i];
      if (o === e || !o.alive || o.wantKind !== kind || o.wantSince < 0 || o.wantTick < this.tickN - 1)
        continue;
      if (o.wantSince < e.wantSince || (o.wantSince === e.wantSince && o.id < e.id)) return false;
    }
    e.token = kind;
    e.wantSince = -1;
    e.wantKind = '';
    this.held[kind]++;
    this.tokenGap = this.tune.tokenGap;
    return true;
  }

  dropToken(e: Enemy) {
    if (e.token) {
      this.held[e.token]--;
      e.token = '';
    }
    e.wantSince = -1;
    e.wantKind = '';
  }

  /** How many tokens of a kind are out. */
  tokensHeld(kind: TokenKind) {
    return this.held[kind];
  }

  /**
   * Begin one of the enemy's attacks: the wind-up (its tell) starts now. The caller must already
   * hold the attack's token. Wind-ups are never shorter than MIN_TELL.
   */
  beginAttack(e: Enemy, id: string) {
    const a = e.def.attacks[id];
    e.attack = id;
    e.hitDone = false;
    const tell = Math.max(MIN_TELL, a.tell * this.tune.tell);
    this.setPhase(e, 'windup', tell);
    this.aim(e, a);
    this.emitEnemy('tell', e, { attack: id, seconds: tell });
  }

  private aim(e: Enemy, a: AttackDef) {
    const reach = a.dash * a.active + a.reach + e.def.radius;
    e.aim.x = e.pos.x + e.fx * reach;
    e.aim.y = e.pos.y;
    e.aim.z = e.pos.z + e.fz * reach;
  }

  /**
   * Where the runner will be in `t` seconds if they keep going as they are: their speed and their
   * turning (a runner running in circles is expected to keep circling), with the velocity counted
   * at `k`.
   */
  predictRunner(t: number, k: number, out: { x: number; z: number }) {
    const pl = this.player;
    let x = pl.pos.x,
      z = pl.pos.z,
      vx = pl.vel.x * k,
      vz = pl.vel.z * k;
    const steps = 4,
      h = t / steps;
    const turn = this.runnerTurn * h;
    const c = Math.cos(turn),
      sn = Math.sin(turn);
    for (let i = 0; i < steps; i++) {
      // half a turn, a step, half a turn (keeps the arc even)
      x += vx * h;
      z += vz * h;
      const nx = vx * c - vz * sn,
        nz = vx * sn + vz * c;
      vx = nx;
      vz = nz;
    }
    out.x = x;
    out.z = z;
  }

  /**
   * When an attack let go `delay` seconds from now would meet the runner if they keep going (seconds
   * after it is let go, up to `within`; -1: it would not: the runner outruns its rush). `out` gets
   * where they would be then (or, when it would not, where they will be at the end of `within`).
   * The runner's velocity is counted at the difficulty's `lead` (0 on a standing target).
   */
  intercept(
    e: Enemy,
    a: AttackDef,
    delay: number,
    out: { x: number; z: number },
    within = this.activeOf(e, a),
  ): number {
    const k = this.tune.lead;
    const reach = e.def.radius + RUNNER_R + a.reach;
    const s = this.dashOf(e, a);
    for (let t = 0; t <= within + 1e-9; t += 1 / 60) {
      this.predictRunner(delay + t, k, out);
      if (Math.hypot(out.x - e.pos.x, out.z - e.pos.z) <= s * t + reach) return t;
    }
    this.predictRunner(delay + within, k, out);
    return -1;
  }

  /** Would this attack, begun now, reach a runner who keeps going? (Kinds ask before they commit.) */
  canReach(e: Enemy, a: AttackDef): boolean {
    if (a.dash <= 0) return true;
    const tell = Math.max(MIN_TELL, a.tell * this.tune.tell);
    return this.intercept(e, a, tell, _lead, this.activeOf(e, a) * 1.05) >= 0;
  }

  /**
   * ch1-polish: a rush's speed and its time as delivered on this difficulty (`rush`: the same ground
   * covered, sooner). Custom attacks and bosses keep their own numbers.
   */
  rushOf(e: Enemy, a: AttackDef): number {
    return a.custom || a.dash <= 0 || e.boss ? 1 : this.tune.rush;
  }
  dashOf(e: Enemy, a: AttackDef): number {
    return a.dash * this.rushOf(e, a);
  }
  activeOf(e: Enemy, a: AttackDef): number {
    return a.active / this.rushOf(e, a);
  }

  /**
   * Where to aim at the runner: where they will be when the attack meets them if they keep going
   * (the wind-up still to run, then the rush's way to them), held within limits (LEAD_MAX metres
   * ahead of where they are, LEAD_ANGLE off the direct line). So a runner who only keeps moving is
   * caught; one who changes course after the aim is fixed (a dodge, a slide, a jump at the right
   * moment) is not.
   */
  leadPoint(e: Enemy, a: AttackDef, out: { x: number; z: number }) {
    const p = this.player.pos;
    const dx = p.x - e.pos.x,
      dz = p.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    if (this.tune.lead <= 0 || d < 0.3) {
      out.x = p.x;
      out.z = p.z;
      return;
    }
    this.intercept(e, a, Math.max(0, e.phaseDur - e.phaseT), out, Math.max(this.activeOf(e, a), 0.2));
    let lx = out.x - p.x,
      lz = out.z - p.z;
    const ll = Math.hypot(lx, lz);
    if (ll > LEAD_MAX) {
      lx *= LEAD_MAX / ll;
      lz *= LEAD_MAX / ll;
    }
    let tx = p.x + lx,
      tz = p.z + lz;
    // never further off the direct line than LEAD_ANGLE
    const ang = Math.atan2(
      dx * (tz - e.pos.z) - dz * (tx - e.pos.x),
      dx * (tx - e.pos.x) + dz * (tz - e.pos.z),
    );
    if (Math.abs(ang) > LEAD_ANGLE) {
      const c = Math.cos(LEAD_ANGLE),
        sn = Math.sin(LEAD_ANGLE) * Math.sign(ang);
      const r = Math.hypot(tx - e.pos.x, tz - e.pos.z);
      tx = e.pos.x + ((dx * c - dz * sn) / d) * r;
      tz = e.pos.z + ((dx * sn + dz * c) / d) * r;
    }
    out.x = tx;
    out.z = tz;
  }

  private tickWindup(e: Enemy, dt: number) {
    if (this.defence.siegeWindup(e, dt)) return; // ch1b: an attack on a defended target
    const a = e.def.attacks[e.attack];
    if (e.phaseT < e.phaseDur * a.track) {
      this.leadPoint(e, a, _lead);
      // (a quick enemy turns on the spot to bring its line round; it may turn a little faster
      // while it gathers itself than when it walks)
      e.face(_lead.x, _lead.z, e.def.turn * (a.turnBoost ?? 1), dt);
      this.aim(e, a);
    }
    if (e.phaseT < e.phaseDur) return;
    this.setPhase(e, 'attack', this.activeOf(e, a));
    this.emitEnemy('attack', e, { attack: e.attack });
    a.release?.(e, this);
  }

  private tickAttack(e: Enemy, dt: number) {
    if (this.defence.siegeAttack(e)) return; // ch1b: an attack on a defended target
    const a = e.def.attacks[e.attack];
    // a rush still bends a little toward the runner (difficulty sets how hard), never enough to
    // follow a dodge made after the line was fixed
    if (a.home && !e.hitDone) {
      // (toward where they will be when it gets there, not where they are: bending at the runner
      // themself would drag the line in behind them)
      const p = this.player.pos;
      const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
      const dash = this.dashOf(e, a);
      this.predictRunner(dash > 0 ? d / dash : 0, this.tune.lead, _lead);
      e.face(_lead.x, _lead.z, a.home * this.tune.home, dt);
    }
    if (a.dash > 0) {
      const dash = this.dashOf(e, a);
      e.vel.x = e.fx * dash;
      e.vel.z = e.fz * dash;
      e.wish(e.vel.x, e.vel.z);
    }
    a.during?.(e, this, dt);
    if (!a.custom && !e.hitDone && this.meleeReaches(e, a)) {
      e.hitDone = true;
      this.hurtRunner(a.heavy, e.pos.x, e.pos.y + e.def.hitY, e.pos.z, a.knock, a.lift);
    }
    if (e.phaseT < e.phaseDur) return;
    const next = e.def.after?.(e, this, a) ?? '';
    if (next) {
      this.beginAttack(e, next);
      return;
    }
    this.dropToken(e);
    e.attackCd = a.cooldown * this.tune.cooldown * (0.85 + 0.3 * e.rng());
    // the rush ends where the attack ends
    e.vel.x = e.vel.z = 0;
    // ch1-polish: the difficulty scales the opening after an attack
    // progression: a boss keeps its own scripted pacing (as with rushes above)
    this.setPhase(e, 'recover', a.recover * (e.boss ? 1 : this.tune.recover));
  }

  /** Is the runner inside this melee attack right now? */
  meleeReaches(e: Enemy, a: AttackDef): boolean {
    const pl = this.player,
      p = pl.pos;
    const dx = p.x - e.pos.x,
      dz = p.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > e.def.radius + RUNNER_R + a.reach) return false;
    // over it (a jump clears a low attack) or under it
    const dy = p.y - e.pos.y;
    if (dy > a.high || dy < -pl.height) return false;
    return d < 0.05 || (dx * e.fx + dz * e.fz) / d >= Math.cos(a.arc);
  }

  /** An enemy notices the runner (after `delay` more seconds it acts). Statues wake. */
  alert(e: Enemy, delay: number) {
    if (!e.alive) return;
    if (e.phase === 'asleep') {
      e.aware = true;
      // the wake, then a held alert of at least WAKE_HOLD while the figure takes the runner in
      this.setPhase(e, 'alert', Math.max(WAKE_HOLD, e.def.wakeTime) + delay);
      this.emitEnemy('wake', e);
    } else if (e.phase === 'idle') {
      e.aware = true;
      this.setPhase(e, 'alert', e.def.alertTime + delay);
      this.emitEnemy('alert', e);
    }
  }

  /** Every enemy of a fight turns on the runner, a beat apart. */
  alertFight(f: Fight) {
    let k = 0;
    for (const e of this.enemies) if (e.owner === f && e.alive) this.alert(e, 0.12 * k++);
  }

  /** Sight cone (with a clear line) or hearing. */
  detects(e: Enemy): boolean {
    const pl = this.player,
      p = pl.pos,
      def = e.def;
    const dx = p.x - e.pos.x,
      dz = p.z - e.pos.z,
      dy = p.y + pl.height * 0.5 - (e.pos.y + def.height * 0.85);
    const d = Math.hypot(dx, dz);
    if (d > def.sight && d > def.hearing) return false;
    const loud = pl.speed >= NOISE_SPEED || this.sim.sword.attacking || this.rack.inHand.busy;
    if (d <= def.hearing && Math.abs(dy) < 3 && loud) return true;
    if (d > def.sight || Math.abs(dy) > def.sight * 0.6) return false;
    if (d > 0.3 && (dx * e.fx + dz * e.fz) / d < Math.cos(def.fov)) return false;
    // a clear line from its eyes to the runner's chest
    const l = Math.hypot(dx, dy, dz);
    if (l < 0.6) return true;
    return !this.sim.physics.raycast(
      e.pos.x,
      e.pos.y + def.height * 0.85,
      e.pos.z,
      dx / l,
      dy / l,
      dz / l,
      l - 0.4,
      this.ray,
    );
  }

  // ----- one enemy, one tick ------------------------------------------------------------------------
  private tickEnemy(e: Enemy, dt: number) {
    const p = e.pos;
    e.prevPos.x = p.x;
    e.prevPos.y = p.y;
    e.prevPos.z = p.z;
    e.phaseT += dt;
    if (!e.alive) return;
    e.age += dt;
    if (e.attackCd > 0) e.attackCd -= dt;
    if (e.shoveCd > 0) e.shoveCd -= dt;
    if (e.staggerGuard > 0) e.staggerGuard -= dt;
    if (e.staggerFade > 0) {
      e.staggerFade -= dt;
      if (e.staggerFade <= 0) e.staggerChain = 0;
    }
    if (e.poise > 0) e.poise = Math.max(0, e.poise - POISE_DECAY * dt);
    e.wishX = e.wishY = e.wishZ = 0;
    const def = e.def,
      f = e.owner,
      rp = this.player.pos;

    switch (e.phase) {
      case 'asleep': {
        // a statue: wakes when the runner comes close (or when its fight starts, or it is struck)
        const wake = e.spawn.wake ?? 9;
        const dx = rp.x - p.x,
          dy = rp.y - p.y,
          dz = rp.z - p.z;
        if (!this.sim.dead && dx * dx + dy * dy + dz * dz < wake * wake) {
          if (f.state === 'idle') f.start();
          else this.alert(e, 0);
        }
        break;
      }
      case 'idle': {
        if ((this.tickN + e.id) % SENSE_EVERY === 0 && !this.sim.dead && !f.disengaged && this.detects(e)) {
          if (f.state === 'idle') f.start();
          else this.alert(e, 0);
          break;
        }
        // ch1b: a patrol walks its round
        if (this.defence.patrol(e, dt)) break;
        // back to its post
        const h = e.home;
        const away = Math.hypot(h.x - p.x, h.z - p.z);
        if (away > 0.4 && def.mover === 'ground' && !e.perched) {
          e.moveTo(f.arena, h.x, h.z, f.arena.locate(h.x, h.y, h.z), def.walk);
          e.face(p.x + e.wishX, p.z + e.wishZ, def.turn, dt);
        } else e.turnTo(h.yaw, def.turn, dt);
        break;
      }
      case 'alert':
        e.face(rp.x, rp.z, def.turn, dt);
        if (e.phaseT >= e.phaseDur) this.setPhase(e, 'pursue');
        break;
      case 'pursue':
      case 'circle':
        if (f.disengaged) {
          this.dropToken(e);
          this.setPhase(e, 'idle');
          // ch1b: a besieger goes for its target instead
        } else if (e.thinking) {
          if (!this.defence.siegeThink(e, dt)) def.think(e, this, dt);
        } else e.face(rp.x, rp.z, def.turn, dt);
        break;
      case 'windup':
        this.tickWindup(e, dt);
        break;
      case 'attack':
        this.tickAttack(e, dt);
        break;
      case 'recover':
        if (e.phaseT >= e.phaseDur) {
          e.attack = '';
          this.setPhase(e, 'pursue');
        }
        break;
      case 'stagger':
        if (e.phaseT >= e.phaseDur) {
          // back on its feet, and steady for a moment
          e.staggerGuard = STAGGER_GUARD;
          this.setPhase(e, 'pursue');
        }
        break;
    }
    if (!e.alive) return;
    def.onTick?.(e, this, dt);
    e.guardUp =
      e.guardPts > 0 &&
      (def.guardUp
        ? def.guardUp(e)
        : e.phase === 'alert' ||
          e.phase === 'pursue' ||
          e.phase === 'circle' ||
          e.phase === 'windup' ||
          e.phase === 'attack');
    e.step(f.arena, dt);
  }

  /** After everyone has moved: keep bodies apart, off the runner, and on their floors. */
  private settle() {
    const es = this.enemies,
      n = es.length;
    for (let i = 0; i < n; i++) {
      const a = es[i];
      if (!a.alive || a.hop > 0 || a.perched || a.phase === 'asleep') continue;
      for (let j = i + 1; j < n; j++) {
        const b = es[j];
        if (!b.alive || b.hop > 0 || b.perched || b.phase === 'asleep') continue;
        if (Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
        let dx = b.pos.x - a.pos.x,
          dz = b.pos.z - a.pos.z;
        const min = a.def.radius + b.def.radius + 0.1;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) {
          // exactly on top of each other: part them the same way every time
          dx = 1;
          dz = 0;
          d = 1;
        }
        const push = (min - d) / d,
          wa = b.def.mass / (a.def.mass + b.def.mass);
        a.pos.x -= dx * push * wa;
        a.pos.z -= dz * push * wa;
        b.pos.x += dx * push * (1 - wa);
        b.pos.z += dz * push * (1 - wa);
      }
    }
    const pl = this.player,
      rp = pl.pos,
      alive = !this.sim.dead;
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive) continue;
      if (alive && e.hop <= 0 && e.def.mover === 'ground' && e.phase !== 'asleep') {
        const dx = e.pos.x - rp.x,
          dz = e.pos.z - rp.z;
        const min = e.def.radius + RUNNER_R;
        const d2 = dx * dx + dz * dz;
        // (a runner well off the ground passes over: nothing is pushed)
        if (d2 < min * min && rp.y < e.pos.y + e.def.height * 0.5 && rp.y + pl.height > e.pos.y) {
          const d = Math.sqrt(d2);
          const g = e.def.guard;
          if (
            g?.shove &&
            e.guardUp &&
            pl.state !== MoveState.Slide &&
            pl.state !== MoveState.Dash &&
            d > 0.05 &&
            this.frontal(e, rp.x, rp.z, g.arc)
          ) {
            // a raised shield is a wall: the runner cannot press on through it, and is pushed back
            // off it (a slide or a dash goes past)
            const nx = dx / d,
              nz = dz / d;
            const vn = pl.vel.x * nx + pl.vel.z * nz;
            if (vn > 0) {
              pl.vel.x -= nx * vn;
              pl.vel.z -= nz * vn;
            }
            if (d < min - 0.08 && e.shoveCd <= 0) {
              pl.impulse(-nx, 0, -nz, 0, SHOVE);
              e.shoveCd = 0.12;
            }
          } else if (d > 1e-4) {
            // otherwise the runner is never stopped: the enemy is shouldered aside, out of the
            // runner's way (to the side it is already on) rather than pushed along ahead of them
            let px = dx / d,
              pz = dz / d;
            const sp = Math.hypot(pl.vel.x, pl.vel.z);
            if (sp > 1) {
              const ux = pl.vel.x / sp,
                uz = pl.vel.z / sp;
              const along = px * ux + pz * uz;
              let lx = px - ux * along,
                lz = pz - uz * along;
              let ll = Math.hypot(lx, lz);
              if (ll < 0.05) {
                // dead ahead: step it off to one side, the same side every time for this enemy
                const side = e.id & 1 ? 1 : -1;
                lx = -uz * side;
                lz = ux * side;
                ll = 1;
              }
              px = lx / ll;
              pz = lz / ll;
            }
            // (a step at a time, so a view never sees it jump)
            const step = Math.min(min - d, SHOULDER);
            e.pos.x += px * step;
            e.pos.z += pz * step;
            // a soft body both ways: a runner standing or walking into it is eased back off it,
            // gently, and only then; one on the move keeps every bit of their momentum
            if (sp < SOFT_SLOW && d > 1e-3) {
              const k = Math.min(SOFT_PUSH, (min - d) * 10) * (1 - sp / SOFT_SLOW);
              pl.vel.x -= (dx / d) * k * SIM_DT * 10;
              pl.vel.z -= (dz / d) * k * SIM_DT * 10;
            }
          }
        }
      }
      e.confine(e.owner.arena);
      e.placeZones();
    }
  }

  // ----- spawning ---------------------------------------------------------------------------------
  /** Bring in a fight's wave. `initial`: they are simply there (statues or idle), not arriving. */
  spawnWave(f: Fight, wave: number, initial: boolean) {
    const sps = f.def.waves[wave]?.spawns ?? [];
    for (let i = 0; i < sps.length; i++) this.spawn(f, sps[i], wave, i, initial);
  }

  // ch1b: a spawn that is only there on harder difficulties, and one that is perfected on hard
  private present(sp: EnemySpawn) {
    const rank = { story: 0, standard: 1, hard: 2 } as const;
    return !sp.from || rank[this.difficulty] >= rank[sp.from];
  }
  private eliteOf(sp: EnemySpawn) {
    return !!sp.elite || (!!sp.hardElite && this.difficulty === 'hard');
  }

  private spawn(f: Fight, sp: EnemySpawn, wave: number, index: number, initial: boolean): Enemy | null {
    const def = enemyKind(sp.kind);
    if (!def || !this.present(sp)) return null;
    const seed =
      ((this.sim.meta.seed ^ 0x9e3779b9) + f.index * 7919 + wave * 613 + index * 131 + f.attempt * 31337) >>>
      0;
    const e = new Enemy(def, f, sp, makeRng(seed));
    e.id = this.nextId++;
    e.elite = this.eliteOf(sp); // ch1b: (perfected on hard when the spawn says so)
    e.fight = f.id;
    e.wave = wave;
    e.maxHealth = e.health = e.elite ? def.eliteHealth : def.health;
    e.guardPts = def.guard ? def.guard.points : 0;
    const p = e.pos,
      rp = this.player.pos;
    p.x = sp.p[0];
    p.y = sp.p[1];
    p.z = sp.p[2];
    e.yaw = sp.yaw ?? (initial ? 0 : Math.atan2(-(rp.x - p.x), -(rp.z - p.z)));
    e.home.x = p.x;
    e.home.y = p.y;
    e.home.z = p.z;
    e.home.yaw = e.yaw;
    if (def.mover === 'ground') {
      const ar = f.arena;
      e.floor = ar.locate(p.x, p.y, p.z);
      if (e.floor >= 0) {
        const fy = ar.floors[e.floor].y;
        // standing off the floors (a plinth, a ledge above): it jumps down when it first moves
        e.perched = ar.depth(e.floor, p.x, p.z) < def.radius * 0.5 || Math.abs(p.y - fy) > 0.4;
        const c = { x: 0, z: 0 };
        ar.clamp(e.floor, p.x, p.z, def.radius, c);
        e.home.x = c.x;
        e.home.z = c.z;
        e.home.y = fy;
        if (!e.perched) p.y = fy;
      }
    }
    e.prevPos.x = p.x;
    e.prevPos.y = p.y;
    e.prevPos.z = p.z;
    e.dir = e.rng() < 0.5 ? 1 : -1;
    e.siege = this.defence.indexOf(sp.siege); // ch1b:
    e.addZone('body', 0, def.hitY, 0, def.hitR);
    def.onSpawn?.(e, this);
    e.placeZones();
    for (let zi = 0; zi < e.zones.length; zi++) this.takeSlot(e, zi);
    if (initial) this.setPhase(e, sp.asleep ? 'asleep' : 'idle');
    else {
      e.aware = true;
      this.setPhase(e, 'alert', def.spawnTime);
    }
    this.enemies.push(e);
    f.alive++;
    this.emitEnemy('spawn', e);
    return e;
  }

  private takeSlot(e: Enemy, zone: number) {
    let s = this.slotOwner.indexOf(null);
    if (s < 0) {
      s = this.slotOwner.length;
      this.slotOwner.push(null);
      this.slotZone.push(0);
      this.targets.push(null);
    }
    this.slotOwner[s] = e;
    this.slotZone[s] = zone;
    this.targets[s] = e.zones[zone];
    e.zones[zone].slot = s;
  }

  private freeSlots(e: Enemy) {
    for (const z of e.zones) {
      if (z.slot < 0) continue;
      this.targets[z.slot] = null;
      this.slotOwner[z.slot] = null;
      z.slot = -1;
    }
  }

  /** Take every enemy of a fight out of the world (a reset: no defeat events). */
  removeEnemiesOf(f: Fight) {
    const es = this.enemies;
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i];
      if (e.owner !== f) continue;
      this.dropToken(e);
      this.freeSlots(e);
      e.alive = false;
      es.splice(i, 1);
    }
  }

  /** Defeats of an attempt that is being started over are given back. */
  uncount(k: { standard: number; elite: number; env: number; byKind?: Record<string, number> }) {
    for (const [kind, n] of Object.entries(k.byKind ?? {}))
      this.defeatedByKind[kind] = Math.max(0, (this.defeatedByKind[kind] ?? 0) - n);
    this.defeated.standard -= k.standard;
    this.defeated.elite -= k.elite;
    this.envKills -= k.env;
  }

  // ----- events -------------------------------------------------------------------------------------
  private emitEnemy(type: EnemyEvent['type'], e: Enemy, more?: Partial<EnemyEvent>) {
    const ev: EnemyEvent = { type, id: e.id, kind: e.kind, at: { x: e.pos.x, y: e.pos.y, z: e.pos.z } };
    if (more) Object.assign(ev, more);
    this.sim.events.emit('enemy', ev);
  }
  private emitIntegrity(type: 'heal' | 'down', amount: number) {
    this.sim.events.emit('integrity', { type, pips: this.runner.pips, max: this.runner.max, amount });
  }
  // ch1b: for combat/defence.ts (the same events, from outside this class).
  emitEnemyEvent(type: EnemyEvent['type'], e: Enemy, more?: Partial<EnemyEvent>) {
    this.emitEnemy(type, e, more);
  }
  emitFight(type: CombatSimEvents['fight']['type'], id: string, wave: number) {
    this.sim.events.emit('fight', { type, id, wave });
  }
}

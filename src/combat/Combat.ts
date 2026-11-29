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
  MIN_TELL,
  NOISE_SPEED,
  POISE_DECAY,
  SENSE_EVERY,
  THINK_BUDGET,
  TOKENS,
  type DifficultyTuning,
  type TokenKind,
} from './config';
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
  readonly enemyTotal = { standard: 0, elite: 0 };
  readonly weaponsUsed: WeaponId[] = [];
  /** Enemy kinds this zone asks for that do not exist yet (they are not spawned or counted). */
  readonly unbuilt: EnemyKind[] = [];
  falls = 0;
  envKills = 0;
  /** Times the runner went down to zero Integrity in this zone. */
  downs = 0;
  /** Combat clock (world time: it slows with the world). */
  time = 0;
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
    (zone.fights ?? []).forEach((def, i) => this.fights.push(new Fight(this, def, i)));
    for (const f of this.fights)
      for (const w of f.def.waves)
        for (const sp of w.spawns) {
          if (!enemyKind(sp.kind)) {
            if (!this.unbuilt.includes(sp.kind)) this.unbuilt.push(sp.kind);
          } else if (sp.elite) this.enemyTotal.elite++;
          else this.enemyTotal.standard++;
        }
    // a fall out of the world costs no pip, but it is counted
    this.offDeath = sim.events.on('death', ({ reason }) => {
      if (reason === 'void') this.falls++;
    });
  }

  dispose() {
    this.offDeath();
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
    this.downs = 0;
    this.time = 0;
    this.tickN = 0;
    this.tokenGap = 0;
    this.weaponsUsed.length = 0;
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
    for (let i = 0; i < this.fights.length; i++) this.fights[i].update(dt);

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
    this.strike(e, b);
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
    const unaware = !e.aware;
    e.aware = true;
    if (e.owner.state === 'idle') e.owner.start();
    if (damage > 0) e.health -= damage;
    const killed = e.health <= 0;
    let stagger = 0;
    if (!killed) {
      if (guardBroke && g) stagger = g.breakStagger;
      if (!guarded) {
        e.poise += heavy ? IMPACT.heavy : IMPACT.light;
        if (e.poise >= def.poise) stagger = Math.max(stagger, heavy ? def.heavyStagger : def.staggerTime);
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
    if (killed) this.kill(e, b.by, b.dx, b.dy, b.dz, damage);
    else {
      if (guardBroke) this.emitEnemy('guardBreak', e);
      if (stagger > 0) this.stagger(e, stagger);
      else if (unaware && (e.phase === 'asleep' || e.phase === 'idle')) this.alert(e, 0);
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

  private kill(e: Enemy, by: Blow['by'], dx: number, dy: number, dz: number, damage: number) {
    if (!e.alive) return;
    e.alive = false;
    e.health = 0;
    e.guardUp = false;
    this.dropToken(e);
    e.attack = '';
    this.setPhase(e, 'dead', CORPSE_TIME);
    for (const z of e.zones) if (z.slot >= 0) this.targets[z.slot] = null;
    const f = e.owner;
    f.alive--;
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
    this.emitEnemy('death', e, { by, dir: { x: dx, y: dy, z: dz }, damage });
  }

  /** Put an enemy into a stagger (interrupts whatever it was doing, attack included). */
  stagger(e: Enemy, seconds: number) {
    if (!e.alive) return;
    this.dropToken(e);
    e.attack = '';
    e.hitDone = false;
    e.poise = 0;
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
    if (this.held[kind] >= TOKENS[kind] || this.tokenGap > 0) return false;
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

  private tickWindup(e: Enemy, dt: number) {
    const a = e.def.attacks[e.attack];
    if (e.phaseT < e.phaseDur * a.track) {
      const p = this.player.pos;
      e.face(p.x, p.z, e.def.turn, dt);
      this.aim(e, a);
    }
    if (e.phaseT < e.phaseDur) return;
    this.setPhase(e, 'attack', a.active);
    this.emitEnemy('attack', e, { attack: e.attack });
    a.release?.(e, this);
  }

  private tickAttack(e: Enemy, dt: number) {
    const a = e.def.attacks[e.attack];
    if (a.dash > 0) {
      e.vel.x = e.fx * a.dash;
      e.vel.z = e.fz * a.dash;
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
    this.setPhase(e, 'recover', a.recover);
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
      this.setPhase(e, 'alert', e.def.wakeTime + delay);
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
        } else if (e.thinking) def.think(e, this, dt);
        else e.face(rp.x, rp.z, def.turn, dt);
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
        if (e.phaseT >= e.phaseDur) this.setPhase(e, 'pursue');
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

  private spawn(f: Fight, sp: EnemySpawn, wave: number, index: number, initial: boolean): Enemy | null {
    const def = enemyKind(sp.kind);
    if (!def) return null;
    const seed =
      ((this.sim.meta.seed ^ 0x9e3779b9) + f.index * 7919 + wave * 613 + index * 131 + f.attempt * 31337) >>>
      0;
    const e = new Enemy(def, f, sp, makeRng(seed));
    e.id = this.nextId++;
    e.elite = !!sp.elite;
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
  uncount(k: { standard: number; elite: number; env: number }) {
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
  emitFight(type: CombatSimEvents['fight']['type'], id: string, wave: number) {
    this.sim.events.emit('fight', { type, id, wave });
  }
}

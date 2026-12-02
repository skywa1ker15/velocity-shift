/**
 * The headless game simulation for one level: physics world, player, dynamic terrain,
 * checkpoints, timer, statistics, hazards and finish detection.
 *
 * No rendering, audio or DOM — the browser Game wraps this, and tests/bots drive it directly.
 * One call to tick() advances exactly 1/120 s.
 */
import type { CampaignSimEvents, CampaignSimOptions, CombatSimEvents } from '../campaign/contract';
// combat: the campaign's combat layer (created only for level data with a `campaign` block)
import { CombatSim } from '../combat/Combat';
import type { WeaponId } from '../campaign/contract'; // ch1-polish:
import { Emitter } from '../core/events';
import { SIM_DT } from '../core/loop';
import { quatFromEuler, wrapAngle, type Vec3Tuple } from '../core/math';
import { createEntity, playerInVolume, type Entity, type EntityCtx } from '../entities/Entities';
import { createCampaignEntity } from '../entities/campaignEntities'; // levels-ch1a:
import type { LevelData, LevelMeta } from '../levels/types';
import { MovementController } from '../movement/MovementController';
import { MoveState, type InputFrame } from '../movement/types';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { bodyTouches, breakableCentre } from './breakables';
import { GravityDirector } from './Gravity';
import { Sword, SwordPhase, type SwordHit, type SwordTarget, type Slash } from './Sword';
import { Evolution } from '../evolution/Evolution';
import { Director } from './Director';
import type { Slot } from '../evolution/slots';

export interface RunStats {
  started: boolean;
  finished: boolean;
  ticks: number;
  splits: number[]; // time (s) at each checkpoint index (0 = start)
  deaths: number;
  restarts: number;
  jumps: number;
  doubleJumps: number;
  dashes: number;
  slides: number;
  slideDistance: number;
  wallRuns: number;
  wallJumps: number;
  wallTime: number;
  longestWallChain: number;
  vaults: number;
  airTime: number;
  distance: number;
  topSpeed: number;
  speedSum: number;
  collected: string[];
  shortcuts: string[];
  /** Sword: swings, objects cut by the blade, objects smashed by running into them. */
  slashes: number;
  cuts: number;
  smashes: number;
  // ch1-polish: objects cut by a weapon other than the sword (the Twin Fangs); not sword cuts.
  weaponCuts: number;
  /** Sword mastery: longest run of blade cuts each within COMBO_WINDOW of the last, cuts made in the air / on a wall, and points. */
  bestCombo: number;
  airCuts: number;
  wallCuts: number;
  cutPoints: number;
}

/** Seconds between blade cuts that still keep a cut combo alive. */
export const COMBO_WINDOW = 1.6;
/** Points per kind of object cut by the blade (smashing by body earns a fifth of it). */
export const CUT_POINTS: Record<string, number> = {
  glass: 60,
  core: 80,
  conduit: 70,
  chain: 50,
  mote: 15,
  wall: 120,
  pillar: 70,
  container: 50,
};
/** Sealed kinds: backed by an invisible wall, so only the blade opens them. */
export const SEALED = new Set(['glass', 'wall']);

export const newStats = (): RunStats => ({
  started: false,
  finished: false,
  ticks: 0,
  splits: [],
  deaths: 0,
  restarts: 0,
  jumps: 0,
  doubleJumps: 0,
  dashes: 0,
  slides: 0,
  slideDistance: 0,
  wallRuns: 0,
  wallJumps: 0,
  wallTime: 0,
  longestWallChain: 0,
  vaults: 0,
  airTime: 0,
  distance: 0,
  topSpeed: 0,
  speedSum: 0,
  collected: [],
  shortcuts: [],
  slashes: 0,
  cuts: 0,
  smashes: 0,
  weaponCuts: 0, // ch1-polish:
  bestCombo: 0,
  airCuts: 0,
  wallCuts: 0,
  cutPoints: 0,
});

export interface SimEvents extends CombatSimEvents, CampaignSimEvents {
  start: Record<string, never>;
  checkpoint: { index: number; time: number };
  death: { reason: string };
  respawn: { index: number };
  finish: { time: number };
  collect: { id: string; index: number };
  shortcut: { id: string; hidden: boolean };
  prompt: { index: number };
  signal: { kind: Parameters<EntityCtx['signal']>[0]; entity: Entity };
  event: { name: string };
  /** Sword state changes and swings (opened = the cutting window opened this tick). */
  sword: { action: 'draw' | 'sheathe' | 'slash'; kind?: Slash; combo?: number; fromSheath?: boolean };
  /** A destructible was cut by the blade (hit set) or smashed by the body. */
  break: { index: number; by: 'sword' | 'body'; hit?: SwordHit };
}

const RESPAWN_TICKS = 30; // 0.25 s

export interface SimOptions {
  /** Evolve: collectibles and upgrades. The game always passes it; absent = the base simulation (reference runs and tests). */
  evolve?: { seed: number; slots: readonly Slot[] };
  /** Campaign zones only: difficulty and what the runner carries in (see campaign/contract.ts). */
  campaign?: CampaignSimOptions;
}

export class Simulation {
  readonly physics: PhysicsWorld;
  readonly player: MovementController;
  readonly entities: Entity[] = [];
  readonly events = new Emitter<SimEvents>();
  stats: RunStats = newStats();
  /**
   * Campaign: the combat layer for this zone (null on courses), and a gate the zone runtime sets
   * so the exit only counts once the zone's goals are done. See campaign/contract.ts.
   */
  // combat: the concrete combat simulation; it implements the contract's CombatView.
  combat: CombatSim | null = null;
  finishGate: (() => boolean) | null = null;
  /** Level clock in seconds (drives all dynamic terrain). */
  time = 0;
  checkpoint = 0;
  dead = false;
  activePrompt = -1;
  /** Collectible ids already owned before this run (they are shown as ghosts). */
  collectedThisRun = new Set<string>();
  private deadTicks = 0;
  private fired = new Set<string>();
  private wallChain = 0;
  private ctx: EntityCtx;
  readonly sword = new Sword();
  /** Phase G: turns the player's gravity frame toward what the fields ask for. */
  readonly gravity = new GravityDirector();
  private byId = new Map<string, Entity>();
  /** Broken flag per breakable (index matches data.breakables). */
  readonly broken: boolean[] = [];
  private targets: (SwordTarget | null)[] = [];
  private targetsLive: SwordTarget[] = [];
  /** Evolve state (null in the base simulation used for reference runs). */
  readonly evo: Evolution | null = null;
  /** World clock step this tick (SIM_DT, or less while Timeslip / Reflex slow the world). */
  dt = SIM_DT;
  /** Phase 3: the Difficulty Director (both modes). */
  readonly director: Director;
  /** Director variants: whether breakable i exists in this attempt. */
  readonly breakPresent: boolean[] = [];

  constructor(
    readonly meta: LevelMeta,
    readonly data: LevelData,
    opts: SimOptions = {},
  ) {
    this.physics = new PhysicsWorld();
    this.player = new MovementController(this.physics);
    for (const s of data.solids) {
      if (s.collide === false) continue;
      const q = s.q
        ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }
        : s.r
          ? quatFromEuler(s.r[0], s.r[1], s.r[2])
          : undefined;
      this.physics.addBox(
        { x: s.p[0], y: s.p[1], z: s.p[2] },
        { x: s.s[0] / 2, y: s.s[1] / 2, z: s.s[2] / 2 },
        q,
        s.wallrun ?? false,
      );
    }
    data.entities.forEach((def, i) => {
      const e = createCampaignEntity(def) ?? createEntity(def); // levels-ch1a: campaign mechanisms
      e.index = i;
      this.entities.push(e);
      e.init(this.physics);
    });
    this.ctx = {
      player: this.player,
      time: 0,
      dt: SIM_DT,
      kill: (reason) => this.kill(reason),
      signal: (kind, entity) => this.events.emit('signal', { kind, entity }),
      gravity: (dx, dy, dz, scale, priority) => this.gravity.request(dx, dy, dz, scale, priority),
      byId: (id) => this.byId.get(id),
      fire: (name) => this.fire(name), // levels-ch1a:
    };
    for (const e of this.entities) if (e.def.id) this.byId.set(e.def.id, e);
    this.targetsLive = (data.breakables ?? []).map((b) => breakableCentre(b));
    this.wireStats();
    for (let i = 0; i < this.targetsLive.length; i++) this.breakPresent.push(true);
    this.director = new Director(this);
    if (opts.evolve) this.evo = new Evolution(this, opts.evolve.slots, opts.evolve.seed);
    // combat: a campaign zone gets Integrity, the weapon rack, its fights and their enemies.
    // Courses have no `campaign` block, so for them this never exists.
    if (data.campaign) this.combat = new CombatSim(this, data.campaign, opts.campaign ?? CAMPAIGN_DEFAULTS);
    this.physics.step();
    this.restart();
  }

  dispose() {
    this.combat?.dispose(); // combat:
    this.events.clear();
    this.player.events.clear();
    this.physics.dispose();
  }

  get runTime() {
    return this.stats.ticks * SIM_DT;
  }

  private wireStats() {
    const ev = this.player.events;
    ev.on('jump', () => this.stats.jumps++);
    ev.on('doubleJump', () => this.stats.doubleJumps++);
    ev.on('dash', () => this.stats.dashes++);
    ev.on('slideStart', () => this.stats.slides++);
    ev.on('vault', () => this.stats.vaults++);
    ev.on('wallJump', () => this.stats.wallJumps++);
    ev.on('wallRunStart', () => {
      this.stats.wallRuns++;
      this.wallChain++;
      if (this.wallChain > this.stats.longestWallChain) this.stats.longestWallChain = this.wallChain;
    });
    ev.on('land', () => (this.wallChain = 0));
    ev.on('crushed', () => this.kill('crushed'));
  }

  /** Full level restart: new run, everything back to its initial state. */
  restart() {
    this.stats = newStats();
    this.time = 0;
    this.checkpoint = 0;
    this.fired.clear();
    this.collectedThisRun.clear();
    for (const e of this.entities) e.reset(this.physics, true);
    this.broken.length = 0;
    this.targets = this.targetsLive.slice();
    for (let i = 0; i < this.targets.length; i++) this.broken.push(false);
    this.director?.reset(true);
    this.evo?.newRun();
    this.combat?.restart(); // combat:
    this.placeAtCheckpoint();
  }

  /** Back to the last checkpoint; the timer keeps running. */
  restartFromCheckpoint() {
    if (this.stats.finished) return;
    this.stats.restarts++;
    this.rearm();
    this.placeAtCheckpoint();
  }

  /** Respawn: put triggered terrain back and re-arm triggers, so set-pieces replay fairly. */
  private rearm() {
    for (const e of this.entities) e.reset(this.physics, false);
    this.fired.clear();
    // switched-off mechanisms come back with the attempt; absent variants stay off
    for (const e of this.entities)
      if (e.switchedOff) {
        e.switchedOff = false;
        this.setPresent(e.index, this.director.allows(e.def));
      } else if (!e.present) this.physics.setEntityEnabled(e.index, false);
    this.director.reset(false);
    this.combat?.respawn(); // combat: running fights start over; down means full Integrity
  }

  /** Director: entity `i` exists (or not) in this attempt. */
  setPresent(i: number, on: boolean) {
    const e = this.entities[i];
    if (!e) return;
    e.present = on;
    this.physics.setEntityEnabled(i, on);
  }

  /** Director: breakable `i` exists (or not) in this attempt. */
  setBreakablePresent(i: number, on: boolean) {
    this.breakPresent[i] = on;
    if (!this.broken[i]) this.targets[i] = on ? this.targetsLive[i] : null;
  }

  private placeAtCheckpoint() {
    const cp = this.data.checkpoints[this.checkpoint] ?? { p: this.meta.spawn.p, yaw: this.meta.spawn.yaw };
    this.player.reset(cp.p[0], cp.p[1] + 0.05, cp.p[2], cp.yaw);
    this.gravity.reset(this.player);
    this.sword.reset();
    this.dead = false;
    this.deadTicks = 0;
    this.wallChain = 0;
    this.comboRun = 0;
    this.lastCutTick = -1;
    this.turnIn = -1;
    this.turnYaw = 0;
    this.turnRate = 0;
    this.dt = SIM_DT;
    this.evo?.respawn();
    this.events.emit('respawn', { index: this.checkpoint });
  }

  kill(reason: string) {
    if (this.dead || this.stats.finished) return;
    if (this.evo?.absorb(reason)) return;
    this.dead = true;
    this.deadTicks = RESPAWN_TICKS;
    this.stats.deaths++;
    this.director.onDeath(this.time);
    this.player.kill();
    this.events.emit('death', { reason });
  }

  // ch1-polish: a trap set again for a fight's next wave (combat/Combat.ts): its trigger (the
  // breakable that fires `name`) is put back, the mechanism it set off returns to where it waits,
  // and the event may fire again. Campaign fights only; nothing in a course calls it.
  rearmEvent(name: string) {
    this.fired.delete(name);
    const bs = this.data.breakables ?? [];
    for (let i = 0; i < bs.length; i++)
      if (bs[i].fires === name && this.broken[i]) {
        this.broken[i] = false;
        this.targets[i] = this.targetsLive[i];
      }
    for (const e of this.entities) if (e.def.on === name) e.reset(this.physics, true);
  }

  // chapter 2 (maren): whether a level event has fired in this attempt (a boss reading its targets)
  hasFired(name: string): boolean {
    return this.fired.has(name);
  }

  fire(name: string) {
    if (this.fired.has(name)) return;
    this.fired.add(name);
    for (const e of this.entities) {
      e.onEvent(name, this.time);
      // a mechanism switched off (a cut conduit): gone for the rest of the attempt
      if (e.def.off === name) {
        e.switchedOff = true;
        this.setPresent(e.index, false);
      }
    }
    this.events.emit('event', { name });
    // chapter 2 (maren): a relay fires its own event once all of the events it waits on have fired
    // (a tank held by two stays). Campaign zones only: a course has no campaign block.
    const relays = this.data.campaign?.relays;
    if (relays)
      for (const r of relays)
        if (!this.fired.has(r.fires) && r.all.every((n) => this.fired.has(n))) this.fire(r.fires);
  }

  tick(inp: InputFrame) {
    const st = this.stats;
    const pl = this.player;
    if (this.dead) {
      // the clock keeps running while dead: dying costs time
      if (st.started && !st.finished) st.ticks++;
      this.time += SIM_DT;
      this.updateEntities();
      if (--this.deadTicks <= 0) {
        this.rearm();
        this.placeAtCheckpoint();
      }
      return;
    }
    if (!st.started && (inp.moveX !== 0 || inp.moveZ !== 0 || inp.jumpPressed || inp.dashPressed)) {
      st.started = true;
      this.events.emit('start', {});
    }
    const evo = this.evo;
    if (evo) {
      // Timeslip / Reflex: the world's clock slows, the runner's does not
      this.dt = SIM_DT * evo.worldScale;
      this.time += this.dt;
    } else this.time += SIM_DT;
    pl.gravityScale = 1;
    this.director.tick(SIM_DT);
    this.updateEntities();
    if (this.dead) return;

    if (evo) evo.preTick(inp, SIM_DT);
    pl.tick(inp, SIM_DT);
    // combat: in a campaign zone the weapon rack takes the tick's input (the sword is the first
    // weapon on it and still runs through tickBlade), then enemies, fights and Integrity advance.
    const cb = this.combat;
    if (cb) {
      cb.tick(inp);
      this.smashByBody();
      if (this.dead) return;
    } else this.tickSword(inp);
    if (evo) {
      evo.postTick(SIM_DT);
      if (this.dead) return;
    }

    // standing on a dynamic entity?
    if (pl.grounded && pl.groundId !== -1) {
      const e = this.physics.metaOf(pl.groundId)?.entity ?? -1;
      if (e >= 0) this.entities[e].onStand(this.ctx);
    }

    if (st.started && !st.finished) {
      st.ticks++;
      const dx = pl.pos.x - pl.prevPos.x,
        dz = pl.pos.z - pl.prevPos.z;
      const d = Math.hypot(dx, dz, pl.pos.y - pl.prevPos.y);
      const sp = pl.speed;
      st.distance += d;
      st.speedSum += sp;
      if (sp > st.topSpeed) st.topSpeed = sp;
      const s = pl.state;
      if (s === MoveState.Slide) st.slideDistance += Math.hypot(dx, dz);
      else if (s === MoveState.WallRun) st.wallTime += SIM_DT;
      if (!pl.grounded && s !== MoveState.WallRun) st.airTime += SIM_DT;
    }

    this.tickTurns();
    if (pl.pos.y < this.meta.killY || this.outOfBounds()) {
      this.kill('void');
      return;
    }
    this.checkVolumes();
  }

  private onHit = (h: SwordHit) => {
    const n = this.targetsLive.length;
    if (h.target >= n) this.evo?.onGlyphCut(h.target - n);
    else this.breakObject(h.target, 'sword', h);
  };

  /** Sword target of breakable `i` (null once broken). */
  targetOf(i: number) {
    return this.targets[i] ?? null;
  }
  /** Evolve: the run's glyphs became the sword targets after the breakables. */
  resetGlyphTargets(t: (SwordTarget | null)[]) {
    this.targets.length = this.targetsLive.length;
    for (let i = 0; i < this.targetsLive.length; i++)
      if (this.targets[i] === undefined) this.targets[i] = null;
    this.targets.push(...t);
  }
  /** Evolve: a glyph target (index after the breakables) changes. */
  setGlyphTarget(j: number, t: SwordTarget | null) {
    this.targets[this.targetsLive.length + j] = t;
  }
  /** Break breakable `i` (Evolve area cuts use this as well as the blade and the body). */
  // ch1-polish: `weapon`: the blade that cut it ('edge', the sword, when not given)
  cutObject(i: number, by: 'sword' | 'body', hit?: SwordHit, weapon: WeaponId = 'edge') {
    this.breakObject(i, by, hit, weapon);
  }

  private lastCutTick = -1;
  private comboRun = 0;

  // ----- Phase 5: turns ------------------------------------------------------------------------
  /** View yaw owed to the path's turns since it was last taken (the camera follows the curve). */
  private turnYaw = 0;
  private turnIn = -1;
  private turnLast = 0;
  /** How fast the path is turning under the runner (rad/s, + = left): the camera banks with it. */
  turnRate = 0;
  /** Take (and clear) the yaw the view should turn by. */
  takeTurnYaw() {
    const y = this.turnYaw;
    this.turnYaw = 0;
    return y;
  }
  private tickTurns() {
    const ts = this.data.turns;
    if (!ts) return;
    const p = this.player.pos;
    let found = -1,
      psi = 0;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const dx = p.x - t.c[0],
        dz = p.z - t.c[2];
      const r = Math.hypot(dx, dz);
      if (Math.abs(r - t.R) > t.w / 2 + 1.5 || Math.abs(p.y - t.c[1]) > 8) continue;
      const ux = dx / r,
        uz = dz / r;
      // heading of the path here: the tangent of the arc
      const ps = t.dir > 0 ? Math.atan2(uz, -ux) : Math.atan2(-uz, ux);
      const prog = t.dir * wrapAngle(ps - t.a0);
      if (prog < -0.02 || prog > Math.PI / 2 + 0.02) continue;
      found = i;
      psi = ps;
      break;
    }
    let d = 0;
    if (found >= 0 && found === this.turnIn) {
      d = wrapAngle(psi - this.turnLast);
      this.turnYaw += d;
    }
    this.turnIn = found;
    this.turnLast = psi;
    this.turnRate += (d / SIM_DT - this.turnRate) * 0.08;
  }

  private tickSword(inp: InputFrame) {
    this.tickBlade(inp);
    this.smashByBody();
  }

  // combat: the sword's own step, apart from the body-smash below, so that the weapon rack can
  // give it the tick when the sword is in hand. On a course it runs exactly as before.
  /** Advance the sword one tick: state, swing events, and the blade's sweep. */
  tickBlade(inp: InputFrame) {
    const sw = this.sword;
    const before = sw.phase,
      serial = sw.serial;
    const cb = this.combat;
    const opened = cb
      ? sw.tick(inp, this.player, SIM_DT, this.targets, this.onHit, cb.targets, cb.onSwordHit)
      : sw.tick(inp, this.player, SIM_DT, this.targets, this.onHit);
    if (sw.serial !== serial) {
      this.stats.slashes++;
      if (sw.pose.fromSheath) this.events.emit('sword', { action: 'draw' });
    } else if (before === SwordPhase.Sheathed && sw.phase === SwordPhase.Drawing)
      this.events.emit('sword', { action: 'draw' });
    if (sw.phase === SwordPhase.Sheathing && before !== SwordPhase.Sheathing)
      this.events.emit('sword', { action: 'sheathe' });
    if (opened)
      this.events.emit('sword', {
        action: 'slash',
        kind: sw.pose.kind,
        combo: sw.combo,
        fromSheath: sw.pose.fromSheath,
      });
  }

  private smashByBody() {
    // running into an intact object smashes it (crudely): never an obstacle, never a stop
    const pl = this.player,
      bs = this.data.breakables;
    for (let i = 0; i < bs.length; i++) {
      if (this.broken[i] || !this.breakPresent[i]) continue;
      // (a glass seal is the one exception: it is backed by an invisible wall and only the blade opens it)
      if (SEALED.has(bs[i].kind)) continue;
      if (bodyTouches(bs[i], pl.pos.x, pl.pos.y, pl.pos.z, pl.height)) this.breakObject(i, 'body');
    }
  }

  /**
   * A blade cut landed: the combo chain, air and wall cuts, and its points. Breaking an object
   * calls this; so does the combat layer (// wiring:) when the blade lands on an enemy, so cutting
   * enemies and objects make one chain.
   */
  landCut(pts: number) {
    const st = this.stats;
    const within = this.lastCutTick >= 0 && st.ticks - this.lastCutTick <= COMBO_WINDOW * 120;
    this.comboRun = within ? this.comboRun + 1 : 1;
    this.lastCutTick = st.ticks;
    if (this.comboRun > st.bestCombo) st.bestCombo = this.comboRun;
    const wall = this.player.state === MoveState.WallRun;
    if (wall) st.wallCuts++;
    else if (!this.player.grounded) st.airCuts++;
    // chaining, airborne and wall cuts are worth more
    const mult = 1 + Math.min(this.comboRun - 1, 8) * 0.25 + (wall ? 0.5 : this.player.grounded ? 0 : 0.35);
    st.cutPoints += Math.round(pts * mult);
  }

  /** The cut chain running now (cuts within the combo window of each other; 0 before the first). */
  get cutChain() {
    return this.comboRun;
  }

  /**
   * Overhaul phase 3: level events a boss is guarding right now. A breakable that would fire one
   * of them does not give (the blade rings off it) until the boss's opening.
   */
  shielded: ReadonlySet<string> | null = null;
  /** How many blows have rung off a guarded target (for the view's feedback). */
  deflected = 0;

  private breakObject(i: number, by: 'sword' | 'body', hit?: SwordHit, weapon: WeaponId = 'edge') {
    if (this.broken[i] || !this.breakPresent[i]) return;
    const guard = this.data.breakables[i].fires;
    if (guard && this.shielded?.has(guard)) {
      this.deflected++;
      return;
    }
    this.broken[i] = true;
    this.targets[i] = null;
    const st = this.stats;
    const pts = CUT_POINTS[this.data.breakables[i].kind] ?? 40;
    if (by === 'sword') {
      // ch1-polish: another weapon's cut is not a sword cut in the statistics
      if (weapon === 'edge') st.cuts++;
      else st.weaponCuts++;
      this.landCut(pts);
    } else {
      st.smashes++;
      st.cutPoints += Math.round(pts * 0.2);
    }
    this.events.emit('break', { index: i, by, hit });
    const ev = this.data.breakables[i].fires;
    if (ev) this.fire(ev);
  }

  /** Phase G: with gravity that can point anywhere, falling "up" or sideways forever is also out. */
  private outOfBounds() {
    const b = this.meta.bounds;
    if (!b) return false;
    const p = this.player.pos;
    return p.x < b[0][0] || p.y < b[0][1] || p.z < b[0][2] || p.x > b[1][0] || p.y > b[1][1] || p.z > b[1][2];
  }

  private updateEntities() {
    const c = this.ctx;
    c.time = this.time;
    c.dt = this.dt;
    this.gravity.begin();
    for (const e of this.entities) if (e.present) e.update(c, this.physics);
    this.physics.step();
    if (!this.dead) this.gravity.apply(this.player, SIM_DT);
  }

  private checkVolumes() {
    const d = this.data,
      pl = this.player,
      st = this.stats;
    // checkpoints (may be skipped by shortcuts, so any later one counts)
    for (let i = this.checkpoint + 1; i < d.checkpoints.length; i++) {
      const c = d.checkpoints[i];
      const s = c.s ?? DEFAULT_CP;
      VOL[0] = c.p[0];
      VOL[1] = c.p[1] + s[1] / 2;
      VOL[2] = c.p[2];
      if (playerInVolume(pl, VOL, s)) {
        this.checkpoint = i;
        st.splits[i] = this.runTime;
        this.events.emit('checkpoint', { index: i, time: this.runTime });
        break;
      }
    }
    for (const t of d.triggers) {
      if (!this.fired.has(t.event) && playerInVolume(pl, t.p, t.s)) this.fire(t.event);
    }
    for (let i = 0; i < d.collectibles.length; i++) {
      const c = d.collectibles[i];
      if (this.collectedThisRun.has(c.id)) continue;
      const dx = pl.pos.x - c.p[0],
        dy = pl.pos.y + pl.height / 2 - c.p[1],
        dz = pl.pos.z - c.p[2];
      if (dx * dx + dy * dy + dz * dz < 2.2) {
        this.collectedThisRun.add(c.id);
        st.collected.push(c.id);
        this.events.emit('collect', { id: c.id, index: i });
      }
    }
    for (const sc of d.shortcuts) {
      if (!st.shortcuts.includes(sc.id) && playerInVolume(pl, sc.p, sc.s)) {
        st.shortcuts.push(sc.id);
        this.events.emit('shortcut', { id: sc.id, hidden: !!sc.hidden });
      }
    }
    let prompt = -1;
    for (let i = 0; i < d.prompts.length; i++) {
      if (playerInVolume(pl, d.prompts[i].p, d.prompts[i].s)) {
        prompt = i;
        break;
      }
    }
    if (prompt !== this.activePrompt) {
      this.activePrompt = prompt;
      this.events.emit('prompt', { index: prompt });
    }
    if (
      st.started &&
      !st.finished &&
      playerInVolume(pl, d.finish.p, d.finish.s) &&
      (!this.finishGate || this.finishGate())
    ) {
      st.finished = true;
      this.events.emit('finish', { time: this.runTime });
    }
  }
}

// combat: a campaign zone simulated without options (tests, tools): standard, sword only.
const CAMPAIGN_DEFAULTS: CampaignSimOptions = { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' };
const DEFAULT_CP: Vec3Tuple = [7, 6, 3];
const VOL: Vec3Tuple = [0, 0, 0];

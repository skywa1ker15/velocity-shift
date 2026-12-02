/**
 * The zone runtime: what a campaign zone asks of the runner, on top of the ordinary simulation.
 *
 * One per zone, ticking straight after the simulation (`sim.tick(); zone.tick();`). It owns:
 *  - goals from the contract (clear, destroy, reach, survive, defend, switches, custom), with the
 *    objective line and its progress;
 *  - the exit: the zone's `finish` volume only counts once the required goals are done
 *    (`sim.finishGate`);
 *  - the Keystone shard, secrets and story pages;
 *  - story cues (comms), each shown once;
 *  - the `campaign` simulation events, and level events entities can listen to with `on`:
 *    `goal:<id>`, `goals-done`, `shard`, `secret:<id>`, `page:<id>`.
 *
 * Headless and deterministic: no rendering, no clock but the simulation's ticks. Courses have no
 * `campaign` block, so no runtime is ever made for them.
 */
import { SIM_DT } from '../../core/loop';
import { playerInVolume } from '../../entities/Entities';
import type { Simulation } from '../../gameplay/Simulation';
import type { LevelData } from '../../levels/types';
import type { CommsCue, FightDef, GoalDef, ZoneCampaign } from '../contract';

export interface GoalState {
  readonly def: GoalDef;
  done: boolean;
  /** A `defend` goal whose target was lost. */
  failed: boolean;
  /** Progress toward `of`: objects broken, switches thrown, whole seconds survived, 0 or 1 otherwise. */
  progress: number;
  of: number;
}

/** What the run already holds when a zone starts (carried by the session). */
export interface ZoneCarry {
  shard?: boolean;
  secrets?: readonly string[];
  pages?: readonly string[];
  /** Story cues already shown in this run. */
  comms?: readonly string[];
}

export interface Objective {
  id: string;
  label: string;
  done: number;
  of: number;
}

/** Pickup reach, from the body's centre (m): the same as the courses' collectibles. */
const PICKUP_R2 = 2.2;

export class ZoneRuntime {
  readonly goals: GoalState[];
  /** The level's shard is held (found here or carried in). */
  shard: boolean;
  /** Found in this zone, in order. */
  readonly secrets: string[] = [];
  readonly pages: string[] = [];
  /** Story cues shown so far in this run (carried in, plus this zone's). */
  readonly commsShown: Set<string>;
  /** The latest story cue (for the HUD), and the tick it fired on. */
  lastComms: CommsCue | null = null;
  lastCommsTick = -1;
  /** Every required goal is done: the exit is open. */
  goalsDone = false;
  /** A `defend` goal was lost this tick: the session restarts the zone. */
  failedGoal: string | null = null;
  /** Level events this runtime has signalled (`goal:<id>`, `shard`, …), for tests. */
  readonly signalled: string[] = [];

  private readonly c: ZoneCampaign;
  private readonly fights = new Map<string, FightDef>();
  /** What each fight's state was last tick, to announce changes once. */
  private readonly fightSeen = new Map<string, 'idle' | 'active' | 'clear'>();
  /** Integrity lost when each fight started (for `untouched`). */
  private readonly damageAt = new Map<string, number>();
  private readonly events = new Set<string>();
  private readonly surviveT = new Map<string, number>();
  private readonly ownedSecrets: Set<string>;
  private readonly ownedPages: Set<string>;
  private readonly off: (() => void)[] = [];
  private started = false;
  private ticks = 0;

  constructor(
    readonly sim: Simulation,
    readonly data: LevelData,
    carry: ZoneCarry = {},
  ) {
    this.c = data.campaign ?? {};
    this.shard = !!carry.shard;
    this.ownedSecrets = new Set(carry.secrets ?? []);
    this.ownedPages = new Set(carry.pages ?? []);
    this.commsShown = new Set(carry.comms ?? []);
    for (const f of this.c.fights ?? []) this.fights.set(f.id, f);
    this.goals = (this.c.goals ?? []).map((def) => ({
      def,
      done: false,
      failed: false,
      progress: 0,
      of: ofGoal(def),
    }));
    // the exit only counts once the zone's required goals are done
    sim.finishGate = () => this.goalsDone;
    this.off.push(
      sim.events.on('event', ({ name }) => {
        this.events.add(name);
        // bosses: a story cue may also wait on any level event a script fires (a boss's phase)
        for (const cue of this.c.comms ?? [])
          if (cue.on === name && !this.commsShown.has(cue.id)) this.say(cue);
      }),
      sim.events.on('respawn', () => this.onRespawn()),
    );
    this.refreshDone();
  }

  dispose() {
    for (const f of this.off) f();
    this.off.length = 0;
    if (this.sim.finishGate) this.sim.finishGate = null;
  }

  /** The objective line: the first required goal still open (null once the exit is open). */
  get objective(): Objective | null {
    const g = this.goals.find((x) => !x.def.optional && !x.done);
    return g ? { id: g.def.id, label: g.def.label, done: g.progress, of: g.of } : null;
  }

  /** Optional goals done in this zone. */
  get optionalDone(): string[] {
    return this.goals.filter((g) => g.def.optional && g.done).map((g) => g.def.id);
  }

  /** Complete a `custom` goal from code (level events named `done:<id>` do the same from data). */
  complete(id: string) {
    const g = this.goals.find((x) => x.def.id === id);
    if (g && g.def.kind === 'custom' && !g.done) this.finishGoal(g);
  }

  /**
   * The state of a fight, as the combat simulation runs it (`sim.combat`, which every campaign zone
   * has). A zone simulated without one (a broken build) has no fights that can start.
   */
  fightState(id: string): 'idle' | 'active' | 'clear' {
    return this.sim.combat?.fightState(id) ?? 'idle';
  }

  /** Advance one simulation tick. Call straight after `sim.tick()`. */
  tick() {
    const sim = this.sim;
    this.failedGoal = null;
    this.ticks++;
    if (!this.started) {
      this.started = true;
      this.signal('zone:start');
    }
    if (sim.dead) return;
    const pl = sim.player;

    // fights: state changes (story cues and level entities hang off them)
    const lost = sim.combat?.damageTaken ?? 0;
    for (const f of this.fights.values()) {
      const st = this.fightState(f.id);
      const was = this.fightSeen.get(f.id) ?? 'idle';
      if (st !== was) {
        this.fightSeen.set(f.id, st);
        if (was === 'idle') {
          this.damageAt.set(f.id, lost);
          this.signal(`fight:${f.id}:start`);
        }
        if (st === 'clear') this.signal(`fight:${f.id}:clear`);
        if (st === 'idle') {
          // the encounter reset (the runner went down): a fresh attempt, with a clean slate
          this.damageAt.delete(f.id);
          for (const g of this.goals)
            if (g.failed && g.def.kind === 'clear' && g.def.untouched && g.def.fight === f.id)
              g.failed = false;
          // ch1b: an `unseen` goal spoiled by this fight can be tried again once nobody is looking
          for (const g of this.goals) {
            const d = g.def;
            if (g.failed && d.kind === 'unseen' && d.fights.includes(f.id))
              if (d.fights.every((id) => this.fightState(id) === 'idle')) g.failed = false;
          }
        }
      }
      // `untouched`: Integrity lost while the fight runs spoils this attempt (said once)
      if (st === 'active' && lost > (this.damageAt.get(f.id) ?? lost))
        for (const g of this.goals) {
          const d = g.def;
          if (g.done || g.failed || d.kind !== 'clear' || !d.untouched || d.fight !== f.id) continue;
          g.failed = true;
          sim.events.emit('campaign', { type: 'goal-failed', id: d.id });
        }
    }

    // (a defence is watched for as long as the zone lasts, even once everything else is done)
    for (const g of this.goals) if (!g.failed && (!g.done || g.def.kind === 'defend')) this.tickGoal(g);
    this.refreshDone();

    // the shard, secrets and pages
    const cx = pl.pos.x,
      cy = pl.pos.y + pl.height / 2,
      cz = pl.pos.z;
    const sh = this.c.shard;
    // (a shard marked `taken` is owned already: nothing is there to pick up)
    if (sh && !sh.taken && !this.shard) {
      const dx = cx - sh.p[0],
        dy = cy - sh.p[1],
        dz = cz - sh.p[2];
      if (dx * dx + dy * dy + dz * dz < PICKUP_R2) {
        this.shard = true;
        sim.events.emit('campaign', { type: 'shard' });
        this.signal('shard');
      }
    }
    for (const s of this.c.secrets ?? []) {
      if (this.ownedSecrets.has(s.id) || !playerInVolume(pl, s.p, s.s)) continue;
      this.ownedSecrets.add(s.id);
      this.secrets.push(s.id);
      sim.events.emit('campaign', { type: 'secret', id: s.id });
      this.signal(`secret:${s.id}`);
    }
    for (const p of this.c.pages ?? []) {
      if (this.ownedPages.has(p.id)) continue;
      const dx = cx - p.p[0],
        dy = cy - p.p[1],
        dz = cz - p.p[2];
      if (dx * dx + dy * dy + dz * dz >= PICKUP_R2) continue;
      this.ownedPages.add(p.id);
      this.pages.push(p.id);
      sim.events.emit('campaign', { type: 'page', id: p.id });
      this.signal(`page:${p.id}`);
    }

    // story cues on places
    for (const cue of this.c.comms ?? [])
      if (cue.at && !this.commsShown.has(cue.id) && playerInVolume(pl, cue.at.p, cue.at.s)) this.say(cue);
  }

  private tickGoal(g: GoalState) {
    const sim = this.sim,
      d = g.def;
    switch (d.kind) {
      case 'clear': {
        if (this.fightState(d.fight) !== 'clear') break;
        // `untouched`: no Integrity lost between the start of the attempt that cleared it and the
        // clear (a spoiled attempt has already failed the goal and is not ticked)
        if (d.untouched && (sim.combat?.damageTaken ?? 0) > (this.damageAt.get(d.fight) ?? 0)) {
          g.failed = true;
          sim.events.emit('campaign', { type: 'goal-failed', id: d.id });
          break;
        }
        this.finishGoal(g);
        break;
      }
      case 'destroy': {
        let n = 0;
        const bs = this.data.breakables;
        for (let i = 0; i < bs.length; i++) if (sim.broken[i] && tagged(bs[i].id, bs[i].kind, d.tag)) n++;
        this.progressTo(g, Math.min(n, d.count));
        if (n >= d.count) this.finishGoal(g);
        break;
      }
      case 'reach':
        if (playerInVolume(sim.player, d.p, d.s)) this.finishGoal(g);
        break;
      case 'survive': {
        // the clock runs while the fight does (from the zone's start when there is no fight);
        // a fight beaten early is survived
        const fs = d.fight ? this.fightState(d.fight) : 'active';
        if (fs === 'clear') {
          this.finishGoal(g);
          break;
        }
        if (fs === 'idle') break;
        const t = (this.surviveT.get(d.id) ?? 0) + SIM_DT;
        this.surviveT.set(d.id, t);
        this.progressTo(g, Math.min(d.seconds, Math.floor(t + 1e-9)));
        if (t >= d.seconds - 1e-9) this.finishGoal(g);
        break;
      }
      case 'defend': {
        const bs = this.data.breakables;
        let lost = false;
        for (let i = 0; i < bs.length; i++)
          if (sim.broken[i] && tagged(bs[i].id, bs[i].kind, d.target)) lost = true;
        if (lost) {
          g.failed = true;
          g.done = false;
          g.progress = 0;
          this.goalsDone = false;
          this.failedGoal = d.id;
          sim.events.emit('campaign', { type: 'goal-failed', id: d.id });
        } else if (
          !g.done &&
          this.goals.every((o) => o === g || o.def.optional || o.def.kind === 'defend' || o.done)
        )
          // held: it counts once everything else the zone asks for is done
          this.finishGoal(g);
        break;
      }
      case 'switches': {
        let n = 0;
        for (const id of d.ids) if (this.events.has(id)) n++;
        this.progressTo(g, n);
        if (n >= d.ids.length) this.finishGoal(g);
        break;
      }
      case 'custom':
        if (this.events.has('done:' + d.id)) this.finishGoal(g);
        break;
      // ch1b: passing unnoticed; holding a set of story pages
      case 'unseen':
        if (d.fights.some((id) => this.fightState(id) !== 'idle')) {
          g.failed = true;
          sim.events.emit('campaign', { type: 'goal-failed', id: d.id });
        } else if (playerInVolume(sim.player, d.p, d.s)) this.finishGoal(g);
        break;
      case 'pages': {
        let n = 0;
        for (const id of d.ids) if (this.ownedPages.has(id)) n++;
        this.progressTo(g, n);
        if (n >= d.ids.length) this.finishGoal(g);
        break;
      }
    }
  }

  private progressTo(g: GoalState, n: number) {
    if (n === g.progress) return;
    g.progress = n;
    if (n < g.of) this.sim.events.emit('campaign', { type: 'goal', id: g.def.id, done: n, of: g.of });
  }

  private finishGoal(g: GoalState) {
    g.done = true;
    g.progress = g.of;
    this.sim.events.emit('campaign', { type: 'goal', id: g.def.id, done: g.of, of: g.of });
    this.signal('goal:' + g.def.id);
  }

  private refreshDone() {
    if (this.goalsDone) return;
    // (a spoiled optional goal never holds the exit; a lost defence does)
    if (this.goals.some((g) => g.failed && !g.def.optional)) return;
    if (!this.goals.every((g) => g.def.optional || g.done)) return;
    this.goalsDone = true;
    // (a zone without goals is simply open: nothing to announce)
    if (this.goals.some((g) => !g.def.optional)) {
      this.sim.events.emit('campaign', { type: 'goals-done' });
      this.signal('goals-done');
    } else if (this.goals.length) {
      // (every goal is optional, as an ordinary fight's clear now is: whatever the level hung on
      // 'goals-done' (a door, the exit) opens, without an announcement or its story line)
      this.signalled.push('goals-done');
      this.sim.fire('goals-done');
    }
  }

  /** A named moment: story cues waiting on it speak, and level entities with `on: name` start. */
  private signal(name: string) {
    this.signalled.push(name);
    for (const cue of this.c.comms ?? []) if (cue.on === name && !this.commsShown.has(cue.id)) this.say(cue);
    if (name !== 'zone:start') this.sim.fire(name);
  }

  private say(cue: CommsCue) {
    this.commsShown.add(cue.id);
    this.lastComms = cue;
    this.lastCommsTick = this.ticks;
    this.sim.events.emit('campaign', { type: 'comms', cue });
  }

  /** Back at a checkpoint: open survival clocks start again; everything found or done is kept. */
  private onRespawn() {
    for (const g of this.goals) {
      if (g.done || g.def.kind !== 'survive') continue;
      this.surviveT.set(g.def.id, 0);
      g.progress = 0;
    }
    // (the simulation re-arms its triggers on a respawn; switches already thrown stay thrown
    // here, and doors opened by a finished goal stay open)
  }

  /** Tests and the debug overlay. */
  debug() {
    return {
      goals: this.goals.map((g) => ({
        id: g.def.id,
        kind: g.def.kind,
        optional: !!g.def.optional,
        done: g.done,
        failed: g.failed,
        progress: g.progress,
        of: g.of,
      })),
      goalsDone: this.goalsDone,
      objective: this.objective,
      shard: this.shard,
      secrets: [...this.secrets],
      pages: [...this.pages],
      comms: [...this.commsShown],
      fights: [...this.fights.keys()].map((id) => ({ id, state: this.fightState(id) })),
    };
  }
}

const ofGoal = (d: GoalDef): number =>
  d.kind === 'destroy'
    ? d.count
    : d.kind === 'survive'
      ? d.seconds
      : d.kind === 'switches' || d.kind === 'pages' // ch1b: pages
        ? d.ids.length
        : 1;

/**
 * Does a breakable carry a goal's tag? A tag names a kind (`'urn'`), one object (`'bell'`) or a
 * family by id prefix (`'cable'` matches `cable-0`, `cable-1`).
 */
const tagged = (id: string, kind: string, tag: string) =>
  kind === tag || id === tag || id.startsWith(tag + '-');

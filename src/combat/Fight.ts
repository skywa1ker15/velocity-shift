/**
 * One encounter as it runs: idle until the runner trips it (its trigger box, or any of its enemies
 * noticing them), active while its waves arrive, clear when the last enemy falls. While it runs,
 * and once the runner is inside, its barriers are real colliders; they open when it is cleared or
 * reset. A respawn resets a fight that
 * was running; a cleared fight stays cleared.
 */
import type { FightDef } from '../campaign/contract';
import { playerInVolume } from '../entities/Entities';
import { Arena } from './Arena';
import type { CombatSim } from './Combat';
import { LEASH, LEASH_HEIGHT, LEASH_TIME } from './config';

const _c = { x: 0, z: 0 };

export class Fight {
  readonly id: string;
  readonly arena: Arena;
  state: 'idle' | 'active' | 'clear' = 'idle';
  /** Index of the newest wave that has arrived. */
  wave = 0;
  /** Seconds until the next wave arrives once it is due (-1: not counting). */
  private waveTimer = -1;
  /** Enemies of this fight still standing. */
  alive = 0;
  /** How many times it has been started over (varies the seeded choices between attempts). */
  attempt = 0;
  /** Defeats in the current attempt (given back if the fight resets). */
  readonly kills = { standard: 0, elite: 0, env: 0, byKind: {} as Record<string, number> };
  /** Survives resets, cleared by a full restart: boss stages already beaten, and the like. */
  readonly memory = new Map<string, number>();
  /** Collider handle per barrier (-1 while open). */
  readonly barriers: number[] = [];
  // ch1b: a wave of a sequence (FightDef.after): seconds counted since it became due (-1: not due).
  afterT = -1;

  // where the runner is, as this fight's ground enemies see it: the nearest floor point
  goalX = 0;
  goalZ = 0;
  goalFloor = -1;
  /** Flat distance from the runner to that point, and their height above its floor. */
  gap = 0;
  rise = 0;
  /** The runner can be reached by a melee attack from the floors. */
  reach = false;
  /** The runner has left: enemies go home until they come back. */
  disengaged = false;
  private away = 0;
  /**
   * The barriers have shut. That happens once the fight runs and the runner is in the arena (on its
   * floors, or in its trigger box), so a fight that starts early (an enemy noticed them from
   * outside) never locks the runner out.
   */
  sealed = false;

  constructor(
    private w: CombatSim,
    readonly def: FightDef,
    readonly index: number,
  ) {
    this.id = def.id;
    this.arena = new Arena(def);
    for (let i = 0; i < (def.barriers?.length ?? 0); i++) this.barriers.push(-1);
  }

  /** Per tick: find the runner, trip the trigger, bring in waves, finish. */
  update(dt: number) {
    const pl = this.w.player,
      p = pl.pos,
      ar = this.arena;
    const f = ar.locate(p.x, p.y, p.z);
    this.goalFloor = f;
    if (f >= 0) {
      ar.clamp(f, p.x, p.z, 0.3, _c);
      this.goalX = _c.x;
      this.goalZ = _c.z;
      this.gap = Math.hypot(p.x - _c.x, p.z - _c.z);
      this.rise = p.y - ar.floors[f].y;
    } else {
      this.goalX = p.x;
      this.goalZ = p.z;
      this.gap = 0;
      this.rise = 0;
    }
    this.reach = f >= 0 && this.gap < 1.2 && this.rise > -1 && this.rise < 2.2;

    const t = this.def.trigger;
    const inTrigger = !!t && playerInVolume(pl, t.p, t.s);
    if (this.state === 'idle') {
      if (inTrigger) this.start();
      // ch1b: a wave of a sequence starts its delay after the fight before it is cleared
      else if (this.def.after && !this.w.sim.dead) {
        const prev = this.w.fight(this.def.after.fight);
        if (prev?.state === 'clear') {
          if (this.afterT < 0) this.afterT = 0;
          this.afterT += dt;
          if (this.afterT >= this.def.after.delay) this.start();
        }
      }
      return;
    }
    if (this.state !== 'active') return;
    if (!this.sealed && (inTrigger || f < 0 || (this.gap < 0.05 && this.rise > -1 && this.rise < 4)))
      this.sealed = true;
    if (this.sealed) this.closeBarriers();

    // the leash: enemies never follow the runner out of their encounter
    // overhaul phase 3: a boss on its own stage (the Tidemother in her pool, the phase bosses on
    // their decks) fights the runner across the gap for the whole fight: it has no leash. Before,
    // it went home three seconds after the runner left its floor, and stood there doing nothing.
    const stage = this.w.enemies.some(
      (e) => e.alive && e.owner === this && e.boss && e.def.passive?.(e, this.w),
    );
    const far = !stage && (this.gap > LEASH || Math.abs(this.rise) > LEASH_HEIGHT);
    if (far) {
      this.away += dt;
      if (this.away >= LEASH_TIME) this.disengaged = true;
    } else {
      this.away = 0;
      if (this.disengaged && this.gap < LEASH * 0.7) {
        this.disengaged = false;
        this.w.alertFight(this);
      }
    }

    const waves = this.def.waves;
    if (this.wave + 1 < waves.length) {
      const cur = waves[this.wave];
      if (this.alive <= (cur.when ?? 0)) {
        if (this.waveTimer < 0) this.waveTimer = cur.delay ?? 0;
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) {
          this.waveTimer = -1;
          this.wave++;
          this.w.spawnWave(this, this.wave, false);
          this.w.emitFight('wave', this.id, this.wave);
        }
      }
    } else if (this.alive === 0) this.clear();
  }

  /** The fight begins: every enemy in it turns on the runner (the barriers shut once the runner is inside). */
  start() {
    if (this.state !== 'idle') return;
    this.state = 'active';
    this.disengaged = false;
    this.away = 0;
    this.afterT = -1;
    this.w.defence.fightStarted(this); // ch1b:
    // ch1b: a wave of a sequence is not there before it starts: it arrives now
    if (this.def.after && this.alive === 0) this.w.spawnWave(this, 0, false);
    this.w.emitFight('start', this.id, this.wave);
    this.w.alertFight(this);
  }

  private clear() {
    this.state = 'clear';
    this.openBarriers();
    this.w.emitFight('clear', this.id, this.wave);
  }

  /** The runner respawned while it ran: everything back to the start, defeats given back. */
  reset() {
    if (this.state !== 'active') return;
    this.attempt++;
    this.w.defence.fightReset(this); // ch1b:
    this.rewind();
    this.w.emitFight('reset', this.id, 0);
    // ch1b: a wave of a sequence comes again after its delay (from the runner's return)
    if (this.def.after) this.afterT = 0;
    else this.w.spawnWave(this, 0, true);
  }

  /** A full level restart: as if never seen. */
  restart() {
    const was = this.state;
    this.attempt = 0;
    this.memory.clear();
    this.rewind();
    this.afterT = -1;
    if (was !== 'idle') this.w.emitFight('reset', this.id, 0);
    if (!this.def.after) this.w.spawnWave(this, 0, true); // ch1b: a wave of a sequence arrives when it starts
  }

  private rewind() {
    this.w.removeEnemiesOf(this);
    this.w.rearmTraps(this);
    this.openBarriers();
    this.w.uncount(this.kills);
    this.kills.standard = this.kills.elite = this.kills.env = 0;
    this.kills.byKind = {};
    this.state = 'idle';
    this.wave = 0;
    this.waveTimer = -1;
    this.alive = 0;
    this.disengaged = false;
    this.away = 0;
    this.sealed = false;
  }

  /** Close every barrier the runner is not standing in (those close as soon as they step clear). */
  private closeBarriers() {
    const bs = this.def.barriers;
    if (!bs) return;
    const pl = this.w.player,
      p = pl.pos;
    for (let i = 0; i < bs.length; i++) {
      if (this.barriers[i] >= 0) continue;
      const b = bs[i];
      const inside =
        Math.abs(p.x - b.p[0]) < b.s[0] / 2 + 0.6 &&
        Math.abs(p.z - b.p[2]) < b.s[2] / 2 + 0.6 &&
        p.y < b.p[1] + b.s[1] / 2 &&
        p.y + pl.height > b.p[1] - b.s[1] / 2;
      if (inside) continue;
      this.barriers[i] = this.w.sim.physics.addBox(
        { x: b.p[0], y: b.p[1], z: b.p[2] },
        { x: b.s[0] / 2, y: b.s[1] / 2, z: b.s[2] / 2 },
      );
    }
  }

  openBarriers() {
    for (let i = 0; i < this.barriers.length; i++) {
      if (this.barriers[i] < 0) continue;
      this.w.sim.physics.removeBox(this.barriers[i]);
      this.barriers[i] = -1;
    }
  }

  /** Is barrier `i` a solid wall right now? */
  barrierClosed(i: number) {
    return this.barriers[i] >= 0;
  }
}

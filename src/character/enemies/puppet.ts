/**
 * Puppet enemies: `EnemyState`s driven by hand instead of by the combat simulation, for tests and
 * captures (and for working on the views before the simulation exists).
 *
 * A puppet behaves the way the contract says an enemy does: it advances in fixed 1/120 s ticks,
 * keeps `prevPos` one tick behind `pos`, counts `phaseT` up through each phase, and announces the
 * same events the simulation will ('wake', 'alert', 'tell', 'attack', 'stagger', 'guardBreak',
 * 'death'). The views cannot tell the difference, which is the point.
 *
 * Nothing here is random and nothing reads the clock: a script always plays the same way.
 */
import type { AttackReach, CombatSimEvents, EnemyPhase, EnemyState } from '../../campaign/contract';
import { SIM_DT } from '../../core/loop';
import type { ViewKind } from './spec';

/** One step of a puppet's script. */
export interface PuppetStep {
  phase: EnemyPhase;
  /** Seconds (0 or absent: open-ended; the script stops here until told otherwise). */
  dur?: number;
  attack?: string;
  /** Speed along and across its facing while the step runs (m/s). */
  move?: [fwd: number, side: number];
  /** Turn rate (rad/s) and vertical speed (m/s) while the step runs. */
  turn?: number;
  rise?: number;
  /** Set when the step starts. */
  guard?: number;
  health?: number;
  reach?: AttackReach;
}

type EnemyEvent = CombatSimEvents['enemy'];
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export class Puppet implements EnemyState {
  kind: ViewKind;
  elite: boolean;
  fight = 'puppet';
  pos = { x: 0, y: 0, z: 0 };
  prevPos = { x: 0, y: 0, z: 0 };
  yaw = 0;
  phase: EnemyPhase = 'idle';
  phaseT = 0;
  phaseDur = 0;
  attack = '';
  health = 2;
  maxHealth = 2;
  guard = 1;
  alive = true;
  reach: AttackReach | null = null;
  script: PuppetStep[] = [];
  at = -1;
  loop = false;
  private fwd = 0;
  private side = 0;
  private turn = 0;
  private rise = 0;

  constructor(
    readonly id: number,
    kind: ViewKind,
    elite: boolean,
  ) {
    this.kind = kind;
    this.elite = elite;
    this.maxHealth = this.health = kind === 'bulwark' ? 4 : 2;
  }

  /** Enter a step: returns the events the simulation would announce for it. */
  enter(s: PuppetStep, out: EnemyEvent[]) {
    const from = this.phase;
    this.phase = s.phase;
    this.phaseT = 0;
    this.phaseDur = s.dur ?? 0;
    this.attack = s.phase === 'windup' || s.phase === 'attack' ? (s.attack ?? this.attack) : '';
    this.reach = (s.phase === 'windup' || s.phase === 'attack') && s.reach ? s.reach : null;
    this.fwd = s.move?.[0] ?? 0;
    this.side = s.move?.[1] ?? 0;
    this.turn = s.turn ?? 0;
    this.rise = s.rise ?? 0;
    if (s.health !== undefined) this.health = s.health;
    const hadGuard = this.guard > 0;
    if (s.guard !== undefined) this.guard = s.guard;
    const ev = (type: EnemyEvent['type'], extra: Partial<EnemyEvent> = {}) =>
      out.push({ type, id: this.id, kind: this.kind, at: { ...this.pos }, ...extra });
    if (from === 'asleep' && s.phase !== 'asleep') ev('wake');
    if (hadGuard && this.guard <= 0) ev('guardBreak');
    if (s.phase === 'alert') ev('alert');
    else if (s.phase === 'windup') ev('tell', { attack: this.attack });
    else if (s.phase === 'attack') ev('attack', { attack: this.attack });
    else if (s.phase === 'stagger') ev('stagger');
    else if (s.phase === 'dead') {
      this.alive = false;
      this.health = 0;
      ev('death', { by: 'edge', dir: { x: -Math.sin(this.yaw), y: 0, z: -Math.cos(this.yaw) } });
    }
  }

  /** One simulation tick. */
  tick(out: EnemyEvent[]) {
    const p = this.pos,
      q = this.prevPos;
    q.x = p.x;
    q.y = p.y;
    q.z = p.z;
    if (this.at < 0 && this.script.length) {
      this.at = 0;
      this.enter(this.script[0], out);
    } else {
      this.phaseT += SIM_DT;
      if (this.phaseDur > 0 && this.phaseT >= this.phaseDur - 1e-9 && this.at >= 0) {
        const next = this.at + 1;
        if (next < this.script.length || this.loop) {
          this.at = next % this.script.length;
          this.enter(this.script[this.at], out);
        } else {
          // the script is over: stay at the end of its last step
          this.phaseT = this.phaseDur;
          this.fwd = this.side = this.turn = this.rise = 0;
        }
      }
    }
    if (!this.alive) return;
    this.yaw += this.turn * SIM_DT;
    const fx = -Math.sin(this.yaw),
      fz = -Math.cos(this.yaw);
    p.x += (fx * this.fwd + -fz * this.side) * SIM_DT;
    p.z += (fz * this.fwd + fx * this.side) * SIM_DT;
    p.y += this.rise * SIM_DT;
  }
}

export class Puppets {
  readonly list: Puppet[] = [];
  /** How far the last frame was between the puppets' last two ticks. */
  alpha = 1;
  private acc = 0;
  private nextId = 1_000_000;
  private events: EnemyEvent[] = [];
  /** Captures: the puppets stop where they are. */
  hold = false;

  constructor(private emit: (e: EnemyEvent) => void) {}

  get active() {
    return this.list.length > 0;
  }

  place(
    kind: ViewKind,
    elite: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
    phase: EnemyPhase,
  ): Puppet {
    const p = new Puppet(this.nextId++, kind, elite);
    p.pos.x = p.prevPos.x = x;
    p.pos.y = p.prevPos.y = y;
    p.pos.z = p.prevPos.z = z;
    p.yaw = yaw;
    p.phase = phase;
    this.list.push(p);
    this.emit({ type: 'spawn', id: p.id, kind, at: { ...p.pos } });
    return p;
  }

  get(id: number): Puppet | undefined {
    return this.list.find((p) => p.id === id);
  }

  /** Give a puppet a script: it starts on the next tick. */
  play(id: number, steps: PuppetStep[], loop = false): boolean {
    const p = this.get(id);
    if (!p || !steps.length) return false;
    p.script = steps;
    p.at = -1;
    p.loop = loop;
    if (!p.alive && steps[0].phase !== 'dead') {
      p.alive = true;
      p.health = p.maxHealth;
    }
    return true;
  }

  /** Change fields directly (the phase clock, guard, health, position, facing). */
  set(id: number, patch: Partial<Mutable<EnemyState>>): boolean {
    const p = this.get(id);
    if (!p) return false;
    const hadGuard = p.guard > 0;
    const { pos, prevPos, ...rest } = patch;
    Object.assign(p, rest);
    if (pos) {
      Object.assign(p.pos, pos);
      Object.assign(p.prevPos, prevPos ?? pos);
    }
    if (patch.phase !== undefined) {
      p.script = [];
      p.at = -1;
    }
    if (hadGuard && p.guard <= 0) this.emit({ type: 'guardBreak', id: p.id, kind: p.kind, at: { ...p.pos } });
    return true;
  }

  remove(id: number) {
    const i = this.list.findIndex((p) => p.id === id);
    if (i >= 0) this.list.splice(i, 1);
  }

  clear() {
    this.list.length = 0;
    this.acc = 0;
  }

  /** Advance by a frame's time: whole ticks, the remainder kept for interpolation. */
  advance(dt: number) {
    if (this.hold || !this.list.length) return;
    this.acc += dt;
    let guard = 0;
    while (this.acc >= SIM_DT && guard++ < 600) {
      this.acc -= SIM_DT;
      for (const p of this.list) p.tick(this.events);
    }
    this.alpha = this.acc / SIM_DT;
    if (this.events.length) {
      for (const e of this.events) this.emit(e);
      this.events.length = 0;
    }
  }
}

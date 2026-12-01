/**
 * Campaign mechanisms (Chapter 1 level kit): moving terrain the campaign's levels need that the
 * Trials never used. Each is an ordinary entity definition with one extra field (levels/types.ts,
 * marked `levels-ch1a`), so the level view draws it the way it draws its base kind and the waypoint
 * bot treats it the same way:
 *
 *  - StagedMover (a mover with `stages`): rests at path[0] and travels to path[at] whenever one of
 *    its stage events fires, the latest winning. A cistern's water, a counterweight, a sluice gate.
 *  - Surge (a mover with `surge`): waits at path[0], telegraphs, sweeps to path[1] and starts again;
 *    while it sweeps it shoves a runner it touches along its travel. A sluice's burst, a gust.
 *  - Carried (a mover with `carry`): waits at path[0]; touched, it is picked up and carried; set
 *    down in its socket it fires a level event. A key, a valve wheel.
 *  - StasisPocket (a gravity volume with `slow`): holds the runner's speed down while inside, until
 *    its `until` event fires (its anchor is destroyed).
 *
 * Deterministic like everything in the simulation: each is a pure function of the level clock, the
 * level events and the runner's position. Courses never use these fields, so nothing here runs for
 * them (`createCampaignEntity` returns null and the ordinary entity is made).
 */
import { v3, type V3 } from '../core/math';
import type { EntityDef, GravityDef, MoverDef } from '../levels/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import {
  bodyCentre,
  GravityZone,
  Mover,
  playerInVolume,
  playerTouchesBox,
  TELEGRAPH_TIME,
  type Entity,
  type EntityCtx,
} from './Entities';

const half = (s: readonly number[]): V3 => ({ x: s[0] / 2, y: s[1] / 2, z: s[2] / 2 });

/** The campaign mechanism a definition asks for, or null for an ordinary entity. */
export function createCampaignEntity(def: EntityDef): Entity | null {
  if (def.type === 'mover') {
    if (def.stages?.length) return new StagedMover(def);
    if (def.surge) return new Surge(def);
    if (def.carry) return new Carried(def);
  } else if (def.type === 'gravity' && def.slow !== undefined) return new StasisPocket(def);
  return null;
}

// ---------------------------------------------------------------------------------------------
/** A mover that goes to one of its path's points when a level event names it (see MoverDef.stages). */
export class StagedMover extends Mover {
  /** Distance along the path to each of its points. */
  private readonly cum: number[] = [0];
  /** Where it is along the path, and the point it is heading for. */
  dist = 0;
  target = 0;

  constructor(def: MoverDef) {
    super(def);
    for (let i = 1; i < def.path.length; i++) {
      const a = def.path[i - 1],
        b = def.path[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    this.locate();
    this.savePrev();
  }

  /** The stage it is at or heading for (an index into the path). */
  get stage() {
    return this.target;
  }

  override init(phys: PhysicsWorld) {
    super.init(phys);
    this.locate();
    this.savePrev();
  }

  private locate() {
    const pts = this.def.path,
      cum = this.cum;
    let i = 0;
    while (i < cum.length - 2 && this.dist > cum[i + 1]) i++;
    const a = pts[i],
      b = pts[Math.min(i + 1, pts.length - 1)];
    const seg = (cum[i + 1] ?? cum[i]) - cum[i];
    const k = seg > 0 ? Math.min(1, Math.max(0, (this.dist - cum[i]) / seg)) : 0;
    this.p.x = a[0] + (b[0] - a[0]) * k;
    this.p.y = a[1] + (b[1] - a[1]) * k;
    this.p.z = a[2] + (b[2] - a[2]) * k;
  }

  override update(ctx: EntityCtx, phys: PhysicsWorld) {
    this.savePrev();
    const goal = this.cum[this.target];
    const step = this.def.speed * ctx.dt;
    if (this.dist < goal) this.dist = Math.min(goal, this.dist + step);
    else if (this.dist > goal) this.dist = Math.max(goal, this.dist - step);
    this.locate();
    this.moving = this.p.x !== this.prevP.x || this.p.y !== this.prevP.y || this.p.z !== this.prevP.z;
    // (only a mover marked to telegraph glows as it goes: rising water is no danger)
    this.warn = this.moving && this.def.telegraph ? 1 : Math.max(0, this.warn - ctx.dt * 2);
    if (this.body) phys.moveBody(this.body, this.p, this.q);
  }

  override onEvent(event: string, time: number) {
    super.onEvent(event, time);
    for (const s of this.def.stages ?? [])
      if (s.on === event)
        this.target = Math.max(0, Math.min(this.def.path.length - 1, s.at ?? this.target + (s.add ?? 0)));
  }

  /** Back at the start only on a whole-level restart: a respawn keeps the stage reached. */
  override reset(phys: PhysicsWorld, full: boolean) {
    super.reset(phys, full);
    // chapter 2 (maren): a staged ride (a flood tide) also goes back down on a respawn
    if (!full && !this.def.ride) return;
    this.dist = 0;
    this.target = 0;
    this.locate();
    this.savePrev();
    if (this.body) phys.moveBody(this.body, this.p, this.q);
  }
}

// ---------------------------------------------------------------------------------------------
/**
 * A surge of water or wind (see MoverDef.surge). Its cycle is a pure function of the level clock:
 * `rest` seconds at path[0] (the last TELEGRAPH_TIME of them glowing and shaking), then the sweep to
 * path[1] at `speed`. `atRest` and `restLeft` read as for a telegraphing crusher, so the waypoint
 * bot's gate ('g') waits for one to pass the way a player would.
 */
export class Surge extends Mover {
  private readonly hs: V3;
  private readonly dir = v3();
  private wasRest = true;

  constructor(def: MoverDef) {
    super(def);
    this.hs = half(def.s);
    const a = def.path[0],
      b = def.path[1] ?? def.path[0];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    this.dir.x = (b[0] - a[0]) / l;
    this.dir.z = (b[2] - a[2]) / l;
  }

  override init() {
    // a surge never collides: it is a shove, not a wall
    this.p.x = this.def.path[0][0];
    this.p.y = this.def.path[0][1];
    this.p.z = this.def.path[0][2];
    this.savePrev();
  }

  /** Seconds of one cycle: the rest, then the sweep. */
  get cycle() {
    const d = this.def,
      a = d.path[0],
      b = d.path[1] ?? a;
    return (d.rest ?? 2) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / Math.max(0.01, d.speed);
  }

  override update(ctx: EntityCtx) {
    this.savePrev();
    const d = this.def,
      a = d.path[0],
      b = d.path[1] ?? a;
    const rest = d.rest ?? 2;
    const T = this.cycle - rest;
    const t = this.active ? ctx.time - this.startTime + (d.phase ?? 0) : 0;
    const c = rest + T;
    const u = ((t % c) + c) % c;
    if (u < rest || T <= 0) {
      this.restLeft = rest - u;
      this.p.x = a[0];
      this.p.y = a[1];
      this.p.z = a[2];
      // back from a sweep: no in-between frame from the far end to the start
      if (!this.wasRest) this.savePrev();
      const before = this.warn;
      this.warn = this.restLeft < TELEGRAPH_TIME ? 1 - this.restLeft / TELEGRAPH_TIME : 0;
      if (before === 0 && this.warn > 0) ctx.signal('hazardWarn', this);
      this.moving = false;
      this.wasRest = true;
      return;
    }
    this.wasRest = false;
    this.restLeft = -1;
    const k = Math.min(1, (u - rest) / T);
    this.p.x = a[0] + (b[0] - a[0]) * k;
    this.p.y = a[1] + (b[1] - a[1]) * k;
    this.p.z = a[2] + (b[2] - a[2]) * k;
    this.moving = true;
    this.warn = 1;
    if (playerTouchesBox(ctx.player, this.p, this.hs, undefined, 0.9))
      ctx.player.boost(this.dir.x, this.dir.z, 0, d.surge!.push);
  }

  override reset() {
    this.wasRest = true;
  }
}

// ---------------------------------------------------------------------------------------------
/** Something the runner picks up and carries to its socket (see MoverDef.carry). */
export class Carried extends Mover {
  /** 0 waiting at its stand, 1 carried, 2 set in its socket. */
  state: 0 | 1 | 2 = 0;
  private readonly hs: V3;
  private readonly c = v3();

  constructor(def: MoverDef) {
    super(def);
    this.hs = half(def.s);
  }

  override init() {
    this.place0(0);
    this.savePrev();
  }

  private place0(time: number) {
    const a = this.def.path[0];
    this.p.x = a[0];
    // it turns slowly on its stand so it reads as something to take
    this.p.y = a[1] + Math.sin(time * 1.8) * 0.06;
    this.p.z = a[2];
  }

  override update(ctx: EntityCtx) {
    this.savePrev();
    const d = this.def.carry!,
      pl = ctx.player;
    if (this.state === 0) {
      this.place0(ctx.time);
      this.warn = 0.5;
      if (playerTouchesBox(pl, this.p, this.hs, undefined, 1.6)) this.state = 1;
      return;
    }
    if (this.state === 1) {
      // held up over the runner's shoulder
      bodyCentre(pl, this.c);
      this.p.x = pl.pos.x + Math.cos(pl.yaw) * 0.45;
      this.p.y = pl.pos.y + pl.height + 0.3;
      this.p.z = pl.pos.z - Math.sin(pl.yaw) * 0.45;
      this.warn = 0.6;
      const r = d.r ?? 1.8;
      const s = d.socket;
      if (Math.hypot(this.c.x - s[0], this.c.z - s[2]) < r && Math.abs(this.c.y - s[1]) < 2.4) {
        this.state = 2;
        ctx.fire?.(d.fires);
      }
      return;
    }
    const s = d.socket;
    this.p.x = s[0];
    this.p.y = s[1];
    this.p.z = s[2];
    this.warn = 0;
  }

  /** Set down again only on a whole-level restart: a respawn keeps it in hand (or in its socket). */
  override reset(phys: PhysicsWorld, full: boolean) {
    super.reset(phys, full);
    if (full) this.state = 0;
  }
}

// ---------------------------------------------------------------------------------------------
/** A stasis pocket (see GravityDef.slow): the runner is held slow inside it until its anchor falls. */
export class StasisPocket extends GravityZone {
  declare readonly def: GravityDef;
  /** Its anchor is gone: so is the pocket, for the rest of the run. */
  cleared = false;

  override update(ctx: EntityCtx) {
    if (this.cleared) {
      this.visible = false;
      this.warn = 0;
      return;
    }
    this.warn = 0.35;
    if (!playerInVolume(ctx.player, this.def.p, this.def.s)) return;
    const pl = ctx.player;
    pl.gravityScale = this.def.scale;
    const cap = this.def.slow ?? 4;
    const v = pl.vel,
      h = Math.hypot(v.x, v.z);
    if (h > cap) {
      v.x *= cap / h;
      v.z *= cap / h;
    }
  }

  override onEvent(event: string, time: number) {
    super.onEvent(event, time);
    if (this.def.until && event === this.def.until) this.cleared = true;
  }

  override reset(_phys: PhysicsWorld, full: boolean) {
    if (!full) return;
    this.cleared = false;
    this.visible = true;
  }
}

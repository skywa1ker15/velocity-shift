/**
 * Dynamic terrain: the simulation half of every moving / changing level element.
 *
 * Everything here runs on the deterministic level clock (no randomness, no wall-clock), so
 * speedruns and ghosts are reproducible. Each entity exposes plain state (`p`, `q`, `warn`,
 * `visible`) that the renderer reads; this file has no rendering code.
 *
 * Fairness rule: anything that can kill or drop the player telegraphs for >= 0.75 s first
 * (`warn` rises toward 1, which the view turns into glow / flicker / shake and audio).
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import {
  quatFromAxisAngle,
  quatFromEuler,
  quatMul,
  quatRotate,
  quatRotateInv,
  v3,
  type Quat,
  type V3,
  type Vec3Tuple,
} from '../core/math';
import type { MovementController } from '../movement/MovementController';
import { movementConfig as cfg } from '../movement/movementConfig';
import { MoveState, type Carrier } from '../movement/types';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type {
  BlinkDef,
  BoostDef,
  CollapseDef,
  EntityDef,
  FieldDef,
  GravityDef,
  HazardDef,
  ImpulseDef,
  JumpPadDef,
  MoverDef,
  RailDef,
  RotatorDef,
  StructureDef,
  SwingDef,
} from '../levels/types';

export const TELEGRAPH_TIME = 0.75;
/** Hit-box growth for lethal movers, as a fraction of the player's radius / half height. */
export const LETHAL_MOVER_GROW = 0.5;

export interface EntityCtx {
  player: MovementController;
  time: number;
  dt: number;
  kill(reason: string): void;
  signal(
    kind:
      | 'boost'
      | 'jumppad'
      | 'collapse'
      | 'telegraph'
      | 'hazardWarn'
      | 'impulse'
      | 'structure'
      | 'fall'
      // rails and bars: caught, and let go of (jumped off, thrown, or carried off the end)
      | 'grind'
      | 'grindOff'
      | 'swing'
      | 'swingOff'
      | 'crack'
      | 'crumble',
    e: Entity,
  ): void;
  /** Ask for gravity along (dx,dy,dz) at `scale` this tick (Phase G gravity fields). */
  gravity?(dx: number, dy: number, dz: number, scale: number, priority: number): void;
  /** Another entity by its `id` (fields linked to structures). */
  byId?(id: string): Entity | undefined;
}

const tmp = v3();
const half = (s: Vec3Tuple): V3 => ({ x: s[0] / 2, y: s[1] / 2, z: s[2] / 2 });
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Is the player's body overlapping the (optionally rotated) box? Slightly forgiving. */
export function playerTouchesBox(pl: MovementController, c: V3, h: V3, q?: Quat, grow = 0.75): boolean {
  bodyCentre(pl, tmp);
  tmp.x -= c.x;
  tmp.y -= c.y;
  tmp.z -= c.z;
  if (q) quatRotateInv(q, tmp, tmp);
  return (
    Math.abs(tmp.x) < h.x + cfg.radius * grow &&
    Math.abs(tmp.y) < h.y + (pl.height / 2) * grow &&
    Math.abs(tmp.z) < h.z + cfg.radius * grow
  );
}

/** Is the player's centre inside the axis-aligned volume? */
export function playerInVolume(pl: MovementController, p: Vec3Tuple, s: Vec3Tuple): boolean {
  const c = bodyCentre(pl, tmpC);
  return (
    Math.abs(c.x - p[0]) < s[0] / 2 && Math.abs(c.y - p[1]) < s[1] / 2 && Math.abs(c.z - p[2]) < s[2] / 2
  );
}

const tmpC = v3();
const tmpU = v3();
/** The middle of the player's body: half their height "up" from the feet, whichever way up is. */
export function bodyCentre(pl: MovementController, out: V3): V3 {
  const h = pl.height / 2;
  if (!pl.framed) {
    out.x = pl.pos.x;
    out.y = pl.pos.y + h;
    out.z = pl.pos.z;
    return out;
  }
  const u = pl.upAxis(tmpU);
  out.x = pl.pos.x + u.x * h;
  out.y = pl.pos.y + u.y * h;
  out.z = pl.pos.z + u.z * h;
  return out;
}

export abstract class Entity {
  index = -1;
  readonly p = v3();
  q: Quat = { x: 0, y: 0, z: 0, w: 1 };
  readonly prevP = v3();
  prevQ: Quat = { x: 0, y: 0, z: 0, w: 1 };
  /** 0..1 telegraph intensity. */
  warn = 0;
  visible = true;
  /** Extra visual offset used for the collapse fall animation. */
  drop = 0;
  active = true;
  /** Director variants: an absent entity does nothing and is not drawn. */
  present = true;
  /** Switched off by its `off` event this attempt. */
  switchedOff = false;
  protected startTime = 0;

  constructor(public readonly def: EntityDef) {
    this.active = !def.on;
  }
  abstract init(phys: PhysicsWorld): void;
  abstract update(ctx: EntityCtx, phys: PhysicsWorld): void;
  /** Called on respawn (`full` = whole level restart). */
  reset(_phys: PhysicsWorld, full: boolean) {
    if (full) {
      this.active = !this.def.on;
      this.startTime = 0;
    }
  }
  onEvent(event: string, time: number) {
    if (this.def.on === event && !this.active) {
      this.active = true;
      this.startTime = time;
    }
  }
  onStand(_ctx: EntityCtx) {}
  protected savePrev() {
    this.prevP.x = this.p.x;
    this.prevP.y = this.p.y;
    this.prevP.z = this.p.z;
    this.prevQ.x = this.q.x;
    this.prevQ.y = this.q.y;
    this.prevQ.z = this.q.z;
    this.prevQ.w = this.q.w;
  }
}

// ---------------------------------------------------------------------------------------
export class Mover extends Entity {
  declare readonly def: MoverDef;
  private body!: RAPIER.RigidBody;
  private h: V3;
  private lens: number[] = [];
  private total = 0;
  moving = false;
  /** Seconds left in the dwell at path[0] (pingpong only), or -1 when not resting there. */
  restLeft = -1;
  get atRest() {
    return this.restLeft >= 0;
  }

  constructor(def: MoverDef) {
    super(def);
    this.h = half(def.s);
    const pts = def.path;
    const n = def.mode === 'loop' ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      this.lens.push(l);
      this.total += l;
    }
    this.place(0);
    this.savePrev();
  }

  init(phys: PhysicsWorld) {
    this.place(this.fraction(0));
    this.savePrev();
    if (this.def.ghost) return;
    this.body = phys.addKinematicBody(this.p, this.q);
    phys.addBoxToBody(
      this.body,
      v3(),
      this.h,
      { x: 0, y: 0, z: 0, w: 1 },
      this.def.wallrun ?? false,
      this,
      this.index,
    );
  }

  /** 0..1 progress along the path at level time t. Pure function of time → deterministic. */
  private fraction(time: number): number {
    const d = this.def;
    const T = Math.max(0.001, this.total / d.speed);
    const pause = d.pause ?? 0;
    const rest = d.rest ?? pause;
    const mode = d.mode ?? 'pingpong';
    this.restLeft = -1;
    if (!this.active) return 0;
    const t = time - this.startTime + (d.phase ?? 0);
    if (mode === 'once') return smooth(Math.min(1, Math.max(0, t / T)));
    if (mode === 'loop') return (((t % T) + T) % T) / T;
    // out (T) → dwell at the far end (pause) → back (T) → dwell at path[0] (rest)
    const cycle = 2 * T + pause + rest;
    const u = ((t % cycle) + cycle) % cycle;
    if (u < T) return smooth(u / T);
    if (u < T + pause) return 1;
    if (u < 2 * T + pause) return smooth(1 - (u - T - pause) / T);
    this.restLeft = cycle - u;
    return 0;
  }

  private place(f: number) {
    const pts = this.def.path;
    let dist = f * this.total;
    let i = 0;
    while (i < this.lens.length - 1 && dist > this.lens[i]) {
      dist -= this.lens[i];
      i++;
    }
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const k = this.lens[i] > 0 ? Math.min(1, dist / this.lens[i]) : 0;
    this.p.x = a[0] + (b[0] - a[0]) * k;
    this.p.y = a[1] + (b[1] - a[1]) * k;
    this.p.z = a[2] + (b[2] - a[2]) * k;
  }

  update(ctx: EntityCtx, phys: PhysicsWorld) {
    this.savePrev();
    this.place(this.fraction(ctx.time));
    this.moving = this.p.x !== this.prevP.x || this.p.y !== this.prevP.y || this.p.z !== this.prevP.z;
    if (this.body) phys.moveBody(this.body, this.p, this.q);
    if (this.def.lethal) {
      if (this.def.telegraph) {
        // dark while safely at rest, a rising glow for TELEGRAPH_TIME before it moves, lit while out
        const before = this.warn;
        this.warn = !this.atRest
          ? 1
          : this.restLeft < TELEGRAPH_TIME
            ? 1 - this.restLeft / TELEGRAPH_TIME
            : 0;
        if (before === 0 && this.warn > 0 && this.atRest) ctx.signal('hazardWarn', this);
      } else this.warn = 1;
      // slightly smaller than the visible box: a graze at speed is not a death
      if (playerTouchesBox(ctx.player, this.p, this.h, undefined, LETHAL_MOVER_GROW)) ctx.kill('lethal');
    } else if (this.def.mode === 'once') {
      this.warn = this.moving ? 1 : Math.max(0, this.warn - ctx.dt * 2);
    }
  }
}

// ---------------------------------------------------------------------------------------
export class Rotator extends Entity {
  declare readonly def: RotatorDef;
  private body!: RAPIER.RigidBody;
  angle = 0;

  constructor(def: RotatorDef) {
    super(def);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    this.setAngle(def.phase ?? 0);
    this.savePrev();
  }
  private setAngle(a: number) {
    this.angle = a;
    const ax = this.def.axis;
    quatFromAxisAngle(ax[0], ax[1], ax[2], a, this.q);
  }
  init(phys: PhysicsWorld) {
    this.body = phys.addKinematicBody(this.p, this.q);
    for (const part of this.def.parts) {
      phys.addBoxToBody(
        this.body,
        { x: part.p[0], y: part.p[1], z: part.p[2] },
        half(part.s),
        { x: 0, y: 0, z: 0, w: 1 },
        part.wallrun ?? false,
        this,
        this.index,
      );
    }
  }
  update(ctx: EntityCtx, phys: PhysicsWorld) {
    this.savePrev();
    const t = this.active ? ctx.time - this.startTime : 0;
    this.setAngle((this.def.phase ?? 0) + this.def.speed * t);
    phys.moveBody(this.body, this.p, this.q);
    for (const part of this.def.parts) {
      if (!part.lethal) continue;
      // test in the rotator's local frame
      tmp.x = ctx.player.pos.x - this.p.x;
      tmp.y = ctx.player.pos.y + ctx.player.height / 2 - this.p.y;
      tmp.z = ctx.player.pos.z - this.p.z;
      quatRotateInv(this.q, tmp, tmp);
      if (
        Math.abs(tmp.x - part.p[0]) < part.s[0] / 2 + cfg.radius * 0.6 &&
        Math.abs(tmp.y - part.p[1]) < part.s[1] / 2 + ctx.player.height * 0.3 &&
        Math.abs(tmp.z - part.p[2]) < part.s[2] / 2 + cfg.radius * 0.6
      )
        ctx.kill('hazard');
    }
  }
}

// ---------------------------------------------------------------------------------------
export class Collapse extends Entity {
  declare readonly def: CollapseDef;
  private handle = -1;
  private h: V3;
  /** 0 = intact, 1 = telegraphing, 2 = fallen */
  phase: 0 | 1 | 2 = 0;
  private timer = 0;

  constructor(def: CollapseDef) {
    super(def);
    this.h = half(def.s);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    if (def.r) this.q = quatFromEuler(def.r[0], def.r[1], def.r[2]);
    if (def.trail) this.reach = (Math.abs(def.trail[0]) > 0.99 && !def.r ? this.h.x : this.h.z) + 1;
    this.savePrev();
    this.active = true;
  }
  init(phys: PhysicsWorld) {
    this.handle = phys.addBox(this.p, this.h, this.q, false, this.index);
  }
  private begin(ctx: EntityCtx) {
    if (this.phase !== 0) return;
    this.phase = 1;
    this.timer = Math.max(TELEGRAPH_TIME, this.def.delay ?? 0.9);
    ctx.signal(this.def.trail ? 'crack' : 'telegraph', this);
  }
  /** Crumbling floor: metres past the middle of the piece at which the runner is clear of it. */
  private reach = 0;
  /** Crumbling floor: metres the runner is past the middle of the piece (NaN: not near it at all). */
  private past(ctx: EntityCtx): number {
    const t = this.def.trail!,
      pl = ctx.player.pos;
    const x = pl.x - this.p.x,
      z = pl.z - this.p.z;
    const along = x * t[0] + z * t[2],
      side = Math.abs(x * t[2] - z * t[0]);
    return side < 14 && Math.abs(along) < 24 && Math.abs(pl.y - this.p.y) < 9 ? along : NaN;
  }
  /**
   * Crumbling floor. Touching a piece only cracks it: it holds for the whole fuse, long enough for the
   * slowest walk across. Once the runner is clear of its far end it is given TELEGRAPH_TIME, so what
   * falls is always behind them.
   */
  private crumble(ctx: EntityCtx, phys: PhysicsWorld) {
    const past = this.past(ctx);
    if (this.phase === 2) {
      this.timer -= ctx.dt;
      this.drop = Math.min(3, this.drop + ctx.dt);
      // back for a runner who is in front of it again (a side room, a shove back): never a dead end
      if (this.timer <= 0 && past < this.reach && !playerTouchesBox(ctx.player, this.p, this.h, this.q, 1.2))
        this.restore(phys);
      return;
    }
    if (past > this.reach) {
      this.begin(ctx);
      this.timer = Math.min(this.timer, TELEGRAPH_TIME);
    }
    if (this.phase === 0) return;
    this.timer -= ctx.dt;
    this.warn = Math.max(this.warn, Math.min(1, 1 - this.timer / TELEGRAPH_TIME));
    if (this.timer <= 0) {
      this.phase = 2;
      this.timer = 3;
      this.drop = 0;
      phys.setEnabled(this.handle, false);
      ctx.signal('crumble', this);
    }
  }
  override onStand(ctx: EntityCtx) {
    this.begin(ctx);
  }
  override onEvent(event: string) {
    if (this.def.on === event) this.pending = true;
  }
  private pending = false;
  update(ctx: EntityCtx, phys: PhysicsWorld) {
    if (this.pending) {
      this.pending = false;
      this.begin(ctx);
    }
    if (this.def.trail) return this.crumble(ctx, phys);
    if (this.phase === 1) {
      this.timer -= ctx.dt;
      this.warn = Math.min(1, this.warn + ctx.dt * 6);
      if (this.timer <= 0) {
        this.phase = 2;
        this.timer = 4.5;
        this.drop = 0;
        phys.setEnabled(this.handle, false);
        ctx.signal('collapse', this);
      }
    } else if (this.phase === 2) {
      this.timer -= ctx.dt;
      this.drop += ctx.dt;
      // rebuild (no soft-locks) once the player is clear of the space
      if (this.timer <= 0 && !playerTouchesBox(ctx.player, this.p, this.h, undefined, 1.2))
        this.restore(phys);
    }
  }
  private restore(phys: PhysicsWorld) {
    this.phase = 0;
    this.warn = 0;
    this.drop = 0;
    phys.setEnabled(this.handle, true);
  }
  override reset(phys: PhysicsWorld) {
    this.pending = false;
    this.restore(phys);
  }
}

// ---------------------------------------------------------------------------------------
export class Blink extends Entity {
  declare readonly def: BlinkDef;
  private handle = -1;
  private h: V3;
  solid = true;

  constructor(def: BlinkDef) {
    super(def);
    this.h = half(def.s);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    this.savePrev();
  }
  init(phys: PhysicsWorld) {
    this.handle = phys.addBox(this.p, this.h, undefined, false, this.index);
  }
  update(ctx: EntityCtx, phys: PhysicsWorld) {
    const d = this.def;
    const period = d.onTime + d.offTime;
    const u = (((ctx.time + (d.phase ?? 0)) % period) + period) % period;
    const solid = u < d.onTime;
    // telegraph during the last moments of being solid, and fade back in just before returning
    this.warn = solid ? Math.min(1, Math.max(0, (u - (d.onTime - TELEGRAPH_TIME)) / TELEGRAPH_TIME)) : 0;
    this.visible = solid || period - u < 0.35;
    if (solid !== this.solid) {
      this.solid = solid;
      phys.setEnabled(this.handle, solid);
    }
  }
}

// ---------------------------------------------------------------------------------------
export class Hazard extends Entity {
  declare readonly def: HazardDef;
  private h: V3;
  private rot?: Quat;
  constructor(def: HazardDef) {
    super(def);
    this.h = half(def.s);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    if (def.r) {
      this.rot = quatFromEuler(def.r[0], def.r[1], def.r[2]);
      this.q = this.rot;
    }
    this.warn = 1;
    this.visible = def.visible !== false;
    this.active = true;
  }
  init() {}
  update(ctx: EntityCtx) {
    if (playerTouchesBox(ctx.player, this.p, this.h, this.rot, 0.55)) ctx.kill('hazard');
  }
}

// ---------------------------------------------------------------------------------------
abstract class Volume<D extends BoostDef | JumpPadDef | GravityDef | ImpulseDef> extends Entity {
  declare readonly def: D;
  protected cooldown = 0;
  constructor(def: D) {
    super(def);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    this.savePrev();
    this.active = true;
  }
  init() {}
}

export class Boost extends Volume<BoostDef> {
  update(ctx: EntityCtx) {
    this.cooldown -= ctx.dt;
    this.warn = Math.max(0, this.warn - ctx.dt * 2);
    if (this.cooldown <= 0 && playerInVolume(ctx.player, this.def.p, this.def.s)) {
      const d = this.def.dir;
      const l = Math.hypot(d[0], d[2]) || 1;
      ctx.player.boost(d[0] / l, d[2] / l, this.def.add, this.def.min);
      this.cooldown = 0.6;
      this.warn = 1;
      ctx.signal('boost', this);
    }
  }
}

export class JumpPad extends Volume<JumpPadDef> {
  /** Falling speed just before touching (spring floors). */
  private lastFall = 0;
  /** Bounce pads (`to`): how far the plate is still pushed down, 0..1 (drawn only). */
  private press = 0;
  update(ctx: EntityCtx) {
    if (this.def.to) {
      this.savePrev();
      this.press = Math.max(0, this.press - ctx.dt * 3);
      this.p.y = this.def.p[1] - 0.3 * this.press * this.press;
    }
    const vy = ctx.player.upSpeed;
    if (!playerInVolume(ctx.player, this.def.p, this.def.s)) this.lastFall = Math.min(0, vy);
    else if (vy < this.lastFall) this.lastFall = vy;
    this.cooldown -= ctx.dt;
    this.warn = Math.max(0, this.warn - ctx.dt * 2);
    if (this.cooldown <= 0 && playerInVolume(ctx.player, this.def.p, this.def.s)) {
      const v = this.def.v;
      this.cooldown = 0.4;
      if (this.def.to) {
        const [x, y, z] = this.def.to;
        ctx.player.fling({ x, y, z }, v[1], v[1], 0);
        this.press = 1;
        ctx.signal('jumppad', this);
        return;
      }
      // a spring floor answers how hard you came down on it
      const up = this.def.spring ? Math.max(v[1], -this.lastFall * this.def.spring) : v[1];
      ctx.player.launch(v[0], up, v[2], true);
      this.warn = 1;
      ctx.signal('jumppad', this);
    }
  }
}

export class GravityZone extends Volume<GravityDef> {
  update(ctx: EntityCtx) {
    if (playerInVolume(ctx.player, this.def.p, this.def.s)) ctx.player.gravityScale = this.def.scale;
  }
}

// ----- Phase G: dynamic world ------------------------------------------------------------

const ease = (k: StructureEase, t: number) =>
  k === 'linear' ? t : k === 'in' ? t * t : k === 'out' ? 1 - (1 - t) * (1 - t) : smooth(t);
type StructureEase = 'linear' | 'smooth' | 'in' | 'out';
const _sq: Quat = { x: 0, y: 0, z: 0, w: 1 };
const _sq2: Quat = { x: 0, y: 0, z: 0, w: 1 };

/**
 * A rigid structure on one kinematic body, posed by a deterministic motion program (see
 * StructureDef). The pose is a pure function of the time since it started, so respawns replay it
 * exactly. Riders are carried by the physics world's surface tracking; collision always matches
 * what is drawn, and is switched off once a fallen structure has dropped away.
 */
export class Structure extends Entity {
  declare readonly def: StructureDef;
  private body!: RAPIER.RigidBody;
  private handles: number[] = [];
  private q0: Quat;
  private p0 = v3();
  /** 0 idle, 1 telegraphing, 2 moving, 3 falling, 4 gone */
  stage = 0;
  private t = 0;
  private readonly total: number;
  /** Seconds since the motion program began (for effects). */
  progress = 0;
  /** 0..1 how far through the current program step (camera framing, audio). */
  moving = 0;
  /** `lead`: when its drop began, on its own clock (-1: not yet). */
  private dropAt = -1;

  constructor(def: StructureDef) {
    super(def);
    this.p0.x = this.p.x = def.p[0];
    this.p0.y = this.p.y = def.p[1];
    this.p0.z = this.p.z = def.p[2];
    this.q0 = def.r ? quatFromEuler(def.r[0], def.r[1], def.r[2]) : { x: 0, y: 0, z: 0, w: 1 };
    this.q = { ...this.q0 };
    this.total = def.steps.reduce((a, st) => a + st.t, 0);
    this.active = !def.on;
    this.savePrev();
  }
  /** Its program is over: it stands (or lies) where it was going. */
  get arrived() {
    return this.stage >= 2 && this.progress >= this.total;
  }
  get warnTime() {
    return Math.max(this.def.fall !== undefined || this.def.warn ? TELEGRAPH_TIME : 0, this.def.warn ?? 0);
  }
  init(phys: PhysicsWorld) {
    this.body = phys.addKinematicBody(this.p, this.q);
    for (const part of this.def.parts) {
      const lq = part.r ? quatFromEuler(part.r[0], part.r[1], part.r[2]) : { x: 0, y: 0, z: 0, w: 1 };
      this.handles.push(
        phys.addBoxToBody(
          this.body,
          { x: part.p[0], y: part.p[1], z: part.p[2] },
          half(part.s),
          lq,
          part.wallrun ?? false,
          this,
          this.index,
        ),
      );
    }
  }
  /** Pose at `tau` seconds into the program (after delay and telegraph). */
  private pose(tau: number) {
    let q = { ...this.q0 };
    let px = this.p0.x,
      py = this.p0.y,
      pz = this.p0.z;
    let left = tau;
    if (this.def.loop && this.total > 0) left = tau % this.total;
    this.moving = 0;
    for (const st of this.def.steps) {
      if (left <= 0) break;
      const f = st.t > 0 ? Math.min(1, left / st.t) : 1;
      const k = ease(st.ease ?? 'smooth', f);
      if (f < 1) this.moving = k;
      if (st.rot) {
        quatFromAxisAngle(st.rot[0], st.rot[1], st.rot[2], (st.rot[3] * Math.PI * k) / 180, _sq);
        q = quatMul(_sq, q, { x: 0, y: 0, z: 0, w: 1 });
      }
      if (st.move) {
        px += st.move[0] * k;
        py += st.move[1] * k;
        pz += st.move[2] * k;
      }
      left -= st.t;
    }
    this.p.x = px;
    this.p.y = py;
    this.p.z = pz;
    this.q = q;
  }
  /** How far the runner has to go to the line it leads them to (m, negative past it). */
  private leadToGo(ctx: EntityCtx) {
    const l = this.def.lead!,
      p = ctx.player.pos;
    return (l.p[0] - p.x) * l.f[0] + (l.p[2] - p.z) * l.f[2];
  }
  update(ctx: EntityCtx, phys: PhysicsWorld) {
    this.savePrev();
    if (!this.active) return;
    if (this.dropAt >= 0 && this.leadToGo(ctx) > -2) {
      // (a runner put back before it, by Aegis, finds it lying whole again)
      this.dropAt = -1;
      this.stage = 2;
      this.visible = true;
      for (const h of this.handles) phys.setEnabled(h, true);
    }
    if (this.stage === 4) return;
    if (this.stage === 0) {
      this.stage = this.warnTime > 0 ? 1 : 2;
      this.t = 0;
      if (this.stage === 1) ctx.signal('telegraph', this);
    }
    this.t += ctx.dt;
    const start = this.warnTime + (this.def.delay ?? 0);
    if (this.stage === 1) {
      this.warn = Math.min(1, this.t / Math.max(0.01, this.warnTime));
      if (this.t >= start) {
        this.stage = 2;
        this.warn = 0;
        ctx.signal('structure', this);
      }
    }
    if (this.stage >= 2) {
      const lead = this.def.lead;
      if (lead) {
        const togo = this.leadToGo(ctx);
        const k = Math.min(1, Math.max(0, (lead.from - togo) / (lead.from - lead.to)));
        this.t = Math.max(this.t, start + this.total * k);
        if (this.dropAt < 0 && -togo > lead.gone && this.t - start >= this.total) this.dropAt = this.t;
      }
      const tau = this.t - start;
      this.progress = tau;
      this.pose(Math.max(0, tau));
      if (this.def.fall !== undefined && !this.def.loop && (lead ? this.dropAt >= 0 : tau > this.total)) {
        // drop away under ordinary gravity, tumbling about the last turn's axis
        const f = lead ? this.t - this.dropAt : tau - this.total;
        if (this.stage === 2) {
          this.stage = 3;
          ctx.signal('fall', this);
        }
        this.p.y -= 0.5 * 14 * f * f;
        const last = [...this.def.steps].reverse().find((st) => st.rot)?.rot ?? [1, 0, 0, 0];
        quatFromAxisAngle(last[0], last[1], last[2], 0.35 * f * f * Math.sign(last[3] || 1), _sq);
        quatMul(_sq, this.q, _sq2);
        this.q = { x: _sq2.x, y: _sq2.y, z: _sq2.z, w: _sq2.w };
        if (f > this.def.fall) {
          this.stage = 4;
          this.visible = false;
          for (const h of this.handles) phys.setEnabled(h, false);
        }
      }
    }
    phys.moveBody(this.body, this.p, this.q);
  }
  override onEvent(event: string, time: number) {
    if (this.def.on === event && !this.active) {
      this.active = true;
      this.startTime = time;
      this.stage = 0;
    }
  }
  override reset(phys: PhysicsWorld, full: boolean) {
    // every respawn replays the set-piece from the start (fair, and exactly the same each time)
    this.active = !this.def.on;
    this.stage = 0;
    this.t = 0;
    this.warn = 0;
    this.progress = 0;
    this.dropAt = -1;
    this.visible = true;
    for (const h of this.handles) phys.setEnabled(h, true);
    this.p.x = this.p0.x;
    this.p.y = this.p0.y;
    this.p.z = this.p0.z;
    this.q = { ...this.q0 };
    this.savePrev();
    phys.moveBody(this.body, this.p, this.q);
    void full;
  }
}

/**
 * Gravity field (see FieldDef). Asks the gravity director for a direction each tick the player is
 * inside. Linked fields live in their structure's frame, so they turn and move with it.
 */
export class GravityField extends Entity {
  declare readonly def: FieldDef;
  private h: V3;
  /** Current pull direction (world, unit) — for effects. */
  readonly dir = v3(0, -1, 0);
  /** The player is inside (for effects and audio). */
  inside = false;
  constructor(def: FieldDef) {
    super(def);
    this.h = half(def.s);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    const d = def.dir ?? [0, -1, 0];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    this.dir.x = d[0] / l;
    this.dir.y = d[1] / l;
    this.dir.z = d[2] / l;
    this.savePrev();
  }
  init() {}
  update(ctx: EntityCtx) {
    this.savePrev();
    this.inside = false;
    if (!this.active || !ctx.gravity) return;
    const d = this.def;
    const pl = ctx.player;
    let host: Entity | undefined;
    if (d.mode === 'structure' && d.link) {
      host = ctx.byId?.(d.link);
      if (!host || !host.visible) return;
      // the field box lives in the structure's frame
      this.q = host.q;
      quatRotate(host.q, { x: d.p[0], y: d.p[1], z: d.p[2] }, this.p);
      this.p.x += host.p.x;
      this.p.y += host.p.y;
      this.p.z += host.p.z;
      if (!playerTouchesBox(pl, this.p, this.h, host.q, 0)) return;
      quatRotate(host.q, { x: 0, y: -1, z: 0 }, this.dir);
    } else {
      if (!playerInVolume(pl, d.p, d.s)) return;
      if (d.mode === 'well') {
        const c = d.center ?? d.p;
        const up = pl.upAxis(tmp);
        const cx = c[0] - (pl.pos.x + up.x * pl.height * 0.5),
          cy = c[1] - (pl.pos.y + up.y * pl.height * 0.5),
          cz = c[2] - (pl.pos.z + up.z * pl.height * 0.5);
        const l = Math.hypot(cx, cy, cz);
        if (l < 0.5) return;
        this.dir.x = cx / l;
        this.dir.y = cy / l;
        this.dir.z = cz / l;
      } else if (d.mode === 'pipe') {
        // away from (or toward) the axis line: the component of (body centre − centre) across it
        const c = d.center ?? d.p,
          a = d.axis ?? [1, 0, 0];
        const al = Math.hypot(a[0], a[1], a[2]) || 1;
        const up = pl.upAxis(tmp);
        const vx = pl.pos.x + up.x * pl.height * 0.5 - c[0],
          vy = pl.pos.y + up.y * pl.height * 0.5 - c[1],
          vz = pl.pos.z + up.z * pl.height * 0.5 - c[2];
        const along = (vx * a[0] + vy * a[1] + vz * a[2]) / al;
        const px = vx - (a[0] / al) * along,
          py = vy - (a[1] / al) * along,
          pz = vz - (a[2] / al) * along;
        const l = Math.hypot(px, py, pz);
        if (l < 0.3) return;
        const k = d.inward ? -1 / l : 1 / l;
        this.dir.x = px * k;
        this.dir.y = py * k;
        this.dir.z = pz * k;
      } else if (d.mode === 'spin' && d.axis) {
        const base = d.dir ?? [0, -1, 0];
        quatFromAxisAngle(d.axis[0], d.axis[1], d.axis[2], (d.speed ?? 0.5) * ctx.time, _sq);
        quatRotate(_sq, { x: base[0], y: base[1], z: base[2] }, this.dir);
        const l = Math.hypot(this.dir.x, this.dir.y, this.dir.z) || 1;
        this.dir.x /= l;
        this.dir.y /= l;
        this.dir.z /= l;
      }
    }
    this.inside = true;
    ctx.gravity(this.dir.x, this.dir.y, this.dir.z, d.scale ?? 1, d.priority ?? 1);
  }
}

/** Impulse volume (rings, slingshot exits, launch gates). Works in the air. */
export class Impulse extends Volume<ImpulseDef> {
  update(ctx: EntityCtx) {
    this.cooldown -= ctx.dt;
    this.warn = Math.max(0, this.warn - ctx.dt * 2);
    if (this.cooldown <= 0 && playerInVolume(ctx.player, this.def.p, this.def.s)) {
      const d = this.def.dir;
      ctx.player.impulse(d[0], d[1], d[2], this.def.add, this.def.min);
      this.cooldown = 0.5;
      this.warn = 1;
      ctx.signal('impulse', this);
    }
  }
}

// ----- rides: things that carry the runner --------------------------------------------------

/** Rail tuning (metres, seconds). */
export const RAIL = {
  /** How near the runner's feet must come: sideways (from the air, from the ground), above, below. */
  reach: 1.25,
  reachGround: 1.6,
  above: 0.6,
  below: 0.7,
  /** The slowest it carries, how fast it gains, and the pace it gains up to. */
  min: 12,
  gain: 3,
  top: 17,
  /** A much faster runner is eased down to this, so there is time to see the next rail coming. */
  most: 24,
  ease: 14,
};

/** The line of a rail, measured along its length. `point` leaves its answer in `p` and `dir`. */
class RailLine {
  readonly p = v3();
  readonly dir = v3();
  /** Distance along the rail at each point. */
  private at: number[] = [0];
  constructor(private pts: Vec3Tuple[]) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i];
      this.at.push(this.at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
  }
  get length() {
    return this.at[this.at.length - 1];
  }
  /** The point `d` along it, and the way it runs there. */
  point(d: number) {
    const q = this.pts;
    let i = 1;
    while (i < q.length - 1 && this.at[i] < d) i++;
    const a = q[i - 1],
      b = q[i];
    const l = this.at[i] - this.at[i - 1];
    const k = Math.min(1, Math.max(0, (d - this.at[i - 1]) / l));
    this.p.x = a[0] + (b[0] - a[0]) * k;
    this.p.y = a[1] + (b[1] - a[1]) * k;
    this.p.z = a[2] + (b[2] - a[2]) * k;
    this.dir.x = (b[0] - a[0]) / l;
    this.dir.y = (b[1] - a[1]) / l;
    this.dir.z = (b[2] - a[2]) / l;
    return this.p;
  }
  /** Distance along it of the point nearest to (x, z), seen from above. */
  nearest(x: number, z: number) {
    const q = this.pts;
    let best = Infinity,
      d = 0;
    for (let i = 1; i < q.length; i++) {
      const ex = q[i][0] - q[i - 1][0],
        ez = q[i][2] - q[i - 1][2];
      const k = Math.min(
        1,
        Math.max(0, ((x - q[i - 1][0]) * ex + (z - q[i - 1][2]) * ez) / (ex * ex + ez * ez || 1)),
      );
      const gx = q[i - 1][0] + ex * k - x,
        gz = q[i - 1][2] + ez * k - z;
      const g = gx * gx + gz * gz;
      if (g < best) {
        best = g;
        d = this.at[i - 1] + (this.at[i] - this.at[i - 1]) * k;
      }
    }
    return d;
  }
}

/** A grind rail (see RailDef): the runner slides along its line, keeping or gaining pace. */
export class Rail extends Entity implements Carrier {
  declare readonly def: RailDef;
  readonly hold = MoveState.Rail;
  private line: RailLine;
  /** The rail beside this one, to hop to. */
  private next: RailLine | null;
  private ctx!: EntityCtx;
  private along = 0;
  private pace = 0;
  private cooldown = 0;
  /** From the rail to the runner when it was caught: eased away over the first moments. */
  private off = v3();

  constructor(def: RailDef) {
    super(def);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    this.savePrev();
    this.active = true;
    this.line = new RailLine(def.pts);
    this.next = def.across ? new RailLine(def.across.pts) : null;
  }
  init() {}
  update(ctx: EntityCtx) {
    this.ctx = ctx;
    this.cooldown -= ctx.dt;
    const pl = ctx.player;
    if (this.cooldown > 0 || pl.carrier || !playerInVolume(pl, this.def.p, this.def.s)) return;
    // (not on the way up: a jump off it, or over it, is a jump)
    if (!pl.grounded && pl.vel.y > 2) return;
    const d = this.line.nearest(pl.pos.x, pl.pos.z);
    if (d > this.line.length - 1.5) return;
    const a = this.line.point(d),
      way = this.line.dir;
    const dy = pl.pos.y - a.y;
    if (dy > RAIL.above || dy < -RAIL.below) return;
    if (Math.hypot(pl.pos.x - a.x, pl.pos.z - a.z) > (pl.grounded ? RAIL.reachGround : RAIL.reach)) return;
    const pace = pl.vel.x * way.x + pl.vel.z * way.z;
    if (pace < 2 || !pl.hold(this)) return;
    this.along = d;
    this.pace = Math.max(pace, RAIL.min);
    this.off.x = pl.pos.x - a.x;
    this.off.y = dy;
    this.off.z = pl.pos.z - a.z;
    ctx.signal('grind', this);
  }
  carry(jump: boolean, wx: number, wz: number, dt: number) {
    const pl = this.ctx.player;
    if (this.pace < RAIL.top) this.pace = Math.min(RAIL.top, this.pace + RAIL.gain * dt);
    else if (this.pace > RAIL.most) this.pace = Math.max(RAIL.most, this.pace - RAIL.ease * dt);
    this.along += this.pace * dt;
    const end = this.along >= this.line.length;
    const at = this.line.point(this.along);
    const keep = 1 - 11 * dt;
    this.off.x *= keep;
    this.off.y *= keep;
    this.off.z *= keep;
    const d = this.line.dir;
    pl.pos.x = at.x + this.off.x;
    pl.pos.y = at.y + this.off.y;
    pl.pos.z = at.z + this.off.z;
    pl.vel.x = d.x * this.pace;
    pl.vel.y = d.y * this.pace;
    pl.vel.z = d.z * this.pace;
    if (!jump && !end) return;
    // off it: across to the rail beside this one when steering that way, else straight on along it
    const ac = this.def.across;
    const beside = !!ac && this.along >= ac.from;
    const lean = ac ? (wx * ac.step[0] + wz * ac.step[2]) / Math.hypot(ac.step[0], ac.step[2]) : 0;
    if (beside && (lean > 0.25 || (end && this.def.auto))) this.hop();
    else {
      const k = this.pace / (Math.hypot(d.x, d.z) || 1);
      pl.launch(d.x * k, end && !ac ? 4 : pl.cfg.jumpVelocity, d.z * k, false);
    }
    this.cooldown = 0.3;
    if (jump) pl.events.emit('jump', { fromSlide: false });
    this.ctx.signal('grindOff', this);
  }
  /** A plain jump aimed at where the other rail will be when it comes down (both of them swerve). */
  private hop() {
    const pl = this.ctx.player,
      next = this.next!;
    const up = cfg.jumpVelocity;
    const from = next.nearest(pl.pos.x, pl.pos.z);
    let drop = 0;
    for (let i = 0; i < 3; i++)
      drop = pl.pos.y - next.point(Math.min(next.length - 3, from + this.pace * pl.airFor(up, drop))).y;
    pl.fling({ ...next.p }, up, up, this.pace);
  }
  override reset() {
    this.cooldown = 0;
  }
}

/** Swinging-bar tuning (metres, seconds, radians from hanging straight down). */
export const SWING = {
  /** From the bar down to the runner's feet, and how far they hang behind it. */
  hang: 1.95,
  back: 0.5,
  /** Caught from this far short of the bar to this far past it, this far aside, below and above. */
  short: 1.9,
  past: 1.4,
  aside: 0.9,
  below: 1.4,
  above: 2.4,
  /** Where the swing ends and the throw comes by itself. */
  top: 0.87,
  /** Pace gained by the throw: left to itself, and with a jump. */
  gain: 1.5,
  jumpGain: 3,
  fastest: 18,
};

/** A swinging bar (see SwingDef). The arc is a fixed motion, so a swing always ends the same way. */
export class Swing extends Entity implements Carrier {
  declare readonly def: SwingDef;
  readonly hold = MoveState.Swing;
  /** The bar's angle: 0 hangs down, positive is forward. */
  angle = 0;
  private ctx!: EntityCtx;
  private cooldown = 0;
  private from = 0;
  private t = 0;
  private time = 1;
  private pace = 0;
  private off = v3();
  /** Swinging back to rest after a throw: seconds since, and the angle it was let go at. */
  private free = 99;
  private letGo = 0;

  constructor(def: SwingDef) {
    super(def);
    this.p.x = def.p[0];
    this.p.y = def.p[1];
    this.p.z = def.p[2];
    this.active = true;
    this.turn(0);
    this.savePrev();
  }
  init() {}
  private turn(a: number) {
    this.angle = a;
    const d = this.def.dir;
    quatFromAxisAngle(d[2], 0, -d[0], -a, this.q);
  }
  private get arm() {
    return this.def.rope + SWING.hang;
  }
  update(ctx: EntityCtx) {
    this.ctx = ctx;
    this.savePrev();
    this.cooldown -= ctx.dt;
    const pl = ctx.player;
    if (pl.carrier === this) return;
    // hanging free: it swings back and settles
    if (this.free < 6) {
      this.free += ctx.dt;
      this.turn(this.letGo * Math.cos(this.free * 2.4) * Math.exp(-this.free * 0.9));
    } else if (this.angle) this.turn(0);
    if (this.cooldown > 0 || pl.carrier || pl.grounded) return;
    const d = this.def.dir;
    const rx = pl.pos.x - this.def.p[0],
      rz = pl.pos.z - this.def.p[2];
    const a = rx * d[0] + rz * d[2];
    if (a < -SWING.short || a > SWING.past) return;
    if (Math.abs(rx * d[2] - rz * d[0]) > this.def.width / 2 + SWING.aside) return;
    const pace = pl.vel.x * d[0] + pl.vel.z * d[2];
    if (pace < 1) return;
    const from = Math.asin((a + SWING.back) / this.arm);
    const y = this.def.p[1] - this.arm * Math.cos(from);
    const dy = pl.pos.y - y;
    if (dy < -SWING.below || dy > SWING.above || !pl.hold(this)) return;
    this.from = from;
    this.t = 0;
    this.pace = pace;
    this.time = ((SWING.top - from) * this.arm * 1.2) / Math.min(16, Math.max(10, pace));
    // (the runner is drawn in to the middle of the bar)
    this.off.x = rx - a * d[0];
    this.off.y = dy;
    this.off.z = rz - a * d[2];
    ctx.signal('swing', this);
  }
  carry(jump: boolean, _wx: number, _wz: number, dt: number) {
    const pl = this.ctx.player;
    this.t = Math.min(1, this.t + dt / this.time);
    // quick through the bottom, slowing toward the top
    const k = this.t * (1.35 - 0.35 * this.t);
    const a = this.from + (SWING.top - this.from) * k;
    // the bar comes to meet the hands over the first moments
    const meet = Math.min(1, (this.t * this.time) / 0.12);
    this.turn(this.angle + (a - this.angle) * meet);
    const d = this.def.dir;
    const keep = 1 - 11 * dt;
    this.off.x *= keep;
    this.off.y *= keep;
    this.off.z *= keep;
    const f = this.arm * Math.sin(a) - SWING.back;
    const x = this.def.p[0] + d[0] * f + this.off.x,
      y = this.def.p[1] - this.arm * Math.cos(a) + this.off.y,
      z = this.def.p[2] + d[2] * f + this.off.z;
    pl.vel.x = (x - pl.pos.x) / dt;
    pl.vel.y = (y - pl.pos.y) / dt;
    pl.vel.z = (z - pl.pos.z) / dt;
    pl.pos.x = x;
    pl.pos.y = y;
    pl.pos.z = z;
    if (!jump && this.t < 1) return;
    const [tx, ty, tz] = this.def.to;
    const speed = Math.max(this.pace, RAIL.min) + (jump ? SWING.jumpGain : SWING.gain);
    pl.fling({ x: tx, y: ty, z: tz }, 4, 10, Math.min(SWING.fastest, speed));
    this.letGo = this.angle;
    this.free = 0;
    this.cooldown = 1;
    this.ctx.signal('swingOff', this);
  }
  override reset() {
    this.cooldown = 0;
    this.free = 99;
    this.turn(0);
    this.savePrev();
  }
}

export function createEntity(def: EntityDef): Entity {
  switch (def.type) {
    case 'mover':
      return new Mover(def);
    case 'rotator':
      return new Rotator(def);
    case 'collapse':
      return new Collapse(def);
    case 'blink':
      return new Blink(def);
    case 'hazard':
      return new Hazard(def);
    case 'boost':
      return new Boost(def);
    case 'jumppad':
      return new JumpPad(def);
    case 'gravity':
      return new GravityZone(def);
    case 'field':
      return new GravityField(def);
    case 'structure':
      return new Structure(def);
    case 'impulse':
      return new Impulse(def);
    case 'rail':
      return new Rail(def);
    case 'swing':
      return new Swing(def);
  }
}

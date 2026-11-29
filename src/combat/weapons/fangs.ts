/**
 * Weapon 1, the Twin Fangs (docs/campaign/04): two short blades, one per hand.
 *
 * PRIMARY. Alternating cuts, right hand then left, at about twice the sword's rate and 60% of its
 * reach. Each cut has a short wind-up, a cutting window and a recovery (`FANG_STROKES`); pressing
 * again during a cut queues the next one, which the other hand releases as soon as this one's
 * window closes. Holding attack past `FLURRY_HOLD` turns the chain into a flurry: smaller cuts,
 * faster still, for as long as it is held.
 *
 * SPECIAL: CROSSFALL (alternate attack). A dash through the target in front (or straight ahead if
 * there is none) with an X-cut as the runner passes through it. It has its own cooldown, and a
 * kill refunds it at once, so a good line chains through a whole group; another press during the
 * dash queues the next one.
 *
 * MOVEMENT. Cuts never touch the runner's velocity. A cut in the air holds the runner's height
 * (downward speed is cancelled while a cut runs, up to `AIR_HANG` seconds per time in the air). The
 * Crossfall carries the runner's speed: it leaves at least as fast as it arrived.
 *
 * WHAT IT CUTS. Wood, glass and energy break; stone and metal glance off. Light enemies take a full
 * cut; everything else half of one. Every blow is light, so a raised shield stops it from the front
 * (it glances: the guard is not worn down) and armour turns it aside. A glance ends a Crossfall.
 *
 * Deterministic: the blade's direction is a pure function of the stroke and its clock
 * (`fangDir`, camera space as in gameplay/Sword.ts), which is also what the first-person view poses
 * the blades with, so what you see cutting is what cuts. No random numbers, no wall clock.
 */
import type { EnemyKind } from '../../campaign/contract';
import { BREAKABLE_SPECS } from '../../gameplay/breakables';
import { Slash, toWorld, type SwordHit } from '../../gameplay/Sword';
import { MoveState, type InputFrame } from '../../movement/types';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import { newBlow, type Blow } from '../types';
import { registerWeapon, type Weapon, type WeaponCtx } from '../Weapon';

type V = [number, number, number];
const n3 = (x: number, y: number, z: number): V => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

// ----- numbers ---------------------------------------------------------------------------------
/** Reach from the eye (m): 60% of the sword's 2.8. */
export const FANG_REACH = 1.7;
/** Seconds attack must be held (from the press) before the chain becomes a flurry. */
export const FLURRY_HOLD = 0.22;
/** Seconds of idle after which the next cut starts the pattern again with the right hand. */
export const CHAIN_RESET = 0.5;
/** Seconds of height a runner can hold in the air by cutting, per time in the air. */
export const AIR_HANG = 0.6;
/** Damage of one cut, one flurry cut and the X-cut, on a light enemy and on anything else. */
export const FANG_DAMAGE = {
  light: { cut: 1, flurry: 0.5, cross: 2 },
  heavy: { cut: 0.5, flurry: 0.25, cross: 1 },
} as const;
/** Crossfall: reach of the target search (m), its cone (radians), speed (m/s) and the rest. */
export const CROSS = {
  range: 8,
  cone: 0.6,
  speed: 24,
  /** How far past the target the dash carries (m), and how far it goes with no target. */
  through: 1.8,
  free: 5,
  /** Shortest and longest dash (s). */
  minTime: 0.12,
  maxTime: 0.4,
  /** The X-cut lands on anything this close to the runner's body during the dash (m, beyond its radius). */
  hit: 1.1,
  /** Seconds before it can be used again (a kill refunds it at once). */
  cooldown: 1.8,
  /** The slowest the runner leaves a Crossfall (m/s, horizontal). */
  exit: 9,
  /** Recoil off a raised shield (m/s). */
  recoil: 4,
} as const;

/** What a Fangs blow does to each kind: full damage, turned aside by armour (all of it, or the front). */
export type FangClass = 'light' | 'heavy' | 'armour' | 'front';
const CLASS: Partial<Record<EnemyKind, FangClass>> = {
  stalker: 'light',
  lancer: 'light',
  skimmer: 'light',
  tinker: 'light',
  turret: 'light',
  bloomcaster: 'light',
  null: 'light',
  echo: 'light',
  seedling: 'light',
  forgehand: 'armour',
  anvil: 'armour',
  shardback: 'front',
};
export const fangClass = (kind: EnemyKind): FangClass => CLASS[kind] ?? 'heavy';

/** Materials the Fangs cut through; the rest (stone, metal) glance off. */
export const FANG_CUTS = { wood: true, glass: true, energy: true, stone: false, metal: false } as const;

// ----- strokes (pure) --------------------------------------------------------------------------
export interface FangStroke {
  /** Anticipation, cutting window and recovery (s). */
  windup: number;
  active: number;
  recover: number;
  /** Blade direction for the right hand (camera space): cocked, mid-cut, follow-through. The left mirrors x. */
  A: V;
  M: V;
  E: V;
  /** Visual and audio weight 0..1. */
  power: number;
}

const cut = (A: V, M: V, E: V, power: number): FangStroke => ({
  windup: 0.03,
  active: 0.055,
  recover: 0.12,
  A,
  M,
  E,
  power,
});
const quick = (A: V, M: V, E: V): FangStroke => ({
  windup: 0.018,
  active: 0.05,
  recover: 0.09,
  A,
  M,
  E,
  power: 0.3,
});

/**
 * The primary cuts, each thrown by the right hand and then mirrored by the left: a falling
 * diagonal from outside high to inside low, a flat cut across the chest, a rising cut.
 */
export const FANG_STROKES: readonly FangStroke[] = [
  cut(n3(0.85, 0.62, 0.12), n3(0.1, 0.06, -1), n3(-0.72, -0.62, -0.12), 0.45),
  cut(n3(1, 0.1, 0.18), n3(0.06, 0.02, -1), n3(-0.95, -0.1, 0.02), 0.4),
  cut(n3(0.8, -0.58, 0.04), n3(0.06, 0.12, -1), n3(-0.66, 0.66, -0.08), 0.45),
];
/** The flurry's cuts: short and close in, at three heights in turn. */
export const FLURRY_STROKES: readonly FangStroke[] = [
  quick(n3(0.7, 0.38, -0.25), n3(0.06, 0.08, -1), n3(-0.5, -0.3, -0.5)),
  quick(n3(0.72, 0.02, -0.25), n3(0.05, -0.02, -1), n3(-0.55, 0.06, -0.48)),
  quick(n3(0.62, 0.6, -0.3), n3(0.04, 0.2, -1), n3(-0.48, -0.1, -0.55)),
];
/** The stroke for cut number `n` of a chain (both hands count), and whether it is a flurry cut. */
export const strokeOf = (n: number, flurry: boolean) =>
  flurry ? FLURRY_STROKES[(n >> 1) % FLURRY_STROKES.length] : FANG_STROKES[(n >> 1) % FANG_STROKES.length];
/** Hand of cut number `n`: right (1) first, then the left (-1). */
export const handOf = (n: number): 1 | -1 => (n % 2 === 0 ? 1 : -1);

/** The guard between cuts: each blade forward and a little out, low at its side of the view. */
const GUARD: V = n3(0.36, 0.42, -0.83);

function slerp(a: V, b: V, t: number, out: V) {
  const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const th = Math.acos(d);
  if (th < 1e-4) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    return out;
  }
  const s = Math.sin(th);
  const k0 = Math.sin((1 - t) * th) / s,
    k1 = Math.sin(t * th) / s;
  out[0] = a[0] * k0 + b[0] * k1;
  out[1] = a[1] * k0 + b[1] * k1;
  out[2] = a[2] * k0 + b[2] * k1;
  return out;
}
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const _A: V = [0, 0, 0],
  _M: V = [0, 0, 0],
  _E: V = [0, 0, 0],
  _G: V = [0, 0, 0];
const mirror = (v: V, hand: number, out: V) => {
  out[0] = v[0] * hand;
  out[1] = v[1];
  out[2] = v[2];
  return out;
};

/** The guard direction of one hand's blade (camera space). */
export function fangGuard(hand: 1 | -1, out: V): V {
  return mirror(GUARD, hand, out);
}

/**
 * Blade direction (camera space) of `hand`'s fang `t` seconds into a stroke: from the guard to the
 * cocked position, through the cut with a fast ease-out, then back to the guard.
 */
export function fangDir(s: FangStroke, hand: 1 | -1, t: number, out: V): V {
  mirror(s.A, hand, _A);
  mirror(s.M, hand, _M);
  mirror(s.E, hand, _E);
  mirror(GUARD, hand, _G);
  if (t < s.windup) return slerp(_G, _A, easeInOut(Math.max(0, t) / s.windup), out);
  if (t < s.windup + s.active) {
    const k = easeOut((t - s.windup) / s.active);
    return k < 0.5 ? slerp(_A, _M, k * 2, out) : slerp(_M, _E, (k - 0.5) * 2, out);
  }
  const k = Math.min(1, (t - s.windup - s.active) / s.recover);
  return slerp(_E, _G, easeInOut(k), out);
}

// ----- the weapon ------------------------------------------------------------------------------
export type FangsPhase = 'idle' | 'cut' | 'cross';

/** The cut in hand, as presentation reads it. */
export interface FangCut {
  /** Counts every cut thrown (a view spots a new one by it). */
  serial: number;
  /** Place in the chain (0 = the first, right-handed). */
  n: number;
  hand: 1 | -1;
  stroke: FangStroke;
  flurry: boolean;
  /** Seconds into the stroke. */
  t: number;
}

/** The Crossfall in progress, as presentation reads it. */
export interface FangCross {
  serial: number;
  t: number;
  dur: number;
  /** Seconds in at which it reaches its target (the X-cut). */
  passT: number;
  /** World direction of the dash. */
  dx: number;
  dy: number;
  dz: number;
  /** The enemy it dashes at (0: none). */
  target: number;
  /** It struck something, killed something, or glanced off a guard. */
  struck: boolean;
  killed: boolean;
  glanced: boolean;
}

const _d0: V = [0, 0, 0],
  _d1: V = [0, 0, 0],
  _fw: V = [0, 0, 0];

export class FangsWeapon implements Weapon {
  readonly id = 'fangs' as const;
  phase: FangsPhase = 'idle';
  readonly cut: FangCut = {
    serial: 0,
    n: 0,
    hand: 1,
    stroke: FANG_STROKES[0],
    flurry: false,
    t: 0,
  };
  readonly cross: FangCross = {
    serial: 0,
    t: 0,
    dur: 0,
    passT: 0,
    dx: 0,
    dy: 0,
    dz: -1,
    target: 0,
    struck: false,
    killed: false,
    glanced: false,
  };
  /** Seconds until Crossfall can be used again. */
  crossCd = 0;
  /** True while attack has been held long enough for a flurry. */
  flurry = false;
  /** Seconds of height already held in this time in the air. */
  hangUsed = 0;
  private holdT = 0;
  private buffered = false;
  private crossQueued = false;
  private idleT = 9;
  private preSpeed = 0;
  private hitEnemies: number[] = [];
  private hitObjects: number[] = [];
  private readonly blow: Blow = newBlow();
  private readonly swordHit: SwordHit = {
    target: 0,
    nx: 0,
    ny: 0,
    nz: 0,
    tx: 0,
    ty: 0,
    tz: 0,
    kind: Slash.Diagonal,
    power: 0.4,
  };

  get busy() {
    if (this.phase === 'cross') return true;
    if (this.phase !== 'cut') return false;
    const s = this.cut.stroke;
    return this.cut.t < s.windup + s.active;
  }
  /** True during a cut's cutting window. */
  get cutting() {
    if (this.phase !== 'cut') return false;
    const s = this.cut.stroke;
    return this.cut.t >= s.windup && this.cut.t < s.windup + s.active;
  }
  /** Crossfall can be used now. */
  get crossReady() {
    return this.crossCd <= 0 && this.phase !== 'cross';
  }

  tick(inp: InputFrame, ctx: WeaponCtx) {
    const pl = ctx.player,
      sim = ctx.sim;
    const dt = sim.dt;
    if (pl.state === MoveState.Dead) {
      this.rest();
      return;
    }
    if (this.crossCd > 0) this.crossCd = Math.max(0, this.crossCd - dt);
    if (pl.grounded || pl.state === MoveState.WallRun) this.hangUsed = 0;
    // a flurry is attack held from the press on
    if (inp.attackHeld) this.holdT += dt;
    else this.holdT = 0;
    this.flurry = this.holdT >= FLURRY_HOLD;

    if (this.phase === 'cross') {
      if (inp.altPressed) this.crossQueued = true;
      this.tickCross(ctx, dt);
      return;
    }
    const wantCross = inp.altPressed || this.crossQueued;
    this.crossQueued = false;
    if (wantCross && this.crossReady && this.canDash(pl.state)) {
      // (pressed during a committed cut: it goes as soon as the cut's window closes)
      if (!this.busy) {
        this.startCross(ctx);
        return;
      }
      this.crossQueued = true;
    }
    // attack speed from the run's abilities applies to every blade
    const rate = sim.sword.attackSpeed;
    if (this.phase === 'idle') {
      this.idleT += dt;
      if (inp.attackPressed || (this.flurry && inp.attackHeld)) this.startCut(ctx, this.flurry);
      return;
    }
    // a cut
    const c = this.cut,
      s = c.stroke;
    const prevT = c.t;
    c.t += dt * rate;
    if (inp.attackPressed) this.buffered = true;
    const w = s.windup,
      end = w + s.active;
    const a0 = Math.max(prevT, w),
      a1 = Math.min(c.t, end);
    if (a1 > a0) this.sweep(ctx, a0, a1);
    if (!pl.grounded && pl.state === MoveState.Air) this.hang(ctx, dt);
    if (c.t >= end) {
      if (this.buffered || (this.flurry && inp.attackHeld)) this.startCut(ctx, true);
      else if (c.t >= end + s.recover) {
        this.phase = 'idle';
        this.idleT = 0;
      }
    }
  }

  idle() {
    // nothing recharges on the rack but the Crossfall's cooldown, which waits for the hand
  }
  equip() {
    this.rest();
  }
  holster() {
    this.rest();
  }
  reset() {
    this.rest();
    this.crossCd = 0;
    this.hangUsed = 0;
  }

  private rest() {
    this.phase = 'idle';
    this.cut.t = 0;
    this.cross.t = 0;
    this.buffered = this.crossQueued = false;
    this.holdT = 0;
    this.flurry = false;
    this.idleT = 9;
  }

  private canDash(st: MoveState) {
    return (
      st !== MoveState.Dash && st !== MoveState.Vault && st !== MoveState.WallRun && st !== MoveState.Dead
    );
  }

  // ----- cuts ---------------------------------------------------------------------------------
  private startCut(ctx: WeaponCtx, chained: boolean) {
    const c = this.cut;
    // a fresh chain starts with the right hand and the first stroke; a quick press carries on
    const fresh = c.serial === 0 || (!chained && this.idleT >= CHAIN_RESET);
    c.n = fresh ? 0 : c.n + 1;
    const flurry = this.flurry;
    c.hand = handOf(c.n);
    c.flurry = flurry;
    c.stroke = strokeOf(c.n, flurry);
    c.t = 0;
    c.serial++;
    this.phase = 'cut';
    this.buffered = false;
    this.hitEnemies.length = 0;
    this.hitObjects.length = 0;
    const pl = ctx.player;
    ctx.sim.events.emit('weaponUse', {
      weapon: 'fangs',
      move: flurry ? 'flurry' : 'cut',
      air: !pl.grounded && pl.state !== MoveState.WallRun,
    });
    // weapon power-ups (Forward Wave, Blade Burst) answer one pair of cuts like one sword swing
    if (c.n % 2 === 0) ctx.sim.evo?.weaponSlash();
  }

  /** Air cuts keep height: downward speed is held off while the blade cuts. */
  private hang(ctx: WeaponCtx, dt: number) {
    if (this.hangUsed >= AIR_HANG) return;
    const v = ctx.player.vel;
    if (v.y < 0) v.y = 0;
    this.hangUsed += dt;
  }

  /** Sweep one hand's blade over this tick's slice of the cutting window (as the sword does). */
  private sweep(ctx: WeaponCtx, t0: number, t1: number) {
    const c = this.cut,
      pl = ctx.player,
      sim = ctx.sim;
    const b0 = toWorld(fangDir(c.stroke, c.hand, t0, _d0), pl, _d0);
    const b1 = toWorld(fangDir(c.stroke, c.hand, t1, _d1), pl, _d1);
    let nx = b0[1] * b1[2] - b0[2] * b1[1],
      ny = b0[2] * b1[0] - b0[0] * b1[2],
      nz = b0[0] * b1[1] - b0[1] * b1[0];
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-6) return;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const span = Math.acos(Math.min(1, b0[0] * b1[0] + b0[1] * b1[1] + b0[2] * b1[2]));
    let tx = b1[0] - b0[0],
      ty = b1[1] - b0[1],
      tz = b1[2] - b0[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const ex = pl.pos.x,
      ey = pl.pos.y + pl.height - 0.16,
      ez = pl.pos.z;
    // the sword's reach modifiers (speed lead, Energy Blade) carry over to whatever is held
    const reach = FANG_REACH + sim.sword.reachAdd;
    const inSweep = (x: number, y: number, z: number, r: number) => {
      let dx = x - ex,
        dy = y - ey,
        dz = z - ez;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > reach + r || dist < 0.05) return false;
      dx /= dist;
      dy /= dist;
      dz /= dist;
      const ar = Math.asin(Math.min(1, r / dist));
      const off = dx * nx + dy * ny + dz * nz;
      if (Math.abs(off) > Math.sin(Math.min(1.5, BAND + ar))) return false;
      const px = dx - nx * off,
        py = dy - ny * off,
        pz = dz - nz * off;
      const cx = b0[1] * pz - b0[2] * py,
        cy = b0[2] * px - b0[0] * pz,
        cz = b0[0] * py - b0[1] * px;
      const ang = Math.atan2(cx * nx + cy * ny + cz * nz, b0[0] * px + b0[1] * py + b0[2] * pz);
      return ang >= -ar && ang <= span + ar;
    };
    const combat = ctx.combat;
    const es = combat.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive || this.hitEnemies.includes(e.id)) continue;
      for (let zi = 0; zi < e.zones.length; zi++) {
        const z = e.zones[zi];
        if (!inSweep(z.x, z.y, z.z, z.r)) continue;
        this.hitEnemies.push(e.id);
        const cls = c.flurry ? 'flurry' : 'cut';
        this.strikeEnemy(ctx, e, zi, cls, ex, ey, ez, tx, ty, tz);
        break;
      }
    }
    const bs = sim.data.breakables;
    for (let i = 0; i < bs.length; i++) {
      if (this.hitObjects.includes(i)) continue;
      const tg = sim.targetOf(i);
      if (!tg || !inSweep(tg.x, tg.y, tg.z, tg.r)) continue;
      this.hitObjects.push(i);
      this.cutObject(ctx, i, nx, ny, nz, tx, ty, tz, c.stroke.power);
    }
  }

  /** One blow on an enemy. Returns how it went (a copy of the parts the Crossfall needs). */
  private strikeEnemy(
    ctx: WeaponCtx,
    e: Enemy,
    zone: number,
    move: 'cut' | 'flurry' | 'cross',
    fx: number,
    fy: number,
    fz: number,
    dx: number,
    dy: number,
    dz: number,
  ) {
    const combat = ctx.combat;
    const cls = fangClass(e.kind);
    // armour turns it aside: all of it, or only from the front
    const armoured = cls === 'armour' || (cls === 'front' && combat.frontal(e, fx, fz, 1.2));
    const b = this.blow;
    b.by = 'fangs';
    b.damage = armoured ? 0 : FANG_DAMAGE[cls === 'light' ? 'light' : 'heavy'][move];
    b.heavy = false;
    b.pierce = false;
    b.guardDamage = 0;
    b.knock = 0;
    b.zone = zone;
    b.fx = fx;
    b.fy = fy;
    b.fz = fz;
    b.dx = dx;
    b.dy = dy;
    b.dz = dz;
    const at = e.zones[zone] ?? e.zones[0];
    const ax = at ? at.x : e.pos.x,
      ay = at ? at.y : e.pos.y + e.def.hitY,
      az = at ? at.z : e.pos.z;
    const r = combat.strike(e, b);
    const blocked = r.blocked,
      killed = r.killed;
    if (blocked || armoured)
      ctx.sim.events.emit('glance', {
        weapon: 'fangs',
        on: blocked ? 'shield' : 'armour',
        at: { x: ax, y: ay, z: az },
        dir: { x: dx, y: dy, z: dz },
        enemy: e.id,
        index: -1,
      });
    return { glanced: blocked || armoured, killed };
  }

  /** The blade meets a breakable: wood, glass and energy break; stone and metal glance off. */
  private cutObject(
    ctx: WeaponCtx,
    i: number,
    nx: number,
    ny: number,
    nz: number,
    tx: number,
    ty: number,
    tz: number,
    power: number,
  ) {
    const sim = ctx.sim;
    const kind = sim.data.breakables[i].kind;
    const mat = BREAKABLE_SPECS[kind].mat;
    if (FANG_CUTS[mat]) {
      const h = this.swordHit;
      h.target = i;
      h.nx = nx;
      h.ny = ny;
      h.nz = nz;
      h.tx = tx;
      h.ty = ty;
      h.tz = tz;
      h.power = power;
      sim.cutObject(i, 'sword', h, 'fangs'); // ch1-polish: counted as the Fangs', not the sword's
      return;
    }
    const tg = sim.targetOf(i);
    sim.events.emit('glance', {
      weapon: 'fangs',
      on: mat === 'metal' ? 'metal' : 'stone',
      at: { x: tg?.x ?? 0, y: tg?.y ?? 0, z: tg?.z ?? 0 },
      dir: { x: tx, y: ty, z: tz },
      enemy: 0,
      index: i,
    });
  }

  // ----- Crossfall ------------------------------------------------------------------------------
  private startCross(ctx: WeaponCtx) {
    const pl = ctx.player,
      combat = ctx.combat;
    const air = !pl.grounded;
    // the view's forward, flat
    const fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    const t = findTarget(combat, pl.pos.x, pl.pos.y, pl.pos.z, fx, fz);
    const x = this.cross;
    let dist: number;
    if (t) {
      let dx = t.pos.x - pl.pos.x,
        dy = t.pos.y - pl.pos.y,
        dz = t.pos.z - pl.pos.z;
      const flat = Math.hypot(dx, dz) || 1;
      // on the ground a target at about the same height is dashed at level
      if (!air && Math.abs(dy) < 0.8) dy = 0;
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l;
      dy /= l;
      dz /= l;
      x.dx = dx;
      x.dy = dy;
      x.dz = dz;
      x.target = t.id;
      x.passT = flat / CROSS.speed;
      dist = flat + CROSS.through;
    } else {
      // nothing in front: straight ahead, along the look in the air
      toWorld([0, 0, -1], pl, _fw);
      if (!air || _fw[1] > 0) _fw[1] = air ? Math.min(_fw[1], 0.25) : 0;
      const l = Math.hypot(_fw[0], _fw[1], _fw[2]) || 1;
      x.dx = _fw[0] / l || fx;
      x.dy = _fw[1] / l;
      x.dz = _fw[2] / l || fz;
      x.target = 0;
      dist = CROSS.free;
      x.passT = (dist * 0.6) / CROSS.speed;
    }
    x.dur = Math.min(CROSS.maxTime, Math.max(CROSS.minTime, dist / CROSS.speed));
    x.passT = Math.min(x.passT, x.dur);
    x.t = 0;
    x.serial++;
    x.struck = x.killed = x.glanced = false;
    this.phase = 'cross';
    this.crossQueued = false;
    this.preSpeed = pl.speed;
    this.hitEnemies.length = 0;
    this.hitObjects.length = 0;
    ctx.sim.events.emit('weaponUse', { weapon: 'fangs', move: 'crossfall', air });
    ctx.sim.evo?.weaponSlash();
    this.drive(ctx);
  }

  private drive(ctx: WeaponCtx) {
    const v = ctx.player.vel,
      x = this.cross;
    v.x = x.dx * CROSS.speed;
    v.y = x.dy * CROSS.speed;
    v.z = x.dz * CROSS.speed;
  }

  private tickCross(ctx: WeaponCtx, dt: number) {
    const x = this.cross,
      pl = ctx.player,
      sim = ctx.sim,
      combat = ctx.combat;
    x.t += dt;
    // the X-cut: everything the body passes through
    const cx = pl.pos.x,
      cy = pl.pos.y + pl.height * 0.55,
      cz = pl.pos.z;
    const es = combat.enemies;
    for (let i = 0; i < es.length && !x.glanced; i++) {
      const e = es[i];
      if (!e.alive || this.hitEnemies.includes(e.id)) continue;
      const zn = e.zones[0];
      const ex = zn ? zn.x : e.pos.x,
        ey = zn ? zn.y : e.pos.y + e.def.hitY,
        ez = zn ? zn.z : e.pos.z;
      const reach = e.def.radius + CROSS.hit;
      const dy = Math.max(0, Math.abs(ey - cy) - e.def.height * 0.5);
      if (Math.hypot(ex - cx, ez - cz) > reach || dy > 0.6) continue;
      this.hitEnemies.push(e.id);
      // the blow comes from where the runner stands as it reaches it: a shield facing the dash stops
      // it. Its direction (what the view throws the pieces along) is the X's shear, out to the side
      // and down, so a defeat does not burst along the runner's own path.
      const hl = Math.hypot(x.dx, x.dz) || 1;
      const sd = (e.id & 1) === 0 ? 1 : -1;
      const r = this.strikeEnemy(
        ctx,
        e,
        0,
        'cross',
        cx,
        pl.pos.y + pl.height - 0.16,
        cz,
        (-x.dz / hl) * sd * 0.8,
        -0.6,
        (x.dx / hl) * sd * 0.8,
      );
      x.struck = true;
      if (r.killed) x.killed = true;
      if (r.glanced) x.glanced = true;
    }
    if (x.glanced) {
      // off a raised guard: thrown back a step, and the dash is over
      const v = pl.vel;
      const hl = Math.hypot(x.dx, x.dz) || 1;
      v.x = (-x.dx / hl) * CROSS.recoil;
      v.z = (-x.dz / hl) * CROSS.recoil;
      if (v.y < 0) v.y = 0;
      this.endCross(false);
      return;
    }
    const bs = sim.data.breakables;
    for (let i = 0; i < bs.length; i++) {
      if (this.hitObjects.includes(i)) continue;
      const tg = sim.targetOf(i);
      if (!tg || Math.hypot(tg.x - cx, tg.y - cy, tg.z - cz) > tg.r + CROSS.hit) continue;
      this.hitObjects.push(i);
      // the X: a cut across the dash, one blade each way
      this.cutObject(ctx, i, -x.dz, 0, x.dx, x.dx, x.dy, x.dz, 0.8);
    }
    if (x.t >= x.dur) {
      // carry the speed out of it: at least as fast as it came in
      const v = pl.vel;
      const hl = Math.hypot(x.dx, x.dz) || 1;
      const out = Math.max(this.preSpeed, CROSS.exit);
      v.x = (x.dx / hl) * out;
      v.z = (x.dz / hl) * out;
      v.y = pl.grounded ? 0 : Math.max(0, x.dy * out * 0.3);
      this.endCross(true);
      return;
    }
    this.drive(ctx);
  }

  private endCross(clean: boolean) {
    const x = this.cross;
    // a kill refunds it at once
    this.crossCd = x.killed ? 0 : CROSS.cooldown;
    this.phase = 'idle';
    this.idleT = 9;
    // one pressed during a dash that killed starts on the next tick
    this.crossQueued = clean && x.killed && this.crossQueued;
  }
}

/** Angular half-width of a fang's cutting band (a little narrower than the sword's 0.4). */
const BAND = 0.34;

/** The enemy a Crossfall goes for: alive, in range, inside the cone ahead; nearest and straightest first. */
export function findTarget(
  combat: CombatSim,
  x: number,
  y: number,
  z: number,
  fx: number,
  fz: number,
): Enemy | null {
  let best: Enemy | null = null,
    score = Infinity;
  for (const e of combat.enemies) {
    if (!e.alive) continue;
    const dx = e.pos.x - x,
      dz = e.pos.z - z;
    const d = Math.hypot(dx, dz);
    if (d > CROSS.range || d < 0.2 || Math.abs(e.pos.y - y) > 4) continue;
    const c = (dx * fx + dz * fz) / d;
    const ang = Math.acos(Math.min(1, Math.max(-1, c)));
    if (ang > CROSS.cone) continue;
    const s = d * (1 + ang * 2);
    if (s < score) {
      score = s;
      best = e;
    }
  }
  return best;
}

registerWeapon('fangs', () => new FangsWeapon());

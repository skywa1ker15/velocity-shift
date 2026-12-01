/**
 * One enemy: the published state (the contract's EnemyState) plus what the simulation needs to
 * move it. It holds no decisions of its own: the framework (Combat.ts) runs the phases every kind
 * shares, and the kind (combat/kinds/*) decides what to do while engaged.
 *
 * Ground enemies walk their fight's floors; flyers steer inside its air box. Everything here is
 * allocation-free per tick.
 */
import type {
  AttackReach,
  BossState,
  EnemyKind,
  EnemyPhase,
  EnemySpawn,
  EnemyState,
} from '../campaign/contract';
import { angleDelta } from '../core/math';
import type { Arena } from './Arena';
import type { TokenKind } from './config';
import type { Fight } from './Fight';
import { reachOfAttack, type EnemyKindDef, type HitZone } from './types';

const _p = { x: 0, z: 0, hit: false };
const _s = { x: 0, z: 0 };

export class Enemy implements EnemyState {
  // ----- published (EnemyState) ---------------------------------------------------------------
  id = 0;
  kind: EnemyKind;
  elite = false;
  fight = '';
  readonly pos = { x: 0, y: 0, z: 0 };
  readonly prevPos = { x: 0, y: 0, z: 0 };
  readonly vel = { x: 0, y: 0, z: 0 };
  readonly aim = { x: 0, y: 0, z: 0 };
  yaw = 0;
  phase: EnemyPhase = 'idle';
  phaseT = 0;
  phaseDur = 0;
  attack = '';
  health = 1;
  maxHealth = 1;
  guard = 1;
  alive = true;
  guardUp = false;
  hop = 0;
  age = 0;
  stage = 0;
  // bosses: a boss's published state (null on ordinary enemies).
  boss: BossState | null = null;
  /** The ground the attack being wound up or delivered covers (null otherwise): the real numbers. */
  get reach(): AttackReach | null {
    if (!this.attack) return null;
    const a = this.def.attacks[this.attack];
    return a ? reachOfAttack(this.def, a) : null;
  }

  // ----- simulation only ----------------------------------------------------------------------
  readonly def: EnemyKindDef;
  readonly owner: Fight;
  readonly spawn: EnemySpawn;
  wave = 0;
  /** Floor index in the fight's arena (-1: none). */
  floor = -1;
  /** Standing off the floors (a ledge, a plinth): it jumps down when it first has to move. */
  perched = false;
  /** Knows about the runner. */
  aware = false;
  /** Within the thinking budget this tick. */
  thinking = true;
  /** Fairness token held, and since when it has wanted one (-1: not waiting). */
  token: TokenKind | '' = '';
  wantSince = -1;
  wantKind: TokenKind | '' = '';
  wantTick = -9;
  attackCd = 0;
  guardPts = 0;
  poise = 0;
  /** Seconds it cannot be staggered (just back on its feet), and how many staggers came close together. */
  staggerGuard = 0;
  staggerChain = 0;
  staggerFade = 0;
  /** Knockback velocity (decays). */
  kbx = 0;
  kbz = 0;
  /** The velocity the kind asked for this tick. */
  wishX = 0;
  wishY = 0;
  wishZ = 0;
  /** A floor edge (or the air box) held it back last tick. */
  blocked = false;
  /** The current attack has already connected, or been spent. */
  hitDone = false;
  shoveCd = 0;
  readonly home = { x: 0, y: 0, z: 0, yaw: 0 };
  readonly zones: HitZone[] = [];
  /** Seeded, per enemy. */
  rng: () => number;
  /** Scratch for the kind (orbit direction, timers, counters). */
  dir = 1;
  t0 = 0;
  t1 = 0;
  n0 = 0;
  // chapter 2 (maren): more scratch for a kind's own think (the Lancer's second shot, the Skimmer's strafe)
  n2 = 0;
  t2 = 0;
  // ch1b: the defended target it is going for (-1: the runner), whether the attack being made is on
  // that target, and the patrol point it is walking to (-1: not chosen yet). See combat/defence.ts.
  siege = -1;
  siegeAtk = false;
  n1 = -1;
  // the jump across a link, or down from a perch
  private hx0 = 0;
  private hy0 = 0;
  private hz0 = 0;
  private hx1 = 0;
  private hy1 = 0;
  private hz1 = 0;
  private hopDur = 0;
  private hopH = 0;
  private hopTo = -1;

  constructor(def: EnemyKindDef, owner: Fight, spawn: EnemySpawn, rng: () => number) {
    this.def = def;
    this.kind = def.kind;
    this.owner = owner;
    this.spawn = spawn;
    this.rng = rng;
  }

  /** Unit forward in XZ (yaw 0 faces -Z, as for the runner). */
  get fx() {
    return -Math.sin(this.yaw);
  }
  get fz() {
    return -Math.cos(this.yaw);
  }

  /** Turn toward a yaw at `rate` rad/s. Returns the angle still to go. */
  turnTo(yaw: number, rate: number, dt: number): number {
    const d = angleDelta(this.yaw, yaw);
    const m = rate * dt;
    this.yaw += d > m ? m : d < -m ? -m : d;
    return Math.abs(d) - m;
  }
  /** Turn to face a point. */
  face(x: number, z: number, rate: number, dt: number): number {
    const dx = x - this.pos.x,
      dz = z - this.pos.z;
    if (dx * dx + dz * dz < 1e-6) return 0;
    return this.turnTo(Math.atan2(-dx, -dz), rate, dt);
  }
  /** Angle between the facing and a point (radians, 0..π). */
  angleTo(x: number, z: number): number {
    const dx = x - this.pos.x,
      dz = z - this.pos.z;
    const l = Math.hypot(dx, dz);
    if (l < 0.05) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (dx * this.fx + dz * this.fz) / l)));
  }

  /** Ask for a velocity (m/s). */
  wish(x: number, z: number, y = 0) {
    this.wishX = x;
    this.wishY = y;
    this.wishZ = z;
  }

  /**
   * Head for a point on floor `goalFloor` at `speed`: straight there on the same floor, otherwise
   * through the portal or across the jump link that leads toward it.
   */
  moveTo(arena: Arena, gx: number, gz: number, goalFloor: number, speed: number) {
    if (this.hop > 0 || this.floor < 0) return;
    if (this.perched) {
      // off the floors: jump down to the nearest floor point first
      arena.clamp(this.floor, this.pos.x, this.pos.z, this.def.radius, _p);
      this.startHop(_p.x, arena.floors[this.floor].y, _p.z, this.floor);
      return;
    }
    let tx = gx,
      tz = gz;
    if (goalFloor >= 0 && goalFloor !== this.floor) {
      const ed = arena.route(this.floor, goalFloor);
      if (!ed) {
        // no way there: as near as this floor allows
        arena.clamp(this.floor, gx, gz, this.def.radius, _p);
        tx = _p.x;
        tz = _p.z;
      } else {
        tx = ed.ax;
        tz = ed.az;
        const near = Math.hypot(tx - this.pos.x, tz - this.pos.z);
        if (ed.jump) {
          if (near < 0.35) {
            this.startHop(ed.bx, ed.by, ed.bz, ed.to);
            return;
          }
        } else if (near < 0.25 || arena.depth(ed.to, this.pos.x, this.pos.z) >= this.def.radius) {
          this.floor = ed.to;
        }
      }
    }
    // round any cover in the way (the fight's obstacles; floors themselves have no holes)
    if (arena.steer(this.floor, this.pos.x, this.pos.z, tx, tz, this.def.radius, _s)) {
      tx = _s.x;
      tz = _s.z;
    }
    const dx = tx - this.pos.x,
      dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.03) {
      this.wishX = this.wishZ = 0;
      return;
    }
    // ease in over the last stretch so it does not overshoot and jitter
    const v = Math.min(speed, d * 10) / d;
    this.wishX = dx * v;
    this.wishZ = dz * v;
  }

  /** Jump to a point on floor `to` (a link, or down from a perch). */
  startHop(x: number, y: number, z: number, to: number) {
    this.hx0 = this.pos.x;
    this.hy0 = this.pos.y;
    this.hz0 = this.pos.z;
    this.hx1 = x;
    this.hy1 = y;
    this.hz1 = z;
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    this.hopDur = Math.min(0.95, 0.38 + d * 0.05 + Math.abs(y - this.pos.y) * 0.04);
    this.hopH = 0.7 + d * 0.12;
    this.hopTo = to;
    this.hop = 1e-4;
    this.perched = false;
    this.wishX = this.wishZ = 0;
    if (d > 0.05) this.yaw = Math.atan2(-(x - this.pos.x), -(z - this.pos.z));
  }

  /** Advance the body one tick: the jump in progress, or the wish velocity plus knockback. */
  step(arena: Arena, dt: number) {
    const p = this.pos,
      v = this.vel;
    if (this.hop > 0) {
      const k = Math.min(1, this.hop + dt / this.hopDur);
      const nx = this.hx0 + (this.hx1 - this.hx0) * k,
        nz = this.hz0 + (this.hz1 - this.hz0) * k,
        ny = this.hy0 + (this.hy1 - this.hy0) * k + 4 * this.hopH * k * (1 - k);
      v.x = (nx - p.x) / dt;
      v.y = (ny - p.y) / dt;
      v.z = (nz - p.z) / dt;
      p.x = nx;
      p.y = ny;
      p.z = nz;
      if (k >= 1) {
        this.hop = 0;
        this.floor = this.hopTo;
        v.x = v.y = v.z = 0;
      } else this.hop = k;
      return;
    }
    const a = this.def.accel * dt;
    let dx = this.wishX - v.x,
      dz = this.wishZ - v.z;
    const air = this.def.mover === 'air';
    let dy = air ? this.wishY - v.y : 0;
    const dl = Math.hypot(dx, dy, dz);
    if (dl > a) {
      const s = a / dl;
      dx *= s;
      dy *= s;
      dz *= s;
    }
    v.x += dx;
    v.z += dz;
    p.x += (v.x + this.kbx) * dt;
    p.z += (v.z + this.kbz) * dt;
    const damp = Math.max(0, 1 - 7 * dt);
    this.kbx *= damp;
    this.kbz *= damp;
    if (air) {
      v.y += dy;
      p.y += v.y * dt;
    } else if (this.floor >= 0 && !this.perched) {
      // settle onto the floor's height (floors of one level may differ a little)
      const fy = arena.floors[this.floor].y;
      const m = 6 * dt;
      v.y = 0;
      p.y += fy - p.y > m ? m : fy - p.y < -m ? -m : fy - p.y;
    }
  }

  /** Keep the body where its kind may be: on the floors, or inside the air box. */
  confine(arena: Arena) {
    if (this.hop > 0 || this.perched) return;
    if (this.def.mover === 'air') {
      this.blocked = arena.confineAir(this.pos, this.def.radius);
      return;
    }
    if (this.floor < 0) return;
    this.floor = arena.confine(this.floor, this.pos.x, this.pos.z, this.def.radius, _p);
    this.pos.x = _p.x;
    this.pos.z = _p.z;
    this.blocked = _p.hit;
    // cover is solid: out of it to the nearest side (and that counts as being held back)
    if (arena.pushOut(this.floor, this.pos.x, this.pos.z, this.def.radius, _s)) {
      this.pos.x = _s.x;
      this.pos.z = _s.z;
      this.blocked = true;
    }
  }

  /** Move the hit zones with the body. */
  placeZones() {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      // right = (cos, 0, -sin), forward = (-sin, 0, -cos)
      z.x = this.pos.x + c * z.ox - s * z.oz;
      z.y = this.pos.y + z.oy;
      z.z = this.pos.z - s * z.ox - c * z.oz;
    }
  }

  /** Add a hit zone (offset in the enemy's own frame: right, up, forward). Call from `onSpawn`. */
  addZone(tag: string, ox: number, oy: number, oz: number, r: number): HitZone {
    const z: HitZone = { x: 0, y: 0, z: 0, r, ox, oy, oz, tag, slot: -1 };
    this.zones.push(z);
    return z;
  }
}

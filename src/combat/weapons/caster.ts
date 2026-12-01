/**
 * Weapon 2, the Arc Caster (docs/campaign/04): an energy sidearm whose eight-charge cell refills as
 * you run.
 *
 * PRIMARY. A bolt: instant, along the view, to the nearest thing it can see inside a narrow aim
 * cone (an enemy's hit zone, or a breakable that energy breaks). One charge each, a short cooldown.
 * Light enemies take a full hit, everything else half; armour and raised shields turn it aside.
 *
 * SPECIAL: ARC (alternate attack, held). Hold to charge (`ARC.charge` seconds), release to fire for
 * `ARC.cost` charges: a heavier bolt at the aimed target that then chains to up to `ARC.chain` more
 * enemies near it, each jump to the nearest one not yet struck; with no target in the cone it
 * pierces instead, striking everything along the view's line up to the first wall.
 *
 * THE CELL. `CELL` charges. It refills all the time, faster the faster the runner moves (on the
 * rack too: a weapon put away keeps charging). Speed is the ammunition.
 *
 * Deterministic: no random numbers, no wall clock. What the presentation draws (the bolt's line,
 * the arc's jumps) is published in `last`, with a serial that changes per shot.
 */
import type { EnemyKind } from '../../campaign/contract';
import { BREAKABLE_SPECS } from '../../gameplay/breakables';
import { Slash, type SwordHit } from '../../gameplay/Sword';
import { MoveState, type InputFrame } from '../../movement/types';
import type { Enemy } from '../Enemy';
import { newBlow } from '../types';
import { registerWeapon, type Weapon, type WeaponCtx } from '../Weapon';
import { SIM_DT } from '../../core/loop';

// ----- numbers ---------------------------------------------------------------------------------
/** Charges in a full cell. */
export const CELL = 8;
/** Charges a second: at rest, and added at full speed (`FAST` m/s and over, horizontal). */
export const RECHARGE = { rest: 0.35, run: 1.45 };
const SLOW = 3,
  FAST = 12;
/** The bolt: reach (m), aim cone (radians, added to a target's own size), cooldown (s), damage. */
export const BOLT = { range: 42, aim: 0.07, cooldown: 0.16, light: 1, heavy: 0.5 } as const;
/** The Arc: seconds to charge, charges it costs, jumps, jump reach (m), pierce half-width (m), damage. */
export const ARC = { charge: 0.55, cost: 3, chain: 3, jump: 7.5, pierce: 0.7, first: 2, chained: 1 } as const;
/** What breaks under a bolt. */
export const CASTER_BREAKS = { wood: false, glass: true, energy: true, stone: false, metal: false } as const;

export type CasterClass = 'light' | 'heavy' | 'armour' | 'front';
const CLASS: Partial<Record<EnemyKind, CasterClass>> = {
  stalker: 'light',
  lancer: 'light',
  skimmer: 'light',
  skitter: 'light',
  tinker: 'light',
  turret: 'light',
  bloomcaster: 'light',
  null: 'light',
  echo: 'light',
  seedling: 'light',
  bulwark: 'front',
  mason: 'heavy',
  forgehand: 'armour',
  anvil: 'armour',
};
export const casterClass = (k: EnemyKind): CasterClass => CLASS[k] ?? 'heavy';

/** One shot as the presentation draws it: where it left, every point it struck in order, and how. */
export interface CasterShot {
  serial: number;
  kind: 'bolt' | 'arc';
  from: [number, number, number];
  /** The points it went to: the first is where the bolt ended (a hit, a wall or its full reach). */
  to: [number, number, number][];
  /** It struck something (an enemy or an object), and whether anything turned it aside. */
  hit: boolean;
  glanced: boolean;
}

const _ray = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };

export class CasterWeapon implements Weapon {
  readonly id = 'caster' as const;
  /** Charges in the cell (0..CELL, fractional while it refills). */
  charges = CELL;
  /** Seconds before the next bolt. */
  cooldown = 0;
  /** 0..1 how far the Arc is charged while alt is held (0 when not charging). */
  charge = 0;
  /** The last shot, for the presentation. */
  readonly last: CasterShot = {
    serial: 0,
    kind: 'bolt',
    from: [0, 0, 0],
    to: [],
    hit: false,
    glanced: false,
  };
  private holding = false;
  private readonly blow = newBlow();
  private readonly swordHit: SwordHit = {
    target: -1,
    nx: 0,
    ny: 1,
    nz: 0,
    tx: 1,
    ty: 0,
    tz: 0,
    kind: Slash.Horizontal,
    power: 0.6,
  } as SwordHit;
  private readonly struck: number[] = [];

  get busy() {
    return this.holding;
  }

  tick(inp: InputFrame, ctx: WeaponCtx) {
    this.refill(ctx);
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - SIM_DT);
    // the Arc: held to charge, released to fire (a release before it is full is dropped)
    if (inp.altHeld && this.charges >= ARC.cost) {
      this.holding = true;
      this.charge = Math.min(1, this.charge + SIM_DT / ARC.charge);
    } else if (this.holding) {
      if (this.charge >= 1) this.arc(ctx);
      this.holding = false;
      this.charge = 0;
    }
    if (!this.holding && inp.attackPressed && this.cooldown <= 0 && this.charges >= 1) this.bolt(ctx);
  }

  idle(ctx: WeaponCtx) {
    this.refill(ctx);
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - SIM_DT);
  }

  holster() {
    this.holding = false;
    this.charge = 0;
  }

  reset() {
    this.charges = CELL;
    this.cooldown = 0;
    this.holding = false;
    this.charge = 0;
  }

  /** The cell refills with the runner's horizontal speed. */
  private refill(ctx: WeaponCtx) {
    if (this.charges >= CELL) return;
    const v = ctx.player.vel;
    const sp = Math.hypot(v.x, v.z);
    const k = Math.min(1, Math.max(0, (sp - SLOW) / (FAST - SLOW)));
    this.charges = Math.min(CELL, this.charges + (RECHARGE.rest + RECHARGE.run * k) * SIM_DT);
  }

  // ----- aiming (pure reads of the world) ---------------------------------------------------------
  private eye(ctx: WeaponCtx) {
    const pl = ctx.player;
    const cp = Math.cos(pl.pitch);
    return {
      x: pl.pos.x,
      y: pl.pos.y + pl.height - 0.16,
      z: pl.pos.z,
      dx: -Math.sin(pl.yaw) * cp,
      dy: Math.sin(pl.pitch),
      dz: -Math.cos(pl.yaw) * cp,
    };
  }

  /** Nothing solid between the eye and this point. */
  private clear(ctx: WeaponCtx, ex: number, ey: number, ez: number, x: number, y: number, z: number) {
    const dx = x - ex,
      dy = y - ey,
      dz = z - ez;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.3) return true;
    return !ctx.sim.physics.raycast(ex, ey, ez, dx / d, dy / d, dz / d, d - 0.4, _ray);
  }

  /** The best target in the aim cone: an enemy zone or a breakable, the one nearest the view's centre. */
  private aim(ctx: WeaponCtx, eye: ReturnType<CasterWeapon['eye']>) {
    let best: {
      e: Enemy | null;
      zone: number;
      obj: number;
      x: number;
      y: number;
      z: number;
      d: number;
    } | null = null;
    let bestAng = Infinity;
    const consider = (
      e: Enemy | null,
      zone: number,
      obj: number,
      x: number,
      y: number,
      z: number,
      r: number,
    ) => {
      const dx = x - eye.x,
        dy = y - eye.y,
        dz = z - eye.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > BOLT.range || d < 0.2) return;
      const cos = (dx * eye.dx + dy * eye.dy + dz * eye.dz) / d;
      const ang = Math.acos(Math.min(1, Math.max(-1, cos)));
      if (ang > BOLT.aim + Math.atan(r / d) || ang >= bestAng) return;
      if (!this.clear(ctx, eye.x, eye.y, eye.z, x, y, z)) return;
      bestAng = ang;
      best = { e, zone, obj, x, y, z, d };
    };
    const es = ctx.combat.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      for (let zi = 0; zi < e.zones.length; zi++)
        consider(e, zi, -1, e.zones[zi].x, e.zones[zi].y, e.zones[zi].z, e.zones[zi].r);
    }
    const bs = ctx.sim.data.breakables;
    for (let i = 0; i < bs.length; i++) {
      const tg = ctx.sim.targetOf(i);
      if (tg) consider(null, -1, i, tg.x, tg.y, tg.z, tg.r);
    }
    return best as {
      e: Enemy | null;
      zone: number;
      obj: number;
      x: number;
      y: number;
      z: number;
      d: number;
    } | null;
  }

  /** Where the view's line ends: the first wall, or full reach. */
  private reachEnd(ctx: WeaponCtx, eye: ReturnType<CasterWeapon['eye']>): [number, number, number] {
    let len: number = BOLT.range;
    if (ctx.sim.physics.raycast(eye.x, eye.y, eye.z, eye.dx, eye.dy, eye.dz, BOLT.range, _ray))
      len = _ray.dist;
    return [eye.x + eye.dx * len, eye.y + eye.dy * len, eye.z + eye.dz * len];
  }

  // ----- striking ---------------------------------------------------------------------------------
  /** One blow on an enemy; true if it was turned aside. */
  private hitEnemy(
    ctx: WeaponCtx,
    e: Enemy,
    zone: number,
    damage: number,
    fx: number,
    fy: number,
    fz: number,
  ) {
    const combat = ctx.combat;
    const cls = casterClass(e.kind);
    const armoured = cls === 'armour' || (cls === 'front' && combat.frontal(e, fx, fz, 1.2));
    const at = e.zones[zone] ?? e.zones[0];
    const ax = at ? at.x : e.pos.x,
      ay = at ? at.y : e.pos.y + e.def.hitY,
      az = at ? at.z : e.pos.z;
    let dx = ax - fx,
      dy = ay - fy,
      dz = az - fz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    const b = this.blow;
    b.by = 'caster';
    b.damage = armoured ? 0 : cls === 'light' ? damage : damage * 0.5;
    b.heavy = false;
    b.pierce = false;
    b.guardDamage = 0;
    b.knock = 0;
    b.zone = Math.max(0, zone);
    b.fx = fx;
    b.fy = fy;
    b.fz = fz;
    b.dx = dx;
    b.dy = dy;
    b.dz = dz;
    const r = combat.strike(e, b);
    const glanced = r.blocked || armoured;
    if (glanced)
      ctx.sim.events.emit('glance', {
        weapon: 'caster',
        on: r.blocked ? 'shield' : 'armour',
        at: { x: ax, y: ay, z: az },
        dir: { x: dx, y: dy, z: dz },
        enemy: e.id,
        index: -1,
      });
    return glanced;
  }

  /** A bolt meets a breakable: glass and energy break; the rest turn it aside. */
  private hitObject(ctx: WeaponCtx, i: number, dx: number, dy: number, dz: number) {
    const sim = ctx.sim;
    const mat = BREAKABLE_SPECS[sim.data.breakables[i].kind].mat;
    if (CASTER_BREAKS[mat]) {
      const h = this.swordHit;
      h.target = i;
      h.nx = -dz;
      h.ny = 0;
      h.nz = dx;
      h.tx = dx;
      h.ty = dy;
      h.tz = dz;
      h.power = 0.6;
      sim.cutObject(i, 'sword', h, 'caster');
      return false;
    }
    const tg = sim.targetOf(i);
    sim.events.emit('glance', {
      weapon: 'caster',
      on: mat === 'metal' ? 'metal' : 'stone',
      at: { x: tg?.x ?? 0, y: tg?.y ?? 0, z: tg?.z ?? 0 },
      dir: { x: dx, y: dy, z: dz },
      enemy: 0,
      index: i,
    });
    return true;
  }

  private begin(kind: 'bolt' | 'arc', eye: ReturnType<CasterWeapon['eye']>) {
    const s = this.last;
    s.serial++;
    s.kind = kind;
    s.from[0] = eye.x;
    s.from[1] = eye.y - 0.25;
    s.from[2] = eye.z;
    s.to.length = 0;
    s.hit = false;
    s.glanced = false;
  }

  private bolt(ctx: WeaponCtx) {
    const eye = this.eye(ctx);
    this.charges -= 1;
    this.cooldown = BOLT.cooldown;
    this.begin('bolt', eye);
    const pl = ctx.player;
    ctx.sim.events.emit('weaponUse', {
      weapon: 'caster',
      move: 'bolt',
      air: !pl.grounded && pl.state !== MoveState.WallRun,
    });
    const t = this.aim(ctx, eye);
    if (!t) {
      this.last.to.push(this.reachEnd(ctx, eye));
      return;
    }
    this.last.to.push([t.x, t.y, t.z]);
    this.last.hit = true;
    if (t.e) this.last.glanced = this.hitEnemy(ctx, t.e, t.zone, BOLT.light, eye.x, eye.y, eye.z);
    else this.last.glanced = this.hitObject(ctx, t.obj, eye.dx, eye.dy, eye.dz);
  }

  private arc(ctx: WeaponCtx) {
    const eye = this.eye(ctx);
    this.charges -= ARC.cost;
    this.cooldown = BOLT.cooldown * 2;
    this.begin('arc', eye);
    const pl = ctx.player;
    ctx.sim.events.emit('weaponUse', {
      weapon: 'caster',
      move: 'arc',
      air: !pl.grounded && pl.state !== MoveState.WallRun,
    });
    const t = this.aim(ctx, eye);
    this.struck.length = 0;
    const es = ctx.combat.enemies;
    if (t && t.e) {
      // the first strike, then jumps to the nearest enemy not yet struck
      this.last.to.push([t.x, t.y, t.z]);
      this.last.hit = true;
      this.struck.push(t.e.id);
      this.last.glanced = this.hitEnemy(ctx, t.e, t.zone, ARC.first, eye.x, eye.y, eye.z);
      let fx = t.x,
        fy = t.y,
        fz = t.z;
      for (let j = 0; j < ARC.chain; j++) {
        let next: Enemy | null = null,
          nd: number = ARC.jump;
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (!e.alive || this.struck.includes(e.id)) continue;
          const z0 = e.zones[0];
          const x = z0 ? z0.x : e.pos.x,
            y = z0 ? z0.y : e.pos.y + e.def.hitY,
            z = z0 ? z0.z : e.pos.z;
          const d = Math.hypot(x - fx, y - fy, z - fz);
          if (d < nd && this.clear(ctx, fx, fy, fz, x, y, z)) {
            nd = d;
            next = e;
          }
        }
        if (!next) break;
        const z0 = next.zones[0];
        const x = z0 ? z0.x : next.pos.x,
          y = z0 ? z0.y : next.pos.y + next.def.hitY,
          z = z0 ? z0.z : next.pos.z;
        this.struck.push(next.id);
        this.hitEnemy(ctx, next, 0, ARC.chained, fx, fy, fz);
        this.last.to.push([x, y, z]);
        fx = x;
        fy = y;
        fz = z;
      }
      return;
    }
    if (t && t.obj >= 0) {
      this.last.to.push([t.x, t.y, t.z]);
      this.last.hit = true;
      this.last.glanced = this.hitObject(ctx, t.obj, eye.dx, eye.dy, eye.dz);
      return;
    }
    // no target: it pierces along the line to the first wall
    const end = this.reachEnd(ctx, eye);
    const len = Math.hypot(end[0] - eye.x, end[1] - eye.y, end[2] - eye.z);
    this.last.to.push(end);
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      for (let zi = 0; zi < e.zones.length; zi++) {
        const zn = e.zones[zi];
        const rx = zn.x - eye.x,
          ry = zn.y - eye.y,
          rz = zn.z - eye.z;
        const along = rx * eye.dx + ry * eye.dy + rz * eye.dz;
        if (along < 0 || along > len) continue;
        const off = Math.hypot(rx - eye.dx * along, ry - eye.dy * along, rz - eye.dz * along);
        if (off > ARC.pierce + zn.r) continue;
        this.last.hit = true;
        this.hitEnemy(ctx, e, zi, ARC.first, eye.x, eye.y, eye.z);
        break;
      }
    }
  }
}

registerWeapon('caster', () => new CasterWeapon());

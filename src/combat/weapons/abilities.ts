/**
 * Weapons 4 to 6, the generated chapters' Keystones (docs/campaign/04): each one a special ability
 * the runner carries through every run once it is assembled.
 *
 *  - The Lash (chapter 4): a chain blade. A long, narrow lash that reaches 6 m and drags what it
 *    hits toward you; its special throws the runner forward along the chain (a grapple dash).
 *  - The Gauntlets (chapter 5): fast, short punches; the special tears a rift round the runner that
 *    blasts everything near away (a ring that breaks what stands in it).
 *  - The Line (chapter 6): the runner's own path as a ribbon. Its strike is a dash through the
 *    enemies ahead (they take the hit as you pass); its special is the Line Burst: a pulse that
 *    stops gravity for a moment (the runner floats on, light, for 2.5 s).
 *
 * One small class, configured per weapon; deterministic (no random numbers, no wall clock).
 */
import { BREAKABLE_SPECS } from '../../gameplay/breakables';
import { Slash, type SwordHit } from '../../gameplay/Sword';
import { SIM_DT } from '../../core/loop';
import type { WeaponId } from '../../campaign/contract';
import type { InputFrame } from '../../movement/types';
import type { Enemy } from '../Enemy';
import { newBlow } from '../types';
import { registerWeapon, type Weapon, type WeaponCtx } from '../Weapon';

interface Cfg {
  id: WeaponId;
  /** Strike: wind-up and recovery (s), reach (m), half-arc (rad), damage, knockback (negative pulls). */
  windup: number;
  recover: number;
  reach: number;
  arc: number;
  damage: number;
  knock: number;
  heavy: boolean;
  /** The strike also carries the runner forward at this speed (m/s; 0: stands). */
  lunge: number;
  /** Special: 'grapple' (thrown forward), 'rift' (ring blast), 'float' (gravity off a moment). */
  special: 'grapple' | 'rift' | 'float';
  cooldown: number;
}

const CFG: Record<'lash' | 'gauntlets' | 'line', Cfg> = {
  lash: {
    id: 'lash',
    windup: 0.14,
    recover: 0.28,
    reach: 6,
    arc: 0.35,
    damage: 2,
    knock: -6,
    heavy: false,
    lunge: 0,
    special: 'grapple',
    cooldown: 1.2,
  },
  gauntlets: {
    id: 'gauntlets',
    windup: 0.06,
    recover: 0.16,
    reach: 2.4,
    arc: 0.7,
    damage: 1,
    knock: 4,
    heavy: false,
    lunge: 3,
    special: 'rift',
    cooldown: 2,
  },
  line: {
    id: 'line',
    windup: 0.05,
    recover: 0.3,
    reach: 3,
    arc: 0.9,
    damage: 2,
    knock: 5,
    heavy: true,
    lunge: 20,
    special: 'float',
    cooldown: 4,
  },
};

export type AbilityMove = 'strike' | 'grapple' | 'rift' | 'float';

export class AbilityWeapon implements Weapon {
  readonly id: WeaponId;
  phase: 'ready' | 'windup' | 'recover' = 'ready';
  phaseT = 0;
  cooldown = 0;
  /** Seconds of float left (the Line's special). */
  floatT = 0;
  readonly last = {
    serial: 0,
    move: 'strike' as AbilityMove,
    at: [0, 0, 0] as [number, number, number],
    hits: 0,
  };
  private readonly blow = newBlow();
  private readonly hit = {
    target: -1,
    nx: 0,
    ny: 1,
    nz: 0,
    tx: 1,
    ty: 0,
    tz: 0,
    kind: Slash.Horizontal,
    power: 1,
  } as SwordHit;

  constructor(private readonly c: Cfg) {
    this.id = c.id;
  }

  get busy() {
    return this.phase !== 'ready';
  }

  tick(inp: InputFrame, ctx: WeaponCtx) {
    this.idle(ctx);
    this.phaseT += SIM_DT;
    const pl = ctx.player;
    if (this.phase === 'ready') {
      if (inp.altPressed && this.cooldown <= 0) {
        this.special(ctx);
        this.cooldown = this.c.cooldown;
      } else if (inp.attackPressed) {
        this.phase = 'windup';
        this.phaseT = 0;
        ctx.sim.events.emit('weaponUse', { weapon: this.c.id, move: 'strike', air: !pl.grounded } as never);
      }
    } else if (this.phase === 'windup' && this.phaseT >= this.c.windup) {
      this.strike(ctx);
      this.phase = 'recover';
      this.phaseT = 0;
    } else if (this.phase === 'recover' && this.phaseT >= this.c.recover) {
      this.phase = 'ready';
      this.phaseT = 0;
    }
  }

  idle(ctx?: WeaponCtx) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - SIM_DT);
    if (this.floatT > 0 && ctx) {
      this.floatT = Math.max(0, this.floatT - SIM_DT);
      // the Line Burst: gravity held off (the fall is caught every tick while it lasts)
      const pl = ctx.player;
      if (pl.vel.y < 0.5) pl.vel.y = Math.max(pl.vel.y, 0.5);
    }
  }

  holster() {
    this.phase = 'ready';
  }

  reset() {
    this.phase = 'ready';
    this.cooldown = 0;
    this.floatT = 0;
  }

  private fwd(ctx: WeaponCtx): [number, number] {
    const y = ctx.player.yaw;
    return [-Math.sin(y), -Math.cos(y)];
  }

  private inArc(ctx: WeaponCtx, x: number, z: number, reach: number, arc: number, r = 0) {
    const pl = ctx.player;
    const dx = x - pl.pos.x,
      dz = z - pl.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + r) return false;
    if (d < 0.6 + r) return true;
    const [fx, fz] = this.fwd(ctx);
    const cos = (dx * fx + dz * fz) / d;
    return Math.acos(Math.min(1, Math.max(-1, cos))) <= arc + Math.atan(r / d);
  }

  private hitEnemy(ctx: WeaponCtx, e: Enemy, damage: number, knock: number, heavy: boolean) {
    const pl = ctx.player,
      b = this.blow;
    let dx = e.pos.x - pl.pos.x,
      dz = e.pos.z - pl.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    b.by = this.c.id as never;
    b.damage = damage;
    b.heavy = heavy;
    b.pierce = false;
    b.guardDamage = 1;
    b.knock = Math.abs(knock);
    b.zone = 0;
    b.fx = pl.pos.x;
    b.fy = pl.pos.y + 1;
    b.fz = pl.pos.z;
    // a negative knockback pulls toward the runner
    const s = knock < 0 ? -1 : 1;
    b.dx = dx * s;
    b.dy = 0;
    b.dz = dz * s;
    ctx.combat.strike(e, b);
  }

  private sweep(ctx: WeaponCtx, reach: number, arc: number, damage: number, knock: number, heavy: boolean) {
    const pl = ctx.player;
    let hits = 0;
    for (const e of ctx.combat.enemies.slice()) {
      if (!e.alive) continue;
      if (Math.abs(e.pos.y + e.def.hitY - (pl.pos.y + 1)) > e.def.height / 2 + 1.6) continue;
      if (!this.inArc(ctx, e.pos.x, e.pos.z, reach, arc, e.def.radius)) continue;
      this.hitEnemy(ctx, e, damage, knock, heavy);
      hits++;
    }
    const sim = ctx.sim,
      bs = sim.data.breakables;
    for (let i = 0; i < bs.length; i++) {
      const tg = sim.targetOf(i);
      if (!tg || !BREAKABLE_SPECS[bs[i].kind]) continue;
      if (Math.abs(tg.y - (pl.pos.y + 1)) > 2.6) continue;
      if (!this.inArc(ctx, tg.x, tg.z, reach, arc, tg.r)) continue;
      const [fx, fz] = this.fwd(ctx);
      const h = this.hit;
      h.target = i;
      h.tx = fx;
      h.ty = 0;
      h.tz = fz;
      h.nx = -fz;
      h.ny = 0;
      h.nz = fx;
      sim.cutObject(i, 'sword', h, this.c.id as never);
    }
    return hits;
  }

  private publish(move: AbilityMove, ctx: WeaponCtx, hits: number) {
    const pl = ctx.player;
    this.last.serial++;
    this.last.move = move;
    this.last.at = [pl.pos.x, pl.pos.y, pl.pos.z];
    this.last.hits = hits;
  }

  private strike(ctx: WeaponCtx) {
    const c = this.c;
    if (c.lunge > 0) {
      const [fx, fz] = this.fwd(ctx);
      ctx.player.launch(fx * c.lunge, Math.max(0, ctx.player.vel.y), fz * c.lunge, false);
    }
    const hits = this.sweep(ctx, c.reach + (c.lunge > 10 ? 2 : 0), c.arc, c.damage, c.knock, c.heavy);
    this.publish('strike', ctx, hits);
  }

  private special(ctx: WeaponCtx) {
    const c = this.c,
      pl = ctx.player;
    const [fx, fz] = this.fwd(ctx);
    let hits = 0;
    if (c.special === 'grapple') {
      // along the chain: thrown forward and a little up, lashing what is ahead
      pl.launch(fx * 22, 7, fz * 22, false);
      hits = this.sweep(ctx, 7, 0.4, 2, -3, false);
    } else if (c.special === 'rift') {
      hits = ctx.combat.damageArea(pl.pos.x, pl.pos.y + 1, pl.pos.z, 6.5, {
        by: c.id as never,
        damage: 3,
        heavy: true,
        pierce: false,
        knock: 12,
      });
      this.sweep(ctx, 6.5, Math.PI, 0, 0, false);
    } else {
      this.floatT = 2.5;
      pl.launch(fx * 4, 6, fz * 4, false);
    }
    ctx.sim.events.emit('weaponUse', { weapon: c.id, move: c.special, air: !pl.grounded } as never);
    this.publish(c.special, ctx, hits);
  }
}

registerWeapon('lash', () => new AbilityWeapon(CFG.lash));
registerWeapon('gauntlets', () => new AbilityWeapon(CFG.gauntlets));
registerWeapon('line', () => new AbilityWeapon(CFG.line));

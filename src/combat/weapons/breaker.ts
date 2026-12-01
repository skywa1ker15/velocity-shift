/**
 * Weapon 3, the Breaker (docs/campaign/04): chapter 3 (emberlock). A two-handed maul whose wide,
 * slow swings stagger, knock back and break structures.
 *
 * PRIMARY. A swing: a wind-up (`SWING.windup`), then the head comes round through a wide arc in
 * front of the runner (`SWING.arc` either side of the view, `SWING.reach` metres). Every enemy in
 * the arc takes a heavy blow (it gets through a raised guard, staggers and knocks back); a
 * Forgehand takes it full on its plate. Every breakable in the arc breaks, stone and metal too.
 * Then a recovery before the next. Committed from the wind-up to the end of the recovery.
 *
 * SPECIAL: SLAM (alternate attack). In the air: the runner drives down (`SLAM.drop` m/s) and on
 * landing a shockwave rings out (`SLAM.radius`), striking every enemy in it. On the ground: an
 * uppercut, a heavy blow in front that throws the runner up (`UPPER.lift` m/s) with the maul. A
 * cooldown (`SLAM.cooldown`) between specials.
 *
 * Deterministic: no random numbers, no wall clock. What the presentation draws (the swing's arc,
 * the shockwave's ring, the uppercut) is published in `last`, with a serial that changes per move.
 */
import { BREAKABLE_SPECS } from '../../gameplay/breakables';
import { Slash, type SwordHit } from '../../gameplay/Sword';
import { SIM_DT } from '../../core/loop';
import { MoveState, type InputFrame } from '../../movement/types';
import type { Enemy } from '../Enemy';
import { newBlow } from '../types';
import { registerWeapon, type Weapon, type WeaponCtx } from '../Weapon';

// ----- numbers ---------------------------------------------------------------------------------
/** The swing: seconds of wind-up and recovery, reach (m), half-arc (rad), damage, knockback. */
export const SWING = { windup: 0.3, recover: 0.42, reach: 3.4, arc: 1.05, damage: 3, knock: 7 } as const;
/** The air slam: drop speed (m/s), the shockwave's radius (m), damage, and the special's cooldown (s). */
export const SLAM = { drop: 30, radius: 5.5, damage: 2, knock: 9, cooldown: 1.1 } as const;
/** The ground uppercut: reach (m), half-arc (rad), damage, and the runner's launch (m/s up). */
export const UPPER = { reach: 3, arc: 0.7, damage: 2, lift: 13 } as const;

export type BreakerMove = 'swing' | 'slam' | 'upper';
/** One move as the presentation draws it. */
export interface BreakerMoveFx {
  serial: number;
  move: BreakerMove;
  /** Where it struck (the runner's feet for a slam, the arc's middle for a swing or uppercut). */
  at: [number, number, number];
  /** The view's yaw when it struck. */
  yaw: number;
  /** Enemies it reached; breakables it broke. */
  hits: number;
  broke: number;
}

type Phase = 'ready' | 'windup' | 'recover' | 'dropping';

export class BreakerWeapon implements Weapon {
  readonly id = 'breaker' as const;
  phase: Phase = 'ready';
  /** Seconds into the phase. */
  phaseT = 0;
  /** Seconds before the next special. */
  cooldown = 0;
  /** The last move, for the presentation. */
  readonly last: BreakerMoveFx = { serial: 0, move: 'swing', at: [0, 0, 0], yaw: 0, hits: 0, broke: 0 };
  private readonly blow = newBlow();
  private readonly hit: SwordHit = {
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

  get busy() {
    return this.phase !== 'ready';
  }

  tick(inp: InputFrame, ctx: WeaponCtx) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - SIM_DT);
    const pl = ctx.player;
    const air = !pl.grounded && pl.state !== MoveState.WallRun;
    this.phaseT += SIM_DT;
    switch (this.phase) {
      case 'ready':
        if (inp.altPressed && this.cooldown <= 0) {
          if (air) {
            // the slam: drive down; the shockwave comes on landing
            this.set('dropping');
            pl.launch(0, -SLAM.drop, 0, false);
            ctx.sim.events.emit('weaponUse', { weapon: 'breaker', move: 'slam', air: true });
          } else this.uppercut(ctx);
          this.cooldown = SLAM.cooldown;
        } else if (inp.attackPressed) {
          this.set('windup');
          ctx.sim.events.emit('weaponUse', { weapon: 'breaker', move: 'swing', air });
        }
        break;
      case 'windup':
        if (this.phaseT >= SWING.windup) {
          this.swing(ctx);
          this.set('recover');
        }
        break;
      case 'recover':
        if (this.phaseT >= SWING.recover) this.set('ready');
        break;
      case 'dropping':
        // lands (or is caught by a wall or the end of the drop): the shockwave
        if (pl.grounded || pl.state === MoveState.WallRun || this.phaseT > 2.5) {
          this.shockwave(ctx);
          this.set('recover');
        }
        break;
    }
  }

  idle() {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - SIM_DT);
  }

  holster() {
    this.set('ready');
  }

  reset() {
    this.set('ready');
    this.cooldown = 0;
  }

  private set(p: Phase) {
    this.phase = p;
    this.phaseT = 0;
  }

  private publish(
    move: BreakerMove,
    x: number,
    y: number,
    z: number,
    yaw: number,
    hits: number,
    broke: number,
  ) {
    const s = this.last;
    s.serial++;
    s.move = move;
    s.at[0] = x;
    s.at[1] = y;
    s.at[2] = z;
    s.yaw = yaw;
    s.hits = hits;
    s.broke = broke;
  }

  /** Is (x, z) within `reach` of the runner and `arc` of the view's heading? */
  private inArc(ctx: WeaponCtx, x: number, z: number, reach: number, arc: number, r = 0) {
    const pl = ctx.player;
    const dx = x - pl.pos.x,
      dz = z - pl.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + r) return false;
    if (d < 0.6 + r) return true;
    const fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    const cos = (dx * fx + dz * fz) / d;
    return Math.acos(Math.min(1, Math.max(-1, cos))) <= arc + Math.atan(r / d);
  }

  /** A heavy blow on one enemy from the runner. */
  private strike(ctx: WeaponCtx, e: Enemy, damage: number, knock: number, lift = 0) {
    const pl = ctx.player;
    const b = this.blow;
    const ax = e.pos.x,
      az = e.pos.z;
    let dx = ax - pl.pos.x,
      dy = lift,
      dz = az - pl.pos.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    b.by = 'breaker';
    b.damage = damage;
    b.heavy = true;
    b.pierce = false;
    b.guardDamage = 2;
    b.knock = knock;
    b.zone = 0;
    b.fx = pl.pos.x;
    b.fy = pl.pos.y + 1;
    b.fz = pl.pos.z;
    b.dx = dx;
    b.dy = dy;
    b.dz = dz;
    ctx.combat.strike(e, b);
  }

  /** Break every breakable in the arc: the maul breaks anything (stone and metal too). */
  private breakArc(ctx: WeaponCtx, reach: number, arc: number) {
    const sim = ctx.sim,
      pl = ctx.player;
    const bs = sim.data.breakables;
    let n = 0;
    for (let i = 0; i < bs.length; i++) {
      const tg = sim.targetOf(i);
      if (!tg || !BREAKABLE_SPECS[bs[i].kind]) continue;
      if (Math.abs(tg.y - (pl.pos.y + 1)) > 2.6) continue;
      if (!this.inArc(ctx, tg.x, tg.z, reach, arc, tg.r)) continue;
      const h = this.hit;
      h.target = i;
      h.tx = -Math.sin(pl.yaw);
      h.ty = 0;
      h.tz = -Math.cos(pl.yaw);
      h.nx = -h.tz;
      h.ny = 0;
      h.nz = h.tx;
      sim.cutObject(i, 'sword', h, 'breaker');
      n++;
    }
    return n;
  }

  private swing(ctx: WeaponCtx) {
    const pl = ctx.player;
    let hits = 0;
    const es = ctx.combat.enemies.slice();
    for (const e of es) {
      if (!e.alive) continue;
      if (Math.abs(e.pos.y + e.def.hitY - (pl.pos.y + 1)) > e.def.height / 2 + 1.6) continue;
      if (!this.inArc(ctx, e.pos.x, e.pos.z, SWING.reach, SWING.arc, e.def.radius)) continue;
      this.strike(ctx, e, SWING.damage, SWING.knock);
      hits++;
    }
    const broke = this.breakArc(ctx, SWING.reach, SWING.arc);
    const fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    this.publish('swing', pl.pos.x + fx * 2, pl.pos.y + 1, pl.pos.z + fz * 2, pl.yaw, hits, broke);
  }

  private uppercut(ctx: WeaponCtx) {
    const pl = ctx.player;
    let hits = 0;
    const es = ctx.combat.enemies.slice();
    for (const e of es) {
      if (!e.alive) continue;
      if (Math.abs(e.pos.y + e.def.hitY - (pl.pos.y + 1)) > e.def.height / 2 + 1.6) continue;
      if (!this.inArc(ctx, e.pos.x, e.pos.z, UPPER.reach, UPPER.arc, e.def.radius)) continue;
      this.strike(ctx, e, UPPER.damage, 2, 1.5);
      hits++;
    }
    const broke = this.breakArc(ctx, UPPER.reach, UPPER.arc);
    pl.launch(0, UPPER.lift, 0, false);
    ctx.sim.events.emit('weaponUse', { weapon: 'breaker', move: 'upper', air: false });
    const fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    this.publish('upper', pl.pos.x + fx * 1.5, pl.pos.y + 1, pl.pos.z + fz * 1.5, pl.yaw, hits, broke);
    this.set('recover');
  }

  private shockwave(ctx: WeaponCtx) {
    const pl = ctx.player;
    const x = pl.pos.x,
      y = pl.pos.y,
      z = pl.pos.z;
    const hits = ctx.combat.damageArea(x, y + 1, z, SLAM.radius, {
      by: 'breaker',
      damage: SLAM.damage,
      heavy: true,
      pierce: false,
      knock: SLAM.knock,
    });
    // the ring breaks what stands in it, all the way round
    const broke = this.breakArc(ctx, SLAM.radius, Math.PI);
    this.publish('slam', x, y, z, pl.yaw, hits, broke);
  }
}

registerWeapon('breaker', () => new BreakerWeapon());

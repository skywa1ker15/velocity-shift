/**
 * Waypoint-following autopilot.
 *
 * Used by the automated level tests ("can the main line still be completed?") and to calibrate
 * medal times. It plays through the real simulation with ordinary inputs — it has no special
 * powers — so if the bot can finish a level, the route physically works.
 */
import { angleDelta } from '../core/math';
import { emptyInput, MoveState, type InputFrame, type RayHit } from '../movement/types';
import { Mover, Rail } from '../entities/Entities';
import type { Simulation } from './Simulation';
import type { BotPoint } from '../levels/types';
import type { Risk } from '../endless/kinds';
import { breakableCentre } from './breakables';
import { movementConfig } from '../movement/movementConfig';

const _d = { x: 0, y: 0, z: 0 };
const _a = { x: 0, y: 0, z: 0 };
const _b = { x: 0, y: 0, z: 0 };
const _c = { x: 0, y: 0, z: 0 };

export class Bot {
  index = 0;
  private inp: InputFrame = emptyInput();
  private sliding = false;
  private queue: string[] = [];
  private wait = 0;
  private waitingForGround = false;
  private deferred = '';
  private waitAhead = 0;
  /** 'g': hold here until the next telegraphing crusher ahead has just lifted (what a player would do). */
  private gating = false;
  private deaths = 0;
  /** Spring trimming (see step): where the runner left the ground, and whether this jump is done. */
  private takeoffY = 0;
  private trimmed = true;
  /** Carried by a rail, or in the air since. */
  private railed = false;
  private hit = {} as RayHit;
  stuckTicks = 0;
  /** Swing at breakables within reach ahead (demo / visual tests; never changes the route). */
  autoSlash = false;

  /** The line it follows: the course's own, or its variant through the risky door. */
  private pts: readonly BotPoint[];
  private toDoor: Risk = 'safe';

  constructor(private sim: Simulation) {
    this.inp.yaw = sim.meta.spawn.yaw;
    this.pts = sim.data.bot;
  }

  /** The door to leave an endless sector by (the safe one unless asked). */
  get door(): Risk {
    return this.toDoor;
  }
  set door(d: Risk) {
    if (d === this.toDoor) return;
    this.toDoor = d;
    const all = this.sim.data.bot;
    this.pts = d === 'risky' ? all.map((q) => (q.risky ? { ...q, p: q.risky } : q)) : all;
  }

  /** Pick the waypoint to resume from after a respawn. */
  private resync() {
    const pts = this.pts;
    const p = this.sim.player.pos;
    let best = 0,
      bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].p[0] - p.x, pts[i].p[2] - p.z) + Math.abs(pts[i].p[1] - p.y) * 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    this.index = Math.min(pts.length - 1, best + 1);
    this.queue.length = 0;
    this.sliding = false;
    this.wait = 0;
    this.waitingForGround = false;
    this.deferred = '';
    this.railed = false;
    this.gating = false;
  }

  step(): InputFrame {
    const out = this.stepMove();
    out.attackPressed = this.autoSlash && this.wantsSlash();
    return out;
  }

  private wantsSlash(): boolean {
    const sim = this.sim,
      pl = sim.player;
    if (sim.dead || sim.sword.attacking) return false;
    const bs = sim.data.breakables;
    const fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    // aim for the moment the blade's reach meets the object, given how fast we close on it
    const lead = Math.max(0, pl.speed) * 0.12;
    for (let i = 0; i < bs.length; i++) {
      // nothing that is not there, and no mechanisms (seals, chains, conduits): cutting those is a
      // choice that changes the course, not something the line brushes past
      const k = bs[i].kind;
      if (
        sim.broken[i] ||
        !sim.breakPresent[i] ||
        k === 'glass' ||
        k === 'wall' ||
        k === 'chain' ||
        k === 'conduit'
      )
        continue;
      const c = breakableCentre(bs[i]);
      const dx = c.x - pl.pos.x,
        dy = c.y - (pl.pos.y + pl.height - 0.16),
        dz = c.z - pl.pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 2.6 + lead || d < 0.6) continue;
      if ((dx * fx + dz * fz) / Math.max(0.01, Math.hypot(dx, dz)) > 0.55) return true;
    }
    return false;
  }

  private stepMove(): InputFrame {
    const sim = this.sim,
      pl = sim.player,
      inp = this.inp,
      pts = this.pts;
    inp.jumpPressed = inp.dashPressed = inp.slidePressed = false;
    if (sim.stats.deaths !== this.deaths && !sim.dead) {
      this.deaths = sim.stats.deaths;
      this.resync();
    }
    if (sim.dead || this.index >= pts.length) {
      inp.moveZ = this.index >= pts.length ? 1 : 0;
      return inp;
    }
    const pt = pts[this.index];
    // steer in the player's own gravity frame (identical to world XZ when gravity points down)
    inp.yaw += sim.gravity.takeYawFix();
    _d.x = pt.p[0] - pl.pos.x;
    _d.y = pt.p[1] - pl.pos.y;
    _d.z = pt.p[2] - pl.pos.z;
    // "ahead" along the line being run (courses turn, so not simply +Z)
    const wl = Math.hypot(_d.x, _d.z) || 1,
      wfx = _d.x / wl,
      wfz = _d.z / wl;
    const ahead = (q: { x: number; z: number }) => (q.x - pl.pos.x) * wfx + (q.z - pl.pos.z) * wfz;
    const dl = pl.toLocal(_d, _d);
    const dx = dl.x,
      dz = dl.z;
    const dist = Math.hypot(dx, dz);
    let targetYaw = Math.atan2(-dx, -dz);
    // `line`: a take-off on a line of small platforms (stepping stones). Steering at
    // the take-off point from off the line, then jumping, carries the sideways step into the air and
    // the next landing is further off (it grows stone by stone). Aim at the landing beyond it instead,
    // so the take-off is along the jump (the take-off still counts once it is passed)
    const nx = pts[this.index + 1];
    if (nx && pl.grounded && pt.act?.split('+').includes('line')) {
      _d.x = nx.p[0] - pl.pos.x;
      _d.y = nx.p[1] - pl.pos.y;
      _d.z = nx.p[2] - pl.pos.z;
      const nl = pl.toLocal(_d, _d);
      targetYaw = Math.atan2(-nl.x, -nl.z);
    }
    // turn quickly but not instantly (a human-like 12 rad/s)
    const dy = angleDelta(inp.yaw, targetYaw);
    inp.yaw += Math.max(-0.1, Math.min(0.1, dy));
    inp.pitch = 0;
    inp.moveZ = 1;
    inp.moveX = 0;
    inp.sprint = true;
    inp.jumpHeld = true;
    // Evolve's Spring (and the Skybound power-up) jumps higher, and so further: the routes are laid
    // out for the plain jump (a run can carry Spring in, and a Spring jump overshoots a short step or
    // a stepping stone). Like a player who knows the course, let go of the jump as soon as it is as
    // high as a plain one would go (once per take-off: never a double jump)
    if (pl.grounded) {
      this.takeoffY = pl.pos.y;
      this.trimmed = false;
    } else if (pl.state === MoveState.WallRun) {
      this.trimmed = true; // (a wall jump is left alone)
    } else if (
      !this.trimmed &&
      ((sim.evo?.levels.spring ?? 0) > 0 || (sim.evo?.power.sky ?? 0) > 0) &&
      pl.upSpeed > 0
    ) {
      const g = movementConfig.gravity * pl.gravityScale;
      // (never lower than the point it is jumping for needs: up a high step, the whole Spring is used)
      const need = pts[this.index] ? pts[this.index].p[1] - this.takeoffY + 0.6 : 0;
      const plain = Math.max(need, movementConfig.jumpVelocity ** 2 / (2 * g));
      // (letting go halves the rise speed: what is left of the rise is then v² / 8g)
      if (pl.pos.y - this.takeoffY + pl.upSpeed ** 2 / (8 * g) >= plain) {
        // (and only if the shorter jump still carries to that point: a slow take-off, stepping off
        // a turning dish, needs all the air it can get)
        const tgt = pts[this.index];
        let carries = true;
        if (tgt) {
          const apex = this.takeoffY + plain;
          const fall = Math.max(0, apex - tgt.p[1]);
          const air = pl.upSpeed / 2 / g + Math.sqrt((2 * fall) / (g * movementConfig.fallMultiplier));
          const h = Math.hypot(pl.vel.x, pl.vel.z);
          const far = Math.hypot(tgt.p[0] - pl.pos.x, tgt.p[2] - pl.pos.z) - (tgt.r ?? 1.1);
          carries = h * air >= far + 0.5;
        }
        if (carries) inp.jumpHeld = false;
        this.trimmed = true;
      }
    } else if (pl.upSpeed <= 0) this.trimmed = true;

    if (this.gating) {
      let next: Mover | undefined;
      for (const e of sim.entities)
        if (
          e instanceof Mover &&
          e.present &&
          e.def.telegraph &&
          ahead(e.p) > 0 &&
          (!next || ahead(e.p) < ahead(next.p))
        )
          next = e;
      const rest = next ? (next.def.rest ?? next.def.pause ?? 0) : 0;
      if (next && !(next.atRest && next.restLeft > rest - 0.1)) {
        inp.moveZ = 0;
        return inp;
      }
      this.gating = false;
    }

    if (this.waitingForGround) {
      const n = pts[Math.min(pts.length - 1, this.index + this.waitAhead)];
      const ok = sim.physics.raycast(n.p[0], n.p[1] + 0.45, n.p[2], 0, -1, 0, 0.9, this.hit);
      if (!ok) {
        inp.moveZ = 0;
        return inp;
      }
      this.waitingForGround = false;
      const deferred = this.deferred;
      this.deferred = '';
      if (deferred) this.perform(deferred);
    }

    // queued timed actions (double jump at apex, dash after jump…)
    if (this.queue.length) {
      const a = this.queue[0];
      if (this.wait > 0) this.wait--;
      else if (a === 'J2') {
        if (pl.upSpeed < 1.5 && !pl.grounded) {
          inp.jumpPressed = true;
          this.queue.shift();
          this.wait = 10;
        } else if (pl.grounded && pl.airTime === 0 && this.wait === 0) {
          // landed before the double jump was needed
          this.queue.shift();
        }
      } else if (a === 'HOP') {
        // across to the rail beside this one (still in the air from the last hop: once it is caught)
        const rail = pl.carrier instanceof Rail ? pl.carrier.def : null;
        if (rail?.across) {
          const [sx, , sz] = rail.across.step;
          inp.jumpPressed = true;
          inp.moveX = Math.sign(sx * Math.cos(inp.yaw) - sz * Math.sin(inp.yaw));
          this.queue.shift();
        } else if (pl.grounded) this.queue.shift();
      } else if (a === 'D') {
        inp.dashPressed = true;
        this.queue.shift();
        this.wait = 6;
      } else if (a === 'DA') {
        // dash near the apex
        if (pl.upSpeed < 2 || pl.state === MoveState.WallRun) {
          inp.dashPressed = true;
          this.queue.shift();
        }
      } else if (a === 'WJ') {
        if (pl.state === MoveState.WallRun) {
          inp.jumpPressed = true;
          this.queue.shift();
          this.wait = 8;
        } else if (pl.grounded) this.queue.shift();
      }
    }

    const reach = pt.r ?? 1.1;
    // on a rail, and in the air off one, a point left behind is done with (a fast hop flies past it)
    if (pl.state === MoveState.Rail) this.railed = true;
    else if (pl.grounded) this.railed = false;
    const behind = this.railed && wfx * pl.vel.x + wfz * pl.vel.z < 0;
    if (dist < reach || behind || this.passed(this.index)) {
      const act = pt.act ?? '';
      const toks = act.split('+');
      if (toks.includes('w') || toks.includes('w2')) {
        // wait here until there is ground under the next point ('w') or the one after it ('w2'),
        // then do the rest of the tokens (e.g. 'w+j')
        this.waitingForGround = true;
        this.waitAhead = toks.includes('w2') ? 1 : 0;
        this.deferred = toks.filter((t) => t !== 'w' && t !== 'w2').join('+');
      } else this.perform(act);
      this.index++;
      this.stuckTicks = 0;
    } else {
      this.stuckTicks++;
    }
    // (stopped dead against something: a player would try to slide under it)
    inp.slideHeld = this.sliding || (this.stuckTicks > 40 && pl.grounded && pl.speed < 0.5);
    if (this.sliding && pl.grounded && pl.state !== MoveState.Slide && pl.speed > 5) inp.slidePressed = true;
    return inp;
  }

  private perform(act: string) {
    const inp = this.inp,
      pl = this.sim.player;
    for (const tok of act.split('+')) {
      switch (tok) {
        case 'j':
          inp.jumpPressed = true;
          break;
        case 'hop':
          this.queue.push('HOP');
          break;
        case 'jj':
          inp.jumpPressed = true;
          this.queue.push('J2');
          this.wait = 8;
          break;
        case 'd':
          if (this.queue.length) this.queue.push('D');
          else if (inp.jumpPressed) {
            this.queue.push('DA');
            this.wait = 8;
          } else inp.dashPressed = true;
          break;
        case 's':
          this.sliding = true;
          inp.slidePressed = true;
          break;
        case 'u':
          this.sliding = false;
          break;
        case 'g':
          this.gating = true;
          break;
        case 'wj':
          if (pl.state === MoveState.WallRun) inp.jumpPressed = true;
          else this.queue.push('WJ');
          break;
      }
    }
  }

  /** True once the player has gone past waypoint i along the line from the previous one. */
  private passed(i: number): boolean {
    if (i === 0) return false;
    const pl = this.sim.player;
    const A = this.pts[i - 1].p,
      B = this.pts[i].p;
    // compare in the player's gravity frame (the identity when gravity points down)
    const a = pl.toLocal({ x: A[0], y: A[1], z: A[2] }, _a),
      b = pl.toLocal({ x: B[0], y: B[1], z: B[2] }, _b),
      p = pl.toLocal(pl.pos, _c);
    const sx = b.x - a.x,
      sz = b.z - a.z;
    const l2 = sx * sx + sz * sz;
    if (l2 < 0.01) return true;
    const t = ((p.x - a.x) * sx + (p.z - a.z) * sz) / l2;
    const lateral = Math.abs((p.x - a.x) * sz - (p.z - a.z) * sx) / Math.sqrt(l2);
    return t > 1 && lateral < 3 && Math.abs(p.y - b.y) < 5;
  }
}

export interface BotResult {
  finished: boolean;
  time: number;
  deaths: number;
  ticks: number;
  lastIndex: number;
  pos: [number, number, number];
}

/** Run the bot through a level until it finishes or `maxSeconds` of simulated time pass. */
export function runBot(sim: Simulation, maxSeconds = 600, onTick?: (tick: number) => void): BotResult {
  const bot = new Bot(sim);
  const max = Math.round(maxSeconds * 120);
  let t = 0;
  for (; t < max && !sim.stats.finished; t++) {
    sim.tick(bot.step());
    onTick?.(t);
  }
  const p = sim.player.pos;
  return {
    finished: sim.stats.finished,
    time: sim.runTime,
    deaths: sim.stats.deaths,
    ticks: t,
    lastIndex: bot.index,
    pos: [p.x, p.y, p.z],
  };
}

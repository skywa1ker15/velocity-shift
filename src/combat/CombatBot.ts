/**
 * The combat autopilot: fights through the real simulation with ordinary inputs only (look, move,
 * jump, dash, attack). It has no special powers and reads only what a player can see: where the
 * enemies are, what they are winding up, and whether a shield is raised. If it can clear a fight,
 * the fight can be cleared.
 *
 * How it plays: it picks the nearest enemy (preferring one that is staggered or recovering), keeps
 * moving around it at sword's reach and cuts when it is in the blade's sweep. When an attack is
 * being wound up along a line through it, it steps off that line, dashing if time is short. Against
 * a raised shield it attacks from the air (an aerial cut is heavy and gets through), and it backs
 * out of a bash and returns while the shield hangs low.
 *
 * `CampaignBot` joins it to the waypoint Bot: it follows the level's route, fights when a fight is
 * running, then picks the route up again.
 */
import { angleDelta } from '../core/math';
import { Bot, type BotResult } from '../gameplay/Bot';
import type { Simulation } from '../gameplay/Simulation';
import { SLASHES, SwordPhase, windupOf } from '../gameplay/Sword';
import { emptyInput, MoveState, type InputFrame } from '../movement/types';
import type { CombatSim } from './Combat';
import type { Enemy } from './Enemy';
import type { Fight } from './Fight';

/** How far it turns its view per tick (a quick but human hand), except for the flick into a dash. */
const TURN = 0.2;
/** Keep this far inside a floor's edge. */
const EDGE = 0.9;

export class CombatBot {
  readonly inp: InputFrame = emptyInput();
  /** The enemy it is fighting now. */
  target: Enemy | null = null;
  private strafe = 1;
  private dashT = 0;
  private jumpT = 0;
  private swingT = 0;

  constructor(private sim: Simulation) {
    this.inp.yaw = sim.player.yaw;
    this.inp.sprint = true;
  }

  private get combat(): CombatSim | null {
    return this.sim.combat;
  }

  /** A fight is running: there is something to fight (or a wave to wait for). */
  get engaged(): boolean {
    const cb = this.combat;
    if (!cb || this.sim.dead) return false;
    for (const f of cb.fights) if (f.state === 'active') return true;
    return false;
  }

  /** Take over from another input source: start from where the runner is looking. */
  resume() {
    this.inp.yaw = this.sim.player.yaw;
    this.inp.pitch = 0;
    this.target = null;
    this.dashT = this.jumpT = this.swingT = 0;
  }

  step(): InputFrame {
    const inp = this.inp,
      sim = this.sim,
      pl = sim.player,
      cb = this.combat;
    inp.jumpPressed = inp.dashPressed = inp.slidePressed = inp.attackPressed = inp.swordPressed = false;
    inp.jumpHeld = inp.slideHeld = false;
    inp.moveX = inp.moveZ = 0;
    inp.sprint = true;
    if (!cb || sim.dead) return inp;
    if (this.dashT > 0) this.dashT--;
    if (this.jumpT > 0) this.jumpT--;
    if (this.swingT > 0) this.swingT--;

    const p = pl.pos;
    const t = this.pick(cb);
    this.target = t;
    if (!t) {
      const f = this.nearestFight(cb);
      if (!f) this.seekFight(cb);
      // between waves: wait in the middle of the running fight
      else if (f.arena.floors.length) {
        const F = f.arena.floors[Math.max(0, f.goalFloor)];
        const dx = F.cx - p.x,
          dz = F.cz - p.z;
        if (Math.hypot(dx, dz) > 2) {
          this.look(Math.atan2(-dx, -dz), 0);
          this.move(dx, dz);
        }
      }
      return inp;
    }
    const f = t.owner;

    // ----- where the target is, and where the blade is ------------------------------------------
    const z = t.zones[0];
    const dx = t.pos.x - p.x,
      dz = t.pos.z - p.z;
    const dist = Math.hypot(dx, dz) || 1e-3;
    const eyeY = p.y + pl.height - 0.16;
    const eyeDist = Math.hypot(z.x - p.x, z.y - eyeY, z.z - p.z);
    const aimYaw = Math.atan2(-dx, -dz);
    const aimPitch = Math.atan2(z.y - eyeY, dist);

    // ----- an attack coming through here? -------------------------------------------------------
    const threat = this.threat(cb);
    if (threat) {
      this.escape(f, threat.e, threat.wide);
      const ex = this.ex,
        ez = this.ez;
      if (
        threat.urgent &&
        pl.grounded &&
        pl.dashCharges >= 1 &&
        this.dashT === 0 &&
        pl.state !== MoveState.Dash
      ) {
        // a flick of the view and a dash along it
        inp.yaw = Math.atan2(-ex, -ez);
        inp.pitch = 0;
        inp.moveZ = 1;
        inp.dashPressed = true;
        this.dashT = 40;
        return inp;
      }
      if (this.dashT > 22) {
        // still carrying the dash: keep running the same way
        inp.moveZ = 1;
        return inp;
      }
      this.look(aimYaw, aimPitch);
      this.move(ex, ez);
      this.swing(t, eyeDist, aimYaw, aimPitch);
      return inp;
    }
    if (this.dashT > 22) {
      inp.moveZ = 1;
      return inp;
    }

    // ----- approach, circle and cut ---------------------------------------------------------------
    this.look(aimYaw, aimPitch);
    const shielded = t.guardUp && cb.frontal(t, p.x, p.z, (t.def.guard?.arc ?? 0) + 0.15);
    // sword's reach from the eye, less a margin; a shielded enemy is fought from just outside its shove
    const want = shielded ? 3.0 : Math.min(2.4, 1.6 + z.r);
    let mx = 0,
      mz = 0;
    const ux = dx / dist,
      uz = dz / dist;
    if (dist > want + 0.35) {
      mx += ux;
      mz += uz;
    } else if (dist < want - 0.5) {
      mx -= ux;
      mz -= uz;
    }
    // never stand still: go round it (and change way when a floor edge is ahead)
    if (!this.inside(f, p.x - uz * this.strafe * 2.2, p.z + ux * this.strafe * 2.2))
      this.strafe = -this.strafe;
    if (dist < want + 2.5) {
      mx += -uz * this.strafe * 0.8;
      mz += ux * this.strafe * 0.8;
    }
    if (!this.inside(f, p.x + mx * 1.5, p.z + mz * 1.5)) {
      // that would leave the floor: head for the middle instead
      const F = f.arena.floors[Math.max(0, f.goalFloor)];
      if (F) {
        mx = F.cx - p.x;
        mz = F.cz - p.z;
      }
    }
    this.move(mx, mz);

    if (shielded && dist < want + 1.2 && pl.grounded && this.jumpT === 0 && !sim.sword.attacking) {
      // over the top: an aerial cut is heavy and goes through the shield
      inp.jumpPressed = true;
      this.jumpT = 70;
    }
    const airborne = !pl.grounded && pl.state !== MoveState.WallRun && pl.state !== MoveState.Vault;
    if (!shielded || airborne) this.swing(t, eyeDist, aimYaw, aimPitch);
    return inp;
  }

  private ex = 0;
  private ez = 0;
  /**
   * Which way to get out of an attack's path: off its line to the side we are already on (or the
   * other side, if that way leaves the floor); straight back out of reach for a short, wide shove.
   */
  private escape(f: Fight, th: Enemy, wide: boolean) {
    const p = this.sim.player.pos;
    const ox = p.x - th.pos.x,
      oz = p.z - th.pos.z;
    const l = Math.hypot(ox, oz) || 1;
    const bx = ox / l,
      bz = oz / l;
    // perpendicular to its line, pointing to our side of it
    const side = ox * -th.fz + oz * th.fx >= 0 ? 1 : -1;
    const sx = -th.fz * side,
      sz = th.fx * side;
    const back = this.inside(f, p.x + bx * 3, p.z + bz * 3),
      near = this.inside(f, p.x + sx * 3, p.z + sz * 3),
      far = this.inside(f, p.x - sx * 3, p.z - sz * 3);
    // pick: straight back (a wide shove), our side, the other side, straight back, our side anyway
    const pick = wide && back ? 0 : near ? 1 : far ? 2 : back ? 0 : 1;
    const x = pick === 0 ? bx : pick === 1 ? sx : -sx,
      z = pick === 0 ? bz : pick === 1 ? sz : -sz;
    this.ex = x;
    this.ez = z;
  }

  /** Press attack when the target is inside the blade's reach and in front; chain while it stays there. */
  private swing(t: Enemy, eyeDist: number, aimYaw: number, aimPitch: number) {
    const sw = this.sim.sword,
      inp = this.inp;
    if (this.swingT > 0) return;
    if (eyeDist > 2.75 + t.zones[0].r - 0.2) return;
    if (Math.abs(angleDelta(inp.yaw, aimYaw)) > 0.4 || Math.abs(inp.pitch - aimPitch) > 0.5) return;
    if (sw.phase === SwordPhase.Attack) {
      // buffer the next cut once this one is cutting
      const w = windupOf(sw.pose);
      if (sw.t < w || sw.t > w + SLASHES[sw.pose.kind].active) return;
    }
    inp.attackPressed = true;
    this.swingT = 6;
  }

  /** Turn the view toward a yaw and pitch at a hand's pace. */
  private look(yaw: number, pitch: number) {
    const inp = this.inp;
    const d = angleDelta(inp.yaw, yaw);
    inp.yaw += Math.max(-TURN, Math.min(TURN, d));
    inp.pitch += Math.max(-TURN, Math.min(TURN, pitch - inp.pitch));
  }

  /** Move along a world direction (the keys that give it for the current view). */
  private move(wx: number, wz: number) {
    const l = Math.hypot(wx, wz);
    if (l < 1e-3) return;
    const inp = this.inp;
    const sy = Math.sin(inp.yaw),
      cy = Math.cos(inp.yaw);
    // forward = (-sin, -cos), right = (cos, -sin)
    inp.moveZ = (-sy * wx - cy * wz) / l;
    inp.moveX = (cy * wx - sy * wz) / l;
  }

  /** Is the point on the fight's floors, away from their edges? (A fight without floors has no edges.) */
  private inside(f: Fight, x: number, z: number): boolean {
    const ar = f.arena;
    if (!ar.floors.length) return true;
    const y = this.sim.player.pos.y;
    for (let i = 0; i < ar.floors.length; i++)
      if (Math.abs(ar.floors[i].y - y) < 2.5 && ar.depth(i, x, z) >= EDGE) return true;
    return false;
  }

  /** With `seek` set and nothing running: walk to the nearest fight that has not been cleared. */
  seek = false;
  private seekFight(cb: CombatSim) {
    if (!this.seek) return;
    const p = this.sim.player.pos;
    let tx = 0,
      tz = 0,
      bd = Infinity;
    for (const f of cb.fights) {
      if (f.state !== 'idle') continue;
      const tr = f.def.trigger;
      let x = tr ? tr.p[0] : f.goalX,
        z = tr ? tr.p[2] : f.goalZ;
      if (!tr)
        for (const e of cb.enemies)
          if (e.alive && e.owner === f) {
            x = e.pos.x;
            z = e.pos.z;
            break;
          }
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd) {
        bd = d;
        tx = x;
        tz = z;
      }
    }
    if (bd === Infinity || bd < 0.5) return;
    this.look(Math.atan2(-(tx - p.x), -(tz - p.z)), 0);
    this.move(tx - p.x, tz - p.z);
  }

  private nearestFight(cb: CombatSim): Fight | null {
    let best: Fight | null = null,
      bd = Infinity;
    const p = this.sim.player.pos;
    for (const f of cb.fights) {
      if (f.state !== 'active') continue;
      const d = Math.hypot(f.goalX - p.x, f.goalZ - p.z) + f.gap;
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  /** The enemy to fight: near, and better still if it cannot defend itself right now. */
  private pick(cb: CombatSim): Enemy | null {
    const p = this.sim.player.pos;
    let best: Enemy | null = null,
      bs = Infinity;
    for (const e of cb.enemies) {
      if (!e.alive || e.owner.state !== 'active') continue;
      let s = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) + Math.abs(e.pos.y - p.y) * 2;
      if (e.phase === 'stagger' || e.phase === 'recover') s -= 2.5;
      if (e.guardUp) s += 2;
      if (e === this.target) s -= 1.5;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }

  /** The most pressing attack whose path crosses the runner, if any. */
  private threat(cb: CombatSim): { e: Enemy; urgent: boolean; wide: boolean } | null {
    const p = this.sim.player.pos;
    let best: Enemy | null = null,
      bt = Infinity,
      wide = false;
    for (const e of cb.enemies) {
      if (!e.alive || !e.attack || (e.phase !== 'windup' && e.phase !== 'attack')) continue;
      const a = e.def.attacks[e.attack];
      if (a.custom) continue;
      const ox = p.x - e.pos.x,
        oz = p.z - e.pos.z;
      const along = ox * e.fx + oz * e.fz,
        across = Math.abs(ox * -e.fz + oz * e.fx);
      const left = e.phase === 'windup' ? e.phaseDur - e.phaseT : 0;
      const travel = e.phase === 'windup' ? a.dash * a.active : a.dash * (e.phaseDur - e.phaseT);
      const reach = travel + a.reach + e.def.radius + 0.35;
      // in the path: ahead of it, within what it will cover, and near its line
      const lane = e.def.radius + 0.35 + a.reach + 0.9;
      if (along < -1 || along > reach + 1.5 || across > lane + along * Math.tan(Math.min(0.5, a.arc * 0.3)))
        continue;
      const when = left + Math.max(0, along - e.def.radius) / Math.max(1, a.dash);
      if (when < bt) {
        bt = when;
        best = e;
        wide = a.dash * a.active < 3;
      }
    }
    if (!best) return null;
    return { e: best, urgent: bt < 0.3, wide };
  }
}

/**
 * The campaign's test bot: follows the level's waypoints, fights whenever a fight is running, and
 * picks the route up again afterwards.
 */
export class CampaignBot {
  readonly route: Bot;
  readonly fighter: CombatBot;
  private fighting = false;

  constructor(private sim: Simulation) {
    this.route = new Bot(sim);
    this.fighter = new CombatBot(sim);
  }

  step(): InputFrame {
    if (this.fighter.engaged) {
      if (!this.fighting) {
        this.fighting = true;
        this.fighter.resume();
      }
      return this.fighter.step();
    }
    if (this.fighting) {
      this.fighting = false;
      if (this.sim.data.bot.length) this.route.resume();
    }
    return this.route.step();
  }
}

/** Run the campaign bot until the level finishes or `maxSeconds` of simulated time pass. */
export function runCampaignBot(
  sim: Simulation,
  maxSeconds = 600,
  onTick?: (tick: number) => void,
): BotResult {
  const bot = new CampaignBot(sim);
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
    lastIndex: bot.route.index,
    pos: [p.x, p.y, p.z],
  };
}

/** Run the combat bot alone until every fight is clear (or time runs out). Returns the seconds taken, or -1. */
export function runCombatBot(sim: Simulation, maxSeconds = 120, onTick?: (tick: number) => void): number {
  const cb = sim.combat;
  if (!cb) return -1;
  const bot = new CombatBot(sim);
  bot.seek = true;
  const max = Math.round(maxSeconds * 120);
  for (let t = 0; t < max; t++) {
    sim.tick(bot.step());
    onTick?.(t);
    if (cb.fights.every((f) => f.state === 'clear')) return (t + 1) / 120;
  }
  return -1;
}

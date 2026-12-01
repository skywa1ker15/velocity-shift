import { PHASE_BOSS_KINDS } from './kinds/anvil';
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
 * The campaign autopilot (campaign/runtime/CampaignBot.ts) joins it to the waypoint Bot: it follows
 * the level's route, fights when a fight blocks the way, then picks the route up again.
 *
 * `human` gives it a player's limits instead of a machine's: it sees a wind-up only after a
 * reaction time, misjudges some dodges (late, the wrong way, or not at all), turns its view more
 * slowly and swings a little late. It measures how fair a fight is; the perfect bot proves a fight
 * can be won.
 */
import { angleDelta } from '../core/math';
import { makeRng } from '../core/math';
import type { Simulation } from '../gameplay/Simulation';
import { SLASHES, SwordPhase, windupOf } from '../gameplay/Sword';
import { MASON_SLAM_R } from './kinds/mason';
import { FORGE_SLAM_R } from './kinds/forgehand';
import { emptyInput, MoveState, type InputFrame } from '../movement/types';
import type { CombatSim } from './Combat';
import type { Enemy } from './Enemy';
import type { Fight } from './Fight';

// ch1b: scratch for steering round cover
const _st = { x: 0, z: 0 };
/** How far it turns its view per tick (a quick but human hand), except for the flick into a dash. */
const TURN = 0.2;
/** How far it will go to cut a trap's prop or chain (m). */
const TRAP_REACH = 12;
/** Keep this far inside a floor's edge. */
const EDGE = 0.9;
/** ch1-polish: how far a dash carries the runner (m): the floor must still be there. */
const DASH_ROOM = 4.5;

/** A player's limits for the combat bot (all optional; the defaults are a typical player's). */
export interface HumanLimits {
  /** Seconds before a wind-up is noticed (default 0.25). */
  reaction?: number;
  /** Chance that a dodge is misjudged: late, the wrong way, or not taken at all (default 0.3). */
  slip?: number;
  /** View turn per tick (radians; default 0.1, about 12 rad/s). */
  turn?: number;
  /** Seed for the misjudgements (default 1). */
  seed?: number;
}

export interface CombatBotOpts {
  /** Play with a player's limits instead of perfectly. */
  human?: HumanLimits | boolean;
}

export class CombatBot {
  readonly inp: InputFrame = emptyInput();
  /** The enemy it is fighting now. */
  target: Enemy | null = null;
  /** Dodges taken and dodges misjudged (human limits only). */
  dodges = 0;
  // bosses: enemies this bot leaves alone (a boss fought by its own autopilot, combat/bosses/BossBot).
  exclude: ((e: Enemy) => boolean) | null = null;
  slips = 0;
  private strafe = 1;
  private dashT = 0;
  private jumpT = 0;
  private swingT = 0;
  // human limits (reaction in ticks; 0 for the perfect bot)
  private readonly reactTicks: number;
  private readonly slip: number;
  private readonly turn: number;
  private readonly rng: () => number;
  /** The attack last judged (enemy id and the tick its wind-up began), and how it was judged. */
  private judgedId = -1;
  private judgedAt = -1;
  private judged: 'clean' | 'late' | 'wrong' | 'freeze' = 'clean';
  private tickN = 0;
  /** Ticks the target has been in reach (human limits). */
  private reachFor = 0;
  /** The aim's error now (human limits: a hand that is never quite on target), and its drift. */
  private aimErr = 0;
  private aimDrift = 0;

  constructor(
    private sim: Simulation,
    opts: CombatBotOpts = {},
  ) {
    this.inp.yaw = sim.player.yaw;
    this.inp.sprint = true;
    const h = opts.human === true ? {} : opts.human || null;
    this.reactTicks = h ? Math.round((h.reaction ?? 0.25) * 120) : 0;
    this.slip = h ? (h.slip ?? 0.3) : 0;
    this.turn = h ? (h.turn ?? 0.1) : TURN;
    this.rng = makeRng(h ? (h.seed ?? 1) : 1);
  }

  /** Plays with a player's limits. */
  get human() {
    return this.reactTicks > 0;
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
    this.reachFor = 0;
  }

  // ch1b: pressed against something on the floor that is not cover the fight knows of (a dropped
  // load) and getting nowhere: it jumps it, as a player would.
  private stallT = 0;
  private stallX = 0;
  private stallZ = 0;
  private hopHold = 0;
  step(): InputFrame {
    const inp = this.stepInner();
    const pl = this.sim.player;
    if (this.hopHold > 0) {
      this.hopHold--;
      inp.jumpHeld = true;
    }
    if (this.sim.dead || (inp.moveX === 0 && inp.moveZ === 0) || !pl.grounded) this.stallT = 0;
    else if (this.stallT++ === 0) {
      this.stallX = pl.pos.x;
      this.stallZ = pl.pos.z;
    } else if (this.stallT >= 60) {
      this.stallT = 0;
      if (Math.hypot(pl.pos.x - this.stallX, pl.pos.z - this.stallZ) < 0.3 && this.jumpT === 0) {
        inp.jumpPressed = inp.jumpHeld = true;
        this.hopHold = 30;
        this.jumpT = 40;
      }
    }
    return inp;
  }

  private stepInner(): InputFrame {
    const inp = this.inp,
      sim = this.sim,
      pl = sim.player,
      cb = this.combat;
    inp.jumpPressed = inp.dashPressed = inp.slidePressed = inp.attackPressed = inp.swordPressed = false;
    inp.jumpHeld = inp.slideHeld = false;
    inp.moveX = inp.moveZ = 0;
    inp.sprint = true;
    if (!cb || sim.dead) return inp;
    this.tickN++;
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

    // ----- progression: a Mason's slam winding up with the runner inside its wave ---------------
    // (a shockwave, not a rush: it is not run off sideways but jumped as it lands, or walked out
    // of while there is time)
    const quake = this.slamComing(cb);
    if (quake && !(this.human && this.judge(quake.e) === 'freeze')) {
      if (quake.left < 0.22) {
        if (pl.grounded && this.jumpT === 0) {
          inp.jumpPressed = inp.jumpHeld = true;
          this.jumpT = 45;
        }
      } else if (quake.left > 0.45) {
        const ax = p.x - quake.e.pos.x,
          az = p.z - quake.e.pos.z;
        const al = Math.hypot(ax, az) || 1;
        this.look(aimYaw, aimPitch);
        this.move(ax / al, az / al);
        return inp;
      }
    }

    // ----- an attack coming through here? -------------------------------------------------------
    let threatless = false;
    const threat = this.threat(cb);
    if (threat && this.human) {
      const verdict = this.judge(threat.e);
      if (verdict === 'freeze') {
        // caught flat-footed: carries on as if nothing were coming
        threatless = true;
      } else if (
        verdict === 'late' &&
        threat.e.phase === 'windup' &&
        threat.e.phaseDur - threat.e.phaseT > 0.03
      )
        threatless = true;
    }
    if (threat && !threatless) {
      this.escape(f, threat.e, threat.wide);
      if (this.human && this.judged === 'wrong') {
        // the wrong way: along the line instead of off it
        this.ex = threat.e.fx;
        this.ez = threat.e.fz;
      }
      const ex = this.ex,
        ez = this.ez;
      // ch1-polish: no floor to dash onto (a narrow gantry, a ledge): a low rush is jumped instead
      // (the runner stays on the walkway); otherwise it is run off as well as can be
      const room = this.inside(f, p.x + ex * DASH_ROOM, p.z + ez * DASH_ROOM);
      if (
        threat.urgent &&
        !room &&
        pl.grounded &&
        this.jumpT === 0 &&
        threat.e.def.attacks[threat.e.attack].high < 1.5
      ) {
        inp.jumpPressed = true;
        this.jumpT = 50;
      }
      if (
        threat.urgent &&
        room &&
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

    // ----- the scenery as a weapon: enemies under a trap, its prop or chain in reach: cut it ------
    if (this.trapPlay(f)) return inp;
    // ch1b: a defended target running low, a repair in reach (a coolant line): cut it
    if (this.repairPlay()) return inp;

    // ----- approach, circle and cut ---------------------------------------------------------------
    this.look(aimYaw, aimPitch);
    const shielded = t.guardUp && cb.frontal(t, p.x, p.z, (t.def.guard?.arc ?? 0) + 0.15);
    // sword's reach from the eye, less a margin; a shielded enemy is fought from just outside its shove
    const want = shielded ? 3.0 : Math.min(2.4, 1.6 + z.r);
    let mx = 0,
      mz = 0;
    let ux = dx / dist,
      uz = dz / dist;
    // ch1b: cover between it and the target (a core, a machine): round it, as a player goes
    // integration: going round is given a limit. Some cover cannot be circled (it stands against a
    // wall, or the target keeps it between them): after 2.5 s one way it tries the other way, and
    // after both it goes straight for 3 s (the stall hop takes it over anything low).
    if (this.roundGiveUp > 0) this.roundGiveUp--;
    if (this.roundGiveUp === 0 && dist > want + 0.35 && this.roundCover(f, p.x, p.z, t.pos.x, t.pos.z, _st)) {
      if (++this.roundT > 300) {
        this.roundT = 0;
        if (++this.roundFlips >= 2) {
          this.roundFlips = 0;
          this.roundDir = 0;
          this.roundGiveUp = 360;
        } else this.roundDir = -this.roundDir;
      }
      const sl = Math.hypot(_st.x - p.x, _st.z - p.z);
      if (sl > 0.05) {
        ux = (_st.x - p.x) / sl;
        uz = (_st.z - p.z) / sl;
      }
    } else {
      this.roundDir = 0;
      this.roundT = 0;
    }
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

  // ch1b: which way it is going round a piece of cover (0: not going round any)
  private roundDir = 0;
  // integration: how long it has gone round this way, how many times it has turned back, and how
  // long it now goes straight instead
  private roundT = 0;
  private roundFlips = 0;
  private roundGiveUp = 0;
  /**
   * ch1b: the way round cover that stands between the runner and (tx, tz) on the fight's floors:
   * a point a little further round the cover's circle, always the same way round until the line is
   * clear (so it never dithers at a corner). False when nothing is in the way.
   */
  private roundCover(f: Fight, x: number, z: number, tx: number, tz: number, out: { x: number; z: number }) {
    const fl = f.goalFloor;
    if (fl < 0) return false;
    const os = f.arena.obstaclesOf[fl];
    let best = -1,
      bt = Infinity;
    for (let k = 0; k < os.length; k++) {
      const o = os[k];
      const t = segHit(x, z, tx, tz, o.x0 - 0.3, o.z0 - 0.3, o.x1 + 0.3, o.z1 + 0.3);
      if (t < bt) {
        bt = t;
        best = k;
      }
    }
    if (best < 0) return false;
    const o = os[best];
    const ocx = (o.x0 + o.x1) / 2,
      ocz = (o.z0 + o.z1) / 2;
    const rad = Math.hypot(o.x1 - o.x0, o.z1 - o.z0) / 2 + 0.75;
    const a = Math.atan2(z - ocz, x - ocx),
      at = Math.atan2(tz - ocz, tx - ocx);
    if (!this.roundDir) this.roundDir = angleDelta(a, at) >= 0 ? 1 : -1;
    const na = a + this.roundDir * 0.7;
    out.x = ocx + Math.cos(na) * rad;
    out.z = ocz + Math.sin(na) * rad;
    return true;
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
    const inReach =
      eyeDist <= 2.75 + t.zones[0].r - 0.2 &&
      Math.abs(angleDelta(inp.yaw, aimYaw)) <= 0.4 &&
      Math.abs(inp.pitch - aimPitch) <= 0.5;
    if (this.human) {
      // a player sees the target come into reach a moment after it does, and now and then swings
      // early, at nothing
      if (inReach) this.reachFor++;
      else this.reachFor = 0;
      if (!inReach && eyeDist < 4.2 && this.rng() < 0.004) {
        inp.attackPressed = true;
        this.swingT = 30;
        return;
      }
      if (this.reachFor < this.reactTicks) return;
    }
    if (!inReach) return;
    if (sw.phase === SwordPhase.Attack) {
      // buffer the next cut once this one is cutting
      const w = windupOf(sw.pose);
      if (sw.t < w || sw.t > w + SLASHES[sw.pose.kind].active) return;
    }
    inp.attackPressed = true;
    this.swingT = 6;
  }

  /** The breakable that sets off a trap the bot is going for (-1: none), and how long it has tried. */
  private trapAt = -1;
  private trapFor = 0;

  /**
   * When enemies stand where one of the fight's traps would land and its prop or chain is close,
   * go and cut that instead of an enemy (once; it gives up after a few seconds). True while it is
   * doing so.
   */
  private trapPlay(f: Fight): boolean {
    const sim = this.sim,
      cb = this.combat!,
      p = sim.player.pos;
    const traps = f.def.traps;
    if (!traps?.length) return false;
    if (this.trapAt >= 0 && (sim.broken[this.trapAt] || ++this.trapFor > 120 * 4)) this.trapAt = -1;
    if (this.trapAt < 0 && this.tickN % 15 === 0) {
      const bs = sim.data.breakables;
      for (const t of traps) {
        let under = 0;
        for (const e of cb.enemies)
          if (
            e.alive &&
            e.owner === f &&
            Math.abs(e.pos.x - t.area.p[0]) < t.area.s[0] / 2 + e.def.radius &&
            Math.abs(e.pos.z - t.area.p[2]) < t.area.s[2] / 2 + e.def.radius
          )
            under++;
        if (!under) continue;
        for (let i = 0; i < bs.length; i++) {
          if (bs[i].fires !== t.event || sim.broken[i] || this.triedTraps.includes(i)) continue;
          const tg = sim.targetOf(i);
          if (tg && Math.hypot(tg.x - p.x, tg.z - p.z) < TRAP_REACH) {
            this.trapAt = i;
            this.trapFor = 0;
            this.triedTraps.push(i);
          }
        }
      }
    }
    if (this.trapAt < 0) return false;
    const tg = sim.targetOf(this.trapAt);
    if (!tg) {
      this.trapAt = -1;
      return false;
    }
    const pl = sim.player;
    const dx = tg.x - p.x,
      dz = tg.z - p.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    const eyeY = p.y + pl.height - 0.16;
    const yaw = Math.atan2(-dx, -dz),
      pitch = Math.atan2(tg.y - eyeY, d);
    this.look(yaw, pitch);
    if (d > 1.6) this.move(dx, dz);
    if (
      d < 2.6 &&
      Math.abs(angleDelta(this.inp.yaw, yaw)) < 0.35 &&
      !sim.sword.attacking &&
      this.swingT === 0
    ) {
      this.inp.attackPressed = true;
      this.swingT = 10;
    }
    return true;
  }
  private readonly triedTraps: number[] = [];

  // ch1b: the breakable that repairs a defended target the bot is going for (-1: none), and for how long.
  private fixAt = -1;
  private fixFor = 0;
  /**
   * ch1b: when a defended target is below half its health and something that repairs it (a breakable
   * firing one of its repair events) is near, go and cut it (it gives up after a few seconds).
   */
  private repairPlay(): boolean {
    const sim = this.sim,
      cb = this.combat!,
      p = sim.player.pos;
    if (this.fixAt >= 0 && (sim.broken[this.fixAt] || ++this.fixFor > 120 * 4)) this.fixAt = -1;
    if (this.fixAt < 0 && this.tickN % 15 === 0) {
      const bs = sim.data.breakables;
      for (const t of cb.defence.targets) {
        if (t.frac >= 0.5 || t.health <= 0 || !t.def.repair) continue;
        let bd = 14;
        for (let i = 0; i < bs.length; i++) {
          if (sim.broken[i] || !t.def.repair.some((r) => r.event === bs[i].fires)) continue;
          const tg = sim.targetOf(i);
          const d = tg ? Math.hypot(tg.x - p.x, tg.z - p.z) : Infinity;
          if (d < bd) {
            bd = d;
            this.fixAt = i;
            this.fixFor = 0;
          }
        }
      }
    }
    if (this.fixAt < 0) return false;
    const tg = sim.targetOf(this.fixAt);
    if (!tg) {
      this.fixAt = -1;
      return false;
    }
    const pl = sim.player;
    const dx = tg.x - p.x,
      dz = tg.z - p.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    const eyeY = p.y + pl.height - 0.16;
    const yaw = Math.atan2(-dx, -dz),
      pitch = Math.atan2(tg.y - eyeY, d);
    this.look(yaw, pitch);
    if (d > 1.6) this.move(dx, dz);
    if (
      d < 2.6 &&
      Math.abs(angleDelta(this.inp.yaw, yaw)) < 0.35 &&
      !sim.sword.attacking &&
      this.swingT === 0
    ) {
      this.inp.attackPressed = true;
      this.swingT = 10;
    }
    return true;
  }

  /**
   * Human limits: how this attack is judged, once per wind-up. Most are read cleanly; some are
   * seen late (the dodge comes in the last instant), some send the runner the wrong way, and a few
   * are missed altogether.
   */
  private judge(e: Enemy): 'clean' | 'late' | 'wrong' | 'freeze' {
    // (one verdict per wind-up: keyed by the enemy and the tick its wind-up began)
    const at = e.phase === 'windup' ? this.tickN - Math.round(e.phaseT * 120) : this.judgedAt;
    if (e.id !== this.judgedId || Math.abs(at - this.judgedAt) > 12) {
      this.judgedId = e.id;
      this.judgedAt = at;
      this.dodges++;
      const r = this.rng();
      this.judged = 'clean';
      if (r < this.slip) {
        this.slips++;
        const k = r / this.slip;
        this.judged = k < 0.45 ? 'late' : k < 0.8 ? 'wrong' : 'freeze';
      }
    }
    return this.judged;
  }

  /** Turn the view toward a yaw and pitch at a hand's pace. */
  private look(yaw: number, pitch: number) {
    const inp = this.inp,
      T = this.turn;
    if (this.human) {
      // a hand that wanders a little off the mark, and comes back
      if (this.tickN % 24 === 0) this.aimDrift = (this.rng() - 0.5) * 0.5;
      this.aimErr += (this.aimDrift - this.aimErr) * 0.05;
      yaw += this.aimErr;
    }
    const d = angleDelta(inp.yaw, yaw);
    inp.yaw += Math.max(-T, Math.min(T, d));
    inp.pitch += Math.max(-T, Math.min(T, pitch - inp.pitch));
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
    // ch1-polish: a sparking panel that is live or glowing toward it is not ground to stand on (for
    // the perfect bot: a player with human limits steps where the fight takes them, and is stung)
    if (!this.human && this.sim.combat?.defence.sparkDanger(x, z)) return false;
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
      if (this.exclude?.(e)) continue; // bosses:
      if (e.def.passive?.(e, cb)) continue; // chapter 2 (maren): a boss not to be fought (the Tidemother)
      let s = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) + Math.abs(e.pos.y - p.y) * 2;
      if (e.phase === 'stagger' || e.phase === 'recover') s -= 2.5;
      if (e.guardUp) s += 2;
      // ch1b: a defender goes first for what is attacking the thing defended
      if (e.siege >= 0) s -= e.siegeAtk ? 8 : 5;
      if (e === this.target) s -= 1.5;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }

  /** progression: a Mason winding up its slam with the runner inside the wave's reach. */
  private slamComing(cb: CombatSim): { e: Enemy; left: number } | null {
    const p = this.sim.player.pos;
    let best: { e: Enemy; left: number } | null = null;
    for (const e of cb.enemies) {
      if (
        !e.alive ||
        e.attack !== 'slam' ||
        e.phase !== 'windup' ||
        (e.def.kind !== 'mason' && e.def.kind !== 'forgehand')
      )
        continue; // chapter 3 (emberlock): the Forgehand's slam too
      if (e.phaseT * 120 < this.reactTicks) continue;
      if (
        Math.hypot(p.x - e.pos.x, p.z - e.pos.z) >
        (e.def.kind === 'forgehand' ? FORGE_SLAM_R : MASON_SLAM_R) + 0.8
      )
        continue;
      const left = e.phaseDur - e.phaseT;
      if (!best || left < best.left) best = { e, left };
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
      // a player notices a wind-up only after their reaction time
      if (e.phase === 'windup' && e.phaseT * 120 < this.reactTicks) continue;
      if (a.custom) {
        // chapter 2 (maren): a line shot (the Lancer's) or a dive (the Skimmer's): the line from it
        // to its aim; once it holds still, a runner near it steps off it
        const lineKind =
          e.def.kind === 'lancer' ||
          e.def.kind === 'skimmer' ||
          e.def.kind === 'tidemother' ||
          e.def.kind === 'turret' ||
          PHASE_BOSS_KINDS.has(e.def.kind);
        if (!lineKind || !a.shape) continue;
        const left = e.phase === 'windup' ? e.phaseDur - e.phaseT : 0;
        if (e.phase === 'windup' && e.phaseT < e.phaseDur * a.track * 0.8 && left > 0.45) continue;
        const lx = e.aim.x - e.pos.x,
          lz = e.aim.z - e.pos.z;
        const ll = Math.hypot(lx, lz);
        if (ll < 0.05) continue;
        const ux = lx / ll,
          uz = lz / ll;
        const ox = p.x - e.pos.x,
          oz = p.z - e.pos.z;
        const along = ox * ux + oz * uz,
          across = Math.abs(ox * -uz + oz * ux);
        if (along < -1 || along > a.shape.range + 2 || across > a.shape.width / 2 + 1.1) continue;
        if (left < bt) {
          bt = left;
          best = e;
          wide = false;
        }
        continue;
      }
      const left = e.phase === 'windup' ? e.phaseDur - e.phaseT : 0;
      // ch1-polish: (the rush as it is delivered on this difficulty: what a player sees it do)
      const dash = cb.dashOf(e, a);
      const travel = e.phase === 'windup' ? a.dash * a.active : dash * (e.phaseDur - e.phaseT);
      const reach = travel + a.reach + e.def.radius + 0.35;
      // in the path: ahead of it, within what it will cover, and near its line. Attacks are aimed
      // ahead of a moving runner, so where the runner will be when it arrives counts as well as
      // where they are now.
      const lane = e.def.radius + 0.35 + a.reach + 0.9;
      const v = this.sim.player.vel;
      let when = Infinity;
      for (let k = 0; k < 2; k++) {
        const ox0 = p.x - e.pos.x,
          oz0 = p.z - e.pos.z;
        const t0 = left + Math.max(0, ox0 * e.fx + oz0 * e.fz - e.def.radius) / Math.max(1, dash);
        const ox = ox0 + (k ? v.x * t0 : 0),
          oz = oz0 + (k ? v.z * t0 : 0);
        const along = ox * e.fx + oz * e.fz,
          across = Math.abs(ox * -e.fz + oz * e.fx);
        if (along < -1 || along > reach + 1.5 || across > lane + along * Math.tan(Math.min(0.5, a.arc * 0.3)))
          continue;
        when = Math.min(when, left + Math.max(0, along - e.def.radius) / Math.max(1, dash));
      }
      if (when === Infinity) continue;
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

/** ch1b: where along the segment (0..1) it first enters the box, or Infinity when it misses it. */
function segHit(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  bx0: number,
  bz0: number,
  bx1: number,
  bz1: number,
) {
  let t0 = 0,
    t1 = 1;
  const dx = x1 - x0,
    dz = z1 - z0;
  for (const [p, d, lo, hi] of [
    [x0, dx, bx0, bx1],
    [z0, dz, bz0, bz1],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return Infinity;
      continue;
    }
    let a = (lo - p) / d,
      b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

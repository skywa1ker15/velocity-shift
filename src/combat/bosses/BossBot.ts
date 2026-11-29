/**
 * The boss autopilot: plays the Gatekeeper through the real simulation with ordinary inputs (look,
 * move, jump, attack), as the combat bot plays ordinary fights. It reads what a player sees: the
 * colossus's pose, which limb is winding up and where its marker lies, the shockwave rings, the lit
 * seals and ropes. If it can win, the fight can be won.
 *
 * How it plays: out of a stomp's ring, inside or over a sweep, out of a slam's mark, and over every
 * shockwave; between attacks it goes for the next thing the boss bar names (an ankle seal; a
 * slam to bait and its arm to climb; a bell rope, then the rear thigh and the spine to the crown).
 * Stalkers that come close are fought by the ordinary combat bot. `left`: in phase two it baits
 * the left arm (the shard route).
 *
 * `human` gives it a player's limits: it notices a wind-up only after a reaction time, misjudges
 * some dodges (late, the wrong way, or not at all), turns its view at a hand's pace with a wandering
 * aim, and climbs a little less cleanly. It measures fairness; the perfect bot proves it can be won.
 */
import { angleDelta, clamp, makeRng, type V3 } from '../../core/math';
import { Structure } from '../../entities/Entities';
import type { Simulation } from '../../gameplay/Simulation';
import { emptyInput, type InputFrame, type RayHit } from '../../movement/types';
import { CombatBot, type HumanLimits } from '../CombatBot';
import type { Enemy } from '../Enemy';
import { gatekeeperState, GK_REACH } from '../kinds/gatekeeper';
import { B, J } from './gatekeeperRig';

const TURN = 0.2;
const _v: V3 = { x: 0, y: 0, z: 0 };
const _m = { x: 0, z: 0 };

type Verdict = 'clean' | 'late' | 'wrong' | 'freeze';

export interface BossBotOpts {
  human?: HumanLimits | boolean;
  /** Bait the left arm in phase two (its shoulder holds the shard). */
  left?: boolean;
}

export class BossBot {
  readonly inp: InputFrame = emptyInput();
  /** The ordinary combat bot, for the Stalkers that drop in. */
  readonly fighter: CombatBot;
  /** Dodges judged and misjudged (human limits). */
  dodges = 0;
  slips = 0;
  private readonly react: number;
  private readonly slip: number;
  private readonly turn: number;
  private readonly rng: () => number;
  private tickN = 0;
  private jumpT = 0;
  private swingT = 0;
  /** Ticks to keep the blade still (a jump is coming: a swing would hold it up). */
  private calm = 0;
  private aimErr = 0;
  private aimDrift = 0;
  /** One verdict per attack or wave (keyed by when it began). */
  private verdicts = new Map<string, Verdict>();
  private climb: V3[] = [];
  private climbIx = 0;
  private climbKind = '';
  /** Where the runner was half a second ago on a climb (a stall there is jumped). */
  private stallX = 0;
  private stallZ = 0;
  private stallT = 0;
  private readonly ray = {} as RayHit;
  private left: boolean;

  constructor(
    private sim: Simulation,
    o: BossBotOpts = {},
  ) {
    const h = o.human === true ? {} : o.human || null;
    this.react = h ? (h.reaction ?? 0.25) : 0;
    this.slip = h ? (h.slip ?? 0.3) : 0;
    this.turn = h ? (h.turn ?? 0.1) : TURN;
    this.rng = makeRng(h ? (h.seed ?? 1) * 7 + 3 : 1);
    this.left = !!o.left;
    this.fighter = new CombatBot(sim, { human: o.human });
    this.fighter.exclude = (e) => e.kind === 'gatekeeper';
    this.inp.yaw = sim.player.yaw;
  }

  get human() {
    return this.react > 0;
  }

  /** The Gatekeeper this bot is fighting, if one stands in a running fight. */
  boss(): Enemy | null {
    const cb = this.sim.combat;
    if (!cb) return null;
    for (const e of cb.enemies)
      if (e.alive && e.kind === 'gatekeeper' && e.owner.state === 'active') return e;
    return null;
  }

  resume() {
    this.inp.yaw = this.sim.player.yaw;
    this.inp.pitch = 0;
    this.climb.length = 0;
    this.fighter.resume();
  }

  step(): InputFrame {
    const out = this.think();
    // a jump is held for its full height (a released key cuts it short)
    if (this.jumpT > 0 || out.jumpPressed) out.jumpHeld = true;
    return out;
  }

  private think(): InputFrame {
    const sim = this.sim,
      inp = this.inp,
      pl = sim.player;
    inp.jumpPressed = inp.dashPressed = inp.slidePressed = inp.attackPressed = inp.swordPressed = false;
    inp.slideHeld = false;
    inp.jumpHeld = this.jumpT > 0;
    inp.moveX = inp.moveZ = 0;
    inp.sprint = true;
    this.tickN++;
    if (this.jumpT > 0) this.jumpT--;
    if (this.swingT > 0) this.swingT--;
    if (this.calm > 0) this.calm--;
    const g = this.boss();
    if (!g || sim.dead) {
      this.climb.length = 0;
      return this.fighter.step();
    }
    const st = gatekeeperState(g)!;
    const p = pl.pos;
    toModel(g, p.x, p.z, _m);
    const r = Math.hypot(_m.x, _m.z);
    const up = p.y - g.pos.y;

    // ----- ground giving way (the terrace breaking away): off it, toward the middle -------------
    if (this.onFalling()) {
      this.runModel(g, -_m.x, -_m.z);
      return inp;
    }
    // ----- danger first ----------------------------------------------------------------------
    if (this.dodge(g, st, r, up)) {
      this.climb.length = 0;
      return inp;
    }
    // ----- Stalkers close by: fight them --------------------------------------------------------
    const cb = sim.combat!;
    // (a climb in progress, or a resting arm to climb, comes first: Stalkers cannot follow up it)
    const climbing = up > 1.2;
    for (const e of cb.enemies)
      if (
        !climbing &&
        e.alive &&
        e.kind !== 'gatekeeper' &&
        e.owner.state === 'active' &&
        Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 8 &&
        Math.abs(e.pos.y - p.y) < 2.5
      ) {
        const out = this.fighter.step();
        this.copy(out);
        return inp;
      }

    // ----- the objective ---------------------------------------------------------------------------
    if (
      st.mode === 'statue' ||
      st.mode === 'intro' ||
      st.mode === 'roar' ||
      st.mode === 'fall' ||
      st.mode === 'fallen'
    ) {
      // keep a respectful distance in front, ready
      this.hold(g, st, 13, 0);
      return inp;
    }
    if (st.phase === 0) this.ankles(g, st);
    else if (st.phase === 1) this.shoulder(g, st, r, up);
    else this.crown(g, st, r, up);
    return inp;
  }

  /** Is the runner over a structure that is about to fall, or falling (what a player sees glow)? */
  private onFalling(): boolean {
    const p = this.sim.player.pos;
    for (const e of this.sim.entities) {
      if (!(e instanceof Structure) || !e.def.fall || (e.stage !== 1 && e.stage !== 2 && e.stage !== 3))
        continue;
      for (const part of e.def.parts) {
        const cx = e.def.p[0] + part.p[0],
          cz = e.def.p[2] + part.p[2];
        if (Math.abs(p.x - cx) < part.s[0] / 2 + 1.5 && Math.abs(p.z - cz) < part.s[2] / 2 + 1.5) return true;
      }
    }
    return false;
  }

  private copy(o: InputFrame) {
    const inp = this.inp;
    inp.moveX = o.moveX;
    inp.moveZ = o.moveZ;
    inp.yaw = o.yaw;
    inp.pitch = o.pitch;
    inp.jumpPressed = o.jumpPressed;
    inp.jumpHeld = o.jumpHeld;
    inp.dashPressed = o.dashPressed;
    inp.attackPressed = o.attackPressed;
    inp.sprint = o.sprint;
  }

  // ----- reading its attacks ------------------------------------------------------------------------
  private judge(key: string): Verdict {
    let v = this.verdicts.get(key);
    if (v) return v;
    v = 'clean';
    this.dodges++;
    if (this.human) {
      const x = this.rng();
      if (x < this.slip) {
        this.slips++;
        const k = x / this.slip;
        v = k < 0.45 ? 'late' : k < 0.8 ? 'wrong' : 'freeze';
      }
    }
    if (this.verdicts.size > 64) this.verdicts.clear();
    this.verdicts.set(key, v);
    return v;
  }

  /** Get out of what is coming (true while doing so). */
  private dodge(
    g: Enemy,
    st: NonNullable<ReturnType<typeof gatekeeperState>>,
    r: number,
    up: number,
  ): boolean {
    const pl = this.sim.player;
    // the runner's own speed away from a point (model space): a ring chasing a runner who flees it
    // arrives later than its own speed says
    const c = Math.cos(g.yaw),
      sn = Math.sin(g.yaw);
    const vmx = c * pl.vel.x - sn * pl.vel.z,
      vmz = sn * pl.vel.x + c * pl.vel.z;
    const away = (x: number, z: number) => {
      const dx = _m.x - x,
        dz = _m.z - z;
      const l = Math.hypot(dx, dz) || 1;
      return (vmx * dx + vmz * dz) / l;
    };
    // shockwaves on the ground: jump as the ring arrives
    for (const wv of st.waves) {
      const rr = wv.r0 + (wv.r1 - wv.r0) * (wv.t / wv.dur);
      const speed = Math.max(2, (wv.r1 - wv.r0) / wv.dur - away(wv.x, wv.z));
      const d = Math.hypot(_m.x - wv.x, _m.z - wv.z);
      if (d < rr - 0.6 || up > 1.5) continue;
      const v = this.judge(`w${wv.x.toFixed(1)},${wv.z.toFixed(1)},${wv.dur}`);
      if (v === 'freeze') continue;
      const lead = v === 'late' ? 0.05 : v === 'wrong' ? 0.7 : 0.24;
      if (d - rr < speed * 0.8) this.calm = Math.max(this.calm, 12);
      if (d - rr < speed * lead && pl.grounded && this.jumpT === 0) {
        this.inp.jumpPressed = true;
        this.jumpT = 30;
      }
    }
    // a stomp or slam about to land near: its shockwave will start at the foot or hand's edge
    if (
      (g.attack === 'stomp' || g.attack === 'slam') &&
      (g.phase === 'windup' || g.phase === 'attack') &&
      up < 1.5
    ) {
      const stompR = g.attack === 'stomp';
      const fx = stompR ? (st.side > 0 ? st.j[J.arx] : st.j[J.alx]) : st.aimX,
        fz = stompR ? (st.side > 0 ? st.j[J.arz] : st.j[J.alz]) : st.aimZ;
      const r0 = stompR ? GK_REACH.stomp : GK_REACH.slam,
        r1 = stompR ? GK_REACH.stompWave : GK_REACH.slamWave;
      const speed = Math.max(2, (r1 - r0) / (stompR ? 0.55 : 0.65) - away(fx, fz));
      const d = Math.hypot(_m.x - fx, _m.z - fz);
      const toImpact =
        g.phase === 'windup' ? g.phaseDur - g.phaseT + g.def.attacks[g.attack].active : g.phaseDur - g.phaseT;
      const arrive = toImpact + Math.max(0, d - r0) / speed;
      if (d > r0 + 0.3 && d < r1 + 1) {
        const v = this.judge(`i${g.attack}${Math.round((this.sim.runTime + toImpact) * 10)}`);
        const lead = v === 'late' ? 0.05 : v === 'wrong' ? 0.7 : 0.24;
        if (arrive < 0.8) this.calm = Math.max(this.calm, 12);
        if (v !== 'freeze' && arrive < lead && pl.grounded && this.jumpT === 0) {
          this.inp.jumpPressed = true;
          this.jumpT = 30;
        }
      }
    }
    if (!g.attack || (g.phase !== 'windup' && g.phase !== 'attack')) return false;
    // a player sees a wind-up only after their reaction time
    if (g.phase === 'windup' && g.phaseT < this.react) return false;
    const key = `${g.attack}${Math.round((this.sim.runTime - (g.phase === 'windup' ? g.phaseT : 0)) * 10)}`;
    const v = this.judge(key);
    if (v === 'freeze') return false;
    if (v === 'late' && g.phase === 'windup' && g.phaseDur - g.phaseT > 0.35) return false;
    const s = st.side;
    if (g.attack === 'stomp') {
      const fx = s > 0 ? st.j[J.arx] : st.j[J.alx],
        fz = s > 0 ? st.j[J.arz] : st.j[J.alz];
      const d = Math.hypot(_m.x - fx, _m.z - fz);
      if (d > GK_REACH.stomp + 3) return false;
      // straight away from the foot (the wrong way: toward it)
      let ax = _m.x - fx,
        az = _m.z - fz;
      if (v === 'wrong') {
        ax = -ax;
        az = -az;
      }
      this.runModel(g, ax, az);
      return true;
    }
    if (g.attack === 'slam') {
      const d = Math.hypot(_m.x - st.aimX, _m.z - st.aimZ);
      if (d > GK_REACH.slam + 3.5) return false;
      // off its mark, sideways round the boss (not into it)
      const rx = _m.x - st.aimX,
        rz = _m.z - st.aimZ;
      const tx = -st.aimZ,
        tz = st.aimX;
      const side = rx * tx + rz * tz >= 0 ? 1 : -1;
      this.runModel(
        g,
        tx * side * (v === 'wrong' ? -1 : 1) + rx * 0.4,
        tz * side * (v === 'wrong' ? -1 : 1) + rz * 0.4,
      );
      return true;
    }
    if (g.attack === 'sweep') {
      if (r > GK_REACH.sweepOut + 1.5 || up > 2.5) return false;
      const a0 = st.turn - s * 1.7;
      const pa = Math.atan2(-_m.x, -_m.z);
      const along = angleDelta(a0, pa) * s;
      // outside the arc it covers: nothing to do
      if (along < -0.35 || along > 2.45 + 0.3) return false;
      const left = g.phase === 'windup' ? g.phaseDur - g.phaseT : 0;
      if (r < GK_REACH.sweepIn + 7.5 && left > 0.35 && v !== 'wrong') {
        // inside its reach: in between its legs
        this.runModel(g, -_m.x, -_m.z);
        return true;
      }
      if (r > GK_REACH.sweepOut - 4 && left > 0.35 && v !== 'wrong') {
        // or out beyond it
        this.runModel(g, _m.x, _m.z);
        return true;
      }
      // over it: jump as the hand comes round
      const k = clamp(along / 2.45, 0, 1);
      // ease⁻¹: the active fraction at which the hand reaches this bearing
      const t = easeInv(k) * g.def.attacks.sweep.active;
      const now = g.phase === 'windup' ? -(g.phaseDur - g.phaseT) : g.phaseT;
      const lead = v === 'late' ? 0.08 : v === 'wrong' ? 0.6 : 0.3;
      if (t - now < 0.9) this.calm = Math.max(this.calm, 12);
      if (t - now < lead && t - now > -0.05 && pl.grounded && this.jumpT === 0) {
        this.inp.jumpPressed = true;
        this.jumpT = 40;
      }
      // stand still under it (no running into the hand's path)
      this.face(g, this.sim.player.pos.x + 1, this.sim.player.pos.z, 0);
      return true;
    }
    return false;
  }

  // ----- the objectives -----------------------------------------------------------------------------
  /** Phase one: the nearest open ankle seal. */
  private ankles(g: Enemy, st: NonNullable<ReturnType<typeof gatekeeperState>>) {
    const p = this.sim.player.pos;
    let best: (typeof st.targets)[number] | null = null,
      bd = Infinity;
    for (const t of st.targets) {
      if (!t.open || !t.tag.startsWith('ankle')) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    if (!best) {
      this.hold(g, st, 12, 0);
      return;
    }
    // stand just off the seal, on its outer side (away from the foot's middle)
    const foot = best.tag.includes('R') ? B.footR : B.footL;
    st.body.point(foot, 0, 0, -1.2, _v);
    let ox = best.x - _v.x,
      oz = best.z - _v.z;
    const ol = Math.hypot(ox, oz) || 1;
    ox /= ol;
    oz /= ol;
    this.strike(best.x, best.y, best.z, best.x + ox * 1.7, best.z + oz * 1.7);
  }

  /** Phase two: bait a slam (on the left when asked), then up the resting arm to its shoulder seal. */
  private shoulder(g: Enemy, st: NonNullable<ReturnType<typeof gatekeeperState>>, r: number, up: number) {
    const seal = st.targets.find((t) => t.open && t.tag.startsWith('shoulder'));
    // (the arm is planned once it is solid: it settles for a moment after it lands)
    if (st.mode === 'rest' && seal && g.phaseT > 0.75) {
      if (this.climbKind !== 'arm' || this.climb.length < 4) this.planArm(st, g.pos.y);
      if (this.follow(seal)) return;
    } else this.climb.length = 0;
    if (up > 2) {
      // still up on the body after the arm lifted: get down
      this.runModel(g, _m.x, _m.z);
      return;
    }
    // stand in front at slamming distance, on the chosen side
    // (to its left, the side its left arm slams: + is round to its left)
    this.hold(g, st, 13.5, this.left ? 0.45 : -0.45);
  }

  /** Phase three: cut a bell rope, then up the rear thigh and the spine to the crown. */
  private crown(g: Enemy, st: NonNullable<ReturnType<typeof gatekeeperState>>, r: number, up: number) {
    const crown = st.targets.find((t) => t.tag === 'crown');
    if (st.mode === 'stagger') {
      if (crown && (crown.open || st.modeT < 4) && st.modeT > 2.2) {
        if (this.climbKind !== 'spine' || this.climb.length < 4) this.planSpine(st, g.pos.y);
        if (this.follow(crown)) return;
      }
      return;
    }
    this.climb.length = 0;
    if (up > 2) {
      this.runModel(g, _m.x, _m.z);
      return;
    }
    const p = this.sim.player.pos;
    let best: (typeof st.targets)[number] | null = null,
      bd = Infinity;
    for (const t of st.targets) {
      if (!t.open || !t.tag.startsWith('rope')) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    if (!best) {
      this.hold(g, st, 12, 0);
      return;
    }
    // stand on the colossus's side of the cleat, facing it
    const dx = g.pos.x - best.x,
      dz = g.pos.z - best.z;
    const dl = Math.hypot(dx, dz) || 1;
    this.strike(best.x, best.y, best.z, best.x + (dx / dl) * 1.6, best.z + (dz / dl) * 1.6);
  }

  /** The top of whatever solid is under (x, z), looked for from `y` down (null: nothing there). */
  private ground(x: number, y: number, z: number, floor: number): V3 | null {
    const hit = this.ray;
    if (!this.sim.physics.raycast(x, y, z, 0, -1, 0, y - floor + 0.5, hit)) return null;
    const hy = y - hit.dist;
    if (hy < floor + 0.3) return null;
    return { x, y: hy, z };
  }

  /** Points along a chain of joints (model bones), each dropped onto the body's surface below it. */
  private along(
    st: NonNullable<ReturnType<typeof gatekeeperState>>,
    joints: V3[],
    step: number,
    floor: number,
  ): V3[] {
    const out: V3[] = [];
    for (let i = 0; i + 1 < joints.length; i++) {
      const a = joints[i],
        b = joints[i + 1];
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const x = a.x + (b.x - a.x) * t,
          y = a.y + (b.y - a.y) * t,
          z = a.z + (b.z - a.z) * t;
        const g = this.ground(x, y + 4, z, floor);
        // (a sample that finds a gap far below the way up is not a step on it)
        if (g && (!out.length || g.y > out[out.length - 1].y - 1.2)) out.push(g);
      }
    }
    void st;
    return out;
  }

  /** The way up a resting arm: in front of the hand, onto it, along the forearm and upper arm. */
  private planArm(st: NonNullable<ReturnType<typeof gatekeeperState>>, floor: number) {
    const s = st.side;
    const hand = s > 0 ? B.handR : B.handL,
      fore = s > 0 ? B.foreR : B.foreL,
      upB = s > 0 ? B.upR : B.upL;
    const tip = st.body.point(hand, 0, -2.6, 0, { x: 0, y: 0, z: 0 });
    const wrist = st.body.point(hand, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const elbow = st.body.point(fore, 0, 0, 0, { x: 0, y: 0, z: 0 });
    // (the climb ends a little short of the shoulder: from there the seal is in the blade's reach)
    const shoulder = st.body.point(upB, 0, -3.4, 0, { x: 0, y: 0, z: 0 });
    // the ground beyond the fingertips (a run-up), then along the arm's top
    const dx = tip.x - wrist.x,
      dz = tip.z - wrist.z;
    const dl = Math.hypot(dx, dz) || 1;
    // (a run-up in front of the fingertips, kept on the terrace)
    const f = st.body ? this.boss()?.owner : null;
    let rx = tip.x + (dx / dl) * 3,
      rz = tip.z + (dz / dl) * 3;
    if (f && f.arena.floors.length) {
      const c = { x: 0, z: 0 };
      f.arena.clamp(0, rx, rz, 1.2, c);
      rx = c.x;
      rz = c.z;
    }
    const pts: V3[] = [{ x: rx, y: floor, z: rz }];
    pts.push(...this.along(st, [tip, wrist, elbow, shoulder], 1.4, floor));
    this.climb = pts;
    this.climbIx = 0;
    this.climbKind = 'arm';
  }

  /** The way up a kneeling colossus: behind the rear foot, the shin, the thigh, the pelvis, the back. */
  private planSpine(st: NonNullable<ReturnType<typeof gatekeeperState>>, floor: number) {
    const toe = st.body.point(B.footL, 0, -0.5, -3.6, { x: 0, y: 0, z: 0 });
    const ankle = st.body.point(B.footL, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const knee = st.body.point(B.shinL, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const hip = st.body.point(B.thighL, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const pelvis = st.body.point(B.pelvis, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const chest = st.body.point(B.chest, 0, 0, 0, { x: 0, y: 0, z: 0 });
    const neck = st.body.point(B.chest, 0, 6.2, 0, { x: 0, y: 0, z: 0 });
    const dx = toe.x - ankle.x,
      dz = toe.z - ankle.z;
    const dl = Math.hypot(dx, dz) || 1;
    const pts: V3[] = [{ x: toe.x + (dx / dl) * 3, y: floor, z: toe.z + (dz / dl) * 3 }];
    pts.push(...this.along(st, [toe, ankle, knee, hip, pelvis, chest, neck], 1.6, floor));
    this.climb = pts;
    this.climbIx = 0;
    this.climbKind = 'spine';
  }

  /** Follow the climb; strike the target when it comes into reach. False once the climb is lost. */
  private follow(t: { x: number; y: number; z: number; open: boolean }): boolean {
    const pl = this.sim.player,
      p = pl.pos;
    if (t.open && this.reach(t.x, t.y, t.z) < 2.6) {
      this.strike(t.x, t.y, t.z, p.x, p.z);
      return true;
    }
    if (this.climbIx >= this.climb.length) {
      this.strike(t.x, t.y, t.z, t.x, t.z);
      return true;
    }
    const w = this.climb[this.climbIx];
    const dx = w.x - p.x,
      dz = w.z - p.z;
    const dh = Math.hypot(dx, dz);
    if (dh < 1.3 && Math.abs(w.y - p.y) < 2.5) {
      this.climbIx++;
      return true;
    }
    // fell off well below the next step: the climb is lost (start again from the ground)
    if (this.climbIx > 1 && p.y < w.y - 4 && pl.grounded) {
      this.climb.length = 0;
      return false;
    }
    this.look(Math.atan2(-dx, -dz), 0);
    this.move(dx, dz);
    // pressed against a step that will not give: jump it
    let stalled = false;
    if (++this.stallT >= 50) {
      stalled = Math.hypot(p.x - this.stallX, p.z - this.stallZ) < 0.4;
      this.stallT = 0;
      this.stallX = p.x;
      this.stallZ = p.z;
    }
    // up onto it: a ledge ahead (not while a shockwave is about to pass: that jump comes first)
    if (
      (stalled || (this.climbIx <= 2 && w.y - p.y > 0.6 && dh < 3.2)) &&
      pl.grounded &&
      this.jumpT === 0 &&
      this.calm === 0
    ) {
      this.inp.jumpPressed = true;
      this.jumpT = 30;
    }
    if (this.jumpT > 0) this.inp.jumpHeld = true;
    return true;
  }

  // ----- moving and cutting ---------------------------------------------------------------------------
  /** Distance from the eye to a point. */
  private reach(x: number, y: number, z: number) {
    const pl = this.sim.player,
      p = pl.pos;
    return Math.hypot(x - p.x, y - (p.y + pl.height - 0.16), z - p.z);
  }

  /** Go to (sx, sz) and cut the point (x, y, z) once it is in the blade's reach. */
  private strike(x: number, y: number, z: number, sx: number, sz: number) {
    const pl = this.sim.player,
      p = pl.pos,
      inp = this.inp;
    const dx = x - p.x,
      dz = z - p.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    const eye = p.y + pl.height - 0.16;
    const yaw = Math.atan2(-dx, -dz),
      pitch = Math.atan2(y - eye, d);
    this.look(yaw, pitch);
    const mx = sx - p.x,
      mz = sz - p.z;
    if (Math.hypot(mx, mz) > 0.35) this.move(mx, mz);
    const dist = this.reach(x, y, z);
    if (
      dist < 2.75 + 0.8 &&
      Math.abs(angleDelta(inp.yaw, yaw)) < 0.45 &&
      Math.abs(inp.pitch - pitch) < 0.6 &&
      this.swingT === 0 &&
      this.calm === 0 &&
      !this.sim.sword.attacking
    ) {
      inp.attackPressed = true;
      this.swingT = this.human ? 26 : 10;
    }
  }

  /** Stand `dist` metres from the colossus, `off` radians round from where its torso faces. */
  private hold(g: Enemy, st: NonNullable<ReturnType<typeof gatekeeperState>>, dist: number, off: number) {
    const a = st.turn + off;
    const mx = -Math.sin(a) * dist,
      mz = -Math.cos(a) * dist;
    toWorld(g, mx, mz, _v);
    const p = this.sim.player.pos;
    const dx = _v.x - p.x,
      dz = _v.z - p.z;
    this.face(g, g.pos.x, g.pos.z, 0);
    if (Math.hypot(dx, dz) > 1) this.move(dx, dz);
  }

  /** Run along a model-space direction. */
  private runModel(g: Enemy, ax: number, az: number) {
    const c = Math.cos(g.yaw),
      s = Math.sin(g.yaw);
    const wx = c * ax + s * az,
      wz = -s * ax + c * az;
    this.look(Math.atan2(-wx, -wz), 0);
    this.move(wx, wz);
  }

  private face(g: Enemy, x: number, z: number, pitch: number) {
    const p = this.sim.player.pos;
    void g;
    this.look(Math.atan2(-(x - p.x), -(z - p.z)), pitch);
  }

  private look(yaw: number, pitch: number) {
    const inp = this.inp,
      T = this.turn;
    if (this.human) {
      if (this.tickN % 24 === 0) this.aimDrift = (this.rng() - 0.5) * 0.4;
      this.aimErr += (this.aimDrift - this.aimErr) * 0.05;
      yaw += this.aimErr;
    }
    const d = angleDelta(inp.yaw, yaw);
    inp.yaw += clamp(d, -T, T);
    inp.pitch += clamp(pitch - inp.pitch, -T, T);
  }

  private move(wx: number, wz: number) {
    const l = Math.hypot(wx, wz);
    if (l < 1e-3) return;
    const inp = this.inp;
    const sy = Math.sin(inp.yaw),
      cy = Math.cos(inp.yaw);
    inp.moveZ = (-sy * wx - cy * wz) / l;
    inp.moveX = (cy * wx - sy * wz) / l;
  }
}

/** World → the colossus's model space. */
function toModel(e: Enemy, x: number, z: number, out: { x: number; z: number }) {
  const dx = x - e.pos.x,
    dz = z - e.pos.z;
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  out.x = c * dx - s * dz;
  out.z = s * dx + c * dz;
  return out;
}
function toWorld(e: Enemy, mx: number, mz: number, out: V3) {
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  out.x = e.pos.x + c * mx + s * mz;
  out.y = e.pos.y;
  out.z = e.pos.z - s * mx + c * mz;
  return out;
}
/** Inverse of smoothstep on 0..1. */
function easeInv(y: number) {
  const t = clamp(y, 0, 1);
  return 0.5 - Math.sin(Math.asin(1 - 2 * t) / 3);
}

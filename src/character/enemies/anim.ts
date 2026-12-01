/**
 * Enemy animation: pure pose functions. Given what the contract publishes about an enemy (phase,
 * time in phase, planned length, attack id, how it is moving, guard, health) they write a pose:
 * one Euler rotation per bone, the hips' offset, and the shield's offset. No scene, no clock, no
 * randomness: the same input always gives the same pose, so tests can check it and captures
 * repeat exactly.
 *
 * Conventions (the figure faces -Z, bones use Euler order YXZ):
 *   +rx  swings a hanging limb forward, bends an elbow; -rx leans a torso forward, bends a knee
 *   +ry  turns to the figure's left
 *   +rz  tips the top to the figure's left; lifts the RIGHT arm or leg out to its side
 *
 * Poses change discontinuously when the phase changes; `Blender` hides that. It cross-fades from
 * the pose that was on screen to the new phase's pose over a short, phase-dependent time, so
 * nothing pops, however the simulation jumps between phases.
 */
import type { EnemyPhase } from '../../campaign/contract';
import { clamp, clamp01, lerp, smoothstep } from '../../core/math';
import type { EnemyModel } from './rig';
import { strideLength, type ViewKind } from './spec';
import { poseLancer, poseSkimmer, poseTurret } from './animCh2';

export interface AnimInput {
  phase: EnemyPhase;
  /** Seconds in the phase and its planned length (0 when open-ended). */
  t: number;
  dur: number;
  attack: string;
  /** Planar speed (m/s) and the unit direction of travel relative to the facing. */
  speed: number;
  fwd: number;
  side: number;
  /** Vertical speed (m/s): hops between floors. */
  vy: number;
  /** Stride cycle in radians (see `advanceStride`). */
  stride: number;
  /** A clock for breathing and looking about, offset per enemy so a group is not in step. */
  time: number;
  /** 0..1 health remaining. */
  health: number;
  /** The Bulwark still carries its shield. */
  shield: boolean;
  /** The last blow's direction relative to the facing (unit: x to the figure's right, z behind it). */
  hitX: number;
  hitZ: number;
  /** 1 normally, 0 under Reduce Motion: trembles and shudders are scaled by it. */
  motion: number;
}

export const idleInput = (): AnimInput => ({
  phase: 'idle',
  t: 0,
  dur: 0,
  attack: '',
  speed: 0,
  fwd: 1,
  side: 0,
  vy: 0,
  stride: 0,
  time: 0,
  health: 1,
  shield: true,
  hitX: 0,
  hitZ: 1,
  motion: 1,
});

export class Pose {
  /** Euler x, y, z per bone. */
  readonly rot: Float32Array;
  /** Hips offset from rest (model axes), and the shield's offset in its parent's frame. */
  readonly off = new Float32Array(3);
  readonly aux = new Float32Array(3);
  /** Extra height for poses that leave the ground (the lunge, a hop). */
  lift = 0;
  /** 1 = the feet are kept flat on the ground; 0 = they trail (in the air). */
  flat = 1;

  constructor(readonly bones: number) {
    this.rot = new Float32Array(bones * 3);
  }
  clear(): this {
    this.rot.fill(0);
    this.off.fill(0);
    this.aux.fill(0);
    this.lift = 0;
    this.flat = 1;
    return this;
  }
  copy(p: Pose): this {
    this.rot.set(p.rot);
    this.off.set(p.off);
    this.aux.set(p.aux);
    this.lift = p.lift;
    this.flat = p.flat;
    return this;
  }
  /** this = a + (b - a) * t */
  mix(a: Pose, b: Pose, t: number): this {
    const r = this.rot,
      ra = a.rot,
      rb = b.rot;
    for (let i = 0; i < r.length; i++) r[i] = ra[i] + (rb[i] - ra[i]) * t;
    for (let i = 0; i < 3; i++) {
      this.off[i] = a.off[i] + (b.off[i] - a.off[i]) * t;
      this.aux[i] = a.aux[i] + (b.aux[i] - a.aux[i]) * t;
    }
    this.lift = a.lift + (b.lift - a.lift) * t;
    this.flat = a.flat + (b.flat - a.flat) * t;
    return this;
  }
  /** Add an Euler rotation to a bone. */
  r(bone: number, x: number, y = 0, z = 0): this {
    const i = bone * 3;
    this.rot[i] += x;
    this.rot[i + 1] += y;
    this.rot[i + 2] += z;
    return this;
  }
}

type Ix = Record<string, number>;
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeIn = (x: number) => clamp01(x) ** 2;
const sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;

// scratch poses for the functions that blend two attitudes (largest rig: 22 bones)
const MAXB = 24;
const _a = new Pose(MAXB),
  _b = new Pose(MAXB);
const scratch = (p: Pose, n: number) => {
  // a scratch pose is always as long as the longest rig; only the first n bones are read
  void n;
  return p.clear();
};

/**
 * How far a leg must swing either side of upright for the feet to cover the stride the figure is
 * actually making (so they do not skate): half a stride is the chord the stance foot draws.
 */
function swing(model: EnemyModel, speed: number): number {
  const L = strideLength(model.kind, speed);
  const fade = smoothstep(0.15, 1, speed);
  return Math.asin(Math.min(0.95, L / (4 * (model.leg.thigh + model.leg.shin)))) * fade;
}

/** One leg of a stride. `ph` is that leg's phase; `fwd`/`side` the direction of travel. */
function stepLeg(
  P: Pose,
  thigh: number,
  shin: number,
  ph: number,
  amp: number,
  knee: number,
  fwd: number,
  side: number,
) {
  const sw = sin(ph);
  P.r(thigh, amp * sw * fwd, 0, amp * sw * side * 0.8);
  // the knee folds as the leg swings through, and gives a little as the foot lands
  P.r(shin, -(knee * Math.max(0, cos(ph)) + 0.12 * knee * Math.max(0, sw)));
}

/**
 * Keep the standing foot on the ground: the hips ride at the height the straighter leg reaches,
 * and each foot is turned back level. Applied to the pose that is about to be shown (after any
 * cross-fade), never to a pose that will be blended again: see `solve`.
 */
export function plant(P: Pose, ix: Ix, leg: EnemyModel['leg']) {
  const hx = P.rot[ix.hips * 3];
  let reach = 0;
  for (const n of ['L', 'R']) {
    const t = ix['thigh' + n],
      s = ix['shin' + n],
      f = ix['foot' + n];
    const a = hx + P.rot[t * 3];
    const b = a + P.rot[s * 3];
    const spread = cos(P.rot[t * 3 + 2]);
    reach = Math.max(reach, (leg.thigh * cos(a) + leg.shin * cos(b)) * spread);
    P.rot[f * 3] += -b * P.flat;
    P.rot[f * 3 + 2] += -P.rot[t * 3 + 2] * P.flat;
  }
  P.off[1] += reach - (leg.thigh + leg.shin) + P.lift;
}

// ===== the Stalker ===============================================================================

/** The fighting crouch: `k` 0 upright .. 1 low. Left foot leads, the trunk pitched well forward. */
function stalkerStance(P: Pose, ix: Ix, k: number) {
  P.r(ix.hips, -0.42 * k)
    .r(ix.spine, -0.1 * k)
    .r(ix.chest, -0.08 * k)
    .r(ix.head, 0.5 * k);
  P.off[2] += 0.07 * k;
  const bend = 0.95 * k;
  P.r(ix.thighL, bend / 2 + 0.42 * k + 0.2 * k, 0, -0.07 - 0.05 * k).r(ix.shinL, -bend);
  P.r(ix.thighR, bend / 2 + 0.42 * k - 0.2 * k, 0, 0.07 + 0.05 * k).r(ix.shinR, -bend - 0.25 * k);
}
/** Arms: `guard` blades raised in front like a mantis; `trail` swept back; else carried low, tips behind. */
function stalkerArms(P: Pose, ix: Ix, guard: number, trail: number) {
  const rest = 1 - Math.max(guard, trail);
  for (const [n, s] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    P.r(
      ix['armU' + n],
      -0.2 * rest + 0.5 * guard - 1.0 * trail,
      0,
      s * (0.24 * rest + 0.42 * guard + 0.32 * trail),
    );
    P.r(ix['armF' + n], 0.55 * rest + 1.3 * guard + 0.3 * trail);
    P.r(ix['blade' + n], -0.75 * rest - 0.3 * guard + 0.2 * trail);
  }
}

export function poseStalker(P: Pose, model: EnemyModel, i: AnimInput): void {
  const ix = model.index;
  const p = i.dur > 0 ? clamp01(i.t / i.dur) : 0;
  const t = i.time;
  const sp = clamp(i.speed / 8, 0, 1.25);
  const hurt = 1 - clamp01(i.health);
  switch (i.phase) {
    case 'asleep': {
      // a statue: upright, feet together, head bowed, forearms folded up so the blades stand
      // above the shoulders
      P.r(ix.head, -0.3).r(ix.chest, -0.04);
      for (const [n, s] of [
        ['L', -1],
        ['R', 1],
      ] as const) {
        P.r(ix['armU' + n], 0.28, 0, -s * 0.1)
          .r(ix['armF' + n], 2.45)
          .r(ix['blade' + n], 0.25);
        P.r(ix['thigh' + n], 0, 0, s * 0.02);
      }
      break;
    }
    case 'idle': {
      stalkerStance(P, ix, 0.5 + 0.12 * hurt);
      stalkerArms(P, ix, 0, 0);
      const br = sin(t * 1.7);
      P.r(ix.chest, 0.022 * br).r(ix.spine, 0.012 * br);
      P.r(ix.head, 0.04 * sin(t * 0.9), 0.32 * sin(t * 0.47));
      P.r(ix.armUL, 0, 0, -0.03 * br).r(ix.armUR, 0, 0, 0.03 * br);
      P.r(ix.bladeL, 0.05 * sin(t * 1.1)).r(ix.bladeR, 0.05 * sin(t * 1.1 + 1));
      break;
    }
    case 'alert': {
      // it has seen you: drops into the crouch and the blades come up; a short rearing start
      const snap = 1 - smoothstep(0, 0.32, i.t);
      stalkerStance(P, ix, 0.85 - 0.35 * snap);
      stalkerArms(P, ix, 1 - 0.5 * snap, 0);
      P.r(ix.chest, 0.22 * snap).r(ix.head, 0.1 * snap);
      P.r(ix.chest, 0.015 * sin(t * 2.4));
      break;
    }
    case 'pursue': {
      // a low, forward-leaning sprint, blades swept back; slows into the crouch when it stalls
      const run = smoothstep(0.4, 2.2, i.speed);
      scratch(_a, P.bones);
      stalkerStance(_a, ix, 0.8);
      stalkerArms(_a, ix, 0.7, 0);
      scratch(_b, P.bones);
      const lean = 0.42 + 0.4 * sp;
      _b.r(ix.hips, -lean)
        .r(ix.spine, -0.12)
        .r(ix.chest, -0.1, 0.13 * sin(i.stride))
        .r(ix.head, lean + 0.1);
      const amp = swing(model, i.speed);
      for (const [n, ph] of [
        ['L', i.stride],
        ['R', i.stride + PI],
      ] as const) {
        _b.r(ix['thigh' + n], lean + 0.25);
        _b.r(ix['shin' + n], -0.45);
        stepLeg(_b, ix['thigh' + n], ix['shin' + n], ph, amp, 1.5 + 0.4 * sp, i.fwd, i.side);
      }
      stalkerArms(_b, ix, 0, 1);
      _b.r(ix.armUL, 0.12 * sin(i.stride + PI)).r(ix.armUR, 0.12 * sin(i.stride));
      _b.flat = 0.55;
      P.mix(_a, _b, run);
      break;
    }
    case 'circle': {
      // sidling round you in the crouch, blades up
      stalkerStance(P, ix, 0.9);
      stalkerArms(P, ix, 1, 0);
      const amp = swing(model, i.speed);
      stepLeg(P, ix.thighL, ix.shinL, i.stride, amp, 0.7, i.fwd, i.side);
      stepLeg(P, ix.thighR, ix.shinR, i.stride + PI, amp, 0.7, i.fwd, i.side);
      P.r(ix.hips, 0, 0, 0.05 * sin(i.stride));
      P.r(ix.bladeL, 0.08 * sin(t * 2.1)).r(ix.bladeR, 0.08 * sin(t * 2.1 + 1.3));
      break;
    }
    case 'windup': {
      const k = easeOut(p * 2.2);
      const tremble = i.motion * easeIn(p) * 0.014 * sin(i.t * 34);
      if (i.attack === 'sweep') {
        // both blades drawn round to the right, the body coiled
        stalkerStance(P, ix, 0.9);
        stalkerArms(P, ix, 0.6, 0);
        P.r(ix.hips, 0, -0.35 * k)
          .r(ix.chest, 0, -0.75 * k, tremble)
          .r(ix.head, 0, 1.0 * k);
        P.r(ix.armUL, 0.5 * k, -0.5 * k).r(ix.armUR, -0.5 * k, 0, 0.5 * k);
        break;
      }
      // the lunge's warning: a deep crouch, rear leg stretched back, blades cocked behind
      scratch(_a, P.bones);
      stalkerStance(_a, ix, 0.85);
      stalkerArms(_a, ix, 1, 0);
      scratch(_b, P.bones);
      _b.r(ix.hips, -0.72).r(ix.spine, -0.2).r(ix.chest, -0.14, 0, tremble).r(ix.head, 0.8);
      _b.r(ix.thighL, 0.72 + 0.78, 0, -0.14).r(ix.shinL, -1.95);
      _b.r(ix.thighR, 0.72 - 0.55, 0, 0.1).r(ix.shinR, -0.85);
      for (const [n, s] of [
        ['L', -1],
        ['R', 1],
      ] as const) {
        _b.r(ix['armU' + n], -1.25, 0, s * 0.5)
          .r(ix['armF' + n], 0.7)
          .r(ix['blade' + n], 0.55);
      }
      P.mix(_a, _b, k);
      break;
    }
    case 'attack': {
      if (i.attack === 'sweep') {
        // the coil lets go: a full turn of the chest with the blades out wide
        const q = easeOut(p * 1.4);
        stalkerStance(P, ix, 0.8);
        P.r(ix.hips, 0, lerp(-0.35, 0.5, q))
          .r(ix.chest, 0, lerp(-0.75, 1.1, q))
          .r(ix.head, 0, lerp(1, -1.3, q));
        for (const [n, s] of [
          ['L', -1],
          ['R', 1],
        ] as const) {
          P.r(ix['armU' + n], 0.3, 0, s * 1.25)
            .r(ix['armF' + n], 0.25)
            .r(ix['blade' + n], -0.2);
        }
        break;
      }
      // the lunge: the body laid out flat, legs trailing, both blades driven ahead, then cut apart
      const cut = smoothstep(0.45, 0.85, p);
      P.r(ix.hips, -1.2).r(ix.spine, -0.12).r(ix.chest, -0.1).r(ix.head, 1.1);
      P.r(ix.thighL, 1.2 - 0.75, 0, -0.06).r(ix.shinL, -0.35);
      P.r(ix.thighR, 1.2 - 1.05, 0, 0.06).r(ix.shinR, -0.6);
      for (const [n, s] of [
        ['L', -1],
        ['R', 1],
      ] as const) {
        P.r(ix['armU' + n], 2.75 - 0.5 * cut, 0, s * (0.12 + 0.95 * cut))
          .r(ix['armF' + n], 0.15)
          .r(ix['blade' + n], -0.1);
      }
      P.lift = 0.36;
      P.flat = 0;
      break;
    }
    case 'recover': {
      // lands low on one hand, then gathers itself back into the crouch
      const up = smoothstep(0.2, 1, p);
      scratch(_a, P.bones);
      _a.r(ix.hips, -0.62).r(ix.spine, -0.16).r(ix.chest, -0.1).r(ix.head, 0.55);
      _a.r(ix.thighL, 0.62 + 0.85, 0, -0.2).r(ix.shinL, -1.9);
      _a.r(ix.thighR, 0.62 + 0.2, 0, 0.16).r(ix.shinR, -1.5);
      _a.r(ix.armUL, 1.05, 0, -0.2).r(ix.armFL, 0.3).r(ix.bladeL, 1.2);
      _a.r(ix.armUR, -0.6, 0, 0.7).r(ix.armFR, 0.5).r(ix.bladeR, 0.3);
      scratch(_b, P.bones);
      stalkerStance(_b, ix, 0.8);
      stalkerArms(_b, ix, 0.8, 0);
      P.mix(_a, _b, up);
      break;
    }
    case 'stagger': {
      // thrown back off its line: chest open, arms flung, a back step; then it gathers
      const m = 1 - smoothstep(0.4, 1, p);
      stalkerStance(P, ix, 0.55);
      stalkerArms(P, ix, 0.5 * (1 - m), 0);
      P.r(ix.hips, 0.5 * m * i.hitZ, 0, -0.2 * m * i.hitX)
        .r(ix.spine, 0.24 * m * i.hitZ)
        .r(ix.chest, 0.3 * m * i.hitZ, 0.5 * m * i.hitX + 0.25 * m)
        .r(ix.head, 0.35 * m * i.hitZ, -0.3 * m * i.hitX);
      P.r(ix.armUL, 0.5 * m, 0, -1.05 * m)
        .r(ix.armFL, 0.5 * m)
        .r(ix.bladeL, -0.5 * m);
      P.r(ix.armUR, -0.7 * m, 0, 0.75 * m)
        .r(ix.armFR, 0.3 * m)
        .r(ix.bladeR, 0.4 * m);
      P.r(ix.thighR, -0.55 * m)
        .r(ix.shinR, -0.35 * m)
        .r(ix.thighL, 0.25 * m);
      P.off[2] += 0.12 * m * i.hitZ;
      break;
    }
    default:
      // 'dead': the figure is in pieces by then; hold the crouch underneath
      stalkerStance(P, ix, 0.6);
  }
  // worn down: it carries itself lower and a little crooked
  if (i.phase !== 'asleep') P.r(ix.spine, -0.08 * hurt, 0, 0.05 * hurt).r(ix.head, 0, 0, -0.07 * hurt);
  // a hop between floors: the legs tuck
  const air = i.phase === 'attack' ? 0 : clamp01((Math.abs(i.vy) - 1.2) / 2.5);
  if (air > 0) {
    P.r(ix.thighL, 0.6 * air)
      .r(ix.shinL, -0.9 * air)
      .r(ix.thighR, 0.35 * air)
      .r(ix.shinR, -1.1 * air);
    P.flat *= 1 - air;
  }
}

// ===== the Bulwark ===============================================================================

/** Braced behind the shield: `k` 0 upright .. 1 set. The shield side leads. */
function bulwarkStance(P: Pose, ix: Ix, k: number, shield: boolean) {
  const turn = shield ? 0.28 * k : 0;
  P.r(ix.hips, -0.1 * k, -turn)
    .r(ix.spine, -0.06 * k)
    .r(ix.chest, -0.05 * k)
    .r(ix.head, 0.19 * k, turn);
  const bend = 0.55 * k;
  P.r(ix.thighL, bend / 2 + 0.1 * k + 0.2 * k, 0, -0.1 - 0.05 * k).r(ix.shinL, -bend);
  P.r(ix.thighR, bend / 2 + 0.1 * k - 0.16 * k, 0, 0.1 + 0.05 * k).r(ix.shinR, -bend - 0.12 * k);
  if (shield) {
    // the shield arm turns back so the shield still faces ahead
    P.r(ix.armUL, 0, turn);
    P.r(ix.armUR, 0.1 + 0.15 * k, 0, 0.16).r(ix.armFR, 0.45 + 0.3 * k);
  } else {
    // no shield: both fists up
    P.r(ix.armUL, 0.25 + 0.3 * k, 0.5, -0.1).r(ix.armFL, 0.25 + 0.5 * k);
    P.r(ix.armUR, 0.35 + 0.3 * k, 0, 0.2).r(ix.armFR, 0.9 + 0.5 * k);
    P.r(ix.hips, -0.08 * k).r(ix.head, 0.08 * k);
  }
}

export function poseBulwark(P: Pose, model: EnemyModel, i: AnimInput): void {
  const ix = model.index;
  const p = i.dur > 0 ? clamp01(i.t / i.dur) : 0;
  const t = i.time;
  const hurt = 1 - clamp01(i.health);
  const sh = i.shield;
  switch (i.phase) {
    case 'asleep': {
      // a statue standing square, the shield grounded in front of it
      P.r(ix.head, -0.12);
      P.r(ix.thighL, 0, 0, -0.06).r(ix.thighR, 0, 0, 0.06);
      P.r(ix.armUR, 0.05, 0, 0.1).r(ix.armFR, 0.2);
      if (sh) {
        P.aux[0] = 0.2;
        P.aux[1] = -0.25;
      } else P.r(ix.armUL, 0.05, 0.5, -0.1).r(ix.armFL, -0.3);
      break;
    }
    case 'idle': {
      // at ease: the shield's foot on the ground, slow breath
      bulwarkStance(P, ix, 0.4 + 0.15 * hurt, sh);
      const br = sin(t * 1.25);
      P.r(ix.chest, 0.016 * br).r(ix.spine, 0.01 * br);
      P.r(ix.head, 0.02 * sin(t * 0.7), 0.2 * sin(t * 0.38));
      P.r(ix.armUR, 0, 0, 0.02 * br);
      if (sh) P.aux[1] = -0.2;
      break;
    }
    case 'alert': {
      // the shield comes up off the ground with a heave and the stance sets
      const heave = 1 - smoothstep(0, 0.45, i.t);
      bulwarkStance(P, ix, 0.9 - 0.3 * heave, sh);
      if (sh) P.aux[1] = lerp(0.04, -0.2, heave) + 0.1 * sin(clamp01(i.t / 0.45) * PI);
      P.r(ix.chest, 0.08 * heave);
      break;
    }
    case 'pursue':
    case 'circle': {
      // a heavy walk behind the shield: short strides, the weight rolling from foot to foot
      const walk = smoothstep(0.15, 1.2, i.speed);
      bulwarkStance(P, ix, i.phase === 'circle' ? 1 : 0.85, sh);
      const amp = swing(model, i.speed);
      stepLeg(P, ix.thighL, ix.shinL, i.stride, amp, 0.75, i.fwd, i.side);
      stepLeg(P, ix.thighR, ix.shinR, i.stride + PI, amp, 0.75, i.fwd, i.side);
      const roll = sin(i.stride) * walk;
      P.r(ix.hips, 0, 0.07 * roll, 0.07 * roll).r(ix.chest, 0, -0.05 * roll, -0.05 * roll);
      P.r(ix.head, 0, -0.02 * roll, -0.02 * roll);
      P.r(ix.armUR, -0.22 * roll).r(ix.armFR, 0.1 * Math.abs(roll));
      if (sh) P.aux[1] = 0.03 + 0.035 * Math.abs(roll);
      else P.r(ix.armUL, 0.22 * roll);
      break;
    }
    case 'windup': {
      const k = easeOut(p * 2);
      const tremble = i.motion * easeIn(p) * 0.01 * sin(i.t * 30);
      if (i.attack === 'slam') {
        // the shield (or both fists) hauled up overhead
        bulwarkStance(P, ix, 0.7, sh);
        P.r(ix.hips, 0.12 * k)
          .r(ix.chest, 0.18 * k, 0, tremble)
          .r(ix.head, -0.1 * k);
        if (sh) {
          P.aux[1] = 0.55 * k;
          P.aux[2] = 0.05 * k;
          P.r(ix.armUL, 0.5 * k);
        } else P.r(ix.armUL, 1.7 * k).r(ix.armFL, 0.3);
        P.r(ix.armUR, 1.9 * k, 0, 0.2).r(ix.armFR, 0.2 * k);
        break;
      }
      if (!sh) {
        // no shield: the gauntlet cocked back behind the right shoulder
        bulwarkStance(P, ix, 0.9, false);
        P.r(ix.hips, 0.08 * k, -0.3 * k)
          .r(ix.chest, 0.1 * k, -0.55 * k, tremble)
          .r(ix.head, 0, 0.85 * k);
        P.r(ix.armUR, -1.2 * k, 0, 0.35 * k).r(ix.armFR, 0.8 * k);
        P.r(ix.thighL, 0.25 * k).r(ix.thighR, -0.2 * k);
        break;
      }
      // the bash's warning: the whole trunk winds to the left and the shield is drawn back beside
      // it, weight on the rear leg, the gauntlet thrown forward as a counterweight
      bulwarkStance(P, ix, 0.9, true);
      P.r(ix.hips, 0.12 * k, 0.5 * k)
        .r(ix.spine, 0.04 * k, 0.18 * k)
        .r(ix.chest, 0.06 * k, 0.5 * k, tremble);
      P.r(ix.head, 0, -1.05 * k);
      P.r(ix.armUL, -0.2 * k, 0.3 * k);
      P.aux[0] = -0.12 * k;
      P.aux[2] = 0.14 * k;
      P.r(ix.armUR, 0.85 * k, 0, 0.1).r(ix.armFR, 0.25 * k);
      P.r(ix.thighR, 0.3 * k)
        .r(ix.shinR, -0.15 * k)
        .r(ix.thighL, -0.12 * k)
        .r(ix.shinL, -0.25 * k);
      break;
    }
    case 'attack': {
      if (i.attack === 'slam') {
        // brought down into the ground
        const q = easeIn(p * 2.2);
        bulwarkStance(P, ix, 0.8 + 0.2 * q, sh);
        P.r(ix.hips, lerp(0.12, -0.4, q))
          .r(ix.chest, lerp(0.18, -0.3, q))
          .r(ix.head, 0.3 * q);
        if (sh) {
          P.aux[1] = lerp(0.55, -0.26, q);
          P.aux[2] = lerp(0.05, -0.15, q);
          P.r(ix.armUL, lerp(0.5, 0.1, q));
        } else P.r(ix.armUL, lerp(1.7, 0.6, q)).r(ix.armFL, 0.3);
        P.r(ix.armUR, lerp(1.9, 0.6, q), 0, 0.2).r(ix.armFR, 0.2);
        break;
      }
      const q = easeOut(p * 2.6);
      const hold = 1 - smoothstep(0.7, 1, p) * 0.3;
      if (!sh) {
        // the gauntlet driven straight out
        bulwarkStance(P, ix, 0.9, false);
        P.r(ix.hips, lerp(0.08, -0.3, q), lerp(-0.3, 0.3, q)).r(
          ix.chest,
          lerp(0.1, -0.15, q),
          lerp(-0.55, 0.5, q),
        );
        P.r(ix.head, 0, lerp(0.85, -0.8, q));
        P.r(ix.armUR, lerp(-1.2, 1.35, q) * hold, 0, 0.1).r(ix.armFR, lerp(0.8, -0.75, q));
        P.r(ix.thighR, 0.35 * q).r(ix.thighL, -0.25 * q);
        P.off[2] = -0.22 * q * hold;
        break;
      }
      // the bash: the trunk unwinds past square, the body drives in behind the shield, a step
      bulwarkStance(P, ix, 0.9, true);
      P.r(ix.hips, lerp(0.12, -0.34, q), lerp(0.5, -0.22, q))
        .r(ix.spine, 0, lerp(0.18, -0.08, q))
        .r(ix.chest, lerp(0.06, -0.14, q), lerp(0.5, -0.3, q));
      P.r(ix.head, 0.1 * q, lerp(-1.05, 0.6, q));
      P.r(ix.armUL, lerp(-0.2, 0.25, q), lerp(0.3, -0.1, q));
      P.aux[0] = lerp(-0.12, 0.08, q);
      P.aux[2] = lerp(0.14, -0.32, q) * hold;
      P.aux[1] = 0.06 * q;
      P.r(ix.armUR, lerp(0.85, -0.7, q), 0, 0.25).r(ix.armFR, 0.3);
      P.r(ix.thighL, lerp(-0.12, 0.55, q)).r(ix.shinL, lerp(-0.25, -0.2, q));
      P.r(ix.thighR, lerp(0.3, -0.4, q)).r(ix.shinR, -0.15);
      P.off[2] = -0.3 * q * hold;
      break;
    }
    case 'recover': {
      // spent: the shield sags to the ground, then it sets itself again
      const up = smoothstep(0.35, 1, p);
      const sag = sin(clamp01(p / 0.6) * PI);
      bulwarkStance(P, ix, 0.75, sh);
      P.r(ix.hips, -0.14 * (1 - up))
        .r(ix.chest, -0.12 * (1 - up))
        .r(ix.head, 0.12 * (1 - up));
      if (sh) P.aux[1] = -0.2 * sag * (1 - up * 0.5) + 0.03 * up;
      P.r(ix.armUR, -0.2 * (1 - up));
      break;
    }
    case 'stagger': {
      // rocked back on its heels, the shield swung wide open
      const m = 1 - smoothstep(0.45, 1, p);
      bulwarkStance(P, ix, 0.6, sh);
      P.r(ix.hips, 0.2 * m * i.hitZ, 0, -0.1 * m * i.hitX)
        .r(ix.spine, 0.1 * m)
        .r(ix.chest, 0.2 * m, 0.25 * m * i.hitX)
        .r(ix.head, 0.22 * m);
      if (sh) {
        P.r(ix.armUL, -0.15 * m, 0.95 * m, -0.25 * m);
        P.aux[1] = -0.08 * m;
      } else P.r(ix.armUL, -0.3 * m, 0, -0.8 * m);
      P.r(ix.armUR, -0.3 * m, 0, 0.75 * m).r(ix.armFR, 0.2 * m);
      P.r(ix.thighR, -0.3 * m).r(ix.shinR, -0.2 * m);
      break;
    }
    default:
      bulwarkStance(P, ix, 0.6, sh);
  }
  if (i.phase !== 'asleep')
    P.r(ix.spine, -0.06 * hurt, 0, -0.04 * hurt).r(ix.head, 0.05 * hurt, 0, 0.05 * hurt);
  const air = clamp01((Math.abs(i.vy) - 1.2) / 2.5);
  if (air > 0) {
    P.r(ix.thighL, 0.4 * air)
      .r(ix.shinL, -0.7 * air)
      .r(ix.thighR, 0.25 * air)
      .r(ix.shinR, -0.8 * air);
    P.flat *= 1 - air;
  }
}

export const POSERS: Record<ViewKind, (P: Pose, model: EnemyModel, i: AnimInput) => void> = {
  stalker: poseStalker,
  bulwark: poseBulwark,
  // progression: drawn on the base kinds' rigs
  skitter: poseStalker,
  mason: poseBulwark,
  // chapter 2 (maren)
  lancer: poseLancer,
  skimmer: poseSkimmer,
  // chapter 3 (emberlock)
  forgehand: poseBulwark,
  tinker: poseStalker,
  turret: poseTurret,
};

/** The pose to put on the bones: the blended pose with its feet planted. */
export function solve(out: Pose, blended: Pose, model: EnemyModel): Pose {
  out.copy(blended);
  if (!model.air) plant(out, model.index, model.leg);
  return out;
}

// ===== stride ====================================================================================

/**
 * Advance the stride cycle by the distance actually covered, so cadence and step length follow
 * the real speed and the feet do not skate. Returns the new phase (radians, unbounded).
 */
export function advanceStride(kind: ViewKind, stride: number, dist: number, speed: number): number {
  return stride + (dist / strideLength(kind, speed)) * PI * 2;
}

/** The phase within a stride cycle at which the left foot lands (the right lands half a cycle on). */
export const FOOT_DOWN = 2.0;

/** Foot plants between two stride phases: 0 none, 1 the left foot, 2 the right, 3 both (a long frame). */
export function footfalls(prev: number, next: number): number {
  let out = 0;
  const cyc = PI * 2;
  if (Math.floor((next - FOOT_DOWN) / cyc) > Math.floor((prev - FOOT_DOWN) / cyc)) out |= 1;
  if (Math.floor((next - FOOT_DOWN - PI) / cyc) > Math.floor((prev - FOOT_DOWN - PI) / cyc)) out |= 2;
  return out;
}

// ===== blending ==================================================================================

/** Seconds to cross-fade into a phase (from anything), and special cases by "from>to". */
const BLEND_TO: Record<EnemyPhase, number> = {
  asleep: 0.4,
  idle: 0.32,
  alert: 0.2,
  pursue: 0.22,
  circle: 0.24,
  windup: 0.14,
  attack: 0.07,
  recover: 0.12,
  stagger: 0.08,
  dead: 0.1,
};
/** Waking is slow and heavy: the statue rises into whatever it does next. */
const WAKE_BLEND = 0.6;

export function blendTime(from: EnemyPhase, to: EnemyPhase, weight: number): number {
  if (from === 'asleep') return WAKE_BLEND * (0.85 + 0.4 * weight);
  // heavier bodies change attitude a little more slowly
  return BLEND_TO[to] * (0.9 + 0.35 * weight);
}

/**
 * Holds the pose on screen. When the phase (or the attack) changes it freezes what is showing and
 * fades from that to the live target, so the output is continuous whatever the input does.
 */
export class Blender {
  readonly cur: Pose;
  private from: Pose;
  private t = 1;
  private dur = 0;
  private key = '';
  private started = false;

  constructor(bones: number) {
    this.cur = new Pose(bones);
    this.from = new Pose(bones);
  }

  /** Forget the history: the next pose is taken as it is (a view being reused). */
  reset() {
    this.started = false;
    this.t = 1;
    this.key = '';
  }

  /** 0..1 through the current cross-fade (1 = settled on the phase's own pose). */
  get settled() {
    return this.dur > 0 ? clamp01(this.t / this.dur) : 1;
  }

  update(target: Pose, phase: EnemyPhase, attack: string, prev: EnemyPhase, weight: number, dt: number) {
    const key = phase + ':' + attack;
    if (!this.started) {
      this.cur.copy(target);
      this.started = true;
      this.key = key;
      this.t = 1;
      this.dur = 0;
      return;
    }
    if (key !== this.key) {
      this.key = key;
      this.from.copy(this.cur);
      this.t = 0;
      this.dur = blendTime(prev, phase, weight);
    }
    if (this.dur > 0 && this.t < this.dur) {
      this.t = Math.min(this.dur, this.t + dt);
      this.cur.mix(this.from, target, smoothstep(0, 1, this.t / this.dur));
    } else this.cur.copy(target);
  }
}

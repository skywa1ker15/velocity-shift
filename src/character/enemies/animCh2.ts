/**
 * Poses for Chapter 2's Wardens (pure, as anim.ts).
 *
 * The Lancer walks, hops and staggers as the Stalker does (it stands on the Stalker's skeleton),
 * upright instead of crouched, with its own arms: the lance carried level at the hip, brought up
 * to the shoulder and held dead still while it paints its line, a recoil when it fires, and a
 * short butt-stroke for its jab.
 *
 * The Skimmer flies: its wings beat (slowly while it glides, hard as it climbs), it banks into its
 * turns, it rears up and fans its tail during the hold before a dive, then folds its wings back
 * and drops its head along the dive.
 */
import { clamp, clamp01, smoothstep } from '../../core/math';
import { poseStalker, type AnimInput, type Pose } from './anim';
import type { EnemyModel } from './rig';

const sin = Math.sin;
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;

/** The lance at the shoulder, aimed: `k` 0 carried at the hip .. 1 raised and level. */
function lanceUp(P: Pose, ix: Record<string, number>, k: number) {
  // right arm forward and up so the lance comes level at the shoulder
  P.r(ix.armUR, 0.95 * k, 0, 0.12 * k)
    .r(ix.armFR, 0.65 * k)
    .r(ix.bladeR, -1.55 * k);
  // the left hand comes across to steady the shaft
  P.r(ix.armUL, 0.85 * k, 0, -0.55 * k).r(ix.armFL, 0.9 * k);
  // the body squares to the line and the head drops to sight along it
  P.r(ix.chest, -0.05 * k, 0.1 * k).r(ix.head, 0.08 * k, -0.08 * k);
}

export function poseLancer(P: Pose, model: EnemyModel, i: AnimInput): void {
  const ix = model.index;
  // legs and trunk from the Stalker (its arms are overwritten below), then stood up straighter
  poseStalker(P, model, i);
  const p = i.dur > 0 ? clamp01(i.t / i.dur) : 0;
  // undo the Stalker's arm poses: zero the arm and blade bones, then pose them for the lance
  for (const n of ['armUL', 'armFL', 'bladeL', 'armUR', 'armFR', 'bladeR']) {
    const b = ix[n] * 3;
    P.rot[b] = P.rot[b + 1] = P.rot[b + 2] = 0;
  }
  // stand taller than a Stalker: give back some of its crouch
  if (i.phase !== 'asleep') P.r(ix.hips, 0.18).r(ix.head, -0.12);
  switch (i.phase) {
    case 'asleep':
      // a statue at attention: the lance upright beside it
      P.r(ix.armUR, 0, 0, 0.08).r(ix.armFR, 0.25).r(ix.bladeR, -1.5);
      P.r(ix.armUL, 0.1, 0, -0.1).r(ix.armFL, 0.3);
      break;
    case 'windup': {
      if (i.attack === 'jab') {
        // drawing the butt back
        const k = easeOut(p * 2);
        P.r(ix.armUR, -0.6 * k, 0, 0.2)
          .r(ix.armFR, 1.1 * k)
          .r(ix.bladeR, 0.4 * k);
        P.r(ix.chest, 0, 0.35 * k);
        break;
      }
      // painting the line: up to the shoulder, then dead still (a tremble only at the very end)
      const k = easeOut(p * 3.5);
      lanceUp(P, ix, k);
      const late = smoothstep(0.85, 1, p) * i.motion;
      P.r(ix.armFR, 0.01 * late * sin(i.t * 40));
      break;
    }
    case 'attack': {
      if (i.attack === 'jab') {
        const k = easeOut(p * 3);
        P.r(ix.armUR, 0.9 * k, 0, 0.1)
          .r(ix.armFR, 0.2)
          .r(ix.bladeR, -0.6 * k);
        P.r(ix.chest, -0.08 * k, -0.3 * k);
        break;
      }
      // the shot: a hard recoil that kicks the lance up and the body back
      lanceUp(P, ix, 1);
      const kick = 1 - easeOut(p * 1.6);
      P.r(ix.armUR, -0.25 * kick)
        .r(ix.bladeR, 0.3 * kick)
        .r(ix.chest, 0.12 * kick)
        .r(ix.spine, 0.06 * kick);
      break;
    }
    case 'recover': {
      // lowering the lance again
      lanceUp(P, ix, 1 - easeOut(p * 1.5));
      break;
    }
    case 'stagger':
      P.r(ix.armUR, -0.4, 0, 0.5).r(ix.armFR, 0.6).r(ix.bladeR, -0.4);
      P.r(ix.armUL, -0.3, 0, -0.6).r(ix.armFL, 0.5);
      break;
    default: {
      // carried at the hip, swinging a little with the walk
      const sw = clamp(i.speed / 6, 0, 1);
      P.r(ix.armUR, 0.1 + 0.08 * sw * sin(i.stride), 0, 0.12).r(ix.armFR, 0.25);
      P.r(ix.armUL, -0.1 + 0.18 * sw * sin(i.stride + Math.PI), 0, -0.12).r(ix.armFL, 0.5);
      P.r(ix.bladeL, 0, 0.2);
      // breathing
      P.r(ix.chest, 0.02 * sin(i.time * 1.6));
    }
  }
}

export function poseSkimmer(P: Pose, model: EnemyModel, i: AnimInput): void {
  const ix = model.index;
  const p = i.dur > 0 ? clamp01(i.t / i.dur) : 0;
  const t = i.time;
  // wing beat: a slow glide beat, harder while climbing or holding
  let beat = 0.35,
    rate = 5;
  if (i.vy > 1) {
    beat = 0.7;
    rate = 9;
  }
  if (i.phase === 'windup') {
    beat = 0.8;
    rate = 10;
  }
  // banking into the turn (side speed) and pitching with the climb
  const bank = clamp(i.side * clamp(i.speed / 8, 0, 1), -1, 1) * 0.55;
  const pitch = clamp(i.vy / 10, -0.7, 0.5);
  P.r(ix.hips, pitch, 0, -bank);
  switch (i.phase) {
    case 'asleep':
      // perched as a statue: wings folded, head down
      P.r(ix.armUL, 0, 0, -1.1).r(ix.armUR, 0, 0, 1.1).r(ix.armFL, 0, 0, -1.4).r(ix.armFR, 0, 0, 1.4);
      P.r(ix.head, 0.4);
      P.flat = 0;
      return;
    case 'windup': {
      // the hold: rearing back, tail fanned, wings spread wide and beating
      const k = easeOut(p * 2.5);
      P.r(ix.hips, 0.5 * k).r(ix.head, -0.4 * k);
      P.r(ix.thighL, -0.5 * k)
        .r(ix.shinL, -0.4 * k)
        .r(ix.footL, -0.4 * k);
      P.r(ix.thighR, 0, 0.4 * k);
      break;
    }
    case 'attack': {
      // the dive: wings folded back, head down along the line, tail straight
      const k = easeOut(p * 4);
      const out = smoothstep(0.65, 1, p);
      P.r(ix.hips, -0.9 * k * (1 - out));
      P.r(ix.armUL, 0, -0.9 * k * (1 - out), -0.15).r(ix.armUR, 0, 0.9 * k * (1 - out), 0.15);
      P.r(ix.armFL, 0, -0.5 * k * (1 - out)).r(ix.armFR, 0, 0.5 * k * (1 - out));
      beat *= out;
      break;
    }
    case 'stagger':
      P.r(ix.hips, 0.4, 0, 0.6 * sin(i.t * 12) * i.motion);
      beat = 0.9;
      rate = 14;
      break;
  }
  const w = sin(t * rate) * beat;
  P.r(ix.armUL, 0, 0, -w).r(ix.armUR, 0, 0, w);
  P.r(ix.armFL, 0, 0, -w * 0.6).r(ix.armFR, 0, 0, w * 0.6);
  // the tail sways
  P.r(ix.thighL, 0, 0.15 * sin(t * 2.1))
    .r(ix.shinL, 0, 0.2 * sin(t * 2.1 - 0.6))
    .r(ix.footL, 0, 0.25 * sin(t * 2.1 - 1.2));
  P.flat = 0;
}

/**
 * chapter 3 (emberlock): the turret: it stands; its barrel dips and settles while it paints its
 * line, kicks back when it fires, and droops when it is broken.
 */
export function poseTurret(P: Pose, model: EnemyModel, i: AnimInput): void {
  const ix = model.index;
  const p = i.dur > 0 ? clamp01(i.t / i.dur) : 0;
  P.flat = 0;
  switch (i.phase) {
    case 'windup':
      P.r(ix.head, -0.05 * easeOut(p) + 0.01 * sin(i.time * 30) * i.motion);
      break;
    case 'attack':
      P.r(ix.head, 0.18 * (1 - p));
      break;
    case 'dead':
      P.r(ix.head, 0.5 * clamp01(p * 2)).r(ix.chest, 0, 0, 0.2 * clamp01(p * 2));
      break;
    case 'asleep':
      // folded down: the barrel lowered, still
      P.r(ix.head, 0.3);
      break;
    default:
      P.r(ix.head, 0.02 * sin(i.time * 1.3) * i.motion);
  }
}

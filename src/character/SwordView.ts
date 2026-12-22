/**
 * The Shift Edge in first person. The blade's direction is the simulation's (`bladeDir`) and is
 * never bent; around it the body coils against the cut, drives through it and settles (see
 * Body.ts's header). The body owns the arms' springs and two-bone IK; this view says where the
 * blade is each frame and how the hand holds it.
 *
 *  - carry: upright and tipped a little forward in the right of the view (SwordPhase.Ready);
 *  - attack: wind-up, cut, follow-through from the sword's own clock; the off hand guards, then
 *    whips out of the blade's way (`overlay`);
 *  - draw / sheathe: over the right shoulder, out of the back scabbard.
 */
import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Strength, SwordForm } from '../core/presentation';
import { swingHilt } from '../fx/SlashFx';
import {
  bladeDir,
  DRAW_TIME,
  drawDir,
  readyDir,
  SHEATHE_TIME,
  Slash,
  SLASHES,
  SwordPhase,
  windupOf,
  type Sword,
} from '../gameplay/Sword';
import type { MotionProfile } from '../settings/settings';
import { SWORD } from './SwordModel';
import { SwordRig } from './SwordRig';

/** What the sword view may read of the body this frame (camera space, +x right, +y up, -z forward). */
export interface BodyFrame {
  /** Seconds the body has run, the stride's phase (radians) and speed / 11 m/s (0..1.4). */
  readonly t: number;
  readonly phase: number;
  readonly sp: number;
  /** Look lag (the hands trail a fast turn), sideways speed -1..1. */
  readonly sway: { readonly x: number; readonly y: number };
  readonly lateral: number;
  /** 0..1: rising, falling, breathing offset (m), share of the pose that is slide / run / idle. */
  readonly rise: number;
  readonly fall: number;
  readonly breathe: number;
  readonly slide: number;
  readonly run: number;
  readonly idle: number;
  /** 0..1 how deep in a landing the body is (grounded only), and the stride's push / brake. */
  readonly land: number;
  readonly accel: number;
  readonly motion: MotionProfile;
  /**
   * Drive the shoulders and torso this frame: spring targets for the turn (pitch, yaw, roll in
   * radians) and the shift (m), with the spring's stiffness and damping ratio. Call it once from
   * `pose`. Afterwards `turnInv` (the inverse of the turn) and `pushed` (the sprung shift) say how
   * to carry a target given in the eye's frame into the turned body's.
   */
  torso(twist: THREE.Vector3, push: THREE.Vector3, k: number, ratio: number, dt: number): void;
  readonly turnInv: THREE.Quaternion;
  readonly pushed: THREE.Vector3;
}

/** One hand as the sword holds it. */
export interface Grip {
  /** The sword holds this hand this frame (otherwise it follows the run). */
  held: boolean;
  /** Wrist target in the turned body's frame, and the hand's orientation. */
  readonly wrist: THREE.Vector3;
  readonly q: THREE.Quaternion;
  curl: number;
  pole: number;
  /** Spring stiffness, and damping as a multiple of its square root (below ~2 it overshoots). */
  stiff: number;
  damp: number;
}

/** The pose channels of a free hand the sword may lay an overlay on. */
export interface ArmChannels {
  tRoll: number;
  tBend: number;
  tCurl: number;
  tSplay: number;
  tPole: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
/** How much harder a stroke of each strength is acted (index = strength). */
export const WEIGHT = [1, 1, 1.45, 1.8];
/** Direction of the carried blade in view space (see SwordPhase.Ready). */
const CARRY: [number, number, number] = [0.34, 0.85, -0.4];

const _m = new THREE.Matrix4();
const _v4 = new THREE.Vector3();
const _sb = new THREE.Vector3();
const _se = new THREE.Vector3();
const _sz = new THREE.Vector3();
const _sx = new THREE.Vector3();
const _sh = new THREE.Vector3();
const _sa = new THREE.Vector3();
const _sr = new THREE.Vector3();
const _sg = new THREE.Vector3();

const grip = (): Grip => ({
  held: false,
  wrist: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  curl: 1.05,
  pole: 0.5,
  stiff: 900,
  damp: 1.7,
});

export class SwordView {
  /** The sword: one skinned mesh that changes form (see SwordRig). */
  readonly rig: SwordRig;
  readonly grips: readonly [Grip, Grip] = [grip(), grip()];
  /** The simulation's sword, whose state drives the sword arm (null: no sword). */
  sword: Sword | null = null;
  /** Camera-space blade base and tip of the drawn sword (for effects). */
  readonly bladeTip = new THREE.Vector3();
  readonly bladeBase = new THREE.Vector3();
  shown = false;
  /** 0..1 how hard the current stroke is swinging (drives the off-hand and effects). */
  swing = 0;
  powered = false;

  private swordQ = new THREE.Quaternion();
  // ---- acting a stroke ----
  /** The attack being acted (Sword.serial), and how heavily (WEIGHT[strength]). */
  private atkSerial = -1;
  private atkWeight = 1;
  /** Blade travel of the attack, camera space: cocked position to follow-through. */
  private travel = new THREE.Vector3(-1, 0, 0);
  /** 0..1 envelopes: wind-up coil, the cut and its follow-through, and draw / sheathe. */
  private atkCoil = 0;
  private atkFollow = 0;
  private drawK = 0;
  /** Comfort scale for the acted motion (Reduce Motion keeps a little of it). */
  private actK = 1;
  private twistT = new THREE.Vector3();
  private pushT = new THREE.Vector3();
  private bd: [number, number, number] = [0, 0, 0];
  private bd2: [number, number, number] = [0, 0, 0];

  constructor() {
    this.rig = new SwordRig({ ink: 0.0028, view: true });
    this.rig.group.visible = false;
  }
  get group() {
    return this.rig.group;
  }

  /** The `slash` event: the authoritative strength of the stroke that just opened. */
  onSlash(serial: number, strength: Strength) {
    if (serial === this.atkSerial) this.atkWeight = WEIGHT[strength];
  }
  get form(): SwordForm {
    return this.rig.form;
  }

  hide() {
    this.rig.group.visible = false;
    this.shown = false;
    this.swing = 0;
    this.atkCoil = this.atkFollow = this.drawK = 0;
    this.grips[0].held = this.grips[1].held = false;
  }

  /**
   * Work out where the sword is this frame (camera space): blade direction, hilt position and
   * edge direction, then the hand orientation that holds it and the wrist target for the IK.
   * Returns false while the sword is on the back.
   */
  pose(dt: number, f: BodyFrame): boolean {
    const sw = this.sword;
    const g = this.grips[0];
    this.grips[1].held = false;
    this.actK = clamp(f.motion.intensity, 0.3, 1.15);
    if (!sw || sw.phase === SwordPhase.Sheathed) {
      this.hide();
      f.torso(this.twistT.set(0, 0, 0), this.pushT.set(0, 0, 0), 150, 0.8, dt);
      return false;
    }
    const b = this.bd,
      e = this.bd2;
    const ak = f.motion.armSway;
    const land = f.land;
    let w = 0; // 0 = resting guard hilt, 1 = swinging arc hilt
    let visible = true;
    let reach = 0; // 0..1 how far behind the shoulder the hand is (drawing / sheathing)
    let swing = 0;
    let coil = 0;
    let follow = 0;
    let draw = 0;
    let lead = 0; // metres the hilt runs ahead along the blade's travel
    let flare = 0; // metres the hilt arcs out to the side while drawing
    g.stiff = 700;
    g.damp = 1.7;
    const tw = this.twistT.set(0, 0, 0);
    const ps = this.pushT.set(0, 0, 0);
    let bodyK = 150,
      bodyD = 0.8;
    switch (sw.phase) {
      case SwordPhase.Drawing:
      case SwordPhase.Sheathing: {
        const drawing = sw.phase === SwordPhase.Drawing;
        let k = drawing ? sw.t / DRAW_TIME : 1 - sw.t / SHEATHE_TIME;
        k = clamp(k, 0, 1);
        drawDir(clamp((k - 0.25) / 0.75, 0, 1), b);
        reach = 1 - clamp(k / 0.45, 0, 1);
        visible = k > 0.28;
        e[0] = 0;
        e[1] = 0;
        e[2] = -1;
        // the shoulder turns toward the hilt and the hilt travels a wide arc out to the side;
        // putting it away starts with a short flick of the blade down and out
        const arc = Math.sin(k * Math.PI);
        draw = arc;
        flare = 0.07 * arc * ak;
        if (!drawing) {
          const fl = Math.sin(clamp((1 - k) / 0.38, 0, 1) * Math.PI) * ak;
          b[0] += 0.3 * fl;
          b[1] -= 0.55 * fl;
          b[2] -= 0.45 * fl;
        }
        tw.set(0.03 * arc, -0.085 * arc, -0.035 * arc);
        ps.set(0.006 * arc, 0.008 * arc, 0.01 * arc);
        // a loose, slightly under-damped hand: the blade arrives with a little settle
        g.stiff = 520;
        g.damp = drawing ? 1.25 : 1.5;
        bodyK = 190;
        bodyD = 0.75;
        break;
      }
      case SwordPhase.Ready: {
        // carried upright and tipped a little forward, so the blade (and whatever form it has
        // taken) stands in the right of the view; the simulation's own guard direction, back over
        // the shoulder, would leave only the hilt on screen. Strokes still start from the
        // simulation's pose: the hand springs across in the wind-up.
        const r = CARRY;
        void readyDir;
        // the carried blade follows the body: tip lifts on the way up, drops when falling, points
        // low and forward in a slide, lags behind a fast look, dips with a landing, and is never
        // quite still when standing
        const drift = f.idle * ak;
        b[0] = r[0] - f.sway.x * 1.5 * ak + f.lateral * 0.08 * ak + Math.sin(f.t * 0.9) * 0.02 * drift;
        b[1] =
          r[1] +
          (f.rise * 0.12 - f.fall * 0.16 - f.slide * 0.25) * ak -
          land * 0.3 +
          Math.sin(f.t * 1.3 + 1) * 0.014 * drift;
        b[2] = r[2] + f.slide * 0.15 * ak - land * 0.18;
        e[0] = 0;
        e[1] = 0.2;
        e[2] = -1;
        g.damp = 1.3;
        break;
      }
      case SwordPhase.Attack: {
        const p = sw.pose,
          sl = SLASHES[p.kind];
        const wu = windupOf(p);
        if (sw.serial !== this.atkSerial) {
          // a new stroke: note which way the blade will travel, and how heavy it is until the
          // `slash` event says for certain (finishers, quick-draws and aerial cuts are heavy;
          // anything swung during a sword power-up is special)
          this.atkSerial = sw.serial;
          bladeDir(p, wu, b);
          bladeDir(p, wu + sl.active, e);
          this.travel.set(e[0] - b[0], e[1] - b[1], e[2] - b[2]).normalize();
          this.atkWeight =
            WEIGHT[
              this.powered ? 3 : p.kind === Slash.Vertical || p.kind === Slash.Aerial || p.fromSheath ? 2 : 1
            ];
        }
        const st = sw.t;
        bladeDir(p, st, b);
        bladeDir(p, st + 0.012, e);
        e[0] -= b[0];
        e[1] -= b[1];
        e[2] -= b[2];
        if (Math.hypot(e[0], e[1], e[2]) < 1e-4) {
          e[0] = 0;
          e[1] = 0;
          e[2] = -1;
        }
        const tr = st - wu - sl.active;
        const wgt = this.atkWeight;
        const act = this.actK;
        // heavy strokes hang in the follow-through longer before the arm comes home
        const hang = sl.recover * (0.7 + (wgt - 1) * 0.25);
        w = st < wu ? clamp(st / (wu * 0.8), 0, 1) : tr < 0 ? 1 : 1 - smooth01(tr / hang);
        swing = st < wu ? 0 : tr < 0 ? 1 : 1 - clamp(tr / (sl.recover * 0.6), 0, 1);
        if (p.fromSheath && st < wu * 0.45) {
          reach = 1 - st / (wu * 0.45);
          visible = st > wu * 0.2;
        }
        const tv = this.travel;
        if (st < wu) {
          // ANTICIPATION: everything goes the other way first
          coil = 1 - (1 - st / wu) ** 2;
          lead = -0.05 * coil * wgt;
          tw.set(-tv.y * 0.05, tv.x * 0.1, -tv.x * 0.045).multiplyScalar(coil * wgt * act);
          ps.set(-tv.x * 0.012, -tv.y * 0.012 + 0.006, 0.014).multiplyScalar(coil * wgt * act);
          // (wind-ups last well under a tenth of a second: the coil has to be quick to be seen)
          bodyK = 2400;
          bodyD = 0.85;
          g.stiff = 1700;
        } else if (tr < 0) {
          // THE CUT: shoulders and torso go through with the blade; the body drops and lunges
          follow = 1;
          lead = 0.035 * wgt;
          tw.set(tv.y * 0.085, -tv.x * 0.15, tv.x * 0.07).multiplyScalar(wgt * act);
          ps.set(tv.x * 0.022, tv.y * 0.02 - 0.012 * wgt, -0.03 * wgt).multiplyScalar(act);
          bodyK = 620;
          bodyD = 0.8;
          g.stiff = 1700;
        } else {
          // FOLLOW-THROUGH AND RECOVERY: the springs carry the turn past its mark and bring it
          // home; the heavier the stroke, the softer (slower) the spring
          const k = clamp(tr / sl.recover, 0, 1);
          follow = 1 - smooth01(k / 0.75);
          lead = 0.05 * wgt * (1 - smooth01(k / 0.6));
          const hold = 1 - smooth01(k / 0.45);
          tw.set(tv.y * 0.05, -tv.x * 0.08, tv.x * 0.04).multiplyScalar(hold * wgt * act);
          ps.set(tv.x * 0.012, tv.y * 0.012 - 0.01 * wgt, -0.012 * wgt).multiplyScalar(hold * act);
          bodyK = 150 / wgt;
          bodyD = 0.5;
          g.stiff = lerp(1100, 480, k) / (0.6 + 0.4 * wgt);
          g.damp = 1.2;
        }
        break;
      }
    }
    this.swing = swing;
    this.atkCoil = coil;
    this.atkFollow = follow;
    this.drawK = draw;
    f.torso(tw, ps, bodyK, bodyD, dt);
    // the blade's direction is the simulation's; the turn of the body must not bend it, so the
    // direction is expressed in the turned body's frame
    const inv = f.turnInv;
    _sb.set(b[0], b[1], b[2]).normalize().applyQuaternion(inv);
    // edge: perpendicular to the blade, along its travel
    _se.set(e[0], e[1], e[2]).applyQuaternion(inv);
    _se.addScaledVector(_sb, -_se.dot(_sb));
    if (_se.lengthSq() < 1e-8) _se.set(0, 0, -1).addScaledVector(_sb, _sb.z);
    _se.normalize();
    _sz.crossVectors(_se, _sb);
    _m.makeBasis(_se, _sb, _sz);
    this.swordQ.setFromRotationMatrix(_m);
    // the hand: its -X runs up the blade, +Y (knuckles) along the edge
    _sx.copy(_sb).negate();
    _m.makeBasis(_sx, _se, _sz);
    g.q.setFromRotationMatrix(_m);

    // where the hilt is: resting low at the right, or carried on an arc around the chest
    const sp = f.sp;
    const bob = Math.sin(f.phase * 2) * 0.012 * sp;
    // the carried hilt keeps the stride's rhythm, tucks low and back in a slide, rides up and down
    // with the arc, hangs back when pushing off and leads when braking, lags the look, breathes
    // when standing and sinks with a landing
    _sh.set(
      0.27 + (Math.sin(f.phase) * 0.012 * sp * f.run - f.slide * 0.03 + f.sway.x * 0.5) * ak,
      -0.3 +
        bob +
        (f.rise * 0.03 - f.fall * 0.02 - f.slide * 0.05 + f.sway.y * 0.5) * ak +
        f.breathe * f.idle -
        land * 0.07,
      -0.37 + (f.slide * 0.06 + f.accel * 0.03) * ak - land * 0.03,
    );
    this.bd[0] = b[0];
    this.bd[1] = b[1];
    this.bd[2] = b[2];
    const bl = Math.hypot(b[0], b[1], b[2]) || 1;
    this.bd[0] /= bl;
    this.bd[1] /= bl;
    this.bd[2] /= bl;
    swingHilt(this.bd, _sa);
    _sh.lerp(_sa, w);
    // the hilt draws back against the cut, then runs ahead of it (less so downward: a chop that
    // ran on would leave the view), and the arm commits: it reaches forward through the cut and
    // the follow-through, which the forward shoulder now allows
    if (lead !== 0) {
      _v4.copy(this.travel);
      if (_v4.y < 0) _v4.y *= 0.35;
      _sh.addScaledVector(_v4, lead * this.actK);
    }
    const commit = follow * Math.min(1.5, this.atkWeight) * this.actK;
    _sh.z -= 0.06 * commit;
    _sh.y += 0.03 * commit;
    _sh.x += flare;
    _sh.y += flare * 0.4;
    // drawing: the hand reaches back over the shoulder to the hilt
    if (reach > 0) _sh.lerp(_sr.set(0.2, 0.06, 0.08), reach);
    // (the hilt target is in the eye's frame too: carry it into the turned body's)
    _sh.sub(f.pushed).applyQuaternion(inv);
    // grip point → wrist
    _sg.set(0, 0.075, -0.024).applyQuaternion(g.q);
    g.wrist.copy(_sh).sub(_sg);
    g.curl = 1.05;
    g.pole = 0.5;
    g.held = true;
    this.rig.group.visible = visible;
    this.shown = visible;
    return true;
  }

  /**
   * The free hand acts the stroke too: it comes in to guard while the blade is cocked, then
   * whips out of the blade's way and back to the hip as the cut goes through.
   */
  overlay(_side: 1 | -1, t: THREE.Vector3, a: ArmChannels, stiff: number): number {
    const tv = this.travel;
    const wgt = this.atkWeight * this.actK;
    const c = this.atkCoil * wgt;
    const f = this.atkFollow * wgt;
    if (c > 0.001) {
      t.x += 0.045 * c;
      t.y += 0.03 * c;
      t.z -= 0.05 * c;
      a.tCurl = lerp(a.tCurl, 0.3, Math.min(1, c));
      a.tSplay = Math.max(a.tSplay, 0.5 * Math.min(1, c));
    }
    if (f > 0.001) {
      const up = Math.max(0, tv.y);
      t.x += (tv.x * 0.06 - 0.03 - up * 0.05) * f;
      t.y += (up * 0.07 - Math.max(0, -tv.y) * 0.03 - 0.015) * f;
      t.z += (0.09 - up * 0.04) * f;
      const k = Math.min(1, f);
      // rising cuts throw the hand open for balance; the rest clench it at the hip
      a.tCurl = lerp(a.tCurl, up > 0.4 ? 0.08 : 0.95, k);
      a.tSplay = Math.max(a.tSplay, up > 0.4 ? k : 0);
      a.tRoll += tv.x * 0.5 * k;
      stiff = Math.max(stiff, 260);
    }
    // drawing and sheathing: the hand goes to the scabbard strap at the chest
    const d = this.drawK * this.actK;
    if (d > 0.001) {
      t.x += 0.07 * d;
      t.y += 0.05 * d;
      t.z += 0.05 * d;
      a.tCurl = lerp(a.tCurl, 0.9, d);
    }
    return stiff;
  }

  place(_side: 1 | -1, hand: THREE.Object3D) {
    // follow the actual (sprung) hand so blade and fist never separate
    _sg.set(0, 0.075, -0.024).applyQuaternion(hand.quaternion);
    _sh.copy(hand.position).add(_sg);
    const g = this.rig.group;
    g.quaternion.copy(this.swordQ);
    _sb.set(0, 1, 0).applyQuaternion(this.swordQ);
    g.position.copy(_sh).addScaledVector(_sb, -SWORD.grip);
    this.bladeBase.copy(g.position);
    this.bladeTip.copy(g.position).addScaledVector(_sb, SWORD.bladeLength);
  }

  setAccent(hex: number) {
    this.rig.setAccent(hex);
  }
  setGlow(k: number) {
    this.rig.setGlow(k);
  }
  setMotion(m: MotionProfile) {
    this.rig.setIntensity(m.intensity);
  }
  dispose() {
    this.rig.dispose();
  }
}

/**
 * Weapon view 1: the Twin Fangs in first person (see WeaponView.ts for the pattern).
 *
 *  - CARRY: one fang in each hand, low in its own lower corner of the view, blade forward and a
 *    little out, edge in; both follow the run (stride, look lag, rise and fall, slide, landing,
 *    breathing) and never cross the middle of the view.
 *  - CUTS: the hand of the cut swings its blade along the simulation's own stroke (`fangDir`): a
 *    quick coil the other way, the cut with the shoulders turning into it, a follow-through that
 *    springs back to the carry. The other hand draws back a touch to make room, so the strokes
 *    alternate visibly. A flurry is the same with smaller, faster strokes.
 *  - CROSSFALL: both blades cross high in front as the dash starts, then shear apart down and out
 *    through the target at the moment the runner passes it (the X-cut), shoulders pitched forward.
 *  - SWITCH: stowing drops both hands down and out of view, blades turning point-down to the hip
 *    sheaths; drawing is the same in reverse.
 *
 * Everything is camera space and presentation only; no allocation per frame. The torso is driven
 * lighter than the sword's: the Fangs are the quick weapon.
 */
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { fangDir, fangGuard, type FangStroke, type FangsWeapon } from '../../combat/weapons/fangs';
import { fangHilt, fangRest } from '../../fx/fangPath';
import { createCharacterMaterial, type CharacterMaterial } from '../../render/ink';
import type { MotionProfile } from '../../settings/settings';
import { buildFangs, FANG } from '../FangsModel';
import { finishTints } from '../weaponFinish';
import type { ArmChannels, BodyFrame, Grip, Stow, WeaponView } from './WeaponView';

type V = [number, number, number];
const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const n3 = (x: number, y: number, z: number): V => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** The X-cut, for the right hand (the left mirrors it): crossed high in front, then sheared down and out. */
export const X_CUT: FangStroke = {
  windup: 0.06,
  active: 0.1,
  recover: 0.16,
  A: n3(-0.5, 0.8, -0.33),
  M: n3(0.1, 0.12, -1),
  E: n3(0.82, -0.5, -0.28),
  power: 0.8,
};
/** Seconds before the pass at which the X-cut releases. */
const X_LEAD = 0.05;

const _m = new THREE.Matrix4();
const _b = new THREE.Vector3();
const _e = new THREE.Vector3();
const _z = new THREE.Vector3();
const _x = new THREE.Vector3();
const _h = new THREE.Vector3();
const _a = new THREE.Vector3();
const _g = new THREE.Vector3();
const _tw = new THREE.Vector3();
const _ps = new THREE.Vector3();
const _d: V = [0, 0, 0];
const _d2: V = [0, 0, 0];
const _r: V = [0, 0, 0];
const _p0: V = [0, 0, 0];
const _p1: V = [0, 0, 0];
const _ce: V = [0, 0, 0];

/**
 * The edge of a stroke's blade: it leads the cut. Through the wind-up it turns from the carry's
 * edge to the cut's direction at the release; in the window it follows the blade's travel; in the
 * recovery it turns back. (Following the instantaneous travel in the wind-up would show the edge
 * pointing back the way the blade is being cocked.)
 */
function strokeEdge(s: FangStroke, side: 1 | -1, t: number, carry: V, out: V): V {
  const tangent = (at: number, o: V) => {
    fangDir(s, side, at, _p0);
    fangDir(s, side, at + 0.006, _p1);
    o[0] = _p1[0] - _p0[0];
    o[1] = _p1[1] - _p0[1];
    o[2] = _p1[2] - _p0[2];
    const l = Math.hypot(o[0], o[1], o[2]) || 1;
    o[0] /= l;
    o[1] /= l;
    o[2] /= l;
    return o;
  };
  const w = s.windup,
    end = w + s.active;
  if (t >= w && t < end - 0.006) return tangent(t, out);
  const k = t < w ? smooth01(t / w) : 1 - smooth01((t - end) / (s.recover * 0.7));
  tangent(t < w ? w : end - 0.006, out);
  out[0] = lerp(carry[0], out[0], k);
  out[1] = lerp(carry[1], out[1], k);
  out[2] = lerp(carry[2], out[2], k);
  return out;
}

const grip = (): Grip => ({
  held: false,
  wrist: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  curl: 1.05,
  pole: 0.5,
  stiff: 700,
  damp: 1.3,
});

/** One hand's fang this frame. */
interface Hand {
  side: 1 | -1;
  mesh: THREE.Mesh;
  /** Model orientation (edge X, blade Y) in the turned body's frame. */
  q: THREE.Quaternion;
  /** Blade base and tip in the arms' space (for effects). */
  base: THREE.Vector3;
  tip: THREE.Vector3;
  /** 0..1 how hard it is swinging now. */
  swing: number;
}

export class FangsView implements WeaponView {
  readonly id = 'fangs' as const;
  readonly group = new THREE.Group();
  readonly grips: readonly [Grip, Grip] = [grip(), grip()];
  /** The simulation's Fangs (null while they are not on the rack). */
  weapon: FangsWeapon | null = null;
  shown = false;
  private mat: CharacterMaterial;
  private geos: THREE.BufferGeometry[];
  private hands: [Hand, Hand];
  private actK = 1;
  private accent = new THREE.Color(0xff9a3c);
  private tint = new THREE.Color();
  private tinted = false;
  private glowK = 1;
  /** The cut being acted (its serial) and the blade travel of it, per hand. */
  private travel = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)];
  private serial = -1;

  private finish: string | null = null;
  /** progression: rebuild both blades in a shop finish (character/weaponFinish.ts). Cosmetic only. */
  setFinish(id: string | null) {
    if (id === this.finish) return;
    this.finish = id;
    const [r, l] = finishTints(id);
    const old = this.geos;
    this.geos = buildFangs(0.0026, r ?? undefined, l ?? undefined);
    this.hands[0].mesh.geometry = this.geos[0];
    this.hands[1].mesh.geometry = this.geos[1];
    for (const g of old) g.dispose();
  }

  constructor() {
    this.mat = createCharacterMaterial({ view: true });
    this.geos = buildFangs(0.0026);
    const mk = (i: 0 | 1): Hand => {
      const mesh = new THREE.Mesh(this.geos[i], this.mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return {
        side: i === 0 ? 1 : -1,
        mesh,
        q: new THREE.Quaternion(),
        base: new THREE.Vector3(),
        tip: new THREE.Vector3(),
        swing: 0,
      };
    };
    this.hands = [mk(0), mk(1)];
    this.group.visible = false;
  }

  /** Blade line of one hand's fang (0 right, 1 left) in the arms' space; false when not on show. */
  line(i: 0 | 1, base: THREE.Vector3, tip: THREE.Vector3): boolean {
    const h = this.hands[i];
    if (!this.shown || !h.mesh.visible) return false;
    base.copy(h.base);
    tip.copy(h.tip);
    return true;
  }
  /** The mesh of one hand's fang (0 right, 1 left). */
  meshOf(i: 0 | 1): THREE.Mesh {
    return this.hands[i].mesh;
  }
  /** 0..1 how hard a hand's fang is swinging. */
  swingOf(i: 0 | 1) {
    return this.hands[i].swing;
  }

  hide() {
    this.group.visible = false;
    this.shown = false;
    this.grips[0].held = this.grips[1].held = false;
    this.hands[0].swing = this.hands[1].swing = 0;
  }

  pose(dt: number, f: BodyFrame, stow: Stow | null): boolean {
    const w = this.weapon;
    if (!w && !stow) {
      this.hide();
      f.torso(_tw.set(0, 0, 0), _ps.set(0, 0, 0), 150, 0.8, dt);
      return false;
    }
    this.actK = clamp(f.motion.intensity, 0.3, 1.15);
    const act = this.actK;
    const ak = f.motion.armSway;
    const away = stow ? stow.away : 0;
    const tw = _tw.set(0, 0, 0),
      ps = _ps.set(0, 0, 0);
    let bodyK = 150,
      bodyD = 0.8;
    const cut = w && w.phase === 'cut' ? w.cut : null;
    const cross = w && w.phase === 'cross' ? w.cross : null;
    if (cut && cut.serial !== this.serial) {
      // a new cut: note which way the blade will travel
      this.serial = cut.serial;
      const s = cut.stroke;
      fangDir(s, cut.hand, s.windup, _d);
      fangDir(s, cut.hand, s.windup + s.active, _d2);
      this.travel[cut.hand > 0 ? 0 : 1].set(_d2[0] - _d[0], _d2[1] - _d[1], _d2[2] - _d[2]).normalize();
    }
    // the torso first (the hands are then expressed in the turned body's frame)
    if (cut) {
      const s = cut.stroke,
        t = cut.t;
      const tv = this.travel[cut.hand > 0 ? 0 : 1];
      const k = cut.flurry ? 0.55 : 1;
      const tr = t - s.windup - s.active;
      if (t < s.windup) {
        const c = 1 - (1 - t / s.windup) ** 2;
        tw.set(-tv.y * 0.03, tv.x * 0.06, -tv.x * 0.025).multiplyScalar(c * k * act);
        ps.set(-tv.x * 0.008, 0.004, 0.008).multiplyScalar(c * k * act);
        bodyK = 2200;
        bodyD = 0.85;
      } else if (tr < 0) {
        tw.set(tv.y * 0.05, -tv.x * 0.085, tv.x * 0.04).multiplyScalar(k * act);
        ps.set(tv.x * 0.014, tv.y * 0.01 - 0.006, -0.016).multiplyScalar(k * act);
        bodyK = 700;
        bodyD = 0.8;
      } else {
        const hold = 1 - smooth01(tr / s.recover / 0.5);
        tw.set(tv.y * 0.03, -tv.x * 0.05, tv.x * 0.02).multiplyScalar(hold * k * act);
        ps.set(tv.x * 0.008, 0, -0.008).multiplyScalar(hold * k * act);
        bodyK = 240;
        bodyD = 0.6;
      }
    } else if (cross) {
      // the dash: shoulders pitched forward and low, a pull back as the blades cross, the shear
      const rel = cross.t - (cross.passT - X_LEAD);
      const pre = clamp(cross.t / Math.max(0.04, cross.passT - X_LEAD), 0, 1);
      tw.set(-0.05 * pre, 0, 0).multiplyScalar(act);
      ps.set(0, 0.01 * pre, 0.012 * pre).multiplyScalar(act);
      if (rel >= 0) {
        const k = 1 - smooth01((rel - X_CUT.active) / 0.2);
        tw.set(0.09 * k, 0, 0).multiplyScalar(act);
        ps.set(0, -0.022 * k, -0.035 * k).multiplyScalar(act);
      }
      bodyK = 900;
      bodyD = 0.75;
    }
    if (away > 0) {
      // putting them away / drawing them: shoulders dip to the hips
      const arc = Math.sin(away * Math.PI);
      tw.set(0.05 * arc, 0, 0);
      ps.set(0, -0.012 * arc, 0.01 * arc);
      bodyK = 200;
      bodyD = 0.75;
    }
    f.torso(tw, ps, bodyK, bodyD, dt);
    const inv = f.turnInv;

    let any = false;
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i];
      const side = h.side;
      const g = this.grips[i];
      const b = _d,
        e = _d2;
      // ---- the carry
      fangGuard(side, b);
      const drift = f.idle * ak;
      b[0] +=
        (-f.sway.x * 1.2 + f.lateral * 0.06) * ak + Math.sin(f.t * 0.9 + i * 1.7) * 0.015 * drift * side;
      b[1] += (f.rise * 0.1 - f.fall * 0.14 - f.slide * 0.2) * ak - f.land * 0.25;
      b[2] += f.slide * 0.1 * ak - f.land * 0.12;
      e[0] = -side * 0.35;
      e[1] = -0.12;
      e[2] = -1;
      const bob = Math.sin(f.phase * 2 + i * Math.PI) * 0.011 * f.sp;
      fangRest(side, _h);
      _h.x +=
        (Math.sin(f.phase + i * Math.PI) * 0.01 * f.sp * f.run - side * f.slide * 0.03 + f.sway.x * 0.5) * ak;
      _h.y +=
        bob +
        (f.rise * 0.03 - f.fall * 0.02 - f.slide * 0.05 + f.sway.y * 0.5) * ak +
        f.breathe * f.idle -
        f.land * 0.06;
      _h.z += (f.slide * 0.05 + f.accel * 0.03) * ak - f.land * 0.03;
      g.stiff = 700;
      g.damp = 1.3;
      let swing = 0;
      // ---- a cut by this hand
      if (cut && cut.hand === side) {
        const s = cut.stroke,
          t = cut.t;
        const tr = t - s.windup - s.active;
        fangDir(s, side, t, _r);
        _ce[0] = e[0];
        _ce[1] = e[1];
        _ce[2] = e[2];
        strokeEdge(s, side, t, _ce, e);
        // from the carried hilt onto the stroke's arc, and back home in the recovery
        const wk =
          t < s.windup
            ? clamp(t / (s.windup * 0.8), 0, 1)
            : tr < 0
              ? 1
              : 1 - smooth01(tr / (s.recover * 0.8));
        b[0] = _r[0];
        b[1] = _r[1];
        b[2] = _r[2];
        fangHilt(side, _r, _a);
        _h.lerp(_a, wk);
        const tv = this.travel[i];
        if (t < s.windup) {
          // anticipation: the hilt draws back against the cut
          const c = 1 - (1 - t / s.windup) ** 2;
          _h.addScaledVector(tv, -0.03 * c * act);
          _h.z += 0.015 * c * act;
          g.stiff = 1800;
          g.damp = 1.6;
        } else if (tr < 0) {
          // the cut: the hilt runs ahead along it and the arm reaches through
          _h.addScaledVector(tv, 0.03 * act);
          _h.z -= 0.04 * act;
          g.stiff = 1800;
          g.damp = 1.6;
          swing = 1;
        } else {
          const k = clamp(tr / s.recover, 0, 1);
          _h.addScaledVector(tv, 0.03 * (1 - smooth01(k / 0.6)) * act);
          g.stiff = lerp(1000, 520, k);
          g.damp = 1.15;
          swing = 1 - clamp(tr / (s.recover * 0.6), 0, 1);
        }
      } else if (cut) {
        // the other hand makes room: back and in a little, ready to answer
        const s = cut.stroke;
        const env = Math.sin(clamp(cut.t / (s.windup + s.active + s.recover), 0, 1) * Math.PI);
        _h.z += 0.035 * env * act;
        _h.y -= 0.012 * env * act;
        _h.x += side * 0.012 * env * act;
        b[1] += 0.08 * env;
      }
      // ---- the Crossfall's X
      if (cross) {
        const rel = cross.t - (cross.passT - X_LEAD);
        const s = X_CUT;
        // before the release the blades are held crossed (the stroke's cocked pose); then the shear
        const t =
          rel < 0 ? s.windup * clamp(cross.t / Math.max(0.04, cross.passT - X_LEAD), 0, 1) : s.windup + rel;
        fangDir(s, side, t, b);
        _ce[0] = e[0];
        _ce[1] = e[1];
        _ce[2] = e[2];
        strokeEdge(s, side, t, _ce, e);
        // crossed: the hilts a hand apart in front of the chest, the blades meeting above them in
        // an X; the shear throws them wide and low
        const shear = rel < 0 ? 0 : smooth01(rel / (s.active + 0.04));
        _a.set(side * lerp(0.12, 0.3, shear), lerp(-0.2, -0.3, shear), lerp(-0.4, -0.36, shear));
        _h.lerp(_a, clamp(cross.t / 0.05, 0, 1));
        g.stiff = 1600;
        g.damp = 1.5;
        swing = rel >= 0 && rel < s.active + 0.08 ? 1 : 0;
      }
      // ---- stow / draw: down and out to the hips, point down
      if (away > 0) {
        // the blades turn point-down first (seen), then the hands drop to the hips
        const kb = smooth01(away / 0.55);
        const kh = smooth01((away - 0.3) / 0.7);
        b[0] = lerp(b[0], side * 0.15, kb);
        b[1] = lerp(b[1], -1, kb);
        b[2] = lerp(b[2], 0.25, kb);
        _h.x = lerp(_h.x, side * 0.3, kh);
        _h.y = lerp(_h.y, -0.66, kh);
        _h.z = lerp(_h.z, -0.2, kh);
        g.stiff = 650;
        g.damp = 1.3;
      }
      h.swing = swing;
      // ---- frames: blade and edge in the turned body's frame
      _b.set(b[0], b[1], b[2]).normalize().applyQuaternion(inv);
      _e.set(e[0], e[1], e[2]).normalize().applyQuaternion(inv);
      _e.addScaledVector(_b, -_e.dot(_b));
      if (_e.lengthSq() < 1e-8) _e.set(0, 0, -1).addScaledVector(_b, _b.z);
      _e.normalize();
      _z.crossVectors(_e, _b);
      _m.makeBasis(_e, _b, _z);
      h.q.setFromRotationMatrix(_m);
      // the hand: thumb toward the point, knuckles along the edge (the left hand is mirrored)
      if (side > 0) {
        _x.copy(_b).negate();
        _m.makeBasis(_x, _e, _z);
      } else {
        _z.negate();
        _m.makeBasis(_b, _e, _z);
      }
      g.q.setFromRotationMatrix(_m);
      _h.sub(f.pushed).applyQuaternion(inv);
      _g.set(0, 0.075, -0.024).applyQuaternion(g.q);
      g.wrist.copy(_h).sub(_g);
      g.curl = 1.05;
      g.pole = 0.5;
      g.held = true;
      const vis = away < 0.72;
      h.mesh.visible = vis;
      any = any || vis;
    }
    this.group.visible = true;
    this.shown = any;
    return true;
  }

  overlay(_side: 1 | -1, _t: THREE.Vector3, _a: ArmChannels, stiff: number) {
    return stiff;
  }

  place(side: 1 | -1, hand: THREE.Object3D) {
    const h = this.hands[side > 0 ? 0 : 1];
    _g.set(0, 0.075, -0.024).applyQuaternion(hand.quaternion);
    _h.copy(hand.position).add(_g);
    const m = h.mesh;
    m.quaternion.copy(h.q);
    _b.set(0, 1, 0).applyQuaternion(h.q);
    m.position.copy(_h).addScaledVector(_b, -FANG.grip);
    h.base.copy(m.position);
    h.tip.copy(m.position).addScaledVector(_b, FANG.bladeLength);
  }

  /** A weapon power-up is running: the Fangs glow in its colour (null: back to the run's accent). */
  setTint(hex: number | null) {
    this.tinted = hex !== null;
    if (hex !== null) this.tint.set(hex);
    this.applyColour();
  }
  get tintedBy(): number | null {
    return this.tinted ? this.tint.getHex() : null;
  }
  setAccent(hex: number) {
    this.accent.set(hex);
    this.applyColour();
  }
  private applyColour() {
    this.mat.userData.accent.value.copy(this.tinted ? this.tint : this.accent);
    this.mat.userData.glowK.value = this.glowK * (this.tinted ? 1.8 : 1);
  }
  setGlow(k: number) {
    this.glowK = k;
    this.applyColour();
  }
  setMotion(_m: MotionProfile) {}
  /** Per-level palette (the grip wraps follow the gloves' trim). */
  setPalette(h: { sleeve: number; glove: number; trim: number }) {
    this.mat.userData.sleeve.value.set(h.sleeve);
    this.mat.userData.glove.value.set(h.glove);
    this.mat.userData.trim.value.set(h.trim);
  }
  dispose() {
    for (const g of this.geos) g.dispose();
    this.mat.dispose();
    this.group.removeFromParent();
  }
}

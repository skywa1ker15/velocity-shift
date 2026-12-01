/**
 * Weapon view 3: the Breaker in first person (see WeaponView.ts for the pattern). chapter 3
 * (emberlock).
 *
 *  - CARRY: two-handed, the haft across the body from low left to the right shoulder, the head
 *    resting up behind the right of the view; it follows the run (stride, look lag, rise and fall,
 *    slide, landing, breathing).
 *  - THE SWING: through the wind-up the head draws back over the right shoulder; on the strike it
 *    sweeps across the view right to left, low; the recovery brings it back up to the carry.
 *  - THE SLAM: on the way down the head goes up overhead; on landing it comes down in front.
 *  - THE UPPERCUT: the head comes up from low in front to high, with the runner.
 *  - SWITCH: down and out to the right.
 *
 * The model (original design): a long iron haft bound with brass, a squared head of dark iron with
 * a lit seam where the Keystone's shards are set, a flat striking face and a short spike behind.
 * Model axes as the Caster's: +Y along the haft from the right hand to the head, +X the striking
 * face. Presentation only: it reads the simulation's BreakerWeapon, never input.
 */
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { SLAM, SWING, type BreakerWeapon } from '../../combat/weapons/breaker';
import { createCharacterMaterial, PartBuilder, type CharacterMaterial } from '../../render/ink';
import type { MotionProfile } from '../../settings/settings';
import type { ArmChannels, BodyFrame, Grip, Stow, WeaponView } from './WeaponView';

const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Metres from the right hand to the head's centre. */
export const BREAKER_LEN = 0.72;
const SIZE = 1.2;
const IRON = 0x34302e,
  BRASS = 0xb07a3c,
  EMBER = 0xff8a2a;

const _m = new THREE.Matrix4();
const _b = new THREE.Vector3();
const _e = new THREE.Vector3();
const _z = new THREE.Vector3();
const _x = new THREE.Vector3();
const _h = new THREE.Vector3();
const _g = new THREE.Vector3();
const _tw = new THREE.Vector3();
const _ps = new THREE.Vector3();

const cyl = (r0: number, r1: number, y0: number, y1: number, n = 10) => {
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
};

export function buildBreaker(): { body: THREE.BufferGeometry; seam: THREE.BufferGeometry } {
  const b = new PartBuilder();
  // the haft: from below the left hand to the head, brass bands where the hands go
  b.add(cyl(0.022, 0.02, -0.34, 0.66), null, IRON, { inkW: 0.8 });
  for (const y of [-0.3, -0.02, 0.06, 0.5])
    b.add(cyl(0.026, 0.026, y - 0.012, y + 0.012), null, BRASS, { noInk: true });
  b.add(cyl(0.03, 0.026, -0.37, -0.33), null, BRASS, { inkW: 0.7 });
  // the head: a squared block across the haft's end, face on +X, a spike on −X
  b.add(new THREE.BoxGeometry(0.22, 0.14, 0.13).translate(0.02, 0.72, 0), null, IRON, { inkW: 1 });
  b.add(new THREE.BoxGeometry(0.03, 0.15, 0.14).translate(0.14, 0.72, 0), null, BRASS, { inkW: 0.8 });
  b.add(new THREE.ConeGeometry(0.035, 0.1, 6).rotateZ(Math.PI / 2).translate(-0.14, 0.72, 0), null, IRON, {
    inkW: 0.8,
  });
  b.add(new THREE.BoxGeometry(0.24, 0.025, 0.14).translate(0.02, 0.8, 0), null, BRASS, { noInk: true });
  const body = b.build(0.0026);
  const s = new PartBuilder();
  s.add(new THREE.BoxGeometry(0.16, 0.012, 0.135).translate(0.02, 0.72, 0), null, EMBER, {
    glow: 1.4,
    noInk: true,
  });
  const seam = s.build(0);
  return { body, seam };
}

const grip = (): Grip => ({
  held: false,
  wrist: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  curl: 1.15,
  pole: 0.5,
  stiff: 600,
  damp: 1.4,
});

export class BreakerView implements WeaponView {
  readonly id = 'breaker' as const;
  readonly group = new THREE.Group();
  readonly grips: readonly [Grip, Grip] = [grip(), grip()];
  /** The simulation's breaker (null while it is not on the rack). */
  weapon: BreakerWeapon | null = null;
  shown = false;
  private mat: CharacterMaterial;
  private seamMat: CharacterMaterial;
  private body: THREE.Mesh;
  private seam: THREE.Mesh;
  private geos: THREE.BufferGeometry[];
  private q = new THREE.Quaternion();
  private glowK = 1;
  private serial = -1;
  private impact = 0;
  /** The head's centre, in the arms' space (for effects). */
  readonly head = new THREE.Vector3();

  constructor() {
    this.mat = createCharacterMaterial({ view: true });
    this.seamMat = createCharacterMaterial({ view: true });
    const g = buildBreaker();
    this.geos = [g.body, g.seam];
    this.body = new THREE.Mesh(g.body, this.mat);
    this.seam = new THREE.Mesh(g.seam, this.seamMat);
    this.body.frustumCulled = this.seam.frustumCulled = false;
    this.body.add(this.seam);
    this.body.scale.setScalar(SIZE);
    this.group.add(this.body);
    this.group.visible = false;
  }

  hide() {
    this.group.visible = false;
    this.shown = false;
    this.grips[0].held = this.grips[1].held = false;
  }

  pose(dt: number, f: BodyFrame, stow: Stow | null): boolean {
    const w = this.weapon;
    if (!w && !stow) {
      this.hide();
      f.torso(_tw.set(0, 0, 0), _ps.set(0, 0, 0), 150, 0.8, dt);
      return false;
    }
    const act = clamp(f.motion.intensity, 0.3, 1.15);
    const ak = f.motion.armSway;
    const away = stow ? stow.away : 0;
    if (w && w.last.serial !== this.serial) {
      if (this.serial >= 0) this.impact = 1;
      this.serial = w.last.serial;
    }
    this.impact = Math.max(0, this.impact - dt / 0.25);
    // the attack's shape: draw (0..1 back over the shoulder), sweep (0..1 across), up (overhead)
    let draw = 0,
      sweep = 0,
      up = 0;
    if (w) {
      const t = w.phaseT;
      if (w.phase === 'windup') draw = smooth01(t / SWING.windup);
      else if (w.phase === 'recover') {
        const k = clamp(t / SWING.recover, 0, 1);
        if (w.last.move === 'swing') sweep = 1 - smooth01((k - 0.35) / 0.65);
        else if (w.last.move === 'slam') up = -1 + smooth01(k);
        else up = 1 - smooth01(k);
      } else if (w.phase === 'dropping') up = smooth01(t / 0.2);
    }
    const kk = smooth01(this.impact) * act;
    // the torso: wound up, then turned through the swing; a dip on the slam's landing
    _tw.set(-0.04 * up + 0.03 * kk, (0.18 * draw - 0.22 * sweep) * act, 0.05 * draw * act);
    _ps.set(0, -0.02 * kk, 0);
    if (away > 0) {
      const arc = Math.sin(away * Math.PI);
      _tw.set(0.04 * arc, 0, 0);
      _ps.set(0, -0.01 * arc, 0.01 * arc);
    }
    f.torso(_tw, _ps, kk > 0 ? 700 : 200, 0.8, dt);
    const inv = f.turnInv;
    // ---- the carry: right hand low right, the haft up to the right shoulder and back
    const bob = Math.sin(f.phase * 2) * 0.012 * f.sp;
    _h.set(0.17, -0.27, -0.34);
    _h.x += (Math.sin(f.phase) * 0.01 * f.sp * f.run - f.slide * 0.03 + f.sway.x * 0.5) * ak;
    _h.y +=
      bob +
      (f.rise * 0.03 - f.fall * 0.02 - f.slide * 0.05 + f.sway.y * 0.5) * ak +
      f.breathe * f.idle -
      f.land * 0.06;
    let bx = 0.25,
      by = 0.75,
      bz = 0.45;
    // ---- the swing: back over the shoulder, then across the view to the left, low
    bx = lerp(bx, 0.55, draw);
    by = lerp(by, 0.55, draw);
    bz = lerp(bz, 0.75, draw);
    if (sweep > 0) {
      const a = (1 - sweep) * Math.PI * 0.95;
      bx = lerp(bx, Math.cos(a) * 0.9, sweep);
      by = lerp(by, -0.15, sweep);
      bz = lerp(bz, -Math.sin(a) - 0.3, sweep);
      _h.x = lerp(_h.x, 0.05, sweep);
    }
    // ---- overhead (slam drop, uppercut's top) and down in front (slam landing)
    if (up > 0) {
      bx = lerp(bx, 0.05, up);
      by = lerp(by, 1, up);
      bz = lerp(bz, -0.2, up);
      _h.y = lerp(_h.y, -0.12, up);
      _h.x = lerp(_h.x, 0.08, up);
    } else if (up < 0) {
      const d = -up;
      bx = lerp(bx, 0, d);
      by = lerp(by, -0.6, d);
      bz = lerp(bz, -1, d);
      _h.y = lerp(_h.y, -0.3, d);
      _h.x = lerp(_h.x, 0.06, d);
    }
    if (away > 0) {
      const kb = smooth01(away / 0.55);
      const kh = smooth01((away - 0.3) / 0.7);
      bx = lerp(bx, 0.3, kb);
      by = lerp(by, -1, kb);
      bz = lerp(bz, 0.2, kb);
      _h.x = lerp(_h.x, 0.32, kh);
      _h.y = lerp(_h.y, -0.68, kh);
      _h.z = lerp(_h.z, -0.2, kh);
    }
    const g0 = this.grips[0],
      g1 = this.grips[1];
    g0.stiff = g1.stiff = sweep > 0 || kk > 0 ? 1100 : 600;
    // ---- frames: haft (model Y) along (bx, by, bz), the face (model X) toward the swing
    _b.set(bx, by, bz).normalize().applyQuaternion(inv);
    _e.set(-1, 0, 0).applyQuaternion(inv);
    _e.addScaledVector(_b, -_e.dot(_b));
    if (_e.lengthSq() < 1e-8) _e.set(0, 0, -1);
    _e.normalize();
    _z.crossVectors(_e, _b);
    _m.makeBasis(_e, _b, _z);
    this.q.setFromRotationMatrix(_m);
    _x.copy(_b).negate();
    _m.makeBasis(_x, _e, _z);
    g0.q.setFromRotationMatrix(_m);
    g1.q.copy(g0.q);
    _h.sub(f.pushed).applyQuaternion(inv);
    _g.set(0, 0.075, -0.024).applyQuaternion(g0.q);
    g0.wrist.copy(_h).sub(_g);
    // the left hand lower on the haft
    g1.wrist.copy(g0.wrist).addScaledVector(_b, -0.3 * SIZE);
    g0.curl = g1.curl = 1.15;
    g0.pole = 0.5;
    g1.pole = -0.5;
    g0.held = g1.held = true;
    const vis = away < 0.75;
    this.body.visible = vis;
    // the seam: brighter through a wind-up and on an impact; dim while the special recharges
    const ready = w ? 1 - clamp(w.cooldown / SLAM.cooldown, 0, 1) : 1;
    this.seamMat.userData.glowK.value = (0.35 + 0.45 * ready + 0.6 * draw + 0.8 * kk) * this.glowK;
    this.group.visible = true;
    this.shown = vis;
    return true;
  }

  overlay(_side: 1 | -1, _t: THREE.Vector3, _a: ArmChannels, stiff: number) {
    return stiff;
  }

  place(side: 1 | -1, hand: THREE.Object3D) {
    if (side < 0) return;
    _g.set(0, 0.075, -0.024).applyQuaternion(hand.quaternion);
    _h.copy(hand.position).add(_g);
    const m = this.body;
    m.quaternion.copy(this.q);
    _b.set(0, 1, 0).applyQuaternion(this.q);
    m.position.copy(_h);
    this.head.copy(_h).addScaledVector(_b, BREAKER_LEN * SIZE);
  }

  setAccent(hex: number) {
    this.mat.userData.accent.value.set(hex);
  }
  setGlow(k: number) {
    this.glowK = k;
    this.mat.userData.glowK.value = k;
  }
  setMotion(_m: MotionProfile) {}
  dispose() {
    for (const g of this.geos) g.dispose();
    this.mat.dispose();
    this.seamMat.dispose();
    this.group.removeFromParent();
  }
}

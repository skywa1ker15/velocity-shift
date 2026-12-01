/**
 * Weapon view 2: the Arc Caster in first person (see WeaponView.ts for the pattern).
 *
 *  - CARRY: held in the right hand, low in the right of the view, its emitter forward; it follows
 *    the run (stride, look lag, rise and fall, slide, landing, breathing). The left hand runs free.
 *  - A BOLT: a sharp kick up and back that springs home in a fifth of a second.
 *  - THE ARC: while it charges the caster comes in toward the middle and up to the eye's line, the
 *    cell's light swells; the release is a bigger kick.
 *  - SWITCH: down and out to the right hip.
 *
 * The model (original design): a short barrel-bodied sidearm of dark gunmetal with steel bands, an
 * emitter ring at the front, and a glass charge cell along its top that shows how full the cell is.
 * Model axes as the Fangs' blades: +Y forward along the barrel, +X up (the "edge"), hand at the
 * origin. Presentation only: it reads the simulation's CasterWeapon, never input.
 */
import * as THREE from 'three';
import { clamp } from '../../core/math';
import { CELL, type CasterWeapon } from '../../combat/weapons/caster';
import { createCharacterMaterial, PartBuilder, type CharacterMaterial } from '../../render/ink';
import type { MotionProfile } from '../../settings/settings';
import type { ArmChannels, BodyFrame, Grip, Stow, WeaponView } from './WeaponView';

const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Metres from the hand to the emitter's front. */
export const CASTER_LEN = 0.3;
/** The model is drawn this much over its modelled size (it reads in the corner of the view). */
const SIZE = 1.35;
const GUN = 0x39414f,
  STEEL = 0x9ca6b2,
  CELLGLOW = 0x8fe9ff;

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

export function buildCaster(): { body: THREE.BufferGeometry; cell: THREE.BufferGeometry } {
  const b = new PartBuilder();
  // the barrel body the hand closes round, banded in steel
  b.add(cyl(0.03, 0.028, -0.06, 0.17), null, GUN, { inkW: 0.8 });
  for (const y of [-0.045, 0.06, 0.15])
    b.add(cyl(0.033, 0.033, y - 0.006, y + 0.006), null, STEEL, { noInk: true });
  // the emitter: a flared steel ring with a lit throat
  b.add(cyl(0.03, 0.04, 0.17, 0.2), null, STEEL, { inkW: 0.8 });
  b.add(cyl(0.024, 0.024, 0.198, 0.206), null, CELLGLOW, { glow: 1.5, noInk: true });
  // a rear cap and a short fin under the barrel (the trigger guard's hint)
  b.add(cyl(0.024, 0.031, -0.085, -0.06), null, STEEL, { inkW: 0.8 });
  b.add(new THREE.BoxGeometry(0.03, 0.08, 0.012).translate(-0.04, 0.02, 0), null, GUN, { inkW: 0.7 });
  // the cell's housing along the top
  b.add(new THREE.BoxGeometry(0.03, 0.13, 0.03).translate(0.038, 0.06, 0), null, GUN, { inkW: 0.8 });
  const body = b.build(0.0026);
  const c = new PartBuilder();
  c.add(new THREE.BoxGeometry(0.014, 0.11, 0.032).translate(0.048, 0.06, 0), null, CELLGLOW, {
    glow: 1.2,
    noInk: true,
  });
  const cell = c.build(0);
  return { body, cell };
}

const grip = (): Grip => ({
  held: false,
  wrist: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  curl: 1.1,
  pole: 0.5,
  stiff: 700,
  damp: 1.3,
});

export class CasterView implements WeaponView {
  readonly id = 'caster' as const;
  readonly group = new THREE.Group();
  readonly grips: readonly [Grip, Grip] = [grip(), grip()];
  /** The simulation's caster (null while it is not on the rack). */
  weapon: CasterWeapon | null = null;
  shown = false;
  private mat: CharacterMaterial;
  private cellMat: CharacterMaterial;
  private body: THREE.Mesh;
  private cell: THREE.Mesh;
  private geos: THREE.BufferGeometry[];
  private q = new THREE.Quaternion();
  private serial = -1;
  private kick = 0;
  private kickK = 1;
  private glowK = 1;
  private fill = 1;
  /** The emitter's front, in the arms' space (for effects). */
  readonly muzzle = new THREE.Vector3();

  constructor() {
    this.mat = createCharacterMaterial({ view: true });
    this.cellMat = createCharacterMaterial({ view: true });
    const g = buildCaster();
    this.geos = [g.body, g.cell];
    this.body = new THREE.Mesh(g.body, this.mat);
    this.cell = new THREE.Mesh(g.cell, this.cellMat);
    this.body.frustumCulled = this.cell.frustumCulled = false;
    this.body.add(this.cell);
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
    // a new shot: a kick, bigger for the Arc
    if (w && w.last.serial !== this.serial) {
      if (this.serial >= 0) {
        this.kick = 1;
        this.kickK = w.last.kind === 'arc' ? 1.8 : 1;
      }
      this.serial = w.last.serial;
    }
    this.kick = Math.max(0, this.kick - dt / (this.kickK > 1 ? 0.32 : 0.2));
    const kk = smooth01(this.kick) * this.kickK * act;
    const charge = w ? smooth01(w.charge) : 0;
    // the torso: a small recoil into the shoulders, a lean in while charging
    _tw.set(-0.04 * kk - 0.02 * charge, 0, 0);
    _ps.set(0, 0, 0.012 * kk);
    if (away > 0) {
      const arc = Math.sin(away * Math.PI);
      _tw.set(0.04 * arc, 0, 0);
      _ps.set(0, -0.01 * arc, 0.01 * arc);
    }
    f.torso(_tw, _ps, kk > 0 ? 900 : 220, 0.8, dt);
    const inv = f.turnInv;
    // ---- the carry: low right, emitter forward and a touch in
    const bob = Math.sin(f.phase * 2) * 0.011 * f.sp;
    _h.set(0.2, -0.235, -0.4);
    _h.x += (Math.sin(f.phase) * 0.01 * f.sp * f.run - f.slide * 0.03 + f.sway.x * 0.5) * ak;
    _h.y +=
      bob +
      (f.rise * 0.03 - f.fall * 0.02 - f.slide * 0.05 + f.sway.y * 0.5) * ak +
      f.breathe * f.idle -
      f.land * 0.06;
    _h.z += (f.slide * 0.05 + f.accel * 0.03) * ak - f.land * 0.03;
    let bx = -0.14 + (-f.sway.x * 1.2 + f.lateral * 0.06) * ak,
      by = 0.02 + (f.rise * 0.1 - f.fall * 0.14 - f.slide * 0.2) * ak - f.land * 0.25,
      bz = -1;
    // ---- charging the Arc: in toward the middle, up to the eye line
    _h.x = lerp(_h.x, 0.13, charge);
    _h.y = lerp(_h.y, -0.17, charge);
    _h.z = lerp(_h.z, -0.44, charge);
    bx = lerp(bx, -0.06, charge);
    // ---- the kick: up and back
    _h.z += 0.05 * kk;
    _h.y += 0.01 * kk;
    by += 0.35 * kk;
    // ---- stow / draw: down to the right hip, emitter down
    if (away > 0) {
      const kb = smooth01(away / 0.55);
      const kh = smooth01((away - 0.3) / 0.7);
      bx = lerp(bx, 0.1, kb);
      by = lerp(by, -1, kb);
      bz = lerp(bz, 0.2, kb);
      _h.x = lerp(_h.x, 0.3, kh);
      _h.y = lerp(_h.y, -0.66, kh);
      _h.z = lerp(_h.z, -0.2, kh);
    }
    const g = this.grips[0];
    g.stiff = kk > 0 ? 1400 : 700;
    g.damp = 1.3;
    // ---- frames: barrel (model Y) forward, up (model X) as the "edge", in the turned body's frame
    _b.set(bx, by, bz).normalize().applyQuaternion(inv);
    _e.set(0, 1, 0).applyQuaternion(inv);
    _e.addScaledVector(_b, -_e.dot(_b));
    if (_e.lengthSq() < 1e-8) _e.set(1, 0, 0);
    _e.normalize();
    _z.crossVectors(_e, _b);
    _m.makeBasis(_e, _b, _z);
    this.q.setFromRotationMatrix(_m);
    // the hand: thumb along the barrel, knuckles up (as the right fang is held)
    _x.copy(_b).negate();
    _m.makeBasis(_x, _e, _z);
    g.q.setFromRotationMatrix(_m);
    _h.sub(f.pushed).applyQuaternion(inv);
    _g.set(0, 0.075, -0.024).applyQuaternion(g.q);
    g.wrist.copy(_h).sub(_g);
    g.curl = 1.1;
    g.pole = 0.5;
    g.held = true;
    this.grips[1].held = false;
    const vis = away < 0.75;
    this.body.visible = vis;
    // the cell's light: how full it is, swelling while the Arc charges
    if (w) this.fill = lerp(this.fill, w.charges / CELL, 1 - Math.exp(-dt * 10));
    const lit = (0.25 + 0.75 * this.fill) * (1 + charge * 1.2) * this.glowK;
    this.cellMat.userData.glowK.value = lit;
    this.cell.scale.set(1, Math.max(0.05, this.fill), 1);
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
    this.muzzle.copy(_h).addScaledVector(_b, CASTER_LEN);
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
    this.cellMat.dispose();
    this.group.removeFromParent();
  }
}

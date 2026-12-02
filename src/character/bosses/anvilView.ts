/**
 * Regent Anvil's figure (docs/campaign/03, level 3-10): chapter 3 (emberlock). A squat giant of
 * iron plate: thick legs, a barrel chest with a furnace grate lit from inside, shoulders like
 * bollards, a head that is an anvil set on its neck crosswise, and a long maul held two-handed.
 * Original design in the Wardens' vocabulary (slate plate, brass trim, lit seams) on Emberlock's
 * colours: soot iron, brass, furnace orange.
 *
 * Rigid parts (no skinning): the body, the maul arm about the shoulder. Read-only: driven from the
 * boss's published state through the same frame as the Tidemother's view. Every change of light is
 * a smooth fade; `calm` (Reduce Motion) halves the idle sway.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from '../enemies/enemyMaterial';
import { PartBuilder } from '../../render/ink';
import type { BossFrame } from './phaseBossViews';

export const ANVIL_PALETTE = {
  plate: 0x4a4440,
  trim: 0xb07a3c,
  dark: 0x1e1a18,
  light: 0xff8a2a,
  light2: 0xffb347,
  stone: 0x7a7068,
};
/** He stands this much over his modelled size. */
const SCALE = 1.25;

/** The generated chapters' bosses: the same giant in their own colours and sizes. */
export const PHASE_BOSS_LOOK: Record<string, Partial<typeof ANVIL_PALETTE> & { scale?: number }> = {
  anvil: {},
  chorus: { plate: 0x3d6e74, trim: 0x9ef0e0, dark: 0x16302f, light: 0x7fffe0, light2: 0xc0fff4, scale: 1.25 },
  prime: { plate: 0x4a5060, trim: 0xd0d8e8, dark: 0x1c2030, light: 0x5ab0ff, light2: 0xa8d8ff, scale: 1.1 },
  curator: { plate: 0xe8e4dc, trim: 0x2a2a2a, dark: 0x8a8680, light: 0xff4060, light2: 0xff9aa8, scale: 1.4 },
};

type Opts = Parameters<PartBuilder['add']>[3];
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3(1, 1, 1);
/** A matrix from a position, an XYZ rotation and a scale. */
function mx(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
}
const rbox = (w: number, h: number, d: number, r = 0.12) => {
  // a bevelled box: a rounded plate rather than a raw cube
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const k = r * 0.6;
    p.setXYZ(i, x - Math.sign(x) * k * (Math.abs(y) / (h / 2)) * (Math.abs(z) / (d / 2)), y, z);
  }
  g.computeVertexNormals();
  return g;
};
const cyl = (r0: number, r1: number, h: number, n = 14) => new THREE.CylinderGeometry(r1, r0, h, n);
const ball = (r: number, n = 14) => new THREE.SphereGeometry(r, n, Math.max(8, n - 4));
const capsule = (r: number, h: number) => new THREE.CapsuleGeometry(r, h, 6, 14);

interface Parts {
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  armL: THREE.BufferGeometry;
  armR: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
}
let geos: Parts | null = null;

/** Each part is built about its own pivot: torso at the hips, head at the neck, arms at the shoulder, legs at the hip. */
function build(): Parts {
  if (geos) return geos;
  const plate: Opts = { tone: 'sleeve' },
    dark: Opts = { tone: 'glove' },
    trim: Opts = { tone: 'trim' },
    lit: Opts = { accent: true, noInk: true };
  // ----- the torso: hips, a barrel chest of overlapping plates, a lit furnace grate, a back stack
  const t = new PartBuilder();
  t.add(rbox(2.6, 0.9, 1.7), mx(0, 0.2, 0), 0xffffff, dark);
  t.add(cyl(1.25, 1.05, 0.5, 18), mx(0, 0.75, 0), 0xffffff, trim);
  t.add(cyl(1.35, 1.75, 1.6, 20), mx(0, 1.75, 0), 0xffffff, plate);
  t.add(cyl(1.78, 1.6, 0.9, 20), mx(0, 3.0, 0), 0xffffff, plate);
  t.add(cyl(1.82, 1.82, 0.16, 20), mx(0, 2.55, 0), 0xffffff, trim);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    t.add(rbox(0.5, 1.9, 0.18), mx(Math.sin(a) * 1.62, 2.05, Math.cos(a) * 1.62, 0, a, 0), 0xffffff, plate);
  }
  // the grate: a lit opening and its bars
  t.add(cyl(0.72, 0.72, 0.12, 16), mx(0, 2.2, -1.62, Math.PI / 2), 0xffffff, lit);
  for (let k = -2; k <= 2; k++) t.add(rbox(0.1, 1.4, 0.16), mx(k * 0.28, 2.2, -1.72), 0xffffff, dark);
  t.add(cyl(0.85, 0.85, 0.1, 18), mx(0, 2.2, -1.66, Math.PI / 2), 0xffffff, trim);
  // pauldrons: domed shoulders with ribs
  for (const sx of [-1, 1]) {
    t.add(ball(0.95, 16), mx(sx * 2.05, 3.35, 0, 0, 0, 0, 1.1, 0.75, 1.1), 0xffffff, plate);
    for (let k = 0; k < 3; k++)
      t.add(cyl(0.98 - k * 0.12, 0.98 - k * 0.12, 0.1, 16), mx(sx * 2.05, 3.0 + k * 0.28, 0), 0xffffff, trim);
  }
  // the back: twin exhaust stacks with lit mouths
  for (const sx of [-1, 1]) {
    t.add(cyl(0.32, 0.26, 2.2, 12), mx(sx * 0.7, 3.6, 1.35, -0.25), 0xffffff, dark);
    t.add(cyl(0.3, 0.3, 0.08, 12), mx(sx * 0.7, 4.7, 1.62, -0.25), 0xffffff, lit);
  }
  // spine lights down the back
  for (let k = 0; k < 4; k++) t.add(ball(0.12, 8), mx(0, 1.3 + k * 0.5, 1.72), 0xffffff, lit);
  const torso = t.build(0.05);

  // ----- the head: an anvil set crosswise on a heavy neck; a visor slit with two eyes
  const h = new PartBuilder();
  h.add(cyl(0.6, 0.7, 0.5, 14), mx(0, 0.25, 0), 0xffffff, dark);
  h.add(rbox(1.5, 0.9, 1.3), mx(0, 0.85, 0), 0xffffff, plate);
  h.add(rbox(2.8, 0.55, 1.25), mx(0, 1.55, 0), 0xffffff, plate);
  h.add(
    new THREE.ConeGeometry(0.55, 1.4, 4).rotateZ(-Math.PI / 2),
    mx(1.9, 1.6, 0, 0, Math.PI / 4, 0, 1, 1, 0.6),
    0xffffff,
    plate,
  );
  h.add(rbox(0.9, 0.35, 1.2), mx(-1.6, 1.55, 0), 0xffffff, trim);
  h.add(rbox(1.2, 0.14, 0.1), mx(0, 0.95, -0.66), 0xffffff, dark);
  for (const sx of [-1, 1]) h.add(ball(0.13, 10), mx(sx * 0.3, 0.95, -0.7), 0xffffff, lit);
  h.add(rbox(1.0, 0.25, 0.3), mx(0, 0.5, -0.6), 0xffffff, trim);
  const head = h.build(0.05);

  // ----- the off arm (left): shoulder ball, upper arm, elbow, forearm, a great fist
  const arm = (maul: boolean) => {
    const a = new PartBuilder();
    a.add(ball(0.55, 12), mx(0, 0, 0), 0xffffff, dark);
    a.add(capsule(0.48, 1.4), mx(0, -1.1, 0), 0xffffff, plate);
    for (let k = 0; k < 2; k++) a.add(cyl(0.55, 0.55, 0.1, 12), mx(0, -0.7 - k * 0.6, 0), 0xffffff, trim);
    a.add(ball(0.45, 12), mx(0, -2.05, 0), 0xffffff, dark);
    a.add(cyl(0.42, 0.62, 1.5, 14), mx(0, -2.85, -0.1), 0xffffff, plate);
    a.add(rbox(1.1, 0.9, 1.0), mx(0, -3.85, -0.15), 0xffffff, dark);
    for (let k = -1; k <= 1; k++) a.add(rbox(0.22, 0.3, 0.3), mx(k * 0.3, -3.95, -0.7), 0xffffff, trim);
    a.add(rbox(0.16, 0.6, 0.06), mx(0.58, -2.9, -0.2), 0xffffff, lit);
    if (maul) {
      // the maul: a long banded haft, a squared head with a lit seam, a spike behind
      a.add(cyl(0.16, 0.16, 7.5, 10), mx(0, -3.9, -3.2, Math.PI / 2), 0xffffff, trim);
      for (let k = 0; k < 4; k++)
        a.add(cyl(0.21, 0.21, 0.16, 10), mx(0, -3.9, -1.2 - k * 1.4, Math.PI / 2), 0xffffff, dark);
      a.add(rbox(2.8, 1.8, 1.9, 0.2), mx(0, -3.9, -7.2), 0xffffff, dark);
      a.add(rbox(2.9, 0.16, 2.0), mx(0, -3.9, -7.2), 0xffffff, lit);
      a.add(rbox(0.2, 1.9, 2.0), mx(1.5, -3.9, -7.2), 0xffffff, trim);
      a.add(new THREE.ConeGeometry(0.45, 1.2, 6).rotateZ(Math.PI / 2), mx(-1.9, -3.9, -7.2), 0xffffff, dark);
    }
    return a.build(0.05);
  };
  const armL = arm(false),
    armR = arm(true);

  // ----- a leg about the hip: thigh, armoured knee, shin with greave, a wide clawed foot
  const l = new PartBuilder();
  l.add(ball(0.6, 12), mx(0, 0, 0), 0xffffff, dark);
  l.add(capsule(0.55, 1.1), mx(0, -0.9, 0), 0xffffff, plate);
  l.add(ball(0.55, 12), mx(0, -1.75, -0.12), 0xffffff, trim);
  l.add(rbox(0.7, 0.5, 0.3), mx(0, -1.75, -0.6), 0xffffff, plate);
  l.add(cyl(0.48, 0.62, 1.4, 14), mx(0, -2.55, 0), 0xffffff, plate);
  l.add(rbox(0.8, 1.2, 0.25), mx(0, -2.5, -0.55), 0xffffff, trim);
  l.add(rbox(1.3, 0.45, 2.0), mx(0, -3.35, -0.35), 0xffffff, dark);
  for (let k = -1; k <= 1; k++)
    l.add(
      new THREE.ConeGeometry(0.16, 0.5, 6).rotateX(-Math.PI / 2),
      mx(k * 0.42, -3.45, -1.5),
      0xffffff,
      trim,
    );
  l.add(rbox(0.16, 0.6, 0.06), mx(0.5, -0.9, -0.5), 0xffffff, lit);
  const leg = l.build(0.05);
  geos = { torso, head, armL, armR, leg };
  return geos;
}

export class AnvilView {
  readonly group = new THREE.Group();
  readonly mat: EnemyMaterial;
  private readonly hips = new THREE.Group();
  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly armL: THREE.Mesh;
  private readonly armR: THREE.Mesh;
  private readonly legL: THREE.Mesh;
  private readonly legR: THREE.Mesh;
  private readonly glow: THREE.Mesh;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private t = 0;
  private rise = 0;
  private gl = 0;
  private turn = 0;
  private lift = 0;
  private scaleK = 1;
  private stride = 0;
  private speed = 0;
  private lastX = NaN;
  private lastZ = NaN;
  private lastDamage = -1;
  private flinch = 0;
  private worn = 0;
  /** Where the maul strikes, world space (where the shockwave's line starts). */
  readonly mouth = new THREE.Vector3();

  constructor(look: Partial<typeof ANVIL_PALETTE> & { scale?: number } = {}) {
    const g = build();
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, { ...ANVIL_PALETTE, ...look });
    this.scaleK = look.scale ?? 1;
    this.mat.userData.rim.value.set(1, 0.6, 0.3, 0.5);
    const mesh = (geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, this.mat);
      m.castShadow = true;
      m.frustumCulled = false;
      return m;
    };
    // hips at 3.4 m: legs hang from them, the torso stands on them
    this.hips.position.set(0, 3.45, 0);
    this.group.add(this.hips);
    this.torso = mesh(g.torso);
    this.hips.add(this.torso);
    this.head = mesh(g.head);
    this.head.position.set(0, 3.45, -0.1);
    this.torso.add(this.head);
    this.armL = mesh(g.armL);
    this.armL.position.set(2.35, 3.2, 0);
    this.torso.add(this.armL);
    this.armR = mesh(g.armR);
    this.armR.position.set(-2.35, 3.2, 0);
    this.torso.add(this.armR);
    this.legL = mesh(g.leg);
    this.legL.position.set(0.85, 0, 0);
    this.hips.add(this.legL);
    this.legR = mesh(g.leg);
    this.legR.position.set(-0.85, 0, 0);
    this.hips.add(this.legR);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: look.light ?? ANVIL_PALETTE.light,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), this.glowMat);
    this.glow.position.set(0, 2.2, -1.9);
    this.glow.frustumCulled = false;
    this.torso.add(this.glow);
  }

  update(f: BossFrame, dt: number, calm: boolean) {
    this.t += dt;
    // a phase target struck: the damage steps up, and he flinches and flashes; worn, he dims
    const dmg = f.damage ?? 0;
    if (this.lastDamage >= 0 && dmg > this.lastDamage + 1e-3) this.flinch = 1;
    this.lastDamage = dmg;
    this.flinch = Math.max(0, this.flinch - dt * 1.6);
    this.worn = damp(this.worn, dmg, 2, dt);
    this.mat.userData.flash.value.set(1, 1, 1, this.flinch * this.flinch * 0.75);
    this.mat.userData.glowK.value = (1 - 0.45 * this.worn) * (0.85 + 0.15 * Math.sin(this.t * 9 * this.worn));
    const sway = calm ? 0.5 : 1;
    // how fast he is walking (from where he is frame to frame)
    if (!Number.isNaN(this.lastX) && dt > 0) {
      const v = Math.hypot(f.x - this.lastX, f.z - this.lastZ) / dt;
      this.speed = damp(this.speed, Math.min(8, v), 6, dt);
    }
    this.lastX = f.x;
    this.lastZ = f.z;
    this.stride += dt * (1.2 + this.speed * 0.9);
    // stood up from a crouch at the intro; down on one knee at a phase's end; toppled at the last
    let rise = 1,
      tilt = 0;
    if (f.mode === 'wait') rise = 0;
    else if (f.opening) rise = 0.8;
    else if (f.mode === 'intro') rise = clamp(f.modeT / 1.6, 0, 1);
    else if (f.mode === 'under') rise = 1 - 0.5 * clamp(f.modeT / 1.4, 0, 1);
    else if (f.mode === 'fall' || f.mode === 'fallen') {
      tilt = clamp(f.modeT / 1.8, 0, 1);
      rise = 1 - 0.4 * tilt;
    }
    this.rise = damp(this.rise, rise, 5, dt);
    const roar = f.mode === 'roar' || f.mode === 'intro' ? Math.sin(clamp(f.modeT / 1.8, 0, 1) * Math.PI) : 0;
    this.turn = damp(this.turn, f.yaw, 4, dt);
    const walk = clamp(this.speed / 5, 0, 1);
    const sw = Math.sin(this.stride * 2);
    const bob = Math.abs(Math.cos(this.stride * 2)) * 0.25 * walk;
    this.group.position.set(f.x, f.y - (1 - this.rise) * 2.2 + bob, f.z);
    this.group.scale.setScalar(SCALE * this.scaleK);
    this.group.rotation.set(-tilt * 0.9, this.turn, 0);
    // the walk: legs swing, the torso rolls over them; idle: a slow heavy breath
    this.legL.rotation.set(sw * 0.55 * walk, 0, 0);
    this.legR.rotation.set(-sw * 0.55 * walk, 0, 0);
    const breathe = Math.sin(this.t * 1.4) * 0.03 * sway;
    this.torso.rotation.set(
      0.08 * walk - roar * 0.25 + breathe + this.flinch * 0.3 + this.worn * 0.12,
      0,
      sw * 0.06 * walk,
    );
    // the head: looks at the runner (the body already faces them); thrown back in a roar
    this.head.rotation.set(
      -roar * 0.5 + Math.sin(this.t * 0.9) * 0.04 * sway,
      Math.sin(this.t * 0.6) * 0.08 * sway,
      0,
    );
    // the maul: forward at rest, raised overhead through a wind-up, slammed down on the strike
    const want = f.firing ? -0.2 : f.windup > 0 ? 1.4 + 1.6 * f.windup : 0.35 + roar * 1.6;
    this.lift = damp(this.lift, want, f.firing ? 26 : 7, dt);
    this.armR.rotation.set(this.lift, 0, 0.15);
    // the off arm: swings with the walk, comes up with a wind-up and a roar
    this.armL.rotation.set(-sw * 0.4 * walk + f.windup * 0.9 + roar * 1.4, 0, -0.2 - roar * 0.4);
    // the grate's light: building through a wind-up, full on the slam
    const lit = f.firing ? 1 : f.windup > 0 ? 0.35 + 0.6 * f.windup : roar > 0 ? 0.8 : 0.25;
    this.gl = damp(this.gl, lit, f.firing ? 18 : 4, dt);
    this.glowMat.opacity = this.gl * 0.85;
    this.glow.scale.setScalar(0.8 + this.gl * 0.5);
    this.group.updateMatrixWorld(true);
    this.mouth.set(0, -3.9, -7.2);
    this.armR.localToWorld(this.mouth);
  }

  dispose() {
    this.mat.dispose();
    this.glowMat.dispose();
    this.glow.geometry.dispose();
  }
}

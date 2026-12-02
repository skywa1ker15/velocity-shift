/**
 * The Tidemother's figure (docs/campaign/07, level 2-10): a serpentine pump engine. A pump housing
 * ringed half out of the water, and out of it a coil of eight riveted barrel segments, banded with
 * steel and lit seams, rising in a slow S to a long hammer-headed pump head with one great round
 * intake mouth and two vent fins. Original design, in the Wardens' vocabulary (slate plate, steel
 * trim, lit seams), on Maren's water colours: verdigris plate, sodium-amber light.
 *
 * Rigid parts on a chain (no skinning): each segment is its own mesh placed along a curve that
 * sways slowly; the head turns to the runner. Read-only: driven from the boss's published state.
 * Every change of light is a smooth fade (never a flicker); `calm` (Reduce Motion) halves the sway.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from '../enemies/enemyMaterial';
import { lathe, PartBuilder } from '../../render/ink';

export const TIDE_PALETTE = {
  plate: 0x3f6b68,
  trim: 0x9aa6a8,
  dark: 0x1b2427,
  light: 0xffb347,
  light2: 0x6fe0d6,
  stone: 0xb9b2a6,
};

const SEGS = 8;
/** It stands this much over its modelled size. */
const SCALE = 1.3;
const SEG_H = 1.9;
/** Where its mouth is in its own frame (up from the water, forward): matches combat TIDE_MOUTH. */
export const TIDE_MOUTH_VIEW = { up: 21, fwd: 2.4 };

let geos: { housing: THREE.BufferGeometry; seg: THREE.BufferGeometry[]; head: THREE.BufferGeometry } | null =
  null;

function band(
  b: PartBuilder,
  r: number,
  y: number,
  h: number,
  color: number,
  o: Parameters<PartBuilder['add']>[3],
) {
  b.add(
    lathe(
      [
        [r, y],
        [r, y + h],
      ],
      14,
    ),
    null,
    color,
    o,
  );
}

function build() {
  if (geos) return geos;
  // the housing: a squat ring of plate round the coil's root, its rim lit
  const h = new PartBuilder();
  h.add(
    lathe(
      [
        [0.2, -1.2],
        [4.2, -1.2],
        [4.6, -0.2],
        [4.2, 0.9],
        [2.4, 1.3],
        [2.2, 1.6],
        [0.2, 1.6],
      ],
      16,
    ),
    null,
    0xffffff,
    { tone: 'sleeve' },
  );
  band(h, 4.62, -0.15, 0.25, 0xffffff, { accent: true, noInk: true });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const m = new THREE.Matrix4().makeTranslation(Math.cos(a) * 3.9, 0.3, Math.sin(a) * 3.9);
    h.add(new THREE.BoxGeometry(0.7, 1.6, 0.7), m, 0xffffff, { tone: 'trim' });
  }
  const housing = h.build(0.04);
  // the segments: barrels tapering up the coil, each with a steel band and a lit seam
  const seg: THREE.BufferGeometry[] = [];
  for (let i = 0; i < SEGS; i++) {
    const r = 2.5 - i * 0.16;
    const b = new PartBuilder();
    b.add(
      lathe(
        [
          [r * 0.82, 0],
          [r, 0.25],
          [r, SEG_H - 0.35],
          [r * 0.86, SEG_H],
        ],
        12,
      ),
      null,
      0xffffff,
      { tone: 'sleeve' },
    );
    band(b, r + 0.06, 0.32, 0.22, 0xffffff, { tone: 'trim' });
    band(b, r * 0.9, SEG_H - 0.1, 0.12, 0xffffff, { accent: true, noInk: true });
    // a ridge of plate down its back
    b.add(
      new THREE.BoxGeometry(0.34, SEG_H * 0.8, 0.5),
      new THREE.Matrix4().makeTranslation(0, SEG_H / 2, r * 0.95),
      0xffffff,
      { tone: 'glove' },
    );
    seg.push(b.build(0.04));
  }
  // the head: a long hammer of plate, the intake mouth at its front, vent fins either side
  const hd = new PartBuilder();
  hd.add(
    lathe(
      [
        [0.3, -1.1],
        [1.3, -0.9],
        [1.5, 0],
        [1.3, 0.9],
        [0.3, 1.1],
      ],
      14,
      1.5,
      1,
    ),
    new THREE.Matrix4()
      .makeRotationX(Math.PI / 2)
      .premultiply(new THREE.Matrix4().makeTranslation(0, 0.6, 0.4)),
    0xffffff,
    { tone: 'sleeve' },
  );
  // the mouth: a steel ring and its lit throat, facing −Z (forward)
  hd.add(
    lathe(
      [
        [1.15, -0.25],
        [1.35, 0],
        [1.15, 0.25],
      ],
      16,
    ),
    new THREE.Matrix4()
      .makeRotationX(Math.PI / 2)
      .premultiply(new THREE.Matrix4().makeTranslation(0, 0.6, -0.75)),
    0xffffff,
    { tone: 'trim' },
  );
  hd.add(
    new THREE.CylinderGeometry(0.95, 0.95, 0.1, 16),
    new THREE.Matrix4()
      .makeRotationX(Math.PI / 2)
      .premultiply(new THREE.Matrix4().makeTranslation(0, 0.6, -0.7)),
    0xffffff,
    { accent: true, noInk: true },
  );
  for (const sx of [-1, 1]) {
    const m = new THREE.Matrix4()
      .makeRotationZ(sx * 0.35)
      .premultiply(new THREE.Matrix4().makeTranslation(sx * 2.1, 0.9, 0.8));
    hd.add(new THREE.BoxGeometry(1.4, 0.18, 2.2), m, 0xffffff, { tone: 'trim' });
    hd.add(
      new THREE.BoxGeometry(1.2, 0.06, 1.8),
      m.clone().premultiply(new THREE.Matrix4().makeTranslation(0, 0.12, 0)),
      0xffffff,
      { accent: true, noInk: true },
    );
  }
  // a crest of plates along the top
  for (let k = 0; k < 4; k++)
    hd.add(
      new THREE.BoxGeometry(0.22, 0.6 - k * 0.1, 0.5),
      new THREE.Matrix4().makeTranslation(0, 1.85 - k * 0.05, 0.6 + k * 0.55),
      0xffffff,
      { tone: 'glove' },
    );
  const head = hd.build(0.04);
  geos = { housing, seg, head };
  return geos;
}

/** What the view needs from the boss this frame. */
export interface TideFrame {
  x: number;
  y: number;
  z: number;
  /** The way it faces (radians, 0 = −Z). */
  yaw: number;
  /** 'wait', 'intro', 'fight', 'roar', 'under', 'fall', 'fallen'. */
  mode: string;
  modeT: number;
  /** 0..1 through its beam's wind-up (0 when not winding up); firing: the beam is out. */
  windup: number;
  firing: boolean;
}

export class TidemotherView {
  readonly group = new THREE.Group();
  readonly mat: EnemyMaterial;
  private readonly housing: THREE.Mesh;
  private readonly segs: THREE.Mesh[] = [];
  private readonly head: THREE.Mesh;
  private readonly glow: THREE.Mesh;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private t = 0;
  private lastDamage = -1;
  private flinch = 0;
  private worn = 0;
  private rise = 0;
  private gl = 0;
  private turn = 0;
  /** The mouth, world space (where the beam's line starts). */
  readonly mouth = new THREE.Vector3();

  constructor() {
    const g = build();
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, TIDE_PALETTE);
    this.mat.userData.rim.value.set(0.5, 0.95, 0.9, 0.55);
    this.housing = new THREE.Mesh(g.housing, this.mat);
    this.group.add(this.housing);
    for (const s of g.seg) {
      const m = new THREE.Mesh(s, this.mat);
      m.castShadow = true;
      this.segs.push(m);
      this.group.add(m);
    }
    this.head = new THREE.Mesh(g.head, this.mat);
    this.head.castShadow = true;
    this.group.add(this.head);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: TIDE_PALETTE.light,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), this.glowMat);
    this.head.add(this.glow);
    this.glow.position.set(0, 0.6, -0.9);
    for (const o of this.group.children) o.frustumCulled = false;
  }

  update(f: TideFrame & { damage?: number }, dt: number, calm: boolean) {
    this.t += dt;
    // overhaul phase 5 (the same in every boss): a target struck, she flinches and flashes; worn
    // down, her light dims and flickers
    const dmg = f.damage ?? 0;
    if (this.lastDamage >= 0 && dmg > this.lastDamage + 1e-3) this.flinch = 1;
    this.lastDamage = dmg;
    this.flinch = Math.max(0, this.flinch - dt * 1.6);
    this.worn += (dmg - this.worn) * Math.min(1, dt * 2);
    this.mat.userData.flash.value.set(1, 1, 1, this.flinch * this.flinch * 0.75);
    this.mat.userData.glowK.value = (1 - 0.45 * this.worn) * (0.85 + 0.15 * Math.sin(this.t * 9 * this.worn));
    const sway = calm ? 0.5 : 1;
    // rising out of the water at its intro; sinking at the end of a phase; falling at the last
    let rise = 1,
      tilt = 0;
    if (f.mode === 'wait') rise = 0;
    else if (f.mode === 'intro') rise = clamp(f.modeT / 1.6, 0, 1);
    else if (f.mode === 'under') rise = 1 - clamp(f.modeT / 1.4, 0, 1);
    else if (f.mode === 'fall' || f.mode === 'fallen') {
      tilt = clamp(f.modeT / 1.8, 0, 1);
      rise = 1 - 0.6 * tilt;
    }
    this.rise = damp(this.rise, rise, 6, dt);
    const roar = f.mode === 'roar' ? Math.sin(clamp(f.modeT / 1.8, 0, 1) * Math.PI) : 0;
    this.group.position.set(f.x, f.y - (1 - this.rise) * 24, f.z);
    this.group.scale.setScalar(SCALE);
    this.group.rotation.set(0, 0, tilt * 0.7);
    this.housing.position.set(0, 0, 0);
    // the coil: an S that sways, each segment stood on the one below along its own lean
    let px = 0,
      py = 1.4,
      pz = 0;
    const amp = 0.09 * sway;
    for (let i = 0; i < SEGS; i++) {
      const k = i / (SEGS - 1);
      // the S: lean one way low down, the other way higher up, and a slow sway over it
      const lean = 0.3 * Math.sin(i * 0.85 + 0.4) + amp * Math.sin(this.t * 0.55 + i * 0.7) * (0.4 + k);
      const pitch = 0.12 * Math.sin(i * 0.6 + 1.2) + amp * 0.7 * Math.cos(this.t * 0.42 + i * 0.6) * k;
      const rz = lean,
        rx = pitch;
      const m = this.segs[i];
      m.position.set(px, py, pz);
      m.rotation.set(rx, 0, rz);
      px += -Math.sin(rz) * SEG_H;
      pz += Math.sin(rx) * SEG_H;
      py += Math.cos(rz) * Math.cos(rx) * SEG_H;
    }
    // the head turns to face the runner (its yaw is the boss's own), rears on a roar
    this.turn = damp(this.turn, f.yaw, 4, dt);
    this.head.position.set(px, py + 0.6, pz);
    this.head.scale.setScalar(1.35);
    this.head.rotation.set(-0.25 - roar * 0.5 + f.windup * 0.15, this.turn, 0);
    // the mouth's light: building through a wind-up, full while firing, fading after
    const want = f.firing ? 1 : f.windup > 0 ? 0.25 + 0.6 * f.windup : f.mode === 'roar' ? 0.8 : 0.12;
    this.gl = damp(this.gl, want, f.firing ? 20 : 5, dt);
    this.glowMat.opacity = this.gl;
    this.glow.scale.setScalar(0.8 + this.gl * 0.5);
    this.group.updateMatrixWorld(true);
    this.mouth.set(0, 0.6, -1.0);
    this.head.localToWorld(this.mouth);
  }

  dispose() {
    this.mat.dispose();
    this.glowMat.dispose();
    this.glow.geometry.dispose();
  }
}

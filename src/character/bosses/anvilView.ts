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
import type { TideFrame } from './tidemotherView';

export const ANVIL_PALETTE = {
  plate: 0x4a4440,
  trim: 0xb07a3c,
  dark: 0x1e1a18,
  light: 0xff8a2a,
  light2: 0xffb347,
  stone: 0x7a7068,
};
/** He stands this much over his modelled size. */
const SCALE = 1.6;

/** The generated chapters' bosses: the same giant in their own colours and sizes. */
export const PHASE_BOSS_LOOK: Record<string, Partial<typeof ANVIL_PALETTE> & { scale?: number }> = {
  anvil: {},
  chorus: { plate: 0x3d6e74, trim: 0x9ef0e0, dark: 0x16302f, light: 0x7fffe0, light2: 0xc0fff4, scale: 1.25 },
  prime: { plate: 0x4a5060, trim: 0xd0d8e8, dark: 0x1c2030, light: 0x5ab0ff, light2: 0xa8d8ff, scale: 1.1 },
  curator: { plate: 0xe8e4dc, trim: 0x2a2a2a, dark: 0x8a8680, light: 0xff4060, light2: 0xff9aa8, scale: 1.4 },
};

let geos: { body: THREE.BufferGeometry; arm: THREE.BufferGeometry } | null = null;

const box = (
  b: PartBuilder,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  o: Parameters<PartBuilder['add']>[3],
  rz = 0,
) =>
  b.add(
    new THREE.BoxGeometry(w, h, d),
    new THREE.Matrix4().makeRotationZ(rz).premultiply(new THREE.Matrix4().makeTranslation(x, y, z)),
    0xffffff,
    o,
  );

function build() {
  if (geos) return geos;
  const b = new PartBuilder();
  // legs and feet
  for (const sx of [-1, 1]) {
    box(b, 1.3, 2.4, 1.4, sx * 1.0, 1.2, 0, { tone: 'sleeve' });
    box(b, 1.6, 0.5, 2.0, sx * 1.0, 0.25, -0.2, { tone: 'glove' });
    box(b, 1.4, 0.2, 1.5, sx * 1.0, 2.0, 0, { tone: 'trim' });
  }
  // pelvis, chest, the grate
  box(b, 3.0, 1.0, 1.8, 0, 2.8, 0, { tone: 'glove' });
  box(b, 3.8, 2.8, 2.4, 0, 4.6, 0, { tone: 'sleeve' });
  box(b, 3.9, 0.22, 2.5, 0, 3.3, 0, { tone: 'trim' });
  box(b, 1.8, 1.2, 0.1, 0, 4.6, -1.22, { accent: true, noInk: true });
  for (let k = -2; k <= 2; k++) box(b, 0.12, 1.3, 0.14, k * 0.38, 4.6, -1.28, { tone: 'glove' });
  // shoulders
  for (const sx of [-1, 1]) box(b, 1.4, 1.2, 1.6, sx * 2.5, 5.7, 0, { tone: 'trim' });
  // the neck and the anvil head, set crosswise
  box(b, 1.0, 0.6, 1.0, 0, 6.3, 0, { tone: 'glove' });
  box(b, 1.6, 0.9, 1.2, 0, 6.9, 0, { tone: 'sleeve' });
  box(b, 3.2, 0.8, 1.4, 0, 7.75, 0, { tone: 'sleeve' });
  box(b, 1.2, 0.3, 1.2, 1.9, 7.9, 0, { tone: 'sleeve' }, -0.25);
  for (const sx of [-1, 1]) box(b, 0.35, 0.18, 0.06, sx * 0.4, 7.0, -0.62, { accent: true, noInk: true });
  // the off arm, hanging
  box(b, 0.9, 2.6, 0.9, 2.6, 4.2, 0.2, { tone: 'sleeve' });
  box(b, 1.1, 0.9, 1.1, 2.6, 2.7, 0.2, { tone: 'glove' });
  const body = b.build(0.04);
  // the maul arm: about the right shoulder (origin), the maul's long haft and its head
  const a = new PartBuilder();
  box(a, 0.9, 2.4, 0.9, 0, -1.2, 0, { tone: 'sleeve' });
  box(a, 1.1, 0.9, 1.1, 0, -2.7, 0, { tone: 'glove' });
  box(a, 0.35, 6.0, 0.35, 0, -2.9, -2.6, { tone: 'trim' }, 0);
  box(a, 2.6, 1.6, 1.6, 0, -2.9, -5.6, { tone: 'glove' });
  box(a, 2.7, 0.14, 1.7, 0, -2.2, -5.6, { accent: true, noInk: true });
  const arm = a.build(0.04);
  geos = { body, arm };
  return geos;
}

export class AnvilView {
  readonly group = new THREE.Group();
  readonly mat: EnemyMaterial;
  private readonly body: THREE.Mesh;
  private readonly arm: THREE.Mesh;
  private readonly pivot = new THREE.Group();
  private readonly glow: THREE.Mesh;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private t = 0;
  private rise = 0;
  private gl = 0;
  private turn = 0;
  private lift = 0;
  private scaleK = 1;
  /** Where the maul strikes, world space (where the shockwave's line starts). */
  readonly mouth = new THREE.Vector3();

  constructor(look: Partial<typeof ANVIL_PALETTE> & { scale?: number } = {}) {
    const g = build();
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, { ...ANVIL_PALETTE, ...look });
    this.scaleK = look.scale ?? 1;
    this.mat.userData.rim.value.set(1, 0.6, 0.3, 0.5);
    this.body = new THREE.Mesh(g.body, this.mat);
    this.body.castShadow = true;
    this.group.add(this.body);
    this.pivot.position.set(-2.6, 5.6, 0);
    this.group.add(this.pivot);
    this.arm = new THREE.Mesh(g.arm, this.mat);
    this.arm.castShadow = true;
    this.pivot.add(this.arm);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: ANVIL_PALETTE.light,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.glowMat);
    this.glow.position.set(0, 4.6, -1.4);
    this.group.add(this.glow);
    for (const o of this.group.children) o.frustumCulled = false;
  }

  update(f: TideFrame, dt: number, calm: boolean) {
    this.t += dt;
    const sway = calm ? 0.5 : 1;
    // stood up from his crouch at the intro; down on one knee at a phase's end; toppled at the last
    let rise = 1,
      tilt = 0;
    if (f.mode === 'wait') rise = 0;
    else if (f.mode === 'intro') rise = clamp(f.modeT / 1.6, 0, 1);
    else if (f.mode === 'under') rise = 1 - 0.5 * clamp(f.modeT / 1.4, 0, 1);
    else if (f.mode === 'fall' || f.mode === 'fallen') {
      tilt = clamp(f.modeT / 1.8, 0, 1);
      rise = 1 - 0.4 * tilt;
    }
    this.rise = damp(this.rise, rise, 5, dt);
    const roar = f.mode === 'roar' ? Math.sin(clamp(f.modeT / 1.8, 0, 1) * Math.PI) : 0;
    this.turn = damp(this.turn, f.yaw, 3, dt);
    this.group.position.set(f.x, f.y - (1 - this.rise) * 2.2, f.z);
    this.group.scale.setScalar(SCALE * this.scaleK);
    this.group.rotation.set(-tilt * 0.9 + roar * 0.08, this.turn, 0.03 * sway * Math.sin(this.t * 0.7));
    // the maul: hanging forward at rest, raised overhead through a wind-up, down on the slam
    const want = f.firing ? -0.35 : f.windup > 0 ? 1.0 + 1.6 * f.windup : 0.5 + roar;
    this.lift = damp(this.lift, want, f.firing ? 24 : 6, dt);
    this.pivot.rotation.set(this.lift, 0, 0);
    // the grate's light: building through a wind-up, full on the slam
    const lit = f.firing ? 1 : f.windup > 0 ? 0.3 + 0.6 * f.windup : f.mode === 'roar' ? 0.8 : 0.18;
    this.gl = damp(this.gl, lit, f.firing ? 18 : 4, dt);
    this.glowMat.opacity = this.gl * 0.8;
    this.glow.scale.setScalar(0.8 + this.gl * 0.4);
    this.group.updateMatrixWorld(true);
    this.mouth.set(0, -2.9, -5.6);
    this.arm.localToWorld(this.mouth);
  }

  dispose() {
    this.mat.dispose();
    this.glowMat.dispose();
    this.glow.geometry.dispose();
  }
}

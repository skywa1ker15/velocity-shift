/**
 * The sword as one skinned, inked mesh that can change form.
 *
 * Every form (see SwordModel) is its own geometry on the same twelve bones, so the sword is one
 * draw call whatever it looks like, and only the form on show is ever submitted to the GPU.
 *
 * THE TRANSFORMATION (TRANSFORM_SECONDS, driven by `setForm`):
 *   0 .. 50 %   the guard arms swing open, the blade sections part from the point down and turn
 *               on the blade's axis, a line of energy shows in the gaps, then every section folds
 *               into that line and the form's extra parts retract;
 *   50 %        with everything folded away the geometry is swapped (nothing visible changes);
 *   50 .. 100 % the new sections unfold from the core with a small overshoot, close up, the
 *               guard arms snap shut and the new form's parts grow out.
 * The glow rises and falls once over the whole move (a single smooth swell, no strobing), and the
 * glow colour runs from the old form's to the new one's. Going back to the base blade is the same
 * move. `transformPose` is the whole timeline as a pure function.
 */
import * as THREE from 'three';
import type { SwordForm } from '../core/presentation';
import { createCharacterMaterial, type CharacterMaterial } from '../render/ink';
import { SWORD_FORM_LOOKS, TRANSFORM_SECONDS, TRANSFORM_SWAP } from './SwordForms';
import { buildSwordForm, SWORD, SWORD_BONE, SWORD_BONE_COUNT, type SwordIdle } from './SwordModel';
import { finishTint } from './weaponFinish';
import type { P3 } from './shapes';

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/**
 * Unfold: start from rest (no jump on the first frame), run out past the target and settle back.
 * `punch` 0 gives no overshoot.
 */
const backOut = (t: number, punch: number) => {
  const c1 = 1.70158 * punch,
    c3 = c1 + 1;
  const x = clamp01(t);
  const u = x * Math.sqrt(x) - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
};

export interface TransformPose {
  /** 0..1 how far the blade sections have moved apart. */
  part: number;
  /** Width of the blade sections (1 = full, 0 = folded into the core; a little over 1 on the way back). */
  width: number;
  /** 0..1 how far the guard arms have swung open, and their size. */
  guard: number;
  guardSize: number;
  /** Size of the form's extra parts. */
  extra: number;
  /** 0..1 how much of the energy core shows. */
  core: number;
  /** 0..1 swell of the glow over the move. */
  flare: number;
  /** 0..1 from the old form's colour to the new one's. */
  mix: number;
  /** True once the new form's geometry is the one on show. */
  swapped: boolean;
}
export const mkTransformPose = (): TransformPose => ({
  part: 0,
  width: 1,
  guard: 0,
  guardSize: 1,
  extra: 1,
  core: 0,
  flare: 0,
  mix: 1,
  swapped: true,
});

/**
 * The transformation timeline: `u` runs 0..1 over the move. Continuous everywhere, at rest at
 * both ends, and fully folded at the swap. `punch` scales the overshoot (0 under Reduce Motion).
 */
export function transformPose(u: number, out: TransformPose, punch = 1): TransformPose {
  u = clamp01(u);
  const sw = TRANSFORM_SWAP;
  out.swapped = u >= sw;
  out.flare = Math.sin(u * Math.PI) ** 2;
  out.mix = smooth(sw - 0.15, sw + 0.15, u);
  if (u < sw) {
    const a = u / sw;
    out.part = 1 - (1 - smooth(0, 0.62, a)) ** 2;
    out.width = 1 - smooth(0.38, 1, a);
    out.guard = smooth(0, 0.7, a);
    out.guardSize = 1 - smooth(0.5, 1, a);
    out.extra = 1 - smooth(0, 0.78, a);
    out.core = smooth(0.04, 0.5, a);
  } else {
    const b = (u - sw) / (1 - sw);
    out.part = 1 - smooth(0.28, 0.96, b);
    out.width = backOut(b / 0.62, punch);
    out.guard = 1 - smooth(0.3, 0.92, b);
    out.guardSize = backOut((b - 0.12) / 0.6, punch);
    out.extra = backOut((b - 0.3) / 0.66, punch);
    out.core = 1 - smooth(0.45, 1, b);
  }
  return out;
}

interface Built {
  geo: THREE.BufferGeometry;
  pivots: P3[];
  idle: SwordIdle[];
}

const B = SWORD_BONE;
/** How far each blade section travels up the blade when the sword opens (metres per section). */
const GAP = 0.03;
const _c = new THREE.Color();

export class SwordRig {
  /** Position and orient this: the sword's attachment frame (see SwordModel). */
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly mat: CharacterMaterial;
  /** The form the sword has, or is changing into. */
  form: SwordForm = 'base';
  /** 0..1 through the current transformation (1 = settled). */
  transformT = 1;
  private from: SwordForm = 'base';
  /** The form whose geometry is on the mesh right now. */
  private shown: SwordForm = 'base';
  private built: Partial<Record<SwordForm, Built>> = {};
  private bones: THREE.Bone[] = [];
  private skeleton: THREE.Skeleton;
  private pose = mkTransformPose();
  private time = 0;
  private accent = new THREE.Color(0xff9a3c);
  private glow = 1;
  private punch = 1;
  private ink: number;

  constructor(o: { ink: number; view?: boolean; shadow?: boolean }) {
    this.ink = o.ink;
    this.mat = createCharacterMaterial({ view: o.view });
    for (let i = 0; i < SWORD_BONE_COUNT; i++) {
      const b = new THREE.Bone();
      this.bones.push(b);
      this.group.add(b);
    }
    this.group.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    const first = this.build('base');
    this.mesh = new THREE.SkinnedMesh(first.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !!o.shadow;
    this.group.add(this.mesh);
    this.mesh.bind(this.skeleton, new THREE.Matrix4());
    this.show('base');
    this.applyColour();
    this.applyBones();
  }

  /** progression: the shop finish the base form wears (null: the sword's own steel). */
  private finish: string | null = null;
  /** Rebuild the base form in a shop finish (character/weaponFinish.ts). Cosmetic only. */
  setFinish(id: string | null) {
    if (id === this.finish) return;
    this.finish = id;
    const old = this.built.base;
    delete this.built.base;
    if (this.shown === 'base') this.show('base');
    old?.geo.dispose();
  }

  private build(form: SwordForm): Built {
    let b = this.built[form];
    if (!b) {
      const s = buildSwordForm(
        form,
        true,
        form === 'base' ? (finishTint(this.finish) ?? undefined) : undefined,
      );
      b = { geo: s.parts.build(this.ink), pivots: s.pivots, idle: s.idle };
      this.built[form] = b;
    }
    return b;
  }

  /** Build every form now (call while a level loads) so no transformation ever has to. */
  prewarm() {
    for (const f of ['base', 'inferno', 'void', 'lightning', 'frost', 'celestial'] as const) this.build(f);
  }

  /** Put a form's geometry on the mesh and move the bones' rest points to that form's pivots. */
  private show(form: SwordForm) {
    const b = this.build(form);
    this.shown = form;
    if (this.mesh.geometry !== b.geo) this.mesh.geometry = b.geo;
    for (let i = 0; i < SWORD_BONE_COUNT; i++) {
      const p = b.pivots[i];
      this.skeleton.boneInverses[i].makeTranslation(-p[0], -p[1], -p[2]);
    }
  }

  /** The run's accent colour: what the base blade glows in. */
  setAccent(hex: number) {
    this.accent.set(hex);
    this.applyColour();
  }
  /** Glow strength of the base blade (Evolve stages brighten it). */
  setGlow(k: number) {
    this.glow = k;
    this.applyColour();
  }
  /** Comfort: 0..1 scales the overshoot and the glow swell of the transformation. */
  setIntensity(k: number) {
    this.punch = clamp01(k);
  }

  /** Change form. Animated unless `animate` is false (or the sword is already in that form). */
  setForm(form: SwordForm, animate = true) {
    if (form === this.form && (this.transformT >= 1 || !animate)) {
      if (!animate && this.transformT < 1) this.settle();
      return;
    }
    if (!animate) {
      this.form = this.from = form;
      this.settle();
      return;
    }
    if (form === this.form) return;
    if (this.transformT >= 1) {
      this.from = this.form;
      this.transformT = 0;
    } else if (this.shown !== this.from) {
      // already unfolding into another form: fold that one back up instead
      this.from = this.shown;
      this.transformT = Math.max(0, 1 - this.transformT - 0.02);
    }
    // (still folding the old form: carry on, and unfold into the new target)
    this.form = form;
  }

  private settle() {
    this.transformT = 1;
    this.from = this.form;
    this.show(this.form);
    transformPose(1, this.pose, this.punch);
    this.applyColour();
    this.applyBones();
  }

  /** True while a transformation is running. */
  get transforming() {
    return this.transformT < 1;
  }

  update(dt: number) {
    this.time += dt;
    if (this.transformT < 1) {
      this.transformT = Math.min(1, this.transformT + dt / TRANSFORM_SECONDS);
      transformPose(this.transformT, this.pose, this.punch);
      const want = this.pose.swapped ? this.form : this.from;
      if (want !== this.shown) this.show(want);
      if (this.transformT >= 1) this.from = this.form;
      this.applyColour();
    }
    this.applyBones();
  }

  private colourOf(form: SwordForm, out: THREE.Color) {
    return form === 'base' ? out.copy(this.accent) : out.set(SWORD_FORM_LOOKS[form].body);
  }
  private glowOf(form: SwordForm) {
    return form === 'base' ? this.glow : 1.15;
  }

  private applyColour() {
    const p = this.pose;
    const u = this.mat.userData;
    this.colourOf(this.from, u.accent.value).lerp(this.colourOf(this.form, _c), p.mix);
    const g = this.glowOf(this.from) + (this.glowOf(this.form) - this.glowOf(this.from)) * p.mix;
    u.glowK.value = g * (1 + p.flare * 0.9 * this.punch);
  }

  private applyBones() {
    const p = this.pose;
    const b = this.built[this.shown]!;
    const piv = b.pivots;
    const bones = this.bones;
    for (let i = 0; i < SWORD_BONE_COUNT; i++) {
      const bone = bones[i];
      bone.position.set(piv[i][0], piv[i][1], piv[i][2]);
      bone.rotation.set(0, 0, 0);
      bone.scale.set(1, 1, 1);
    }
    // blade sections: move up the blade (the point furthest), fan a little, turn on the axis, fold
    const w = Math.max(0.001, p.width);
    for (let i = 0; i < 4; i++) {
      const bone = bones[B.blade0 + i];
      const s = i % 2 ? 1 : -1;
      bone.position.y += p.part * GAP * (i + 0.6);
      bone.position.x += p.part * 0.005 * s;
      bone.rotation.set(0, p.part * 0.55 * s, p.part * 0.05 * s);
      bone.scale.set(w, 1 - 0.12 * (1 - Math.min(1, w)), w);
    }
    // guard arms: swing out and down, shrinking into the block
    const gs = Math.max(0.001, p.guardSize);
    bones[B.guardA].rotation.z = -p.guard * 0.6;
    bones[B.guardA].position.x += p.guard * 0.012;
    bones[B.guardA].scale.setScalar(gs);
    bones[B.guardB].rotation.z = p.guard * 0.6;
    bones[B.guardB].position.x -= p.guard * 0.012;
    bones[B.guardB].scale.setScalar(gs);
    // extras: grow out of their pivots with a quarter turn
    const xs = Math.max(0.001, p.extra);
    for (let i = B.x0; i <= B.x3; i++) {
      bones[i].scale.setScalar(xs);
      bones[i].rotation.y = (1 - Math.min(1, p.extra)) * 1.6;
    }
    // idle: floating parts drift, turn and rock slowly (blended in as the parts appear)
    const k = Math.min(1, Math.max(0, p.extra));
    const t = this.time;
    for (const id of b.idle) {
      const bone = bones[id.bone];
      const ph = t * id.rate + id.phase;
      if (id.spin) bone.rotation.y += t * id.spin * k;
      if (id.bob) {
        bone.position.x += Math.cos(ph) * id.bob[0] * k;
        bone.position.y += Math.sin(ph) * id.bob[1] * k;
        bone.position.z += Math.sin(ph * 0.7) * id.bob[2] * k;
      }
      if (id.sway) bone.rotation.z += Math.sin(ph) * id.sway * k;
    }
    // the energy core shows through the gaps while the blade is open
    const c = Math.max(0.001, p.core);
    bones[B.core].scale.set(c, 0.25 + 0.75 * c + p.part * 0.14, c);
    bones[B.core].position.y += p.part * 0.05;
  }

  /** Blade base and tip in this rig's local frame. */
  static readonly BASE = new THREE.Vector3(0, 0, 0);
  static readonly TIP = new THREE.Vector3(0, SWORD.bladeLength, 0);

  dispose() {
    for (const f of Object.values(this.built)) f?.geo.dispose();
    this.skeleton.dispose();
    this.mat.dispose();
    this.group.removeFromParent();
  }
}

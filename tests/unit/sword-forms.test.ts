/** The redesigned sword: every form's geometry, the bones it hangs on, and the transformation. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SKINS, type SkinId } from '../../src/character/looks';
import { SWORD_FORMS, type SwordForm } from '../../src/core/presentation';
import { triangles } from '../../src/character/shapes';
import { SWORD_FORM_LOOKS, TRANSFORM_SECONDS, TRANSFORM_SWAP } from '../../src/character/SwordForms';
import {
  buildSheathed,
  buildSword,
  buildSwordForm,
  SWORD,
  SWORD_BONE,
  SWORD_BONE_COUNT,
} from '../../src/character/SwordModel';
import { mkTransformPose, SwordRig, transformPose } from '../../src/character/SwordRig';

const bounds = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('sword model', () => {
  it('keeps the attachment frame: blade up +Y from the guard, grip down -Y, edge on +X', () => {
    const g = buildSword().build(0);
    const b = bounds(g);
    // blade tip at the documented length, pommel below the grip point
    expect(b.max.y).toBeGreaterThan(SWORD.bladeLength - 0.01);
    expect(b.max.y).toBeLessThan(SWORD.bladeLength + 0.02);
    expect(b.min.y).toBeLessThan(SWORD.grip - 0.1);
    expect(b.min.y).toBeGreaterThan(-0.27);
    // a real blade: it has thickness, and it is far thinner than it is wide
    const pos = g.getAttribute('position');
    let zmax = 0,
      xmin = 0,
      xmax = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < 0.1 || y > 0.5) continue;
      zmax = Math.max(zmax, Math.abs(pos.getZ(i)));
      xmin = Math.min(xmin, pos.getX(i));
      xmax = Math.max(xmax, pos.getX(i));
    }
    expect(zmax).toBeGreaterThan(0.003);
    expect(zmax).toBeLessThan(0.008);
    expect(xmax - xmin).toBeGreaterThan(0.045);
    // the cutting edge is the +X side: it is thin there (the bevel runs to z = 0)
    let edgeZ = 1;
    for (let i = 0; i < pos.count; i++)
      if (pos.getY(i) > 0.1 && pos.getY(i) < 0.5 && pos.getX(i) > xmax - 0.002)
        edgeZ = Math.min(edgeZ, Math.abs(pos.getZ(i)));
    expect(edgeZ).toBeLessThan(0.0005);
  });

  it('builds the same triangles every time (no randomness)', () => {
    for (const f of SWORD_FORMS) {
      const a = buildSwordForm(f).parts.build(0.003).getAttribute('position').array;
      const b = buildSwordForm(f).parts.build(0.003).getAttribute('position').array;
      expect(a.length).toBe(b.length);
      let same = true;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) same = false;
      expect(same, f).toBe(true);
    }
  });

  it('every form is skinned to the twelve sword bones, each vertex rigidly to one', () => {
    for (const f of SWORD_FORMS) {
      const s = buildSwordForm(f);
      expect(s.pivots.length).toBe(SWORD_BONE_COUNT);
      const g = s.parts.build(0.003);
      const si = g.getAttribute('skinIndex'),
        sw = g.getAttribute('skinWeight');
      expect(si.count).toBe(g.getAttribute('position').count);
      const used = new Set<number>();
      for (let v = 0; v < si.count; v++) {
        expect(sw.getX(v)).toBe(1);
        expect(si.getX(v)).toBeLessThan(SWORD_BONE_COUNT);
        used.add(si.getX(v));
      }
      // hilt, both guard arms, all four blade sections and the core are always there
      for (const bone of [
        SWORD_BONE.root,
        SWORD_BONE.guardA,
        SWORD_BONE.guardB,
        SWORD_BONE.blade0,
        SWORD_BONE.blade1,
        SWORD_BONE.blade2,
        SWORD_BONE.blade3,
        SWORD_BONE.core,
      ])
        expect(used.has(bone), `${f} bone ${bone}`).toBe(true);
      // every transformed form adds parts of its own
      if (f !== 'base') expect(used.has(SWORD_BONE.x0), f).toBe(true);
    }
  });

  it('the forms differ in shape, not only in colour', () => {
    // the outline of the blade itself (above the guard): how far it reaches to each side, and
    // how much geometry there is
    const outline = (f: SwordForm) => {
      const g = buildSwordForm(f, false).parts.build(0);
      const pos = g.getAttribute('position');
      let lo = 0,
        hi = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < 0.15) continue;
        lo = Math.min(lo, pos.getX(i));
        hi = Math.max(hi, pos.getX(i));
      }
      return [lo, hi, bounds(g).max.y, triangles(g)];
    };
    const base = outline('base');
    const seen = new Set<string>();
    for (const f of SWORD_FORMS) {
      const o = outline(f);
      seen.add(o.map((v) => v.toFixed(3)).join(','));
      if (f === 'base') continue;
      // every form reaches beyond the base blade's outline on at least one side
      // (flame tongues, shards, tines, crystals, wing blades)
      expect(Math.min(o[0] - base[0], base[1] - o[1]), f).toBeLessThan(-0.004);
    }
    expect(seen.size).toBe(SWORD_FORMS.length);
  });

  it('stays inside the triangle budget in every form, outline included', () => {
    for (const f of SWORD_FORMS) {
      const t = triangles(buildSwordForm(f).parts.build(0.0028));
      expect(t, f).toBeLessThan(1650);
      expect(t, f).toBeGreaterThan(900);
    }
    expect(triangles(buildSheathed().build(0.005))).toBeLessThan(1000);
  });

  it('every form has a full palette', () => {
    for (const f of SWORD_FORMS) {
      if (f === 'base') continue;
      const l = SWORD_FORM_LOOKS[f];
      for (const k of ['core', 'body', 'deep', 'ink', 'steel', 'edge', 'metal'] as const)
        expect(typeof l[k], `${f}.${k}`).toBe('number');
    }
  });
});

describe('sword transformation', () => {
  it('starts and ends at rest, and is completely folded away at the swap', () => {
    const p = mkTransformPose();
    transformPose(0, p);
    expect([p.part, p.width, p.guard, p.guardSize, p.extra, p.core, p.flare]).toEqual([0, 1, 0, 1, 1, 0, 0]);
    expect(p.swapped).toBe(false);
    transformPose(1, p);
    expect(p.part).toBeCloseTo(0, 6);
    expect(p.width).toBeCloseTo(1, 6);
    expect(p.guardSize).toBeCloseTo(1, 6);
    expect(p.extra).toBeCloseTo(1, 6);
    expect(p.core).toBeCloseTo(0, 6);
    expect(p.flare).toBeCloseTo(0, 6);
    expect(p.mix).toBe(1);
    // just before and just after the swap nothing of either form shows
    for (const u of [TRANSFORM_SWAP - 1e-6, TRANSFORM_SWAP]) {
      transformPose(u, p);
      expect(p.width).toBeLessThan(1e-3);
      expect(p.guardSize).toBeLessThan(1e-3);
      expect(p.extra).toBeLessThan(1e-3);
      expect(p.core).toBeGreaterThan(0.99);
    }
  });

  it('is continuous: no channel jumps between frames (no pops, no strobing)', () => {
    const a = mkTransformPose(),
      b = mkTransformPose();
    const keys = ['part', 'width', 'guard', 'guardSize', 'extra', 'core', 'flare', 'mix'] as const;
    const frames = Math.round(TRANSFORM_SECONDS * 120);
    let flareTurns = 0;
    let lastSign = 0;
    for (let i = 0; i < frames; i++) {
      transformPose(i / frames, a);
      transformPose((i + 1) / frames, b);
      // (the whole move is half a second, so the fastest channels cover a sixth of their range
      // in one 120 Hz frame; a pop would be several times that)
      for (const k of keys) expect(Math.abs(b[k] - a[k]), `${k} @ ${i}`).toBeLessThan(0.17);
      // and the very first frame after the swap starts from rest
      if (i === Math.round(frames * TRANSFORM_SWAP)) expect(b.width - a.width).toBeLessThan(0.08);
      const sign = Math.sign(b.flare - a.flare);
      if (sign !== 0 && sign !== lastSign) {
        flareTurns++;
        lastSign = sign;
      }
    }
    // the glow swells once and dies once
    expect(flareTurns).toBe(2);
  });

  it('overshoots a little on the way back in, and not at all with the comfort scale at zero', () => {
    const p = mkTransformPose();
    let peak = 0,
      calm = 0;
    for (let i = 0; i <= 200; i++) {
      peak = Math.max(peak, transformPose(i / 200, p, 1).width);
      calm = Math.max(calm, transformPose(i / 200, p, 0).width);
    }
    expect(peak).toBeGreaterThan(1.03);
    expect(peak).toBeLessThan(1.2);
    expect(calm).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('the rig changes form in about half a second, swapping geometry while folded', () => {
    const rig = new SwordRig({ ink: 0.003 });
    expect(rig.form).toBe('base');
    expect(rig.transformT).toBe(1);
    const baseGeo = rig.mesh.geometry;
    rig.setForm('inferno');
    expect(rig.form).toBe('inferno');
    expect(rig.transformT).toBe(0);
    let t = 0;
    let swappedAt = -1;
    while (rig.transformT < 1 && t < 2) {
      rig.update(1 / 120);
      t += 1 / 120;
      if (swappedAt < 0 && rig.mesh.geometry !== baseGeo) swappedAt = rig.transformT;
    }
    expect(t).toBeGreaterThan(TRANSFORM_SECONDS - 0.02);
    expect(t).toBeLessThan(TRANSFORM_SECONDS + 0.02);
    expect(swappedAt).toBeGreaterThanOrEqual(TRANSFORM_SWAP);
    expect(swappedAt).toBeLessThan(TRANSFORM_SWAP + 0.03);
    // the glow colour arrives at the form's
    const want = new THREE.Color(SWORD_FORM_LOOKS.inferno.body);
    expect(rig.mat.userData.accent.value.getHex()).toBe(want.getHex());
    // and going back to the base blade animates too
    rig.setForm('base');
    expect(rig.transformT).toBe(0);
    for (let i = 0; i < 80; i++) rig.update(1 / 120);
    expect(rig.transformT).toBe(1);
    expect(rig.mesh.geometry).toBe(baseGeo);
    rig.dispose();
  });

  it('a change of mind mid-transformation never shows the wrong shape or stalls', () => {
    const rig = new SwordRig({ ink: 0.003 });
    rig.setForm('void');
    for (let i = 0; i < 20; i++) rig.update(1 / 120); // still folding the base blade
    rig.setForm('frost');
    for (let i = 0; i < 25; i++) rig.update(1 / 120); // now unfolding frost
    rig.setForm('celestial');
    expect(rig.transformT).toBeLessThan(TRANSFORM_SWAP); // folds frost back up first
    for (let i = 0; i < 80; i++) rig.update(1 / 120);
    expect(rig.form).toBe('celestial');
    expect(rig.transformT).toBe(1);
    // settled bones sit on their pivots at full size
    const bones = rig.mesh.skeleton.bones;
    for (let i = 0; i <= SWORD_BONE.blade3; i++) expect(bones[i].scale.x).toBeCloseTo(1, 5);
    rig.dispose();
  });
});

describe('skins of the plain blade', () => {
  const ids = Object.keys(SKINS) as SkinId[];
  it('keep the frame, the length and the bones of the sword they stand in for', () => {
    for (const id of ids) {
      const b = bounds(buildSwordForm('base', false, id).parts.build(0));
      expect(b.max.y, id).toBeGreaterThan(SWORD.bladeLength - 0.03);
      expect(b.max.y, id).toBeLessThan(SWORD.bladeLength + 0.02);
      expect(b.min.y, id).toBeGreaterThan(-0.27);
      expect(b.max.x, id).toBeLessThan(0.12);
      const s = buildSwordForm('base', true, id);
      expect(s.pivots.length).toBe(SWORD_BONE_COUNT);
      expect(triangles(s.parts.build(0.003)), id).toBeLessThan(6000);
    }
  });

  it('swap on the rig and leave the power-up forms alone', () => {
    const rig = new SwordRig({ ink: 0.003 });
    let mesh!: THREE.SkinnedMesh;
    rig.group.traverse((o) => {
      if (!mesh && (o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    const plain = mesh.geometry;
    rig.setSkin('jade');
    const jade = mesh.geometry;
    expect(jade).not.toBe(plain);
    rig.setForm('frost', false);
    const frost = mesh.geometry;
    rig.setSkin('onyx');
    expect(mesh.geometry).toBe(frost);
    rig.setSkin(null);
    rig.setForm('base', false);
    expect(mesh.geometry).toBe(plain);
  });
});

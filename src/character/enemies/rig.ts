/**
 * How an enemy model is put together: a list of bones (rest joints in model space), and convex
 * parts in the guardian statues' vocabulary (boxes, tapers, bars, prisms), each bound rigidly to
 * one bone. The result is ONE skinned, inked geometry per kind and variant, shared by every
 * instance: an enemy is a single draw call, outline included.
 *
 * Plates do not bend, so every vertex follows exactly one bone. That is also what lets a figure
 * come apart: a defeat or a torn-off shield turns bones loose, and each carries its plates away
 * as a fragment with no extra geometry (see EnemyView).
 *
 * Model space: origin on the ground between the feet, +Y up, the figure faces -Z (so its right
 * hand is at +X), as for the guardian figures and the runner.
 */
import * as THREE from 'three';
import { partGeometry, type ConvexPart, type P3 } from '../../render/convex';
import { PartBuilder, type PartOpts } from '../../render/ink';
import type { ViewKind } from './spec';

export interface BoneDef {
  name: string;
  /** Index of the parent bone (-1 for the root). */
  parent: number;
  /** The joint's position in the rest pose, in model space. */
  p: P3;
}

/** A point carried by a bone, in model space at rest (the eye, a blade tip, a foot). */
export interface Mark {
  bone: number;
  p: P3;
}

export interface EnemyModel {
  kind: ViewKind;
  elite: boolean;
  bones: BoneDef[];
  /** Bone index by name. */
  index: Record<string, number>;
  geometry: THREE.BufferGeometry;
  /** Triangles drawn, outline hull included. */
  triangles: number;
  /** Rest lengths of thigh and shin (the pose keeps the standing foot on the ground with them). */
  leg: { thigh: number; shin: number };
  marks: { eye: Mark; core: Mark; footL: Mark; footR: Mark; weapon: Mark };
  /** Bones that come away when the guard breaks (the shield), outermost last. */
  guardBones: number[];
  /** Bones shed as the figure is worn down: the first at half health, the second at a quarter. */
  shedBones: number[];
  /** Centre of each bone's own plates in model space at rest (the pivot a fragment tumbles about). */
  centres: P3[];
  /** How far each bone's plates reach from that centre (metres): how a fragment sits on the ground. */
  radii: number[];
  /** Each bone's thinnest rest axis (0 x, 1 y, 2 z) and half its extent along it: a piece at rest lies on that face. */
  thin: { axis: number; half: number }[];
  // chapter 2 (maren): optional. A flyer: no feet to plant (the Skimmer).
  air?: boolean;
}

/** Position and Euler rotation as a matrix (for placing a part). */
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );

// The four paints (PartOpts.tone slots of the character material; see enemyMaterial.ts).
/** Armour plate. */
export const PLATE: PartOpts = { tone: 'sleeve' };
/** Lighter trim. */
export const TRIM: PartOpts = { tone: 'trim' };
/** The dark layer under the plates. */
export const DARK: PartOpts = { tone: 'glove' };
/** Painted in the enemy's light colour, unlit (the tabard). */
export const CLOTH: PartOpts = { accent: true };
/** A lit detail: glows in the enemy's light colour, dark when the light is out. No outline. */
export const lit = (glow: number): PartOpts => ({ glow, noInk: true });
/** The same paint with no outline (detail inside the silhouette: half the triangles). */
export const flat = (o: PartOpts): PartOpts => ({ ...o, noInk: true });
/** The same paint with a heavier or finer outline. */
export const ink = (o: PartOpts, inkW: number): PartOpts => ({ ...o, inkW });

/** Fallback vertex colours (seen only without the character material, e.g. in tests). */
export const COL = { plate: 0x4d5678, trim: 0xc4cbe0, dark: 0x2a2f4a, lit: 0x15161f, cloth: 0xff4a26 };

export class Sculpt {
  readonly bones: BoneDef[] = [];
  readonly index: Record<string, number> = {};
  private parts: { part: ConvexPart; bone: number; opts: PartOpts }[] = [];
  private cur = 0;

  /** Declare a bone. Parents must be declared first. */
  bone(name: string, parent: string | null, p: P3): number {
    if (name in this.index) throw new Error(`bone ${name} declared twice`);
    const pi = parent === null ? -1 : this.index[parent];
    if (pi === undefined) throw new Error(`bone ${name}: unknown parent ${parent}`);
    this.index[name] = this.bones.length;
    this.bones.push({ name, parent: pi, p });
    return this.bones.length - 1;
  }

  /** Parts added from here on follow this bone. */
  on(name: string): this {
    const i = this.index[name];
    if (i === undefined) throw new Error(`unknown bone ${name}`);
    this.cur = i;
    return this;
  }

  add(part: ConvexPart, opts: PartOpts = PLATE): this {
    this.parts.push({ part, bone: this.cur, opts });
    return this;
  }

  /** The centre of each bone's parts (the joint itself for bones that carry none). */
  centres(): P3[] {
    const acc = this.bones.map(() => [0, 0, 0, 0]);
    for (const { part, bone } of this.parts)
      for (const f of part.faces)
        for (const p of f) {
          const a = acc[bone];
          a[0] += p[0];
          a[1] += p[1];
          a[2] += p[2];
          a[3]++;
        }
    return acc.map((a, i) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : [...this.bones[i].p]) as P3);
  }

  /** The furthest any of a bone's parts reaches from its centre (0 for bones that carry none). */
  radii(centres: P3[]): number[] {
    const r = this.bones.map(() => 0);
    for (const { part, bone } of this.parts) {
      const c = centres[bone];
      for (const f of part.faces)
        for (const p of f) r[bone] = Math.max(r[bone], Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
    }
    return r;
  }

  /** The axis along which each bone's parts are thinnest, and half that thickness. */
  thin(): { axis: number; half: number }[] {
    const lo = this.bones.map(() => [Infinity, Infinity, Infinity]);
    const hi = this.bones.map(() => [-Infinity, -Infinity, -Infinity]);
    for (const { part, bone } of this.parts)
      for (const f of part.faces)
        for (const p of f)
          for (let k = 0; k < 3; k++) {
            lo[bone][k] = Math.min(lo[bone][k], p[k]);
            hi[bone][k] = Math.max(hi[bone][k], p[k]);
          }
    return this.bones.map((_, i) => {
      if (lo[i][0] === Infinity) return { axis: 1, half: 0.02 };
      const ext = [0, 1, 2].map((k) => hi[i][k] - lo[i][k]);
      const axis = ext.indexOf(Math.min(...ext));
      return { axis, half: ext[axis] / 2 };
    });
  }

  /** One skinned geometry: every part bound to its bone, the outline hull included. */
  build(inkWidth: number): THREE.BufferGeometry {
    const b = new PartBuilder();
    for (const { part, bone, opts } of this.parts) {
      const skin = (_x: number, _y: number, _z: number, out: number[]) => {
        out[0] = bone;
        out[1] = 1;
      };
      b.add(partGeometry(part), null, part.color, { ...opts, skin });
    }
    return b.build(inkWidth);
  }
}

/** Bones for one instance of a model, in the model's order, parented and at rest. */
export function makeBones(model: EnemyModel): THREE.Bone[] {
  const bones = model.bones.map((d) => {
    const b = new THREE.Bone();
    b.name = d.name;
    b.rotation.order = 'YXZ';
    return b;
  });
  model.bones.forEach((d, i) => {
    if (d.parent >= 0) {
      const pp = model.bones[d.parent].p;
      bones[i].position.set(d.p[0] - pp[0], d.p[1] - pp[1], d.p[2] - pp[2]);
      bones[d.parent].add(bones[i]);
    } else bones[i].position.set(d.p[0], d.p[1], d.p[2]);
  });
  return bones;
}

/** Inverse bind matrices for a model (every bone is unrotated at rest, so each is a translation). */
export function bindInverses(model: EnemyModel): THREE.Matrix4[] {
  return model.bones.map((d) => new THREE.Matrix4().makeTranslation(-d.p[0], -d.p[1], -d.p[2]));
}

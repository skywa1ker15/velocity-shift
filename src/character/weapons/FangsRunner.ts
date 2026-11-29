/**
 * The Twin Fangs on the third-person runner (the ghost, the menu figure): a fang in each fist,
 * carried low and forward, and the moves acted with both arms over the run cycle: a cut swings
 * one arm out wide and across while the chest turns into it and the other arm draws back; a
 * flurry is the same, smaller and quicker; Crossfall crosses both arms high in front and shears
 * them apart. See WeaponView.ts for the pattern this is part of.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import type { CharacterMaterial } from '../../render/ink';
import { buildFangs, FANG } from '../FangsModel';
import type { RunnerLimbs, RunnerSet } from './WeaponView';

/** What the figure is doing with the Fangs: 'idle' (carried), a cut by a hand, or a Crossfall; `p` 0..1 through it. */
export interface FangsAct {
  move: 'idle' | 'cut' | 'flurry' | 'cross';
  hand: 1 | -1;
  p: number;
}

// arm angles [upper.x (forward), upper.z (out, times the side), lower.x (elbow)]
const CARRY: [number, number, number] = [0.4, 0.25, 1.2];
const COCK: [number, number, number] = [1.3, 1.2, 1.1];
const THRU: [number, number, number] = [1.0, -0.7, 0.5];
const CROSSED: [number, number, number] = [2.1, -0.55, 0.9];
const SHEAR: [number, number, number] = [0.6, 1.35, 0.35];

const easeOut = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;
const mix = (a: [number, number, number], b: [number, number, number], k: number, out: number[]) => {
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
  return out;
};

export class FangsRunner implements RunnerSet {
  readonly id = 'fangs' as const;
  /** The two held fangs, hung on the right and left fists. */
  readonly holds: [THREE.Group, THREE.Group];
  private geos: THREE.BufferGeometry[];
  private on = false;
  private w = 0;
  private act: FangsAct = { move: 'idle', hand: 1, p: 0 };
  /** Eased joint angles per arm, and the chest's turn and crunch. */
  private ang = [[...CARRY], [...CARRY]];
  private turn = 0;
  private crunch = 0;
  private tgt = [0, 0, 0];

  constructor(mat: CharacterMaterial, lowers: [THREE.Object3D, THREE.Object3D], shadow: boolean) {
    this.geos = buildFangs(0.005);
    this.holds = [new THREE.Group(), new THREE.Group()];
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(this.geos[i], mat);
      m.castShadow = shadow;
      m.position.y = -FANG.grip;
      const hold = this.holds[i];
      hold.position.set(0, -0.375, 0);
      // blade forward out of the fist, edge down
      hold.rotation.set(-1.3, 0, i === 0 ? -0.1 : 0.1);
      hold.add(m);
      hold.visible = false;
      lowers[i].add(hold);
    }
  }

  /** Mirror the simulation's Fangs on the figure. */
  setAct(a: FangsAct) {
    this.act.move = a.move;
    this.act.hand = a.hand;
    this.act.p = a.p;
  }

  show(on: boolean) {
    this.on = on;
  }

  apply(dt: number, limbs: RunnerLimbs): { turn: number; crunch: number } {
    this.w = damp(this.w, this.on ? 1 : 0, this.on ? 18 : 10, dt);
    const vis = this.w > 0.35;
    this.holds[0].visible = this.holds[1].visible = vis;
    const a = this.act;
    let turn = 0,
      crunch = 0;
    const fast = a.move !== 'idle';
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const t = this.tgt;
      mix(CARRY, CARRY, 0, t);
      if ((a.move === 'cut' || a.move === 'flurry') && a.hand === side) {
        const small = a.move === 'flurry' ? 0.55 : 1;
        const p = a.p;
        if (p < 0.2) mix(CARRY, COCK, easeOut(p / 0.2), t);
        else if (p < 0.45) mix(COCK, THRU, easeOut((p - 0.2) / 0.25), t);
        else mix(THRU, CARRY, (p - 0.45) / 0.55, t);
        // a flurry's cuts are smaller: nearer the carry
        for (let j = 0; j < 3; j++) t[j] = CARRY[j] + (t[j] - CARRY[j]) * small;
        const k =
          p < 0.2 ? -0.5 * (p / 0.2) : p < 0.45 ? -0.5 + 1.5 * ((p - 0.2) / 0.25) : 1 - (p - 0.45) / 0.55;
        turn += side * 0.35 * k * small;
        crunch += 0.08 * Math.max(0, k) * small;
      } else if (a.move === 'cut' || a.move === 'flurry') {
        // the other arm draws back to make room
        t[0] -= 0.25 * Math.sin(a.p * Math.PI);
      } else if (a.move === 'cross') {
        const p = a.p;
        if (p < 0.45) mix(CARRY, CROSSED, easeOut(p / 0.45), t);
        else if (p < 0.7) mix(CROSSED, SHEAR, easeOut((p - 0.45) / 0.25), t);
        else mix(SHEAR, CARRY, (p - 0.7) / 0.3, t);
        crunch += p < 0.45 ? -0.1 * (p / 0.45) : 0.25 * (1 - Math.abs(p - 0.6) / 0.4);
      }
      const ang = this.ang[i];
      const rate = fast ? 34 : 14;
      ang[0] = damp(ang[0], t[0], rate, dt);
      ang[1] = damp(ang[1], t[1], rate, dt);
      ang[2] = damp(ang[2], t[2], rate, dt);
      const arm = limbs.arms[i];
      const w = this.w * limbs.up;
      if (w > 0.01) {
        arm.upper.rotation.x += (ang[0] - arm.upper.rotation.x) * w;
        arm.upper.rotation.z += (side * ang[1] - arm.upper.rotation.z) * w;
        arm.lower.rotation.x += (ang[2] - arm.lower.rotation.x) * w;
      }
    }
    this.turn = damp(this.turn, turn * this.w, fast ? 24 : 12, dt);
    this.crunch = damp(this.crunch, crunch * this.w, fast ? 24 : 12, dt);
    return { turn: this.turn, crunch: this.crunch };
  }

  setAccent(_hex: number) {
    // (the fangs share the figure's material, so they follow its accent)
  }
  dispose() {
    for (const g of this.geos) g.dispose();
    for (const h of this.holds) h.removeFromParent();
  }
}

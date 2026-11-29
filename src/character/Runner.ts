/**
 * The runner seen from outside: the full figure, in the same outfit as the first-person arms.
 * Used for the personal-best ghost (seen at a distance) and for the runner in the menu backdrop
 * (seen from a few metres, mostly from behind and over a shoulder).
 *
 * THE FIGURE. Built to read from behind as well as from the front, with a silhouette that is
 * not symmetrical: swept-back hair tufts and a ponytail under a knotted accent headband, a lit
 * visor over a half mask, a high collar and a long forked scarf; a short armoured jacket with a
 * breastplate, the scabbard strap across the chest and a split coat tail that streams behind;
 * a two-plate pauldron on the left shoulder and a plain cap on the sword arm's; bracers with
 * the "shift fin", plated gloves; belt with buckle, pouches and hip guards; trousers with a
 * strapped thigh plate, layered knee guards, shin plates with a lit ridge and plated boots.
 * The sword rides in its scabbard on the back, hilt over the right shoulder.
 *
 * Detail is layered flat plates and a few faceted lathes: about 6,000 triangles with outlines,
 * sword and scabbard included (the figure it replaces was 9,600).
 *
 * Posed procedurally from how it is moving: stride and lean scale with speed, a rising body
 * drives a knee and both arms up, a falling one spreads its arms and trails its legs, a landing
 * sinks and recovers, and a standing one breathes. Sword strokes are acted with the whole body:
 * the chest and hips coil against the cut, turn through it and settle, the off arm counters,
 * the head stays on the route.
 */
import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { SwordForm } from '../core/presentation';
import { SLASHES } from '../gameplay/Sword';
import { createCharacterMaterial, lathe, PartBuilder, xf, type CharacterMaterial } from '../render/ink';
import { characterHub } from './hub';
import { outfit as o } from './outfit';
import { box, slab, taper } from './shapes';
import type { WeaponId } from '../campaign/contract';
import { buildSheathed, SWORD } from './SwordModel';
import { SwordRig } from './SwordRig';
import { FangsRunner, type FangsAct } from './weapons/FangsRunner';
import type { RunnerLimbs, RunnerSet } from './weapons/WeaponView';

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  side: 1 | -1;
}

const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOut = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;

// Sword-arm poses per slash kind: [upper.x, upper.z, lower.x] cocked, and at the follow-through.
const COCKED: [number, number, number][] = [
  [1.1, 1.05, 1.0], // horizontal: out wide to the right…
  [2.95, 0.3, 0.5], // vertical: overhead…
  [2.55, 0.9, 0.7], // diagonal: high right…
  [-0.5, 0.5, 0.9], // running: back at the hip…
  [0.3, 0.7, 0.5], // aerial: low…
];
const THROUGH: [number, number, number][] = [
  [1.15, -0.95, 0.95], // …across the body
  [0.15, 0.15, 0.9], // …chopping down
  [0.45, -0.65, 1.1], // …cutting low across
  [1.65, -0.3, 0.7], // …forward and across
  [2.6, 0.5, 0.6], // …rising
];
/** Chest turn (yaw, + is to the figure's left) and forward crunch per kind at the follow-through. */
const TURN: [number, number][] = [
  [0.6, 0.05],
  [0.1, 0.4],
  [0.5, 0.25],
  [0.65, 0.15],
  [-0.35, -0.25],
];

export class Runner {
  readonly group = new THREE.Group();
  readonly mat: CharacterMaterial;
  private geos: THREE.BufferGeometry[] = [];
  private hips = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private scarf: THREE.Group[] = [];
  private tails: THREE.Group[] = [];
  private arms: Limb[] = [];
  private legs: Limb[] = [];
  private phase = 0;
  private air = 0;
  private lean = 0;
  private t = 0;
  private land = 0;
  private wasAir = false;
  /** Sword carried in the hand (menu showcase) vs stowed on the back. */
  private backSword: THREE.Mesh | null = null;
  private heldSword: THREE.Group | null = null;
  private heldRig: SwordRig | null = null;
  private carry = 0;
  private swordPhase = 0;
  private swing = -1;
  private swingKind = 0;
  // the acted stroke, smoothed so nothing pops when a swing starts, chains or ends
  private armU = 0.95;
  private armZ = 0.32;
  private armL = 1.3;
  private turn = 0;
  private crunch = 0;
  private offArm = 0;
  // fangs: the weapon in hand and each weapon's set on the figure (see weapons/WeaponView.ts)
  private weapon: WeaponId = 'edge';
  private fangs: FangsRunner | null = null;
  private sets: RunnerSet[] = [];
  private limbs!: RunnerLimbs;
  private ghost: boolean;

  constructor(ghost: boolean) {
    this.mat = createCharacterMaterial({ ghost });
    const ink = 0.012;
    const mesh = (b: PartBuilder, w = ink) => {
      const g = b.build(w);
      this.geos.push(g);
      const m = new THREE.Mesh(g, this.mat);
      m.castShadow = !ghost;
      return m;
    };
    // forward is -Z, like the player
    this.hips.position.y = 0.95;
    this.buildHips(mesh);
    this.chest.position.y = 0.12;
    this.buildChest(mesh);
    this.head.position.y = 0.6;
    this.buildHead(mesh);
    this.chest.add(this.head);
    this.buildScarf(mesh);
    // the sword rides on the back in its scabbard: hilt over the right shoulder, tip at the left
    // hip, so it is always within reach of the right hand
    {
      const g = buildSheathed().build(0.005);
      this.geos.push(g);
      const sheath = new THREE.Mesh(g, this.mat);
      sheath.castShadow = !ghost;
      sheath.position.set(0.13, 0.5, 0.185);
      sheath.rotation.set(0.12, 0, -0.6);
      this.chest.add(sheath);
      this.backSword = sheath;
    }
    this.hips.add(this.chest);
    for (const side of [1, -1] as const) this.buildLimbs(mesh, side, ghost);
    this.ghost = ghost;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    this.limbs = {
      arms: this.arms,
      get up() {
        return 1 - self.slide;
      },
    };
    this.group.add(this.hips);
    if (!ghost) characterHub.runners.add(this);
  }

  // ----- construction ------------------------------------------------------------------------
  private buildHips(mesh: (b: PartBuilder) => THREE.Mesh) {
    const b = new PartBuilder()
      .add(
        lathe(
          [
            [0.14, -0.1],
            [0.17, -0.03],
            [0.165, 0.06],
            [0.14, 0.1],
            [0, 0.1],
          ],
          8,
          1.1,
          0.78,
        ),
        null,
        o.trouser,
      )
      // belt, plated buckle with a lit gem
      .add(
        lathe(
          [
            [0.171, 0.066],
            [0.176, 0.11],
          ],
          8,
          1.1,
          0.78,
        ),
        null,
        o.strap,
        { noInk: true },
      )
      .add(taper(0.07, 0.014, 0.085, 0.014, 0.058), xf(0, 0.088, -0.134), o.guard, {
        tone: 'trim',
        inkW: 0.7,
      })
      .add(box(0.03, 0.03, 0.01), xf(0, 0.088, -0.142, 0, 0, Math.PI / 4), o.guard, { glow: 1, noInk: true })
      // the sash's knot at the left hip
      .add(taper(0.04, 0.03, 0.07, 0.04, 0.16), xf(-0.15, 0.0, -0.09, 0.1, 0, 0.2), o.guard, {
        accent: true,
        inkW: 0.7,
      });
    for (const sx of [1, -1])
      b.add(box(0.07, 0.085, 0.05), xf(sx * 0.118, 0.03, -0.108), o.glove, { tone: 'glove', inkW: 0.7 })
        .add(box(0.074, 0.03, 0.054), xf(sx * 0.118, 0.064, -0.109), o.guard, { tone: 'trim', noInk: true })
        // hip guard
        .add(taper(0.018, 0.13, 0.024, 0.16, 0.19), xf(sx * 0.195, -0.02, 0.0, 0, 0, sx * 0.1), o.guard, {
          tone: 'trim',
          inkW: 0.8,
        })
        .add(box(0.006, 0.13, 0.03), xf(sx * 0.208, -0.02, 0), o.guard, { accent: true, noInk: true });
    this.hips.add(mesh(b));
    // the jacket's split tail: two flaps hinged at the back of the belt
    for (const sx of [1, -1]) {
      const tail = new THREE.Group();
      tail.position.set(sx * 0.085, 0.08, 0.1);
      tail.add(
        mesh(
          new PartBuilder()
            .add(taper(0.2, 0.02, 0.15, 0.024, 0.36, -sx * 0.02, 0), xf(sx * 0.02, -0.18, 0.012), o.jacket, {
              tone: 'sleeve',
            })
            .add(box(0.2, 0.03, 0.026), xf(sx * 0.02, -0.35, 0.012), o.guard, { accent: true, noInk: true }),
        ),
      );
      this.hips.add(tail);
      this.tails.push(tail);
    }
  }

  private buildChest(mesh: (b: PartBuilder) => THREE.Mesh) {
    const b = new PartBuilder()
      // a short jacket: narrow at the waist, broad across the shoulders
      .add(
        lathe(
          [
            [0.15, 0],
            [0.165, 0.12],
            [0.19, 0.27],
            [0.225, 0.36],
            [0.2, 0.44],
            [0.1, 0.5],
            [0, 0.51],
          ],
          8,
          1.12,
          0.62,
        ),
        null,
        o.jacket,
        { tone: 'sleeve' },
      )
      .add(
        lathe(
          [
            [0.17, 0.0],
            [0.175, 0.03],
          ],
          8,
          1.12,
          0.62,
        ),
        null,
        o.guard,
        { accent: true, noInk: true },
      )
      // breastplate with a lit core, and the zip below it
      .add(taper(0.2, 0.03, 0.3, 0.034, 0.17), xf(0, 0.325, -0.118, -0.1), o.guard, {
        tone: 'trim',
        inkW: 0.8,
      })
      .add(box(0.045, 0.045, 0.01), xf(0, 0.335, -0.139, -0.1, 0, Math.PI / 4), o.guard, {
        glow: 1.2,
        noInk: true,
      })
      .add(box(0.016, 0.2, 0.008), xf(0, 0.13, -0.1, 0.1), o.guard, { glow: 0.8, noInk: true })
      // the scabbard strap across the chest and round the back, with its buckle
      .add(box(0.05, 0.46, 0.014), xf(0.02, 0.27, -0.127, -0.08, 0, -0.72), o.strap, { noInk: true })
      .add(box(0.066, 0.04, 0.02), xf(-0.05, 0.19, -0.122, 0.06, 0, -0.72), o.guard, { inkW: 0.6 })
      .add(box(0.05, 0.46, 0.014), xf(0.02, 0.27, 0.127, 0.06, 0, 0.72), o.strap, { noInk: true })
      // shoulder yokes
      .add(taper(0.15, 0.2, 0.11, 0.16, 0.05), xf(0.2, 0.445, 0, 0, 0, -0.35), o.cuff, {
        tone: 'trim',
        inkW: 0.8,
      })
      .add(taper(0.15, 0.2, 0.11, 0.16, 0.05), xf(-0.2, 0.445, 0, 0, 0, 0.35), o.cuff, {
        tone: 'trim',
        inkW: 0.8,
      })
      // the back plate the scabbard locks onto
      .add(taper(0.15, 0.05, 0.2, 0.06, 0.24), xf(0, 0.29, 0.125, 0.06), o.guard, { tone: 'trim', inkW: 0.8 })
      .add(box(0.03, 0.15, 0.012), xf(0, 0.29, 0.158, 0.06), o.guard, { glow: 0.9, noInk: true })
      // a high collar, open at the throat
      .add(
        lathe(
          [
            [0.088, 0.455],
            [0.118, 0.5],
            [0.108, 0.57],
            [0.09, 0.585],
          ],
          7,
          1,
          0.92,
          -2.5,
          5,
        ),
        null,
        o.cuff,
        { tone: 'trim', inkW: 0.8 },
      );
    this.chest.add(mesh(b));
  }

  private buildHead(mesh: (b: PartBuilder) => THREE.Mesh) {
    const b = new PartBuilder()
      // head and neck
      .add(
        lathe(
          [
            [0.05, -0.075],
            [0.055, -0.02],
            [0.098, 0.03],
            [0.108, 0.1],
            [0.092, 0.175],
            [0.045, 0.214],
            [0, 0.218],
          ],
          7,
          1,
          1.06,
        ),
        null,
        o.skin,
        { inkW: 0.8 },
      )
      // hair: a cap over the top and back, tufts swept back from the crown, a ponytail
      .add(
        lathe(
          [
            [0.114, 0.035],
            [0.122, 0.105],
            [0.103, 0.185],
            [0.05, 0.23],
            [0, 0.236],
          ],
          7,
          1,
          1.08,
          -2.25,
          4.5,
        ),
        null,
        o.hair,
        { inkW: 0.9 },
      )
      .add(taper(0.085, 0.07, 0.014, 0.014, 0.2, 0, 0), xf(0, 0.235, 0.075, -1.05), o.hair, { inkW: 0.8 })
      .add(taper(0.06, 0.06, 0.012, 0.012, 0.17), xf(0.062, 0.205, 0.085, -1.2, 0, -0.35), o.hair, {
        inkW: 0.8,
      })
      .add(taper(0.06, 0.06, 0.012, 0.012, 0.17), xf(-0.062, 0.205, 0.085, -1.2, 0, 0.35), o.hair, {
        inkW: 0.8,
      })
      .add(taper(0.07, 0.05, 0.012, 0.012, 0.12), xf(0, 0.25, -0.03, 0.9), o.hair, { inkW: 0.8 })
      .add(taper(0.055, 0.05, 0.03, 0.03, 0.16), xf(0, 0.075, 0.135, 0.35), o.hair, { inkW: 0.8 })
      .add(taper(0.03, 0.03, 0.01, 0.01, 0.15), xf(0, -0.045, 0.165, -0.1), o.hair, { inkW: 0.8 })
      // headband in the accent colour, knotted at the back with two short tails
      .add(
        lathe(
          [
            [0.1235, 0.108],
            [0.1205, 0.136],
          ],
          8,
          1,
          1.08,
        ),
        null,
        o.guard,
        { accent: true, noInk: true },
      )
      .add(box(0.03, 0.03, 0.022), xf(0, 0.12, 0.137), o.guard, { accent: true, inkW: 0.6 })
      .add(taper(0.02, 0.008, 0.03, 0.008, 0.13), xf(0.03, 0.065, 0.158, 0.35, 0, 0.3), o.guard, {
        accent: true,
        inkW: 0.6,
      })
      .add(taper(0.02, 0.008, 0.03, 0.008, 0.1), xf(-0.022, 0.08, 0.16, 0.5, 0, -0.25), o.guard, {
        accent: true,
        inkW: 0.6,
      })
      // a lit visor across the eyes and a half mask below it
      .add(taper(0.17, 0.06, 0.19, 0.07, 0.04), xf(0, 0.108, -0.086), o.guard, { glow: 1.3, inkW: 0.7 })
      .add(taper(0.1, 0.07, 0.15, 0.1, 0.085), xf(0, 0.038, -0.062), o.strap, { inkW: 0.7 })
      .add(box(0.05, 0.008, 0.006), xf(0, 0.03, -0.111), o.guard, { accent: true, noInk: true })
      // an earpiece with a short aerial
      .add(box(0.016, 0.05, 0.05), xf(0.114, 0.09, 0.0), o.strap, { inkW: 0.6 })
      .add(box(0.006, 0.09, 0.006), xf(0.118, 0.16, 0.02, -0.3), o.guard, { accent: true, noInk: true });
    this.head.add(mesh(b));
  }

  private buildScarf(mesh: (b: PartBuilder) => THREE.Mesh) {
    // scarf: four flat segments that widen toward a forked tail, streaming from the neck
    let parent: THREE.Object3D = this.chest;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.set(i === 0 ? 0.06 : 0, i === 0 ? 0.5 : 0, i === 0 ? 0.11 : 0.19);
      const w = 0.085 + i * 0.022;
      const b = new PartBuilder();
      if (i < 3) b.add(box(w, 0.018, 0.2), xf(0, 0, 0.1), o.guard, { accent: true });
      else
        b.add(
          taper(w * 0.5, 0.11, w * 0.34, 0.2, 0.018, -w * 0.12, 0.045),
          xf(-w * 0.25, 0, 0.055),
          o.guard,
          {
            accent: true,
          },
        ).add(taper(w * 0.5, 0.11, w * 0.34, 0.16, 0.018, w * 0.12, 0.025), xf(w * 0.25, 0, 0.055), o.guard, {
          accent: true,
        });
      // a dark stripe near the end of every other length
      if (i % 2) b.add(box(w * 1.02, 0.02, 0.022), xf(0, 0, 0.16), o.strap, { noInk: true });
      seg.add(mesh(b));
      parent.add(seg);
      parent = seg;
      this.scarf.push(seg);
    }
  }

  private buildLimbs(mesh: (b: PartBuilder) => THREE.Mesh, side: 1 | -1, ghost: boolean) {
    // ---- arm: sleeve, a pauldron (two plates on the left, a cap on the sword arm), bracer with
    // the shift fin, plated glove
    const upper = new THREE.Group();
    upper.position.set(side * 0.235, 0.42, 0);
    const ub = new PartBuilder()
      .add(
        lathe(
          [
            [0.046, -0.31],
            [0.05, -0.2],
            [0.059, -0.06],
            [0.056, 0.03],
            [0, 0.04],
          ],
          7,
          1,
          0.92,
        ),
        null,
        o.jacket,
        { tone: 'sleeve' },
      )
      .add(
        lathe(
          [
            [0.0525, -0.19],
            [0.0535, -0.165],
          ],
          7,
          1,
          0.92,
        ),
        null,
        o.guard,
        { accent: true, noInk: true },
      );
    if (side < 0)
      ub.add(taper(0.15, 0.17, 0.09, 0.11, 0.075), xf(side * 0.022, 0.035, 0, 0, 0, -side * 0.5), o.guard, {
        tone: 'trim',
        inkW: 0.8,
      })
        .add(taper(0.12, 0.15, 0.135, 0.165, 0.06), xf(side * 0.05, -0.035, 0, 0, 0, -side * 0.3), o.guard, {
          tone: 'trim',
          inkW: 0.8,
        })
        .add(box(0.012, 0.012, 0.14), xf(side * 0.075, 0.0, 0, 0, 0, -side * 0.4), o.guard, {
          accent: true,
          noInk: true,
        });
    else
      ub.add(taper(0.12, 0.14, 0.08, 0.1, 0.05), xf(side * 0.02, 0.03, 0, 0, 0, -side * 0.45), o.guard, {
        tone: 'trim',
        inkW: 0.8,
      });
    upper.add(mesh(ub));
    const lower = new THREE.Group();
    lower.position.y = -0.29;
    lower.add(
      mesh(
        new PartBuilder()
          .add(
            lathe(
              [
                [0.043, -0.17],
                [0.048, -0.1],
                [0.046, 0.0],
              ],
              7,
              1,
              0.92,
            ),
            null,
            o.jacket,
            { tone: 'sleeve' },
          )
          // elbow guard
          .add(taper(0.06, 0.02, 0.05, 0.016, 0.09), xf(0, 0.0, 0.046, 0.1), o.guard, {
            tone: 'trim',
            inkW: 0.7,
          })
          // rolled cuff
          .add(
            lathe(
              [
                [0.04, -0.178],
                [0.052, -0.166],
                [0.04, -0.15],
              ],
              7,
              1,
              0.92,
            ),
            null,
            o.cuff,
            { tone: 'trim', inkW: 0.8 },
          )
          // gauntlet
          .add(
            lathe(
              [
                [0.026, -0.325],
                [0.03, -0.28],
                [0.036, -0.21],
                [0.04, -0.17],
              ],
              7,
              1,
              0.92,
            ),
            null,
            o.glove,
            { tone: 'glove' },
          )
          // bracer: two lames on the outside of the forearm and the swept shift fin
          .add(
            taper(0.016, 0.06, 0.02, 0.074, 0.07),
            xf(side * 0.038, -0.215, 0, 0, 0, side * 0.08),
            o.guard,
            {
              tone: 'trim',
              inkW: 0.7,
            },
          )
          .add(
            taper(0.014, 0.05, 0.018, 0.062, 0.06),
            xf(side * 0.033, -0.275, 0, 0, 0, side * 0.08),
            o.guard,
            {
              tone: 'trim',
              inkW: 0.7,
            },
          )
          .add(
            slab(
              [
                [0.034, -0.17],
                [0.072, -0.205],
                [0.066, -0.212],
                [0.066, -0.222],
                [0.055, -0.228],
                [0.036, -0.29],
              ],
              0.01,
            ),
            xf(0, 0, 0, 0, side > 0 ? 0 : Math.PI, 0),
            o.guard,
            { accent: true, inkW: 0.6 },
          )
          // fist with a knuckle plate and a thumb
          .add(taper(0.062, 0.05, 0.072, 0.056, 0.085), xf(0, -0.365, 0), o.glove, {
            tone: 'glove',
            inkW: 0.8,
          })
          .add(box(0.066, 0.03, 0.012), xf(0, -0.385, -0.03), o.guard, { tone: 'trim', noInk: true })
          .add(box(0.02, 0.05, 0.022), xf(side * -0.04, -0.355, -0.018, 0, 0, side * 0.4), o.glove, {
            tone: 'glove',
            inkW: 0.6,
          }),
      ),
    );
    if (side === 1 && !ghost) {
      // the blade in the right hand: grip at the fist, blade running on past it. It is the same
      // rig as the first-person sword, so it wears the same form
      const rig = new SwordRig({ ink: 0.005, shadow: true });
      rig.group.position.y = -SWORD.grip;
      const hold = new THREE.Group();
      hold.position.set(0, -0.375, 0);
      hold.rotation.set(-1.25, 0, 0);
      hold.add(rig.group);
      hold.visible = false;
      lower.add(hold);
      this.heldSword = hold;
      this.heldRig = rig;
    }
    upper.add(lower);
    this.chest.add(upper);
    this.arms.push({ upper, lower, side });

    // ---- leg: trouser with a strapped thigh plate; layered knee guard, shin plate, plated boot
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.1, -0.04, 0);
    thigh.add(
      mesh(
        new PartBuilder()
          .add(
            lathe(
              [
                [0.058, -0.46],
                [0.072, -0.32],
                [0.088, -0.12],
                [0.087, 0.02],
                [0, 0.03],
              ],
              7,
              1,
              0.95,
            ),
            null,
            o.trouser,
          )
          .add(
            lathe(
              [
                [0.0865, -0.2],
                [0.088, -0.165],
              ],
              7,
              1,
              0.95,
            ),
            null,
            o.strap,
            { noInk: true },
          )
          .add(taper(0.016, 0.06, 0.02, 0.08, 0.16), xf(side * 0.09, -0.2, 0), o.guard, {
            tone: 'trim',
            inkW: 0.8,
          })
          .add(box(0.008, 0.11, 0.024), xf(side * 0.101, -0.2, 0), o.guard, { accent: true, noInk: true })
          // thigh guard over the front of the leg
          .add(taper(0.07, 0.018, 0.092, 0.02, 0.2), xf(0, -0.19, -0.078, -0.06), o.guard, {
            tone: 'trim',
            inkW: 0.8,
          }),
      ),
    );
    const shin = new THREE.Group();
    shin.position.y = -0.46;
    shin.add(
      mesh(
        new PartBuilder()
          .add(
            lathe(
              [
                [0.04, -0.44],
                [0.046, -0.36],
                [0.058, -0.16],
                [0.062, 0.0],
                [0.03, 0.03],
              ],
              7,
              1,
              0.95,
            ),
            null,
            o.trouser,
          )
          // knee: cap and an upper lame, a lit slit between
          .add(taper(0.1, 0.034, 0.084, 0.026, 0.11), xf(0, -0.03, -0.058, 0.12), o.guard, {
            tone: 'trim',
            inkW: 0.8,
          })
          .add(taper(0.086, 0.028, 0.064, 0.02, 0.055), xf(0, 0.045, -0.052, -0.2), o.guard, {
            tone: 'trim',
            inkW: 0.7,
          })
          // shin plate and its lit ridge
          .add(taper(0.058, 0.02, 0.078, 0.026, 0.22), xf(0, -0.22, -0.05, -0.05), o.guard, {
            tone: 'trim',
            inkW: 0.8,
          })
          .add(box(0.016, 0.17, 0.01), xf(0, -0.22, -0.066, -0.05), o.guard, { glow: 1, noInk: true })
          // boot: cuff, sole, midsole, upper, toe cap, heel with an accent tab
          .add(
            lathe(
              [
                [0.05, -0.375],
                [0.058, -0.355],
                [0.052, -0.335],
              ],
              7,
              1,
              0.95,
            ),
            null,
            o.glove,
            { tone: 'glove', inkW: 0.8 },
          )
          .add(taper(0.108, 0.286, 0.114, 0.294, 0.022), xf(0, -0.476, -0.06), o.sole)
          .add(taper(0.113, 0.29, 0.104, 0.272, 0.022), xf(0, -0.454, -0.06), o.guard)
          .add(taper(0.1, 0.2, 0.08, 0.1, 0.074, 0, 0.036), xf(0, -0.408, -0.035), o.glove, { tone: 'glove' })
          .add(taper(0.105, 0.1, 0.09, 0.066, 0.046, 0, 0.014), xf(0, -0.421, -0.158), o.guard, {
            tone: 'trim',
            inkW: 0.8,
          })
          .add(taper(0.098, 0.06, 0.084, 0.05, 0.086), xf(0, -0.4, 0.072), o.strap, { inkW: 0.8 })
          .add(box(0.034, 0.05, 0.01), xf(0, -0.38, 0.101), o.guard, { accent: true, noInk: true }),
      ),
    );
    thigh.add(shin);
    this.hips.add(thigh);
    this.legs.push({ upper: thigh, lower: shin, side });
  }

  setAccent(hex: number) {
    this.mat.userData.accent.value.set(hex);
    this.heldRig?.setAccent(hex);
  }
  setPalette(h: { sleeve: number; glove: number; trim: number }) {
    this.mat.userData.sleeve.value.set(h.sleeve);
    this.mat.userData.glove.value.set(h.glove);
    this.mat.userData.trim.value.set(h.trim);
  }
  /** The sword's form (the carried blade transforms like the first-person one). */
  setSwordForm(form: SwordForm, animate = true) {
    this.heldRig?.setForm(form, animate);
  }

  private slide = 0;
  private wall = 0;

  /**
   * Mirror the simulation's sword state on the figure (menu showcase): phase 0 stowed, 1 drawing,
   * 2 ready, 3 attacking, 4 sheathing; `swing` is the attack's progress 0..1 (or -1), `kind` the slash.
   */
  setSword(phase: number, swing: number, kind: number) {
    this.swordPhase = this.weapon === 'edge' ? phase : 0;
    this.swing = swing;
    this.swingKind = kind;
  }

  /**
   * The weapon in the figure's hands ('edge' the sword, as always). Any other weapon puts the
   * sword on the back and shows that weapon's set.
   */
  setWeapon(id: WeaponId) {
    if (id === this.weapon) return;
    this.weapon = id;
    if (id !== 'edge') this.swordPhase = 0;
    // a weapon's set is built the first time the figure holds it
    if (id === 'fangs' && !this.fangs) {
      this.fangs = new FangsRunner(this.mat, [this.arms[0].lower, this.arms[1].lower], !this.ghost);
      this.sets.push(this.fangs);
    }
    for (const s of this.sets) s.show(s.id === id);
  }
  get weaponInHand(): WeaponId {
    return this.weapon;
  }
  /** Mirror the simulation's Fangs on the figure (see FangsRunner). */
  setFangs(a: FangsAct) {
    this.fangs?.setAct(a);
  }

  /**
   * speed: horizontal m/s, vy: vertical m/s (drives the airborne pose).
   * pose: 'slide' drops the figure onto one hip, 'wallL' / 'wallR' tilts it off a wall.
   */
  update(dt: number, speed: number, vy: number, pose: 'run' | 'slide' | 'wallL' | 'wallR' = 'run') {
    this.slide = damp(this.slide, pose === 'slide' ? 1 : 0, 12, dt);
    this.wall = damp(this.wall, pose === 'wallL' ? -1 : pose === 'wallR' ? 1 : 0, 9, dt);
    this.t += dt;
    const sp = clamp(speed / 11, 0, 1.5);
    this.phase += dt * (4.2 + speed * 0.62);
    const airTarget = Math.abs(vy) > 2.2 ? 1 : 0;
    this.air = damp(this.air, airTarget, 10, dt);
    // touching down: a short sink through the knees that eases back out
    if (this.wasAir && !airTarget) this.land = 1;
    this.wasAir = !!airTarget;
    this.land = damp(this.land, 0, 7, dt);
    const sink = this.land * (1 - this.land) * 4;
    const rise = clamp(vy / 8, 0, 1) * this.air;
    const fall = clamp(-vy / 12, 0, 1) * this.air;
    const ground = 1 - this.air;
    // standing still: the run cycle fades out and the figure breathes instead
    const moving = clamp(speed / 1.2, 0, 1);
    const still = (1 - moving) * ground;
    const breath = Math.sin(this.t * 1.7) * still;
    this.lean = damp(this.lean, 0.1 * moving + sp * 0.3 - fall * 0.25, 6, dt);
    this.poseSword(dt);

    const bounce = Math.abs(Math.sin(this.phase)) * 0.05 * sp * ground;
    const sl = this.slide;
    const up = 1 - sl;
    this.hips.position.y =
      0.95 - 0.06 * sp * ground + bounce - sl * 0.6 - sink * 0.09 * ground + breath * 0.004;
    this.hips.rotation.set(
      (-this.lean * 0.6 - sink * 0.12) * up + sl * 0.75,
      (Math.sin(this.phase) * 0.14 * ground * moving + this.turn * 0.3) * up,
      this.wall * 0.38,
    );
    this.chest.rotation.set(
      (-this.lean * 0.7 - this.crunch - sink * 0.1 + breath * 0.012) * up + sl * 0.2,
      (-Math.sin(this.phase) * 0.22 * ground * moving + this.turn * 0.7) * up,
      -this.turn * 0.12 * up,
    );
    // eyes stay on the route whatever the shoulders do
    this.head.rotation.set(this.lean * 0.9 + this.crunch * 0.6, -this.turn * 0.75 * up, 0);

    for (const l of this.legs) {
      const ph = this.phase + (l.side > 0 ? 0 : Math.PI);
      const sw = Math.sin(ph);
      // rotation.x > 0 swings the limb forward (toward -Z)
      const run = sw * (0.45 + sp * 0.55) * moving;
      const lead = l.side > 0 ? 1 : 0;
      const airThigh = rise * (lead ? 1.25 : -0.35) + fall * (lead ? 0.35 : -0.5);
      // standing: feet a little apart, one a touch ahead; landing: both knees give
      const stand = still * (lead ? 0.1 : -0.06) + sink * 0.5 * ground;
      l.upper.rotation.x = (run * ground + airThigh + stand) * up + sl * (lead ? 1.5 : 0.9);
      l.upper.rotation.z = l.side * still * 0.05;
      const knee =
        (0.25 * moving + still * 0.08 + Math.max(0, -Math.cos(ph)) * (0.9 + sp * 0.9) * moving + sink * 0.9) *
          ground +
        (rise * (lead ? 1.5 : 0.8) + fall * 0.5);
      l.lower.rotation.x = -knee * up - sl * (lead ? 0.15 : 1.2);
    }
    for (const a of this.arms) {
      const ph = this.phase + (a.side > 0 ? Math.PI : 0);
      const sw = Math.sin(ph);
      const run = sw * (0.5 + sp * 0.6) * moving;
      a.upper.rotation.x =
        (run * ground + rise * 2.1 + fall * 2.4 + sink * 0.3) * up - sl * (a.side > 0 ? 0.9 : -0.6);
      a.upper.rotation.z = a.side * (0.12 + fall * 0.9 + rise * 0.25 + still * 0.04 + breath * 0.012);
      a.lower.rotation.x =
        ((0.9 + sp * 0.5 + Math.max(0, sw) * 0.5) * moving + still * 0.22) * ground + rise * 0.5 + fall * 0.3;
    }
    this.applySword(up);
    // another weapon's set lays its pose over the run, and turns the chest with it
    for (const set of this.sets) {
      const r = set.apply(dt, this.limbs);
      this.chest.rotation.y += r.turn * 0.7 * up;
      this.chest.rotation.x -= r.crunch * up;
    }
    // scarf: hangs down the back and stirs when standing, streams out behind with speed and
    // whips on the stride
    const stream = clamp(sp * 1.4, 0, 1);
    for (let i = 0; i < this.scarf.length; i++) {
      const s = this.scarf[i];
      const wave = Math.sin(this.t * 9 - i * 1.1) * (0.08 + sp * 0.16) * (0.2 + 0.8 * moving);
      const stir = Math.sin(this.t * 1.3 - i * 0.9) * 0.06 * (1 - stream);
      const rest = i === 0 ? 1.25 : 0.1;
      // (the first length undoes the body's forward lean, so the scarf flies level behind the
      // runner instead of standing up off the shoulders)
      const flown = i === 0 ? -0.2 + sp * 0.25 + this.lean * 1.3 + this.crunch : -0.1 + sp * 0.07;
      s.rotation.set(
        rest + (flown - rest) * stream + wave * 0.6 + stir - fall * 0.5 * (i === 0 ? 2.2 : 1),
        wave + stir * 0.6 + (i === 0 ? -this.turn * 0.4 : 0),
        0,
      );
    }
    // coat tails: hang at rest, stream back with speed, lift in a fall, kick with each stride
    for (let i = 0; i < this.tails.length; i++) {
      const kick = Math.sin(this.phase + (i ? Math.PI : 0)) * 0.18 * sp * ground;
      this.tails[i].rotation.set(
        -(0.12 + sp * 0.55 + fall * 0.9 - rise * 0.3) + kick + Math.sin(this.t * 7 + i * 2) * 0.05 * sp,
        0,
        (i ? -1 : 1) * (0.06 + fall * 0.25),
      );
    }
    this.heldRig?.update(dt);
  }

  /**
   * Work out the acted sword pose for this frame: the sword arm's joint angles, how far the
   * chest has turned and crunched, and how far the off arm has swung to counter. Everything is
   * eased toward its target, so starting, chaining and ending a stroke never pop.
   */
  private poseSword(dt: number) {
    const on = this.swordPhase >= 1 && this.swordPhase <= 3 ? 1 : 0;
    this.carry = damp(this.carry, on, on ? 18 : 10, dt);
    // carry pose: forearm up and forward, blade raised
    let ux = 0.95,
      uz = 0.32,
      lx = 1.3,
      turn = 0,
      crunch = 0,
      off = 0;
    if (this.swordPhase === 1) {
      // drawing: the hand comes up from behind the shoulder, the chest opens toward it
      ux = 2.9;
      uz = 0.5;
      lx = 0.6;
      turn = -0.25;
    } else if (this.swordPhase === 4) {
      turn = -0.15;
    } else if (this.swing >= 0) {
      const p = this.swing;
      const k = clamp(this.swingKind, 0, 4);
      const sl = SLASHES[k];
      const total = sl.windup + sl.active + sl.recover;
      const wf = sl.windup / total,
        cf = (sl.windup + sl.active) / total;
      const a = COCKED[k],
        b = THROUGH[k],
        tn = TURN[k];
      if (p < wf) {
        // anticipation: into the cocked pose, the body coiling the other way
        const c = easeOut(p / wf);
        ux += (a[0] - ux) * c;
        uz += (a[1] - uz) * c;
        lx += (a[2] - lx) * c;
        turn = -tn[0] * 0.7 * c;
        crunch = -tn[1] * 0.5 * c;
        off = -0.4 * c;
      } else if (p < cf) {
        // the cut: arm and body go through together
        const e = easeOut((p - wf) / (cf - wf));
        ux = a[0] + (b[0] - a[0]) * e;
        uz = a[1] + (b[1] - a[1]) * e;
        lx = a[2] + (b[2] - a[2]) * e;
        turn = tn[0] * (-0.7 + 1.7 * e);
        crunch = tn[1] * (-0.5 + 1.5 * e);
        off = -0.4 + 1.4 * e;
      } else {
        // follow-through, then home
        const h = smooth01((p - cf) / (1 - cf));
        ux = b[0] + (ux - b[0]) * h;
        uz = b[1] + (uz - b[1]) * h;
        lx = b[2] + (lx - b[2]) * h;
        turn = tn[0] * (1 - h);
        crunch = tn[1] * (1 - h);
        off = 1 - h;
      }
    }
    const rate = this.swing >= 0 ? 34 : 14;
    this.armU = damp(this.armU, ux, rate, dt);
    this.armZ = damp(this.armZ, uz, rate, dt);
    this.armL = damp(this.armL, lx, rate, dt);
    this.turn = damp(this.turn, turn * this.carry, rate * 0.7, dt);
    this.crunch = damp(this.crunch, crunch * this.carry, rate * 0.7, dt);
    this.offArm = damp(this.offArm, off * this.carry, rate * 0.7, dt);
  }

  /** Lay the acted sword pose over the run: the right arm holds the blade, the left counters. */
  private applySword(up: number) {
    const held = this.heldSword;
    const arm = this.arms[0];
    const offArm = this.arms[1];
    if (!held || !arm) return;
    const w = this.carry * up;
    held.visible = this.carry > 0.35;
    if (this.backSword) this.backSword.visible = this.carry < 0.35;
    if (w < 0.01) return;
    arm.upper.rotation.x += (this.armU - arm.upper.rotation.x) * w;
    arm.upper.rotation.z += (this.armZ - arm.upper.rotation.z) * w;
    arm.lower.rotation.x += (this.armL - arm.lower.rotation.x) * w;
    if (offArm) {
      // the free arm swings back and out as the blade goes through (and in while it is cocked)
      const f = this.offArm * up;
      offArm.upper.rotation.x -= f * 0.9;
      offArm.upper.rotation.z -= Math.max(0, f) * 0.45;
      offArm.lower.rotation.x += Math.max(0, -f) * 0.5;
    }
  }

  dispose() {
    for (const g of this.geos) g.dispose();
    this.heldRig?.dispose();
    for (const s of this.sets) s.dispose();
    this.mat.dispose();
    this.group.removeFromParent();
    characterHub.runners.delete(this);
  }
}

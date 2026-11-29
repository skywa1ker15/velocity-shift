/**
 * The Gatekeeper's model: the route guardians' stone-and-plate vocabulary (the Wardens' convex
 * parts, slate plate, bronze trim, lit seams) at thirty metres. One skinned, inked geometry, its
 * bones those of the simulation's rig (combat/bosses/gatekeeperRig.ts), every bone a child of the
 * root, posed in model space straight from the rig's solve. So every plate lies inside the collider
 * box of its bone, and what is drawn is what the runner stands on.
 *
 * Seals: each has a dim plate on its limb (always there) and a bright plate on a bone of its own,
 * shown while the seal is open and gone once it is cut.
 *
 * Model space: origin on the terrace between the feet, +Y up, facing -Z; rest pose with every limb
 * hanging straight down (the rig's rest).
 */
import type * as THREE from 'three';
import { boxPart, prismPart, type ConvexPart, type P3 } from '../../render/convex';
import { barPart, taperPart } from '../figures';
import { triangles } from '../shapes';
import { B, GK_BONES, GK_BOXES, GK_REST, GK_SEALS } from '../../combat/bosses/gatekeeperRig';
import { at, DARK, flat, ink, lit, PLATE, Sculpt, TRIM } from '../enemies/rig';

const C = 0xffffff;
const taper = (
  wb: number,
  db: number,
  wt: number,
  dt: number,
  h: number,
  m: ReturnType<typeof at>,
  ox = 0,
  oz = 0,
) => taperPart(wb, db, wt, dt, h, C, m, undefined, undefined, ox, oz);
const box = (hx: number, hy: number, hz: number, m: ReturnType<typeof at>): ConvexPart =>
  boxPart(hx, hy, hz, C, m);
const bar = (a: P3, b: P3, w: number, d: number, w1 = w, d1 = d, side?: P3): ConvexPart =>
  barPart(a, b, w, d, C, undefined, undefined, w1, d1, side);
const prism = (n: number, r: number, h: number, m: ReturnType<typeof at>, rTop = r, phase = 0): ConvexPart =>
  prismPart(n, r, h, C, m, undefined, undefined, rTop, phase);

export interface GatekeeperModel {
  geometry: THREE.BufferGeometry;
  /** Bone defs: index 0 is the root; 1..15 the rig's bones in GK_BONES order; then one per seal. */
  bones: { name: string; parent: number; p: P3 }[];
  /** First seal bone's index (seal i is at sealBone + i). */
  sealBone: number;
  triangles: number;
}

export const GK_INK = 0.07;

export function buildGatekeeper(): GatekeeperModel {
  const s = new Sculpt();
  s.bone('root', null, [0, 0, 0]);
  GK_BONES.forEach((n, i) => s.bone(n, 'root', [GK_REST[i].x, GK_REST[i].y, GK_REST[i].z]));
  // each seal's bright plate rides on its own bone, at the seal (rest model space)
  GK_SEALS.forEach((sl) => {
    const j = GK_REST[sl.bone];
    s.bone('seal_' + sl.tag, 'root', [j.x + sl.c[0], j.y + sl.c[1], j.z + sl.c[2]]);
  });
  const J = (i: number) => GK_REST[i];
  const boxOf = (bone: number) => GK_BOXES.find((b) => b.bone === bone)!;

  // ----- the pelvis: a belted block, a tasset before and behind ------------------------------------
  {
    const j = J(B.pelvis),
      bx = boxOf(B.pelvis);
    const cy = j.y + bx.c[1];
    s.on('pelvis')
      .add(taper(8.6, 5.4, 9.2, 5.8, 5.6, at(0, cy - 0.1, bx.c[2])), PLATE)
      .add(box(4.75, 0.45, 3.0, at(0, cy + 1.6, bx.c[2])), TRIM)
      .add(taper(5.2, 0.5, 3.6, 0.5, 3.4, at(0, cy - 2.2, -2.95)), ink(TRIM, 0.8))
      .add(taper(5.6, 0.5, 4.2, 0.5, 3.2, at(0, cy - 2.0, 3.1)), ink(DARK, 0.8))
      .add(box(0.5, 0.5, 0.12, at(0, cy + 1.6, -3.05, 0, 0, Math.PI / 4)), lit(1.2));
  }
  // ----- the torso: broad-shouldered, a breastplate with a lit seam, a stepped back ------------------
  {
    const j = J(B.chest);
    s.on('chest')
      .add(taper(8.4, 5.4, 11.2, 5.8, 7.0, at(0, j.y + 3.1, 0.2)), PLATE)
      .add(taper(6.6, 0.6, 8.8, 0.6, 4.6, at(0, j.y + 4.0, -2.9, -0.08)), ink(TRIM, 0.8))
      .add(box(0.18, 2.0, 0.1, at(0, j.y + 3.8, -3.25, -0.08)), lit(1.3))
      .add(box(1.1, 0.25, 0.1, at(0, j.y + 5.4, -3.2, -0.08)), lit(1.1));
    // the back: plates in steps up the spine (the way up when it kneels)
    for (let k = 0; k < 5; k++)
      s.add(box(3.6 - k * 0.25, 0.55, 0.25, at(0, j.y + 0.6 + k * 1.45, 3.25)), k % 2 ? DARK : TRIM);
    s.add(box(0.3, 3.4, 0.15, at(0, j.y + 3.4, 3.4)), lit(0.8));
    // the collar
    s.add(taper(6.2, 4.6, 4.4, 3.6, 1.2, at(0, j.y + 6.9, 0.3)), TRIM);
  }
  // ----- the head: a helm with one lit slit, a crest of crown fins, the crown seal behind ------------
  {
    const j = J(B.head);
    s.on('head')
      .add(taper(4.2, 4.4, 3.6, 3.8, 4.2, at(0, j.y + 2.3, 0)), PLATE)
      .add(box(1.6, 0.22, 0.1, at(0, j.y + 2.6, -2.2)), lit(1.6))
      .add(taper(3.4, 1.2, 2.4, 0.9, 1.3, at(0, j.y + 1.0, -1.6, 0.2)), ink(DARK, 0.8));
    for (const sx of [-1, 0, 1])
      s.add(
        taper(0.7, 2.6, 0.15, 1.4, 2.6, at(sx * 1.3, j.y + 5.4 - Math.abs(sx) * 0.5, 0.2, 0, 0, sx * -0.25)),
        TRIM,
      );
  }
  // ----- the arms: a great pauldron, the arm, bracers, a blocky hand ---------------------------------
  for (const side of [1, -1] as const) {
    const R = side > 0;
    const up = R ? B.upR : B.upL,
      fore = R ? B.foreR : B.foreL,
      hand = R ? B.handR : B.handL;
    const ju = J(up),
      jf = J(fore),
      jh = J(hand);
    const x = ju.x;
    s.on(GK_BONES[up])
      .add(bar([x, ju.y - 0.4, 0], [x, ju.y - 10, 0], 3.0, 3.0, 2.6, 2.6), PLATE)
      .add(taper(4.2, 4.2, 3.2, 3.6, 2.6, at(x + side * 0.2, ju.y - 0.9, 0, 0, 0, side * -0.25)), TRIM)
      .add(box(0.1, 1.6, 0.6, at(x + side * 1.6, ju.y - 4.5, 0)), lit(0.7));
    s.on(GK_BONES[fore])
      .add(bar([x, jf.y + 0.3, 0], [x, jf.y - 9.8, 0], 2.6, 2.6, 2.4, 2.4), PLATE)
      .add(box(1.45, 1.4, 1.45, at(x, jf.y - 6.5, 0)), DARK)
      .add(box(1.5, 0.35, 1.5, at(x, jf.y - 4.8, 0)), TRIM);
    s.on(GK_BONES[hand])
      .add(taper(2.8, 1.7, 3.0, 1.6, 1.2, at(x, jh.y - 0.6, 0)), DARK)
      .add(box(1.3, 0.8, 0.75, at(x, jh.y - 1.6, 0)), PLATE);
    for (let f = 0; f < 4; f++)
      s.add(
        bar([x - 1.1 + f * 0.73, jh.y - 2.0, 0], [x - 1.1 + f * 0.73, jh.y - 2.8, 0.1], 0.55, 0.7),
        PLATE,
      );
  }
  // ----- the legs: thigh plates, greaves, sabatons --------------------------------------------------
  for (const side of [1, -1] as const) {
    const R = side > 0;
    const th = R ? B.thighR : B.thighL,
      sh = R ? B.shinR : B.shinL,
      ft = R ? B.footR : B.footL;
    const jt = J(th),
      js = J(sh),
      jf = J(ft);
    const x = jt.x;
    s.on(GK_BONES[th])
      .add(bar([x, jt.y + 0.2, 0], [x, jt.y - 6.3, 0], 2.9, 2.9, 2.6, 2.6), PLATE)
      .add(taper(3.2, 0.5, 2.4, 0.4, 3.4, at(x, jt.y - 2.4, -1.5)), ink(TRIM, 0.8));
    s.on(GK_BONES[sh])
      .add(bar([x, js.y + 0.2, 0], [x, js.y - 5.8, 0], 2.5, 2.5, 2.2, 2.2), PLATE)
      .add(taper(2.6, 0.5, 2.0, 0.4, 4.6, at(x, js.y - 2.6, -1.3)), TRIM)
      .add(box(0.12, 1.8, 0.1, at(x, js.y - 2.4, -1.6)), lit(0.8));
    s.on(GK_BONES[ft])
      .add(taper(3.3, 5.2, 2.6, 4.2, 1.0, at(x, jf.y - 0.5, -1.2)), DARK)
      .add(taper(2.4, 2.6, 2.0, 2.2, 0.7, at(x, jf.y + 0.2, 0)), PLATE)
      .add(box(1.6, 0.18, 0.6, at(x, jf.y - 0.1, -3.6)), TRIM);
  }
  // ----- the seals: a dim ring on the limb, the bright plate on its own bone --------------------------
  GK_SEALS.forEach((sl) => {
    const j = J(sl.bone);
    const p: P3 = [j.x + sl.c[0], j.y + sl.c[1], j.z + sl.c[2]];
    // which way the seal faces out of its limb (the largest of its offset's axes)
    const ax = Math.abs(sl.c[0]) >= Math.abs(sl.c[2]) && Math.abs(sl.c[0]) > 0.5 ? 'x' : 'z';
    const rx = ax === 'z' ? Math.PI / 2 : 0,
      rz = ax === 'x' ? Math.PI / 2 : 0;
    s.on(GK_BONES[sl.bone]).add(prism(6, sl.r * 0.95, 0.3, at(p[0], p[1], p[2], rx, 0, rz)), DARK);
    s.on('seal_' + sl.tag)
      .add(prism(6, sl.r * 0.72, 0.36, at(p[0], p[1], p[2], rx, 0, rz), sl.r * 0.55), lit(1.8))
      .add(prism(4, sl.r * 0.35, 0.5, at(p[0], p[1], p[2], rx, 0, rz), sl.r * 0.2, Math.PI / 4), flat(TRIM));
  });

  const geometry = s.build(GK_INK);
  return {
    geometry,
    bones: s.bones,
    sealBone: 1 + GK_BONES.length,
    triangles: triangles(geometry),
  };
}

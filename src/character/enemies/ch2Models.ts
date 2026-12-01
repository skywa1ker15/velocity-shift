/**
 * Chapter 2's Wardens (docs/campaign/07): the Lancer and the Skimmer, in the guardian statues'
 * vocabulary (slate plate, steel trim, lit seams), built from the same convex parts.
 *
 * THE LANCER (2.0 m, upright and narrow): a tall hooded helm with ONE round lit lens, a high collar,
 * a long split coat of plate to the knees, a small round buckler on the left forearm, and in the
 * right hand a long lance (2.3 m) carried level at the hip, lit along its length and brightest at
 * the tip, where the line is painted from. It uses the Stalker's bones (so it walks, hops and
 * staggers on the same skeleton); the lance hangs from `bladeR`, the buckler from `bladeL`.
 *
 * THE SKIMMER (1.9 m span): a flat ray-like body with a keel, two long swept wings that beat and
 * bank, a stub head with a lit visor slit, and a tail of three plates with a lit sting. It flies:
 * its bones are body, head, wings (inner and outer, each side) and tail; it has no legs (`air`).
 * The bones keep the names the shared code reads (`hips`, `chest`, `head`; the wing roots as
 * `armUL`/`armUR`, the tips as `armFL`/`armFR`; the tail as `thighL`, `shinL`, `footL`, mirrored
 * as `thighR`, `shinR`, `footR` for the twin tail fins).
 *
 * Pure builders: the same arguments always give the same triangles.
 */
import { boxPart, prismPart, type ConvexPart, type P3 } from '../../render/convex';
import { barPart, taperPart } from '../figures';
import { finish } from './models';
import { at, CLOTH, DARK, flat, ink, lit, PLATE, Sculpt, TRIM, type EnemyModel } from './rig';

const PI = Math.PI;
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
): ConvexPart => taperPart(wb, db, wt, dt, h, C, m, undefined, undefined, ox, oz);
const box = (hx: number, hy: number, hz: number, m: ReturnType<typeof at>): ConvexPart =>
  boxPart(hx, hy, hz, C, m);
const bar = (a: P3, b: P3, w: number, d: number, w1 = w, d1 = d, side?: P3): ConvexPart =>
  barPart(a, b, w, d, C, undefined, undefined, w1, d1, side);
const prism = (n: number, r: number, h: number, m: ReturnType<typeof at>, rTop = r, phase = 0): ConvexPart =>
  prismPart(n, r, h, C, m, undefined, undefined, rTop, phase);

/** The lance's tip in model space at rest (the hand at the hip, the lance level and forward). */
export const LANCE_TIP: P3 = [0.33, 0.95, -1.62];

// ----- the Lancer -------------------------------------------------------------------------------

export function buildLancer(elite = false): EnemyModel {
  const s = new Sculpt();
  // the Stalker's skeleton, a little taller in the leg and neck
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 1.0, 0.02]);
  s.bone('spine', 'hips', [0, 1.13, 0.02]);
  s.bone('chest', 'spine', [0, 1.33, 0]);
  s.bone('head', 'chest', [0, 1.66, -0.02]);
  s.bone('crest', 'head', [0, 1.9, 0.03]);
  s.bone('fin', 'chest', [0, 1.5, 0.14]);
  s.bone('pauL', 'chest', [-0.24, 1.58, 0]);
  s.bone('pauR', 'chest', [0.24, 1.58, 0]);
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('armU' + n, 'chest', [x * 0.25, 1.55, 0]);
    s.bone('armF' + n, 'armU' + n, [x * 0.29, 1.24, 0.02]);
    s.bone('blade' + n, 'armF' + n, [x * 0.33, 0.97, 0]);
  }
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('thigh' + n, 'hips', [x * 0.1, 0.97, 0.01]);
    s.bone('shin' + n, 'thigh' + n, [x * 0.11, 0.52, -0.03]);
    s.bone('foot' + n, 'shin' + n, [x * 0.11, 0.1, 0.02]);
  }

  // hips: a belt with a lit buckle, and the long split coat of plate front and back
  s.on('hips')
    .add(taper(0.24, 0.17, 0.2, 0.15, 0.13, at(0, 1.02, 0.02)), DARK)
    .add(box(0.12, 0.02, 0.09, at(0, 1.09, 0.02)), ink(TRIM, 0.7))
    .add(box(0.025, 0.02, 0.006, at(0, 1.09, -0.073)), lit(1.2));
  for (const x of [-1, 1]) {
    // coat panels: long, narrowing to the knee, split down the middle
    s.add(taper(0.12, 0.02, 0.1, 0.02, 0.5, at(x * 0.075, 0.74, -0.1, 0.06)), ink(PLATE, 0.8));
    s.add(taper(0.13, 0.02, 0.11, 0.02, 0.55, at(x * 0.08, 0.72, 0.12, -0.08)), ink(PLATE, 0.8));
    s.add(taper(0.025, 0.15, 0.03, 0.17, 0.42, at(x * 0.15, 0.78, 0.01, 0, 0, x * 0.08)), ink(DARK, 0.8));
  }
  // the accent tabard between the panels
  s.add(taper(0.06, 0.012, 0.075, 0.012, 0.42, at(0, 0.8, -0.094, 0.05)), ink(CLOTH, 0.7));

  s.on('spine')
    .add(taper(0.18, 0.13, 0.22, 0.16, 0.22, at(0, 1.22, 0.015)), DARK)
    .add(box(0.09, 0.012, 0.008, at(0, 1.2, -0.07, -0.06)), flat(TRIM));

  // chest: narrow and tall, a high collar, a lit core
  s.on('chest')
    .add(taper(0.24, 0.18, 0.34, 0.23, 0.32, at(0, 1.48, 0)), ink(PLATE, 1.1))
    .add(taper(0.08, 0.04, 0.15, 0.05, 0.26, at(0, 1.48, -0.125, 0.04)), TRIM)
    .add(prism(6, 0.04, 0.012, at(0, 1.52, -0.158, PI / 2)), lit(1.6))
    .add(taper(0.3, 0.24, 0.2, 0.2, 0.14, at(0, 1.66, 0.01)), ink(TRIM, 0.9))
    .add(taper(0.18, 0.03, 0.26, 0.03, 0.26, at(0, 1.48, 0.13)), flat(DARK));
  // a quiver of spare cells on the back: three lit tubes
  s.on('fin');
  for (const k of [-1, 0, 1])
    s.add(
      bar([k * 0.05, 1.32, 0.16], [k * 0.05 + 0.02, 1.68, 0.19], 0.03, 0.03),
      k === 0 ? lit(0.8) : ink(TRIM, 0.6),
    );

  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('pau' + n)
      .add(taper(0.16, 0.2, 0.1, 0.14, 0.08, at(x * 0.27, 1.62, 0, 0, 0, -x * 0.5)), PLATE)
      .add(taper(0.11, 0.18, 0.14, 0.2, 0.05, at(x * 0.31, 1.56, 0, 0, 0, -x * 0.66)), ink(TRIM, 0.8));
  }

  // head: a tall hood of plate over a round lit lens
  s.on('head')
    .add(prism(6, 0.05, 0.05, at(0, 1.69, -0.01)), ink(DARK, 0.6))
    .add(taper(0.17, 0.2, 0.1, 0.14, 0.26, at(0, 1.82, 0.01, -0.06)), PLATE)
    .add(taper(0.14, 0.05, 0.11, 0.05, 0.2, at(0, 1.79, -0.115, -0.1)), ink(DARK, 0.7))
    .add(prism(10, 0.038, 0.012, at(0, 1.8, -0.15, PI / 2)), lit(2.4))
    .add(prism(10, 0.05, 0.01, at(0, 1.8, -0.142, PI / 2)), flat(TRIM));
  s.on('crest');
  if (elite) {
    // a tall split crest and two swept horns
    s.add(taper(0.02, 0.18, 0.01, 0.04, 0.32, at(0, 2.05, 0.05, 0.22)), ink(TRIM, 0.9));
    for (const x of [-1, 1])
      s.add(bar([x * 0.07, 1.88, 0.02], [x * 0.2, 2.02, 0.13], 0.03, 0.06, 0.006, 0.012), ink(TRIM, 0.8));
  } else s.add(taper(0.02, 0.16, 0.01, 0.05, 0.16, at(0, 1.98, 0.05, 0.25)), ink(TRIM, 0.8));

  // arms
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const sh: P3 = [x * 0.25, 1.55, 0],
      el: P3 = [x * 0.29, 1.24, 0.02],
      wr: P3 = [x * 0.31, 0.99, 0];
    s.on('armU' + n)
      .add(bar(sh, el, 0.08, 0.085, 0.065, 0.07), ink(DARK, 0.9))
      .add(prism(6, 0.05, 0.04, at(x * 0.26, 1.56, 0, 0, 0, PI / 2)), ink(TRIM, 0.7));
    s.on('armF' + n)
      .add(prism(6, 0.044, 0.03, at(el[0] + x * 0.01, el[1], el[2], 0, 0, PI / 2)), ink(TRIM, 0.6))
      .add(bar(el, wr, 0.075, 0.08, 0.06, 0.065), ink(PLATE, 0.9))
      .add(box(0.03, 0.045, 0.035, at(wr[0], wr[1] - 0.045, wr[2])), ink(DARK, 0.6));
  }
  // the buckler on the left forearm
  s.on('bladeL')
    .add(prism(8, 0.17, 0.035, at(-0.37, 1.1, -0.01, 0, 0, PI / 2)), ink(PLATE, 0.9))
    .add(prism(8, 0.07, 0.02, at(-0.395, 1.1, -0.01, 0, 0, PI / 2)), ink(TRIM, 0.7))
    .add(box(0.006, 0.012, 0.012, at(-0.41, 1.1, -0.01)), lit(1.2));
  // the lance: grip at the hand, level and forward, a counterweight behind, lit along its length
  const hx = 0.33,
    hy = 0.95;
  const tipZ = LANCE_TIP[2];
  s.on('bladeR')
    .add(box(0.03, 0.04, 0.05, at(hx, hy, 0)), ink(DARK, 0.6))
    .add(bar([hx, hy, 0.42], [hx, hy, tipZ + 0.32], 0.035, 0.035, 0.028, 0.028), ink(TRIM, 0.9))
    .add(bar([hx, hy + 0.035, 0.2], [hx, hy + 0.035, tipZ + 0.4], 0.012, 0.012), lit(1.1))
    // the head: a long narrow blade with the emitter in it
    .add(bar([hx, hy, tipZ + 0.34], [hx, hy, tipZ], 0.06, 0.02, 0.006, 0.006), ink(TRIM, 0.9))
    .add(prism(6, 0.03, 0.06, at(hx, hy, tipZ + 0.36, PI / 2)), lit(2.2))
    // the counterweight
    .add(box(0.045, 0.045, 0.07, at(hx, hy, 0.46)), ink(PLATE, 0.8));
  if (elite) s.add(bar([hx, hy - 0.04, -0.1], [hx, hy - 0.04, tipZ + 0.45], 0.01, 0.01), lit(0.9));

  // legs: long, plain, plated shins, narrow feet
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const hp: P3 = [x * 0.1, 0.97, 0.01],
      kn: P3 = [x * 0.11, 0.52, -0.03],
      an: P3 = [x * 0.11, 0.1, 0.02];
    s.on('thigh' + n).add(bar(hp, kn, 0.11, 0.12, 0.085, 0.095), ink(DARK, 0.9));
    s.on('shin' + n)
      .add(prism(6, 0.058, 0.03, at(kn[0], kn[1], kn[2] - 0.055, PI / 2)), ink(TRIM, 0.7))
      .add(bar(kn, an, 0.09, 0.1, 0.065, 0.075), ink(PLATE, 0.9))
      .add(box(0.014, 0.014, 0.006, at(kn[0], kn[1], kn[2] - 0.09)), lit(0.9));
    s.on('foot' + n).add(
      taper(0.09, 0.24, 0.07, 0.14, 0.08, at(an[0], 0.045, -0.03), 0, 0.03),
      ink(DARK, 0.9),
    );
  }

  return finish(
    'lancer',
    elite,
    s,
    {
      eye: { bone: s.index.head, p: [0, 1.8, -0.16] },
      core: { bone: s.index.chest, p: [0, 1.52, -0.165] },
      footL: { bone: s.index.footL, p: [-0.11, 0, -0.03] },
      footR: { bone: s.index.footR, p: [0.11, 0, -0.03] },
      weapon: { bone: s.index.bladeR, p: LANCE_TIP },
    },
    [],
    ['crest', 'bladeL'],
  );
}

// ----- the Skimmer ------------------------------------------------------------------------------

export function buildSkimmer(elite = false): EnemyModel {
  const s = new Sculpt();
  // the body hangs at its centre (model origin 0.3 under it)
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 0.3, 0.05]);
  s.bone('spine', 'hips', [0, 0.3, 0]);
  s.bone('chest', 'spine', [0, 0.3, -0.15]);
  s.bone('head', 'chest', [0, 0.3, -0.42]);
  s.bone('crest', 'head', [0, 0.38, -0.45]);
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('armU' + n, 'chest', [x * 0.22, 0.32, -0.1]);
    s.bone('armF' + n, 'armU' + n, [x * 0.62, 0.32, 0.02]);
  }
  // the tail: three plates (thigh, shin, foot), and a twin fin either side (mirrored names)
  s.bone('thighL', 'hips', [0, 0.3, 0.32]);
  s.bone('shinL', 'thighL', [0, 0.3, 0.62]);
  s.bone('footL', 'shinL', [0, 0.3, 0.9]);
  s.bone('thighR', 'hips', [0.12, 0.31, 0.3]);
  s.bone('shinR', 'thighR', [0.18, 0.31, 0.5]);
  s.bone('footR', 'shinR', [0.2, 0.31, 0.62]);

  // body: a flat lozenge with a keel under it and a lit seam along the spine
  s.on('hips')
    .add(taper(0.36, 0.6, 0.26, 0.5, 0.12, at(0, 0.25, 0.05)), ink(PLATE, 1))
    .add(taper(0.06, 0.5, 0.02, 0.3, 0.14, at(0, 0.12, 0.05, PI)), ink(DARK, 0.8))
    .add(box(0.012, 0.006, 0.26, at(0, 0.375, 0.05)), lit(1.2));
  s.on('spine').add(taper(0.3, 0.25, 0.22, 0.2, 0.08, at(0, 0.33, -0.12)), ink(TRIM, 0.8));
  s.on('chest')
    .add(taper(0.22, 0.26, 0.14, 0.18, 0.1, at(0, 0.3, -0.3)), ink(PLATE, 0.9))
    .add(prism(6, 0.05, 0.01, at(0, 0.36, -0.28)), lit(1.6));
  // head: a stub wedge with a lit visor slit
  s.on('head')
    .add(taper(0.14, 0.18, 0.06, 0.08, 0.12, at(0, 0.3, -0.52, -PI / 2)), ink(PLATE, 0.8))
    .add(box(0.07, 0.008, 0.006, at(0, 0.315, -0.6)), lit(2.4));
  s.on('crest').add(taper(0.012, 0.1, 0.006, 0.03, 0.1, at(0, 0.42, -0.46, 0.4)), ink(TRIM, 0.7));
  if (elite) s.add(taper(0.012, 0.16, 0.006, 0.04, 0.16, at(0, 0.44, -0.38, 0.6)), ink(TRIM, 0.8));

  // wings: an inner plate and an outer blade each side, swept back, lit along the leading edge
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('armU' + n)
      .add(bar([x * 0.2, 0.31, -0.1], [x * 0.62, 0.32, 0.02], 0.04, 0.34, 0.03, 0.26), ink(PLATE, 0.9))
      .add(bar([x * 0.22, 0.335, -0.2], [x * 0.6, 0.335, -0.08], 0.012, 0.012), lit(1));
    const span = elite ? 1.08 : 0.96;
    s.on('armF' + n)
      .add(bar([x * 0.6, 0.32, 0.02], [x * span, 0.32, 0.28], 0.03, 0.24, 0.012, 0.08), ink(TRIM, 0.9))
      .add(bar([x * 0.62, 0.34, -0.08], [x * (span - 0.02), 0.34, 0.2], 0.01, 0.01), lit(1.1));
  }
  // tail plates and the sting; the twin fins
  s.on('thighL').add(taper(0.16, 0.06, 0.12, 0.05, 0.3, at(0, 0.3, 0.32, PI / 2)), ink(PLATE, 0.8));
  s.on('shinL').add(taper(0.12, 0.05, 0.08, 0.04, 0.28, at(0, 0.3, 0.62, PI / 2)), ink(PLATE, 0.8));
  s.on('footL')
    .add(taper(0.08, 0.04, 0.01, 0.01, 0.24, at(0, 0.3, 0.9, PI / 2)), ink(TRIM, 0.8))
    .add(box(0.02, 0.02, 0.05, at(0, 0.3, 0.95)), lit(2));
  s.on('thighR');
  for (const x of [-1, 1])
    s.add(taper(0.012, 0.14, 0.006, 0.06, 0.16, at(x * 0.13, 0.36, 0.38, 0.5, 0, -x * 0.5)), ink(TRIM, 0.7));
  // the fins' second and third vanes (both sides on one bone each: they sway together)
  s.on('shinR');
  for (const x of [-1, 1])
    s.add(taper(0.01, 0.12, 0.005, 0.05, 0.13, at(x * 0.2, 0.37, 0.5, 0.6, 0, -x * 0.7)), ink(TRIM, 0.7));
  s.on('footR');
  for (const x of [-1, 1]) {
    s.add(taper(0.01, 0.1, 0.005, 0.04, 0.1, at(x * 0.24, 0.36, 0.6, 0.7, 0, -x * 0.9)), ink(TRIM, 0.7));
    s.add(box(0.012, 0.012, 0.012, at(x * 0.27, 0.41, 0.62)), lit(1.4));
  }
  // body detail: scale plates down the flanks, lit vents, a sensor pod under the chest
  s.on('hips');
  for (const x of [-1, 1])
    for (let k = 0; k < 3; k++) {
      s.add(
        taper(0.05, 0.14, 0.04, 0.11, 0.05, at(x * (0.29 - k * 0.03), 0.27, -0.1 + k * 0.16, 0, 0, x * 0.25)),
        ink(TRIM, 0.6),
      );
      s.add(box(0.03, 0.006, 0.01, at(x * 0.2, 0.36, -0.06 + k * 0.14)), lit(0.9));
    }
  s.on('chest')
    .add(prism(8, 0.07, 0.08, at(0, 0.2, -0.3)), ink(DARK, 0.7))
    .add(prism(8, 0.035, 0.02, at(0, 0.155, -0.3)), lit(1.3));
  for (const x of [-1, 1])
    s.add(bar([x * 0.08, 0.27, -0.42], [x * 0.11, 0.2, -0.62], 0.025, 0.02, 0.006, 0.006), ink(TRIM, 0.7));
  // wing ribs and trailing plates
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('armU' + n);
    for (const k of [0, 1, 2])
      s.add(
        bar(
          [x * (0.26 + k * 0.12), 0.335, -0.12 + k * 0.04],
          [x * (0.3 + k * 0.12), 0.335, 0.12 + k * 0.03],
          0.016,
          0.016,
        ),
        ink(DARK, 0.5),
      );
    s.add(taper(0.36, 0.03, 0.3, 0.02, 0.12, at(x * 0.42, 0.31, 0.17, PI / 2)), ink(PLATE, 0.7));
    s.on('armF' + n);
    for (const k of [0, 1])
      s.add(
        bar(
          [x * (0.66 + k * 0.12), 0.335, -0.02 + k * 0.06],
          [x * (0.7 + k * 0.12), 0.335, 0.2 + k * 0.05],
          0.014,
          0.014,
        ),
        ink(DARK, 0.5),
      );
    s.add(prism(6, 0.03, 0.04, at(x * 0.62, 0.32, 0.02, 0, 0, PI / 2)), ink(TRIM, 0.6));
  }
  void CLOTH;

  const m = finish(
    'skimmer',
    elite,
    s,
    {
      eye: { bone: s.index.head, p: [0, 0.315, -0.61] },
      core: { bone: s.index.chest, p: [0, 0.36, -0.28] },
      footL: { bone: s.index.footL, p: [0, 0.3, 0.95] },
      footR: { bone: s.index.footR, p: [0.2, 0.31, 0.62] },
      weapon: { bone: s.index.footL, p: [0, 0.3, 0.97] },
    },
    [],
    ['crest', 'armFL'],
  );
  return { ...m, air: true };
}

// ----- chapter 3 (emberlock): the Tinker's turret -----------------------------------------------
/**
 * THE TURRET (1.3 m): a tripod of iron legs, a drum body that turns, and a short barrel with a lit
 * emitter ring at its muzzle; a brass sight box on top. It does not walk (`air`: no feet to plant).
 * Bones: root, hips (the tripod), chest (the turning drum), head (the barrel).
 */
export function buildTurret(elite = false): EnemyModel {
  const s = new Sculpt();
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 0.6, 0]);
  s.bone('chest', 'hips', [0, 0.85, 0]);
  s.bone('head', 'chest', [0, 1.05, -0.05]);
  // the tripod's front leg, as the leg chain the rig measures (it never walks)
  s.bone('thighL', 'hips', [0, 0.6, 0]);
  s.bone('shinL', 'thighL', [0.28, 0.3, 0.16]);
  s.bone('footL', 'shinL', [0.48, 0.02, 0.27]);
  // the tripod: one leg on each leg bone, the hub on the hips
  const legBones = ['thighL', 'shinL', 'footL'];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * PI * 2 + PI / 6;
    const fx = Math.sin(a) * 0.55,
      fz = Math.cos(a) * 0.55;
    s.on(legBones[k]);
    s.add(bar([0, 0.65, 0], [fx, 0, fz], 0.07, 0.07, 0.05, 0.05), ink(DARK, 0.9));
    s.add(
      bar([fx * 0.5, 0.34, fz * 0.5], [fx * 0.55, 0.3, fz * 0.55], 0.09, 0.09, 0.09, 0.09),
      ink(TRIM, 0.7),
    );
    s.add(box(0.06, 0.02, 0.06, at(fx, 0.02, fz)), ink(TRIM, 0.6));
    s.add(prism(8, 0.08, 0.04, at(fx, 0.04, fz)), ink(DARK, 0.8));
  }
  s.on('hips');
  s.add(prism(8, 0.16, 0.12, at(0, 0.66, 0)), ink(TRIM, 0.8));
  s.add(prism(12, 0.2, 0.05, at(0, 0.6, 0)), ink(DARK, 0.9));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * PI * 2;
    s.add(box(0.03, 0.06, 0.03, at(Math.sin(a) * 0.18, 0.68, Math.cos(a) * 0.18)), ink(TRIM, 0.7));
  }
  // the drum
  s.on('chest')
    .add(prism(14, 0.3, 0.36, at(0, 0.92, 0)), ink(PLATE, 1))
    .add(prism(14, 0.32, 0.05, at(0, 0.8, 0)), ink(TRIM, 0.7))
    .add(prism(14, 0.32, 0.05, at(0, 1.04, 0)), ink(TRIM, 0.7))
    .add(box(0.1, 0.26, 0.1, at(0.3, 0.92, 0)), ink(DARK, 0.9))
    .add(box(0.1, 0.26, 0.1, at(-0.3, 0.92, 0)), ink(DARK, 0.9))
    .add(box(0.12, 0.02, 0.004, at(0, 0.98, -0.305)), lit(1.6));
  // the barrel, its muzzle ring and the sight box
  s.on('head')
    .add(bar([0, 1.05, -0.2], [0, 1.05, -0.62], 0.12, 0.12, 0.1, 0.1), ink(DARK, 0.9))
    .add(bar([0, 1.05, -0.32], [0, 1.05, -0.4], 0.14, 0.14, 0.14, 0.14), ink(TRIM, 0.8))
    .add(bar([0, 1.05, -0.5], [0, 1.05, -0.56], 0.14, 0.14, 0.14, 0.14), ink(TRIM, 0.8))
    .add(prism(14, 0.08, 0.04, at(0, 1.05, -0.63, PI / 2)), lit(2))
    .add(box(0.08, 0.06, 0.1, at(0, 1.18, -0.05)), ink(TRIM, 0.7))
    .add(box(0.03, 0.02, 0.004, at(0, 1.18, -0.152)), lit(1.4));
  if (elite) s.add(bar([0.12, 1.05, -0.2], [0.12, 1.05, -0.5], 0.05, 0.05), ink(TRIM, 0.8));
  const m = finish(
    'turret',
    elite,
    s,
    {
      eye: { bone: s.index.head, p: [0, 1.18, -0.15] },
      core: { bone: s.index.chest, p: [0, 0.92, -0.3] },
      footL: { bone: s.index.hips, p: [-0.3, 0, 0] },
      footR: { bone: s.index.hips, p: [0.3, 0, 0] },
      weapon: { bone: s.index.head, p: [0, 1.05, -0.63] },
    },
    [],
    [],
  );
  return { ...m, air: true };
}

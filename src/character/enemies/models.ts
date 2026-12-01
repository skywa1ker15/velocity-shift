/**
 * The Stalker and the Bulwark: route guardians that have woken. Stone and plate in the guardian
 * statue's family (the same slate armour, steel trim, lit seams and accent tabard, built from the
 * same convex parts), but jointed to move.
 *
 * THE STALKER (1.85 m, lean): a narrow waist under a wedge chest, long legs with spurred calves,
 * a low beaked helm with ONE lit eye-slit across it, a swept crest and a back fin, and a long
 * scythe blade hinged to each forearm, lit along its edge. The blades fold back along the arms
 * while it sleeps and swing out when it wakes.
 * Bones: root, hips, spine, chest, head, crest, fin, pauL, pauR, armUL, armFL, bladeL, armUR,
 * armFR, bladeR, thighL, shinL, footL, thighR, shinR, footR.
 *
 * THE BULWARK (2.0 m, 1.3 m across the pauldrons): a barrel chest with a lit grille, a small helm
 * sunk between huge pauldrons with a vertical lit seam for an eye, a piston gauntlet on the right
 * arm, and on the left a tower shield in three slabs with a lit seam down its middle. The slabs
 * are bones of their own: when the guard breaks they come away.
 * Bones: root, hips, spine, chest, head, crest, back, pauL, pauR, armUL, armFL, shield, shieldL,
 * shieldR, armUR, armFR, thighL, shinL, footL, thighR, shinR, footR.
 *
 * ELITES are distinct in silhouette as well as colour (the palette is the material's, see
 * spec.ts): the Stalker grows a tall bladed crest, horn fins and a row of back spines, and its
 * blades are longer with a second lit edge; the Bulwark grows horns, pauldron spikes and a spiked
 * shield boss under a crown.
 *
 * Pure builders: the same arguments always give the same triangles.
 */
import { boxPart, prismPart, type ConvexPart, type P3 } from '../../render/convex';
import { barPart, taperPart } from '../figures';
import { triangles } from '../shapes';
import { at, CLOTH, DARK, flat, ink, lit, PLATE, Sculpt, TRIM, type EnemyModel } from './rig';
import { KIND_SPECS, VIEW_BASE, type ViewKind } from './spec';
import { buildLancer, buildSkimmer, buildTurret } from './ch2Models';

const PI = Math.PI;
const C = 0xffffff; // parts are painted by their PartOpts, not by this colour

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

export function finish(
  kind: ViewKind,
  elite: boolean,
  s: Sculpt,
  marks: EnemyModel['marks'],
  guard: string[],
  shed: string[],
): EnemyModel {
  const geometry = s.build(KIND_SPECS[kind].ink);
  const centres = s.centres();
  const b = (n: string) => s.bones[s.index[n]].p;
  const dist = (p: P3, q: P3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  return {
    kind,
    elite,
    bones: s.bones,
    index: s.index,
    geometry,
    triangles: triangles(geometry),
    leg: { thigh: dist(b('thighL'), b('shinL')), shin: dist(b('shinL'), b('footL')) },
    marks,
    guardBones: guard.map((n) => s.index[n]),
    shedBones: shed.map((n) => s.index[n]),
    centres,
    radii: s.radii(centres),
    thin: s.thin(),
  };
}

// ----- the Stalker -----------------------------------------------------------------------------

export function buildStalker(elite = false): EnemyModel {
  const s = new Sculpt();
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 0.96, 0.02]);
  s.bone('spine', 'hips', [0, 1.08, 0.02]);
  s.bone('chest', 'spine', [0, 1.27, 0]);
  s.bone('head', 'chest', [0, 1.585, -0.03]);
  s.bone('crest', 'head', [0, 1.78, 0.02]);
  s.bone('fin', 'chest', [0, 1.45, 0.13]);
  s.bone('pauL', 'chest', [-0.25, 1.52, 0]);
  s.bone('pauR', 'chest', [0.25, 1.52, 0]);
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('armU' + n, 'chest', [x * 0.265, 1.49, 0]);
    s.bone('armF' + n, 'armU' + n, [x * 0.3, 1.19, 0.02]);
    s.bone('blade' + n, 'armF' + n, [x * 0.365, 1.04, 0]);
  }
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('thigh' + n, 'hips', [x * 0.105, 0.93, 0.01]);
    s.bone('shin' + n, 'thigh' + n, [x * 0.115, 0.5, -0.03]);
    s.bone('foot' + n, 'shin' + n, [x * 0.115, 0.1, 0.02]);
  }

  // hips: a narrow pelvis, belt, hanging side plates, the accent tabard
  s.on('hips')
    .add(taper(0.25, 0.17, 0.2, 0.15, 0.13, at(0, 0.985, 0.02)), DARK)
    .add(box(0.115, 0.018, 0.085, at(0, 1.052, 0.02)), ink(TRIM, 0.7))
    .add(taper(0.07, 0.014, 0.1, 0.014, 0.27, at(0, 0.855, -0.088, 0.1)), ink(CLOTH, 0.7))
    .add(taper(0.12, 0.02, 0.16, 0.025, 0.16, at(0, 0.94, 0.115, -0.15)), ink(PLATE, 0.8));
  for (const x of [-1, 1])
    s.add(taper(0.035, 0.15, 0.045, 0.18, 0.2, at(x * 0.148, 0.93, 0.02, 0, 0, x * 0.16)), ink(PLATE, 0.9));

  // waist: slim, two lames in front, a ridge behind
  s.on('spine')
    .add(taper(0.19, 0.13, 0.23, 0.16, 0.2, at(0, 1.17, 0.015)), DARK)
    .add(box(0.085, 0.012, 0.008, at(0, 1.125, -0.064, -0.08)), flat(PLATE))
    .add(box(0.095, 0.012, 0.008, at(0, 1.19, -0.074, -0.08)), flat(PLATE))
    .add(box(0.02, 0.09, 0.012, at(0, 1.17, 0.092)), flat(TRIM));

  // chest: a wedge, wide at the shoulders, with a keel plate and the lit core set into it
  s.on('chest')
    .add(taper(0.26, 0.19, 0.41, 0.25, 0.3, at(0, 1.42, 0)), ink(PLATE, 1.2))
    .add(taper(0.07, 0.04, 0.17, 0.05, 0.25, at(0, 1.42, -0.132, 0.04)), TRIM)
    .add(prism(4, 0.046, 0.01, at(0, 1.465, -0.163, PI / 2)), lit(1.5))
    .add(taper(0.4, 0.22, 0.2, 0.17, 0.06, at(0, 1.6, 0)), TRIM)
    .add(taper(0.2, 0.03, 0.3, 0.03, 0.24, at(0, 1.43, 0.135)), flat(DARK));
  for (const x of [-1, 1]) s.add(box(0.032, 0.006, 0.006, at(x * 0.13, 1.365, -0.111, 0.04)), lit(0.8));

  // back fin, swept up and back (elites: longer, with spines under it)
  s.on('fin').add(
    taper(0.024, 0.2, 0.012, 0.05, elite ? 0.46 : 0.34, at(0, elite ? 1.58 : 1.53, elite ? 0.25 : 0.21, 0.6)),
    ink(TRIM, 0.9),
  );
  if (elite) {
    s.add(taper(0.02, 0.13, 0.01, 0.03, 0.24, at(0, 1.36, 0.2, 0.9)), ink(TRIM, 0.8));
    s.add(taper(0.02, 0.11, 0.01, 0.03, 0.19, at(0, 1.25, 0.165, 1.05)), ink(TRIM, 0.8));
  }

  // pauldrons: a top plate, an under-plate and a spike
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('pau' + n)
      .add(taper(0.18, 0.21, 0.11, 0.15, 0.085, at(x * 0.285, 1.56, 0, 0, 0, -x * 0.45)), PLATE)
      .add(taper(0.12, 0.19, 0.15, 0.21, 0.05, at(x * 0.325, 1.495, 0, 0, 0, -x * 0.62)), ink(TRIM, 0.8))
      .add(
        taper(
          0.05,
          0.05,
          0.01,
          0.01,
          elite ? 0.22 : 0.13,
          at(x * (elite ? 0.35 : 0.325), elite ? 1.66 : 1.63, 0, 0, 0, -x * 0.8),
        ),
        ink(TRIM, 0.8),
      );
  }

  // head: low and beaked, one lit slit across the face
  s.on('head')
    .add(prism(6, 0.05, 0.035, at(0, 1.61, -0.01)), ink(DARK, 0.6))
    .add(taper(0.16, 0.2, 0.12, 0.13, 0.16, at(0, 1.71, -0.02, -0.12)), PLATE)
    .add(taper(0.12, 0.05, 0.14, 0.05, 0.15, at(0, 1.69, -0.125, -0.22)), ink(PLATE, 0.8))
    .add(taper(0.05, 0.04, 0.11, 0.05, 0.08, at(0, 1.615, -0.118, -0.3)), ink(TRIM, 0.7))
    .add(box(0.06, 0.009, 0.005, at(0, 1.713, -0.16, -0.22)), lit(2.2))
    .add(box(0.068, 0.009, 0.009, at(0, 1.744, -0.151, -0.22)), flat(TRIM));
  for (const x of [-1, 1])
    s.add(taper(0.015, 0.1, 0.01, 0.05, 0.075, at(x * 0.09, 1.705, 0.02, 0, x * 0.25, 0)), ink(TRIM, 0.7));
  // crest: a swept fin (elites: a tall blade between two horn fins)
  s.on('crest');
  if (elite) {
    s.add(taper(0.022, 0.2, 0.01, 0.04, 0.3, at(0, 1.92, 0.05, 0.28)), ink(TRIM, 0.9));
    for (const x of [-1, 1])
      s.add(bar([x * 0.075, 1.76, 0.0], [x * 0.19, 1.93, 0.1], 0.03, 0.07, 0.006, 0.012), ink(TRIM, 0.8));
  } else s.add(taper(0.022, 0.22, 0.012, 0.06, 0.17, at(0, 1.855, 0.045, 0.3)), ink(TRIM, 0.8));

  // arms and the hinged blades
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const sh: P3 = [x * 0.265, 1.49, 0],
      el: P3 = [x * 0.3, 1.19, 0.02],
      wr: P3 = [x * 0.32, 0.92, 0];
    s.on('armU' + n)
      .add(bar(sh, el, 0.085, 0.09, 0.07, 0.075), ink(DARK, 0.9))
      .add(prism(6, 0.055, 0.04, at(x * 0.272, 1.5, 0, 0, 0, PI / 2)), ink(TRIM, 0.7));
    s.on('armF' + n)
      .add(prism(6, 0.046, 0.03, at(el[0] + x * 0.01, el[1], el[2], 0, 0, PI / 2)), ink(TRIM, 0.6))
      .add(bar(el, wr, 0.08, 0.085, 0.065, 0.07), ink(PLATE, 0.9))
      .add(
        bar([el[0] + x * 0.036, el[1] - 0.03, el[2]], [wr[0] + x * 0.03, wr[1] + 0.03, wr[2]], 0.02, 0.07),
        flat(TRIM),
      )
      .add(box(0.03, 0.045, 0.035, at(wr[0], wr[1] - 0.045, wr[2])), ink(DARK, 0.6));
    // the blade: mount, two sections curving forward to the point, a lit edge, a back spur
    const hx = x * 0.365;
    const tipY = elite ? 0.16 : 0.28;
    s.on('blade' + n)
      .add(box(0.02, 0.045, 0.04, at(hx, 1.04, 0)), ink(TRIM, 0.7))
      .add(bar([hx, 1.09, 0.012], [hx, 0.62, -0.02], 0.02, 0.13, 0.017, 0.1), ink(TRIM, 0.9))
      .add(bar([hx, 0.62, -0.02], [hx, tipY, -0.07], 0.017, 0.1, 0.004, 0.012), ink(TRIM, 0.9))
      .add(bar([hx, 1.0, -0.06], [hx, 0.42, -0.082], 0.025, 0.012), lit(1.3))
      .add(bar([hx, 1.08, 0.02], [hx, 1.23, 0.085], 0.016, 0.07, 0.004, 0.01), ink(TRIM, 0.7));
    if (elite) s.add(bar([hx, 0.98, 0.035], [hx, 0.5, 0.022], 0.025, 0.01), lit(1));
  }

  // legs: long, plated thighs, knee bosses with a lit stud, spurred calves, clawed feet
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const hp: P3 = [x * 0.105, 0.93, 0.01],
      kn: P3 = [x * 0.115, 0.5, -0.03],
      an: P3 = [x * 0.115, 0.1, 0.02];
    s.on('thigh' + n)
      .add(bar(hp, kn, 0.115, 0.125, 0.085, 0.095), ink(DARK, 0.9))
      .add(
        bar([hp[0] + x * 0.02, 0.88, -0.058], [kn[0] + x * 0.01, 0.58, -0.078], 0.1, 0.025),
        ink(PLATE, 0.8),
      );
    s.on('shin' + n)
      .add(prism(6, 0.06, 0.03, at(kn[0], kn[1], kn[2] - 0.055, PI / 2)), ink(TRIM, 0.7))
      .add(box(0.016, 0.016, 0.006, at(kn[0], kn[1], kn[2] - 0.09)), lit(1))
      .add(bar(kn, an, 0.095, 0.105, 0.065, 0.075), ink(PLATE, 0.9))
      .add(bar([kn[0], 0.44, -0.086], [an[0], 0.16, -0.03], 0.03, 0.02), flat(TRIM))
      .add(taper(0.02, 0.08, 0.01, 0.02, 0.15, at(an[0], 0.31, 0.088, -0.25)), ink(TRIM, 0.7));
    s.on('foot' + n)
      .add(taper(0.095, 0.25, 0.075, 0.15, 0.085, at(an[0], 0.045, -0.035), 0, 0.04), ink(DARK, 0.9))
      .add(box(0.04, 0.02, 0.04, at(an[0], 0.04, -0.148)), flat(TRIM));
  }

  return finish(
    'stalker',
    elite,
    s,
    {
      eye: { bone: s.index.head, p: [0, 1.713, -0.17] },
      core: { bone: s.index.chest, p: [0, 1.465, -0.17] },
      footL: { bone: s.index.footL, p: [-0.115, 0, -0.03] },
      footR: { bone: s.index.footR, p: [0.115, 0, -0.03] },
      weapon: { bone: s.index.bladeR, p: [0.365, elite ? 0.16 : 0.28, -0.07] },
    },
    [],
    ['crest', 'pauL'],
  );
}

// ----- the Bulwark -----------------------------------------------------------------------------

/** The shield's centre in model space at rest (its seam runs through it). */
export const SHIELD_X = -0.2,
  SHIELD_Z = -0.47;

export function buildBulwark(elite = false): EnemyModel {
  const s = new Sculpt();
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 0.9, 0.02]);
  s.bone('spine', 'hips', [0, 1.06, 0.02]);
  s.bone('chest', 'spine', [0, 1.3, 0]);
  s.bone('head', 'chest', [0, 1.76, -0.03]);
  s.bone('crest', 'head', [0, 1.95, 0]);
  s.bone('back', 'chest', [0, 1.6, 0.25]);
  s.bone('pauL', 'chest', [-0.5, 1.72, 0]);
  s.bone('pauR', 'chest', [0.5, 1.72, 0]);
  // the shield arm rests bent, forearm reaching in front of the body to the shield's grip
  s.bone('armUL', 'chest', [-0.5, 1.6, 0]);
  s.bone('armFL', 'armUL', [-0.56, 1.24, -0.06]);
  s.bone('shield', 'armFL', [SHIELD_X - 0.14, 1.17, -0.36]);
  s.bone('shieldL', 'shield', [SHIELD_X - 0.2, 1.0, SHIELD_Z]);
  s.bone('shieldR', 'shield', [SHIELD_X + 0.2, 1.0, SHIELD_Z]);
  s.bone('armUR', 'chest', [0.5, 1.6, 0]);
  s.bone('armFR', 'armUR', [0.57, 1.22, 0]);
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.bone('thigh' + n, 'hips', [x * 0.2, 0.86, 0.02]);
    s.bone('shin' + n, 'thigh' + n, [x * 0.22, 0.47, -0.02]);
    s.bone('foot' + n, 'shin' + n, [x * 0.22, 0.11, 0.02]);
  }

  // hips: a broad pelvis, belt, tabard, heavy tassets
  s.on('hips')
    .add(taper(0.46, 0.3, 0.4, 0.28, 0.2, at(0, 0.93, 0.02)), DARK)
    .add(box(0.24, 0.03, 0.165, at(0, 1.035, 0.02)), ink(TRIM, 0.8))
    .add(taper(0.16, 0.02, 0.2, 0.02, 0.32, at(0, 0.8, -0.155, 0.08)), ink(CLOTH, 0.8))
    .add(taper(0.26, 0.03, 0.32, 0.035, 0.24, at(0, 0.88, 0.17, -0.12)), ink(PLATE, 0.9));
  for (const x of [-1, 1])
    s.add(taper(0.05, 0.24, 0.06, 0.28, 0.27, at(x * 0.275, 0.86, 0.02, 0, 0, x * 0.14)), PLATE);

  // belly: three lames
  s.on('spine').add(taper(0.42, 0.3, 0.5, 0.36, 0.24, at(0, 1.17, 0.01)), DARK);
  for (let i = 0; i < 3; i++)
    s.add(box(0.17 + i * 0.012, 0.016, 0.01, at(0, 1.1 + i * 0.07, -0.158 - i * 0.012, -0.1)), flat(PLATE));

  // chest: a barrel with a grille plate and three lit slits, a collar ring, a hump behind
  s.on('chest')
    .add(taper(0.56, 0.4, 0.84, 0.48, 0.44, at(0, 1.5, 0)), ink(PLATE, 1.3))
    .add(taper(0.2, 0.05, 0.34, 0.06, 0.34, at(0, 1.5, -0.235, 0.03)), TRIM)
    .add(prism(8, 0.24, 0.05, at(0, 1.755, 0), 0.19, PI / 8), ink(TRIM, 0.9))
    .add(taper(0.5, 0.2, 0.36, 0.14, 0.4, at(0, 1.52, 0.27)), DARK);
  for (let i = 0; i < 3; i++) s.add(box(0.085, 0.012, 0.006, at(0, 1.42 + i * 0.08, -0.272, 0.03)), lit(1.2));

  // back: two short pylons with lit tops
  s.on('back');
  for (const x of [-1, 1]) {
    s.add(prism(6, 0.065, 0.13, at(x * 0.16, 1.8, 0.27, 0.2), 0.05), ink(TRIM, 0.8));
    s.add(prism(6, 0.035, 0.012, at(x * 0.16, 1.93, 0.296, 0.2)), lit(0.9));
  }

  // pauldrons: a huge top plate over a rim (elites: a spike)
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('pau' + n)
      .add(taper(0.36, 0.44, 0.24, 0.3, 0.16, at(x * 0.56, 1.74, 0, 0, 0, -x * 0.3)), ink(PLATE, 1.2))
      .add(taper(0.2, 0.42, 0.26, 0.46, 0.07, at(x * 0.66, 1.62, 0, 0, 0, -x * 0.5)), ink(TRIM, 0.9))
      .add(box(0.03, 0.03, 0.008, at(x * 0.57, 1.72, -0.2, 0, 0, PI / 4)), lit(0.8));
    if (elite)
      s.add(taper(0.09, 0.09, 0.015, 0.015, 0.26, at(x * 0.66, 1.9, 0, 0, 0, -x * 0.55)), ink(TRIM, 0.9));
  }

  // head: a squat helm sunk in the collar, a vertical lit seam for an eye
  s.on('head')
    .add(prism(8, 0.135, 0.11, at(0, 1.86, -0.03), 0.11, PI / 8), PLATE)
    .add(taper(0.18, 0.05, 0.14, 0.04, 0.2, at(0, 1.85, -0.148, -0.1)), ink(PLATE, 0.8))
    .add(box(0.01, 0.07, 0.006, at(0, 1.862, -0.176, -0.1)), lit(2.2))
    .add(box(0.05, 0.009, 0.006, at(0, 1.8, -0.17, -0.1)), lit(1));
  for (const x of [-1, 1])
    s.add(box(0.02, 0.07, 0.07, at(x * 0.125, 1.82, -0.08, 0, -x * 0.25, 0)), ink(TRIM, 0.7));
  s.on('crest').add(taper(0.03, 0.24, 0.02, 0.14, 0.05, at(0, 1.99, -0.01)), ink(TRIM, 0.8));
  if (elite)
    for (const x of [-1, 1]) {
      s.add(bar([x * 0.12, 1.93, -0.02], [x * 0.27, 2.03, 0.02], 0.07, 0.06, 0.05, 0.045), ink(TRIM, 0.8));
      s.add(bar([x * 0.27, 2.03, 0.02], [x * 0.25, 2.18, 0.05], 0.05, 0.045, 0.01, 0.01), ink(TRIM, 0.8));
    }

  // right arm: a thick upper arm and a piston gauntlet that widens to the fist
  {
    const sh: P3 = [0.5, 1.6, 0],
      el: P3 = [0.57, 1.22, 0],
      wr: P3 = [0.585, 0.86, -0.04];
    s.on('armUR').add(bar(sh, el, 0.2, 0.2, 0.17, 0.17), DARK);
    s.on('armFR')
      .add(prism(6, 0.1, 0.06, at(el[0] + 0.03, el[1], el[2], 0, 0, PI / 2)), ink(TRIM, 0.8))
      .add(bar(el, wr, 0.19, 0.2, 0.24, 0.26), ink(PLATE, 1.1))
      .add(box(0.125, 0.014, 0.135, at(wr[0], wr[1] + 0.07, wr[2], 0, 0, 0.04)), lit(1))
      .add(box(0.13, 0.11, 0.14, at(0.59, 0.745, -0.05)), DARK)
      .add(box(0.145, 0.035, 0.155, at(0.59, 0.655, -0.05)), ink(TRIM, 0.9));
  }
  // left arm, bent to carry the shield
  {
    const sh: P3 = [-0.5, 1.6, 0],
      el: P3 = [-0.56, 1.24, -0.06],
      wr: P3 = [SHIELD_X - 0.14, 1.17, -0.36];
    s.on('armUL').add(bar(sh, el, 0.2, 0.2, 0.17, 0.17), DARK);
    s.on('armFL')
      .add(prism(6, 0.1, 0.06, at(el[0] - 0.03, el[1], el[2], 0, 0, PI / 2)), ink(TRIM, 0.8))
      .add(bar(el, wr, 0.17, 0.17, 0.15, 0.15), ink(PLATE, 1))
      .add(box(0.07, 0.08, 0.06, at(wr[0], wr[1], wr[2] - 0.03)), ink(DARK, 0.8));
  }

  // the tower shield: a centre slab in two halves either side of the lit seam, a crown and a foot,
  // a boss; and a wing each side, angled back
  const sx = SHIELD_X,
    sz = SHIELD_Z;
  s.on('shield')
    .add(box(0.09, 0.7, 0.03, at(sx - 0.1, 1.0, sz)), ink(PLATE, 1.2))
    .add(box(0.09, 0.7, 0.03, at(sx + 0.1, 1.0, sz)), ink(PLATE, 1.2))
    .add(box(0.012, 0.64, 0.014, at(sx, 1.0, sz - 0.012)), lit(1.7))
    .add(taper(0.4, 0.06, 0.2, 0.045, 0.11, at(sx, 1.755, sz)), ink(TRIM, 0.9))
    .add(taper(0.2, 0.045, 0.4, 0.06, 0.09, at(sx, 0.255, sz)), ink(TRIM, 0.9))
    .add(prism(8, 0.115, 0.03, at(sx, 1.18, sz - 0.045, PI / 2)), ink(TRIM, 0.8))
    .add(prism(4, 0.05, 0.012, at(sx, 1.18, sz - 0.082, PI / 2)), lit(1.4));
  if (elite) {
    s.add(taper(0.07, 0.07, 0.01, 0.01, 0.2, at(sx, 1.18, sz - 0.17, -PI / 2)), ink(TRIM, 0.8));
    for (const x of [-1, 1])
      s.add(taper(0.07, 0.04, 0.012, 0.012, 0.2, at(sx + x * 0.15, 1.9, sz, 0, 0, -x * 0.3)), ink(TRIM, 0.8));
  }
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    // the wing's inner edge meets the centre slab; its outer edge sits further back
    const wx = sx + x * 0.3,
      wz = sz + 0.052;
    s.on('shield' + n)
      .add(box(0.115, 0.64, 0.028, at(wx, 1.0, wz, 0, -x * 0.45, 0)), ink(PLATE, 1.1))
      .add(box(0.118, 0.03, 0.034, at(wx, 1.62, wz, 0, -x * 0.45, 0)), flat(TRIM))
      .add(box(0.118, 0.03, 0.034, at(wx, 0.38, wz, 0, -x * 0.45, 0)), flat(TRIM));
    if (elite) s.add(box(0.012, 0.3, 0.008, at(wx, 1.0, wz - 0.034, 0, -x * 0.45, 0)), lit(1.1));
  }

  // legs: short and thick
  for (const [n, x] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const hp: P3 = [x * 0.2, 0.86, 0.02],
      kn: P3 = [x * 0.22, 0.47, -0.02],
      an: P3 = [x * 0.22, 0.11, 0.02];
    s.on('thigh' + n)
      .add(bar(hp, kn, 0.22, 0.24, 0.18, 0.2), DARK)
      .add(
        bar([hp[0] + x * 0.02, 0.82, -0.115], [kn[0] + x * 0.01, 0.55, -0.125], 0.19, 0.035),
        ink(PLATE, 0.9),
      );
    s.on('shin' + n)
      .add(prism(6, 0.11, 0.045, at(kn[0], kn[1], kn[2] - 0.105, PI / 2)), ink(TRIM, 0.8))
      .add(box(0.03, 0.03, 0.008, at(kn[0], kn[1], kn[2] - 0.155)), lit(1))
      .add(bar(kn, an, 0.19, 0.21, 0.16, 0.18), PLATE)
      .add(bar([kn[0], 0.42, -0.13], [an[0], 0.18, -0.085], 0.06, 0.03), flat(TRIM));
    s.on('foot' + n)
      .add(taper(0.2, 0.36, 0.16, 0.24, 0.12, at(an[0], 0.06, -0.04), 0, 0.05), DARK)
      .add(box(0.085, 0.03, 0.05, at(an[0], 0.05, -0.2)), flat(TRIM));
  }

  return finish(
    'bulwark',
    elite,
    s,
    {
      eye: { bone: s.index.head, p: [0, 1.86, -0.19] },
      core: { bone: s.index.chest, p: [0, 1.5, -0.28] },
      footL: { bone: s.index.footL, p: [-0.22, 0, -0.04] },
      footR: { bone: s.index.footR, p: [0.22, 0, -0.04] },
      weapon: { bone: s.index.shield, p: [sx, 1.0, sz - 0.05] },
    },
    ['shieldL', 'shieldR', 'shield'],
    ['crest', 'pauR'],
  );
}

export const buildEnemy = (kind: ViewKind, elite: boolean): EnemyModel => {
  // chapter 2 (maren): own models
  if (kind === 'lancer') return buildLancer(elite);
  if (kind === 'skimmer') return buildSkimmer(elite);
  if (kind === 'turret') return buildTurret(elite); // chapter 3 (emberlock)
  const m = VIEW_BASE[kind] === 'stalker' ? buildStalker(elite) : buildBulwark(elite);
  // progression: a kind drawn on another's rig keeps the rig and takes its own name (spec, poses)
  return kind === m.kind ? m : { ...m, kind };
};

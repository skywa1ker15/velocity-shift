/**
 * Figures that stand in the world: the Guardian (replacing the plain sentinel statue) and a
 * proper training target. Pure builder functions: no scene, no materials, no randomness; the
 * same arguments always return the same shapes.
 *
 * Both are returned as NAMED GROUPS OF CONVEX PARTS (`ConvexPart` from render/convex, the format
 * the breakable system already cuts with a plane), so a hit can slice through any of them and the
 * system can also take a figure apart by name: knock the head off, drop an arm, leave the base.
 *
 * Local frame, as `BreakableView`'s `art()`: origin at the placement point on the ground, +Y up,
 * the figure faces -Z.
 *
 * THE GUARDIAN (about 2.1 m to the helm's crest, 2.2 m to the horn tips; 0.95 m across the
 * pauldrons): an empty suit of armour standing watch on a stepped plinth, both gauntlets resting
 * on the pommel of a greatsword planted point-down before it. Horned, crested helm with a lit
 * visor slit; layered pauldrons; a keeled cuirass with a lit core; tassets and a tabard; greaves
 * with knee bosses. Groups: base, legL, legR, waist, torso, shoulderL, shoulderR, armL, armR,
 * head, weapon.
 *
 * THE TARGET: a practice dummy. A ringed, studded board (its centre at y = 1.45, radius 0.47,
 * exactly where the old target's disc was, so the bullseye rule still holds) lashed to a post on
 * splayed feet, a padded crossbar for arms and a dented bucket helm for a head.
 * Groups: base, post, board, arms, head.
 */
import * as THREE from 'three';
import { boxPart, prismPart, transformPart, type ConvexPart, type P3 } from '../render/convex';
import type { PartOpts } from '../render/ink';

export interface FigurePart {
  /** 'head', 'torso', 'armL', 'base'… (see the file header for each figure's groups). */
  name: string;
  /** True for what should stay standing when the figure is cut down (plinth, post). */
  remain: boolean;
  parts: ConvexPart[];
}
export interface Figure {
  name: 'guardian' | 'target';
  /** Height in metres (highest point). */
  height: number;
  parts: FigurePart[];
}
export interface FigurePalette {
  /** Lit details: visor, core, blade channel, bullseye. Painted in the material's accent colour. */
  accent: number;
  /** Armour plate, its lighter trim, the dark under-layer, and the colour of a fresh cut. */
  armour: number;
  trim: number;
  dark: number;
  inner: number;
}
export const GUARDIAN_PALETTE: FigurePalette = {
  accent: 0xff9a3c,
  armour: 0x4d5678,
  trim: 0xc4cbe0,
  dark: 0x2f3552,
  inner: 0x9ba3c2,
};
export const TARGET_PALETTE: FigurePalette = {
  accent: 0xff9a3c,
  armour: 0xc98b52,
  trim: 0xe9dcc4,
  dark: 0x8a5630,
  inner: 0xf0c690,
};

const PI = Math.PI;
const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );

/** Wind every face of a convex solid to face away from its middle. */
function outward(faces: P3[][]): P3[][] {
  let cx = 0,
    cy = 0,
    cz = 0,
    n = 0;
  for (const f of faces)
    for (const p of f) {
      cx += p[0];
      cy += p[1];
      cz += p[2];
      n++;
    }
  cx /= n;
  cy /= n;
  cz /= n;
  for (const f of faces) {
    const ux = f[1][0] - f[0][0],
      uy = f[1][1] - f[0][1],
      uz = f[1][2] - f[0][2],
      vx = f[2][0] - f[0][0],
      vy = f[2][1] - f[0][1],
      vz = f[2][2] - f[0][2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    let fx = 0,
      fy = 0,
      fz = 0;
    for (const p of f) {
      fx += p[0] / f.length;
      fy += p[1] / f.length;
      fz += p[2] / f.length;
    }
    if (nx * (fx - cx) + ny * (fy - cy) + nz * (fz - cz) < 0) f.reverse();
  }
  return faces;
}

/**
 * A box whose top differs from its bottom (full widths `wb` x `db` at the bottom, `wt` x `dt` at
 * the top, the top shifted by `ox`, `oz`), centred on the origin with height `h`.
 */
export function taperPart(
  wb: number,
  db: number,
  wt: number,
  dt: number,
  h: number,
  color: number,
  m?: THREE.Matrix4,
  opts?: PartOpts,
  inner?: number,
  ox = 0,
  oz = 0,
): ConvexPart {
  const y0 = -h / 2,
    y1 = h / 2;
  const b: P3[] = [
    [-wb / 2, y0, -db / 2],
    [wb / 2, y0, -db / 2],
    [wb / 2, y0, db / 2],
    [-wb / 2, y0, db / 2],
  ];
  const t: P3[] = [
    [ox - wt / 2, y1, oz - dt / 2],
    [ox + wt / 2, y1, oz - dt / 2],
    [ox + wt / 2, y1, oz + dt / 2],
    [ox - wt / 2, y1, oz + dt / 2],
  ];
  const cp = (p: P3): P3 => [p[0], p[1], p[2]];
  const faces: P3[][] = [b.map(cp), t.map(cp)];
  for (let i = 0; i < 4; i++) faces.push([cp(b[i]), cp(b[(i + 1) % 4]), cp(t[(i + 1) % 4]), cp(t[i])]);
  const p: ConvexPart = { faces: outward(faces), color, opts, inner };
  return m ? transformPart(p, m) : p;
}

/**
 * A bar from `a` to `b`: `w` wide and `d` deep at `a`, `w1` x `d1` at `b`. Its width runs across
 * the direction `side` (default: the X axis), so limbs keep a predictable twist.
 */
export function barPart(
  a: P3,
  b: P3,
  w: number,
  d: number,
  color: number,
  opts?: PartOpts,
  inner?: number,
  w1 = w,
  d1 = d,
  side: P3 = [1, 0, 0],
): ConvexPart {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  dir.divideScalar(len);
  const x = new THREE.Vector3(side[0], side[1], side[2]);
  x.addScaledVector(dir, -x.dot(dir));
  if (x.lengthSq() < 1e-8) x.set(0, 0, 1).addScaledVector(dir, -dir.z);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, dir);
  const m = new THREE.Matrix4().makeBasis(x, dir, z);
  m.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return taperPart(w, d, w1, d1, len, color, m, opts, inner);
}

const group = (name: string, parts: ConvexPart[], remain = false): FigurePart => ({ name, remain, parts });

// ----- the guardian ----------------------------------------------------------------------------

export function buildGuardian(palette: Partial<FigurePalette> = {}): Figure {
  const c = { ...GUARDIAN_PALETTE, ...palette };
  const S = c.armour,
    T = c.trim,
    D = c.dark,
    I = c.inner,
    A = c.accent;
  const lit = (glow: number): PartOpts => ({ glow, noInk: true });
  const flat: PartOpts = { noInk: true };

  const base = [
    boxPart(0.48, 0.05, 0.36, D, m4(0, 0.05, 0)),
    boxPart(0.4, 0.03, 0.29, S, m4(0, 0.13, 0), undefined, I),
    // a lit seam round the plinth's step
    boxPart(0.405, 0.006, 0.295, A, m4(0, 0.104, 0), lit(0.7), A),
  ];

  const leg = (s: 1 | -1): ConvexPart[] => [
    // sabaton: a long plated foot, toe forward
    taperPart(0.15, 0.3, 0.13, 0.2, 0.1, D, m4(s * 0.16, 0.21, -0.03), undefined, I, 0, 0.04),
    boxPart(0.07, 0.02, 0.05, T, m4(s * 0.16, 0.2, -0.165), flat, I),
    // greave, with a raised shin ridge
    taperPart(0.15, 0.16, 0.19, 0.19, 0.44, S, m4(s * 0.16, 0.48, 0), undefined, I),
    taperPart(0.05, 0.03, 0.07, 0.03, 0.36, T, m4(s * 0.16, 0.47, -0.1), flat, I),
    // knee: a hexagonal boss facing forward, with a lit stud
    prismPart(6, 0.085, 0.04, T, m4(s * 0.16, 0.73, -0.085, PI / 2), undefined, I),
    prismPart(6, 0.03, 0.045, A, m4(s * 0.16, 0.73, -0.088, PI / 2), lit(1), A),
    // cuisse
    taperPart(0.19, 0.19, 0.22, 0.21, 0.34, S, m4(s * 0.155, 0.92, 0.005), undefined, I),
    boxPart(0.045, 0.13, 0.008, D, m4(s * 0.155, 0.92, -0.106), flat, I),
  ];

  const waist = [
    boxPart(0.25, 0.07, 0.15, D, m4(0, 1.12, 0), undefined, I),
    boxPart(0.265, 0.028, 0.165, T, m4(0, 1.175, 0), undefined, I),
    // tassets: two plates hanging at the front, one at each side
    taperPart(0.13, 0.03, 0.16, 0.035, 0.2, S, m4(-0.115, 1.05, -0.155, 0.16, 0, 0.08), undefined, I),
    taperPart(0.13, 0.03, 0.16, 0.035, 0.2, S, m4(0.115, 1.05, -0.155, 0.16, 0, -0.08), undefined, I),
    taperPart(0.03, 0.15, 0.035, 0.19, 0.22, S, m4(-0.265, 1.05, 0, 0, 0, 0.18), undefined, I),
    taperPart(0.03, 0.15, 0.035, 0.19, 0.22, S, m4(0.265, 1.05, 0, 0, 0, -0.18), undefined, I),
    // tabard between them, in the accent colour, and a buckle
    taperPart(0.07, 0.012, 0.09, 0.012, 0.34, A, m4(0, 0.97, -0.172, 0.1), { accent: true }, A),
    prismPart(6, 0.045, 0.012, T, m4(0, 1.175, -0.172, PI / 2), undefined, I),
  ];

  const torso = [
    // abdomen and cuirass
    taperPart(0.4, 0.25, 0.5, 0.3, 0.22, D, m4(0, 1.3, 0), undefined, I),
    taperPart(0.52, 0.31, 0.64, 0.3, 0.32, S, m4(0, 1.57, 0), undefined, I),
    // three belly lames
    boxPart(0.19, 0.022, 0.012, S, m4(0, 1.24, -0.135, -0.1), flat, I),
    boxPart(0.2, 0.022, 0.012, S, m4(0, 1.3, -0.143, -0.1), flat, I),
    boxPart(0.21, 0.022, 0.012, S, m4(0, 1.36, -0.151, -0.1), flat, I),
    // the keel: a ridge down the breast, and the lit core set into it
    taperPart(0.1, 0.05, 0.2, 0.06, 0.28, T, m4(0, 1.57, -0.165, 0.03), undefined, I),
    prismPart(4, 0.05, 0.012, A, m4(0, 1.6, -0.2, PI / 2 + 0.03, 0, 0), lit(1.6), A),
    // collar plates and gorget
    taperPart(0.56, 0.26, 0.3, 0.22, 0.07, T, m4(0, 1.765, 0), undefined, I),
    prismPart(8, 0.12, 0.035, D, m4(0, 1.82, 0), undefined, I, 0.1),
    // backplate fin
    taperPart(0.2, 0.04, 0.1, 0.03, 0.3, D, m4(0, 1.56, 0.17, -0.08), undefined, I),
  ];

  const shoulder = (s: 1 | -1): ConvexPart[] => [
    // three layered pauldron plates, the top one flared outward
    taperPart(0.3, 0.34, 0.2, 0.24, 0.12, S, m4(s * 0.39, 1.75, 0, 0, 0, -s * 0.35), undefined, I),
    taperPart(0.2, 0.3, 0.26, 0.33, 0.07, T, m4(s * 0.455, 1.655, 0, 0, 0, -s * 0.5), undefined, I),
    taperPart(0.16, 0.26, 0.2, 0.29, 0.06, S, m4(s * 0.475, 1.585, 0, 0, 0, -s * 0.6), undefined, I),
    // a spike off the top plate
    taperPart(0.07, 0.07, 0.012, 0.012, 0.15, T, m4(s * 0.47, 1.86, 0, 0, 0, -s * 0.75), undefined, I),
  ];

  // arms: shoulder to elbow, elbow to the pommel in front of the body
  const arm = (s: 1 | -1): ConvexPart[] => {
    const sh: P3 = [s * 0.4, 1.63, 0];
    const el: P3 = [s * 0.37, 1.33, -0.1];
    const hand: P3 = [s * 0.075, 1.23, -0.31];
    return [
      barPart(sh, el, 0.14, 0.15, D, undefined, I, 0.12, 0.13),
      prismPart(6, 0.075, 0.05, T, m4(el[0] + s * 0.03, el[1], el[2], 0, 0, PI / 2), undefined, I),
      // vambrace with a raised plate, then the gauntlet
      barPart(el, hand, 0.13, 0.13, S, undefined, I, 0.1, 0.1),
      barPart(
        [el[0] - s * 0.02, el[1] + 0.045, el[2] - 0.035],
        [hand[0] + s * 0.03, hand[1] + 0.055, hand[2] - 0.01],
        0.1,
        0.02,
        T,
        flat,
        I,
        0.08,
        0.02,
      ),
      boxPart(0.065, 0.06, 0.07, T, m4(hand[0], hand[1], hand[2], 0.2, s * 0.3, 0), undefined, I),
    ];
  };

  const head = [
    // helm: an eight-sided bowl narrowing to the crown, a jutting face plate and cheek guards
    prismPart(8, 0.145, 0.125, S, m4(0, 1.955, 0.005), undefined, I, 0.115, PI / 8),
    taperPart(0.2, 0.06, 0.15, 0.04, 0.2, S, m4(0, 1.93, -0.135, -0.12), undefined, I),
    boxPart(0.02, 0.07, 0.07, T, m4(-0.125, 1.89, -0.07, 0, 0.25, 0), undefined, I),
    boxPart(0.02, 0.07, 0.07, T, m4(0.125, 1.89, -0.07, 0, -0.25, 0), undefined, I),
    // visor slit and two breath slots, lit
    boxPart(0.085, 0.012, 0.006, A, m4(0, 1.975, -0.166, -0.12), lit(1.8), A),
    boxPart(0.006, 0.03, 0.006, A, m4(-0.03, 1.895, -0.159, -0.12), lit(1), A),
    boxPart(0.006, 0.03, 0.006, A, m4(0.03, 1.895, -0.159, -0.12), lit(1), A),
    // brow band and crest fin
    boxPart(0.125, 0.014, 0.012, T, m4(0, 2.02, -0.135, -0.12), flat, I),
    taperPart(0.022, 0.26, 0.016, 0.14, 0.11, T, m4(0, 2.115, 0.03), undefined, I, 0, 0.04),
    // horns sweeping up and back from the temples
    barPart([-0.13, 2.0, 0], [-0.24, 2.12, 0.05], 0.06, 0.05, T, undefined, I, 0.04, 0.035),
    barPart([-0.24, 2.12, 0.05], [-0.2, 2.2, 0.09], 0.04, 0.035, T, undefined, I, 0.008, 0.008),
    barPart([0.13, 2.0, 0], [0.24, 2.12, 0.05], 0.06, 0.05, T, undefined, I, 0.04, 0.035),
    barPart([0.24, 2.12, 0.05], [0.2, 2.2, 0.09], 0.04, 0.035, T, undefined, I, 0.008, 0.008),
  ];

  // the greatsword planted point-down in front, pommel under the gauntlets
  const z = -0.31;
  const weapon = [
    prismPart(6, 0.05, 0.035, T, m4(0, 1.29, z), undefined, I, 0.035),
    boxPart(0.02, 0.085, 0.022, D, m4(0, 1.17, z), undefined, I),
    // crossguard with drooping ends
    boxPart(0.13, 0.024, 0.032, T, m4(0, 1.065, z), undefined, I),
    taperPart(0.05, 0.03, 0.03, 0.024, 0.09, T, m4(-0.15, 1.035, z, 0, 0, -0.5), undefined, I),
    taperPart(0.05, 0.03, 0.03, 0.024, 0.09, T, m4(0.15, 1.035, z, 0, 0, 0.5), undefined, I),
    // blade: a long taper down to the point sunk in the plinth, with a lit channel
    taperPart(0.075, 0.02, 0.115, 0.028, 0.72, S, m4(0, 0.68, z), undefined, I),
    taperPart(0.012, 0.012, 0.075, 0.02, 0.17, S, m4(0, 0.235, z), undefined, I),
    boxPart(0.012, 0.3, 0.004, A, m4(0, 0.72, z - 0.014), lit(1.2), A),
  ];

  return {
    name: 'guardian',
    height: 2.2,
    parts: [
      group('base', base, true),
      group('legL', leg(-1)),
      group('legR', leg(1)),
      group('waist', waist),
      group('torso', torso),
      group('shoulderL', shoulder(-1)),
      group('shoulderR', shoulder(1)),
      group('armL', arm(-1)),
      group('armR', arm(1)),
      group('head', head),
      group('weapon', weapon),
    ],
  };
}

// ----- the training target ---------------------------------------------------------------------

export function buildTarget(palette: Partial<FigurePalette> = {}): Figure {
  const c = { ...TARGET_PALETTE, ...palette };
  const W = c.armour,
    L = c.trim,
    D = c.dark,
    I = c.inner,
    A = c.accent;
  const INK = 0x1b1d28,
    RED = 0xd8402f,
    IRON = 0x4a5068;
  const flat: PartOpts = { noInk: true };

  const base = [
    // a weighted foot plate and four splayed feet
    boxPart(0.2, 0.03, 0.2, INK, m4(0, 0.03, 0.05)),
    barPart([0, 0.09, 0.05], [-0.3, 0.035, -0.2], 0.07, 0.06, D, undefined, I, 0.06, 0.05),
    barPart([0, 0.09, 0.05], [0.3, 0.035, -0.2], 0.07, 0.06, D, undefined, I, 0.06, 0.05),
    barPart([0, 0.09, 0.05], [-0.26, 0.035, 0.32], 0.07, 0.06, D, undefined, I, 0.06, 0.05),
    barPart([0, 0.09, 0.05], [0.26, 0.035, 0.32], 0.07, 0.06, D, undefined, I, 0.06, 0.05),
  ];
  const post = [
    boxPart(0.045, 0.5, 0.045, D, m4(0, 0.56, 0.05), undefined, I),
    // an iron collar and two braces
    boxPart(0.058, 0.03, 0.058, IRON, m4(0, 0.16, 0.05), undefined, I),
    barPart([0, 0.42, 0.05], [-0.17, 0.1, -0.08], 0.035, 0.035, D, flat, I),
    barPart([0, 0.42, 0.05], [0.17, 0.1, -0.08], 0.035, 0.035, D, flat, I),
  ];

  // the board: rings on a backing disc, an iron rim in eight plates with studs, rope lashing
  const disc = (r: number, zz: number, col: number, o?: PartOpts) =>
    prismPart(12, r, 0.018, col, m4(0, 1.45, zz, PI / 2), o, I);
  const board: ConvexPart[] = [
    disc(0.47, 0, L),
    disc(0.37, -0.021, RED, flat),
    disc(0.26, -0.026, L, flat),
    disc(0.15, -0.031, RED, flat),
    // the bullseye boss, lit
    prismPart(8, 0.075, 0.016, A, m4(0, 1.45, -0.044, PI / 2), { glow: 0.7, noInk: true }, A),
    // the post carries on behind the board
    boxPart(0.045, 0.52, 0.04, D, m4(0, 1.5, 0.062), undefined, I),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    const x = Math.cos(a) * 0.455,
      y = 1.45 + Math.sin(a) * 0.455;
    board.push(boxPart(0.1, 0.024, 0.03, IRON, m4(x, y, -0.006, 0, 0, a + PI / 2), undefined, I));
    board.push(boxPart(0.014, 0.014, 0.01, L, m4(x, y, -0.04, 0, 0, a), flat, I));
  }
  // rope lashing holding the board to the post
  board.push(boxPart(0.06, 0.016, 0.07, W, m4(0, 1.62, 0.03), flat, I));
  board.push(boxPart(0.06, 0.016, 0.07, W, m4(0, 1.28, 0.03), flat, I));

  const arms = [
    // a crossbar behind the board with padded, strapped ends
    boxPart(0.62, 0.03, 0.03, D, m4(0, 1.78, 0.062), undefined, I),
    boxPart(0.07, 0.06, 0.06, W, m4(-0.58, 1.78, 0.062), undefined, I),
    boxPart(0.07, 0.06, 0.06, W, m4(0.58, 1.78, 0.062), undefined, I),
    boxPart(0.012, 0.064, 0.064, INK, m4(-0.56, 1.78, 0.062), flat, I),
    boxPart(0.012, 0.064, 0.064, INK, m4(0.56, 1.78, 0.062), flat, I),
  ];
  const head = [
    // a dented bucket helm on the post's top, slit facing forward, a strip of cloth tied on
    prismPart(8, 0.12, 0.11, IRON, m4(0, 2.05, 0.055), undefined, I, 0.105, PI / 8),
    prismPart(8, 0.125, 0.012, L, m4(0, 1.95, 0.055), undefined, I, 0.125, PI / 8),
    boxPart(0.07, 0.012, 0.006, INK, m4(0, 2.07, -0.057), flat, INK),
    boxPart(0.006, 0.05, 0.006, INK, m4(0, 2.03, -0.058), flat, INK),
    taperPart(0.05, 0.01, 0.03, 0.01, 0.2, A, m4(0.1, 1.88, 0.14, 0.2, 0, -0.3), { accent: true }, A),
  ];

  return {
    name: 'target',
    height: 2.16,
    parts: [
      group('base', base, true),
      group('post', post, true),
      group('board', board),
      group('arms', arms),
      group('head', head),
    ],
  };
}

// ----- helpers for whoever fits a figure into the world ---------------------------------------

/** Every convex part of a figure, in group order. */
export function figureParts(fig: Figure): ConvexPart[] {
  return fig.parts.flatMap((g) => g.parts);
}

/** One named group's parts (empty if the figure has no such group). */
export function figureGroup(fig: Figure, name: string): ConvexPart[] {
  return fig.parts.find((g) => g.name === name)?.parts ?? [];
}

/**
 * A figure in the shape `BreakableView`'s `art()` returns: the parts a cut slices and throws,
 * and the parts that stay standing.
 */
export function figureArt(fig: Figure): { cut: ConvexPart[]; remain: ConvexPart[] } {
  const cut: ConvexPart[] = [];
  const remain: ConvexPart[] = [];
  for (const g of fig.parts) (g.remain ? remain : cut).push(...g.parts);
  return { cut, remain };
}

/** The lowest and highest point, and the half extents in x and z, of a figure or a part list. */
export function figureBounds(parts: ConvexPart[]): { min: P3; max: P3 } {
  const min: P3 = [Infinity, Infinity, Infinity];
  const max: P3 = [-Infinity, -Infinity, -Infinity];
  for (const part of parts)
    for (const f of part.faces)
      for (const p of f)
        for (let i = 0; i < 3; i++) {
          if (p[i] < min[i]) min[i] = p[i];
          if (p[i] > max[i]) max[i] = p[i];
        }
  return { min, max };
}

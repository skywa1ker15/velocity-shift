/**
 * The runner's sword, "Shift Edge", and the shapes it transforms into.
 *
 * ATTACHMENT FRAME (unchanged, everything else relies on it): the origin is where the blade
 * meets the guard. +Y runs up the blade, +X is the cutting edge, the grip runs down -Y.
 * Blade 0.82 m, grip 0.22 m; the hand holds the hilt at y = SWORD.grip.
 *
 * The base blade is a slim single-edged sword with a faint back-curve: a ricasso stepping out to
 * the full width, a bevelled edge with a ridge line, a fuller that carries a channel of light, a
 * stepped spine (the "shift" notch) and a clipped point. Hilt: a brass blade collar, a stepped
 * hexagonal guard with a swept blade-catcher on the edge side and a drooping spur on the spine
 * side, a ray-skin grip under a cross wrap with an ornament on each face, and a tiered pommel
 * holding a lit gem. Inlaid chevrons run up the forte.
 *
 * FORMS. Every form is its own geometry on one shared set of bones (see `SWORD_BONE`): four blade
 * sections, two guard arms, four "extra" parts and an energy core. The shape of the sections, the
 * guard arms and the extras all differ per form:
 *   base       the blade described above
 *   inferno    a heavy cleaver split into four separate plates around a molten channel, with
 *              hooked barbs, flame tongues along the spine and a guard opened like a furnace vent
 *   void       the spine is gone: a thin edge rail, a detached floating point, four shards
 *              hovering where the spine was, and crescent horns for a guard
 *   lightning  a stepped bolt: each section jumps sideways, a forked tine, conductor prongs
 *   frost      a thick faceted ice shard with crystal spikes grown from spine, edge and guard
 *   celestial  a slender leaf blade with a wide channel of light, a halo ring round the forte,
 *              two floating wing blades, a star above the point and a winged guard
 * `SwordRig` animates the change from one to another.
 *
 * SKINS. The base form can be worn as another blade (looks.ts): the same frame, bones and length, with
 * its own outline, metals and fittings. A power-up still turns any of them into its form and back.
 *
 * Built from code like the rest of the runner, inked and cel-shaded. Pure: no randomness.
 */
import * as THREE from 'three';
import type { SwordForm } from '../core/presentation';
import { lathe, PartBuilder, xf, type PartOpts } from '../render/ink';
import { box, column, crystal, loft, polys, ringLoop, slab, taper, type P3 } from './shapes';
import { SKINS, type SkinId } from './looks';
import { SWORD_FORM_LOOKS } from './SwordForms';

export const SWORD = {
  steel: 0xa9b6c8,
  edge: 0xf6f9ff,
  dark: 0x1a1e2b,
  guard: 0x2c3346,
  lacquer: 0x171b29,
  brass: 0xc9a25a,
  bone: 0xe6dfcf,
  /** Where the hand grips the hilt (sword-local y). */
  grip: -0.105,
  bladeLength: 0.82,
};

/** The sword's bones. Every form's geometry is skinned to these, one bone per rigid part. */
export const SWORD_BONE = {
  /** Hilt: grip, pommel, blade collar, guard block. */
  root: 0,
  /** Guard arm on the edge side (+X) and on the spine side (-X). */
  guardA: 1,
  guardB: 2,
  /** Blade sections, forte to point. */
  blade0: 3,
  blade1: 4,
  blade2: 5,
  blade3: 6,
  /** Form-specific parts (flame tongues, shards, tines, crystals, halo…). */
  x0: 7,
  x1: 8,
  x2: 9,
  x3: 10,
  /** The line of energy inside the blade, seen only while the blade is open. */
  core: 11,
} as const;
export const SWORD_BONE_COUNT = 12;

/** A slow, smooth idle motion for one bone of a settled form (floating parts). */
export interface SwordIdle {
  bone: number;
  /** Spin about the blade axis, radians per second. */
  spin?: number;
  /** Drift amplitude in metres along x, y, z. */
  bob?: P3;
  /** Rock about Z, radians. */
  sway?: number;
  /** Radians per second of the drift / rock, and its phase. */
  rate: number;
  phase: number;
}

export interface SwordBuild {
  parts: PartBuilder;
  /** Rest position of every bone: the point each part folds into and grows out of. */
  pivots: P3[];
  idle: SwordIdle[];
}

type Skin = NonNullable<PartOpts['skin']>;
const RIGID: Skin[] = Array.from({ length: SWORD_BONE_COUNT }, (_, bone) => (_x, _y, _z, out) => {
  out[0] = bone;
  out[1] = 1;
});
const B = SWORD_BONE;

/** Where the pieces go: the builder, whether to skin them, and an optional overall transform. */
class Kit {
  constructor(
    private skinned: boolean,
    private M: THREE.Matrix4 | null = null,
    readonly b = new PartBuilder(),
  ) {}
  put(
    geo: THREE.BufferGeometry,
    m: THREE.Matrix4 | null,
    color: number,
    bone: number,
    o: PartOpts = {},
  ): this {
    const mm = this.M ? (m ? this.M.clone().multiply(m) : this.M) : m;
    this.b.add(geo, mm, color, this.skinned ? { ...o, skin: RIGID[bone] } : o);
    return this;
  }
}

/** A flat inlay lying on a face of the blade or guard (z > 0: the +Z face, z < 0: the -Z face). */
function inlay(pts: [number, number][], z: number): THREE.BufferGeometry {
  const loop: P3[] = pts.map(([x, y]) => [x, y, z]);
  return polys([loop], [loop[0][0], loop[0][1], 0]);
}

// ----- the blade ---------------------------------------------------------------------------

/** One cross-section of the blade: spine x, edge x, thickness, and how deep the fuller is cut. */
interface Stn {
  y: number;
  xs: number;
  xe: number;
  t: number;
  fd?: number;
}
interface BladeLook {
  flat: number;
  bevel: number;
  fuller: number;
  spine: number;
  /** The end faces of a section (seen when the blade opens). */
  cap: number;
  fullerGlow?: number;
  fullerAccent?: boolean;
  bevelGlow?: number;
  capGlow?: number;
  /** Where the bevel starts, as a fraction of the width from the spine (0.64). */
  ridge?: number;
  /** Thickness at the spine as a fraction of the full thickness (1 = flat-backed, 0.15 = two-edged). */
  spineT?: number;
  /** Default fuller depth as a fraction of the half thickness. */
  fd?: number;
  /** Sideways bend of the whole blade: x offset at height y. */
  curve?: (y: number) => number;
}

// edges of the 11-point section loop, by what they are
const FLAT = [0, 3, 6, 9];
const FULLER = [1, 2, 7, 8];
const BEVEL = [4, 5];
const SPINE = [10];

function ring(s: Stn, L: BladeLook): P3[] {
  const dx = L.curve ? L.curve(s.y) : 0;
  const w = s.xe - s.xs;
  const h = s.t / 2;
  const r = L.ridge ?? 0.64;
  const sp = h * (L.spineT ?? 1);
  const fd = h * (s.fd ?? L.fd ?? 0.45);
  const x = (k: number) => s.xs + w * r * k + dx;
  // the face rises from the spine thickness to the full thickness at the fuller's near side
  const p: [number, number][] = [
    [s.xs + dx, sp],
    [x(0.22), h],
    [x(0.46), h - fd],
    [x(0.7), h],
    [x(1), h],
    [s.xe + dx, 0],
  ];
  const out: P3[] = p.map(([px, pz]) => [px, s.y, pz]);
  for (let i = 4; i >= 0; i--) out.push([p[i][0], s.y, -p[i][1]]);
  return out;
}

function addBlade(k: Kit, st: Stn[], bone: number, L: BladeLook) {
  const rings = st.map((s) => ring(s, L));
  k.put(loft(rings, { edges: FLAT }), null, L.flat, bone, { inkW: 0.9 })
    .put(loft(rings, { edges: BEVEL }), null, L.bevel, bone, { inkW: 0.9, glow: L.bevelGlow })
    .put(
      loft(rings, { edges: FULLER }),
      null,
      L.fuller,
      bone,
      L.fullerAccent ? { accent: true, noInk: true } : { glow: L.fullerGlow, noInk: true },
    )
    .put(loft(rings, { edges: SPINE }), null, L.spine, bone, { inkW: 0.9 })
    .put(loft(rings, { sides: false, capStart: true, capEnd: true }), null, L.cap, bone, {
      glow: L.capGlow ?? 2,
      noInk: true,
    });
}

const S = (y: number, xs: number, xe: number, t: number, fd?: number): Stn => ({ y, xs, xe, t, fd });
const midY = (st: Stn[]) => (st[0].y + st[st.length - 1].y) / 2;

// ----- the hilt (the same in every form) ----------------------------------------------------

/** The metals and wraps of the hilt: the Shift Edge's, or a skin's. */
type Fittings = Pick<typeof SWORD, 'guard' | 'dark' | 'lacquer' | 'edge' | 'bone' | 'brass'>;
const fittings = (skin: SkinId | null): Fittings => {
  if (!skin) return SWORD;
  const s = SKINS[skin];
  return {
    guard: s.guard,
    dark: s.wrap[0],
    lacquer: s.wrap[1],
    edge: SWORD.edge,
    bone: s.grip,
    brass: s.fitting,
  };
};

function addHilt(k: Kit, core = true, lite = false, o: Fittings = SWORD) {
  const R = B.root;
  // blade collar (hidden in the scabbard's mouth when the sword is stowed)
  if (!lite)
    k.put(taper(0.044, 0.0175, 0.04, 0.0148, 0.036), xf(0.001, 0.018, 0), o.brass, R, { inkW: 0.8 }).put(
      box(0.03, 0.004, 0.0185),
      xf(0.001, 0.026, 0),
      o.dark,
      R,
      { noInk: true },
    );
  // guard block: a stepped hexagonal plate, long axis along the edge
  k.put(
    column(6, [
      [0.035, 0.0165, -0.017],
      [0.041, 0.021, -0.01],
      [0.041, 0.021, -0.004],
      [0.033, 0.0155, 0.001],
    ]),
    null,
    o.guard,
    R,
  )
    .put(
      loft([ringLoop(6, 0.0425, 0.0222, -0.0085), ringLoop(6, 0.0425, 0.0222, -0.0055)]),
      null,
      o.edge,
      R,
      { accent: true, noInk: true },
    )
    // grip: ray-skin under a crossed wrap
    .put(
      lathe(
        [
          [0.0138, -0.204],
          [0.0168, -0.15],
          [0.0162, -0.06],
          [0.015, -0.016],
        ],
        8,
        1,
        0.82,
      ),
      null,
      o.bone,
      R,
      { inkW: 0.8 },
    )
    // collars at both ends of the grip
    .put(
      lathe(
        [
          [0.0182, -0.0175],
          [0.0196, -0.011],
          [0.0182, -0.004],
        ],
        lite ? 6 : 8,
        1,
        0.86,
      ),
      null,
      o.brass,
      R,
      { inkW: 0.7 },
    )
    .put(
      lathe(
        [
          [0.0162, -0.209],
          [0.0186, -0.202],
          [0.0174, -0.194],
        ],
        lite ? 6 : 8,
        1,
        0.86,
      ),
      null,
      o.brass,
      R,
      { inkW: 0.7 },
    )
    // pommel: a tiered hexagonal cap around a lit gem, with a cord ring
    .put(
      column(6, [
        [0.0155, 0.013, -0.206],
        [0.0215, 0.018, -0.216],
        [0.0215, 0.018, -0.229],
        [0.012, 0.01, -0.24],
      ]),
      null,
      o.guard,
      R,
    )
    .put(new THREE.OctahedronGeometry(0.0105, 0), xf(0, -0.2435, 0, 0, 0, 0, 1, 1.3, 1), o.edge, R, {
      glow: 1.5,
      noInk: true,
    });
  if (!lite)
    k.put(new THREE.TorusGeometry(0.0075, 0.002, 3, 5), xf(-0.021, -0.223, 0), o.brass, R, { noInk: true });
  // the wrap: bands crossing left and right, leaving diamonds of ray-skin between them
  for (let i = 0; i < 5; i += lite ? 2 : 1) {
    const y = -0.034 - i * 0.0355;
    // (the stowed sword, only ever seen from metres away, gets single bands)
    for (const s of lite ? [i % 2 ? 1 : -1] : [1, -1])
      k.put(
        lathe(
          [
            [0.0178, -0.006],
            [0.0178, 0.006],
          ],
          6,
          1,
          0.84,
        ),
        xf(0, y, 0, 0, 0, s * 0.44),
        i % 2 ? o.lacquer : o.dark,
        R,
        { noInk: true },
      );
  }
  // an ornament under the wrap on each face
  if (!lite)
    for (const z of [1, -1])
      k.put(box(0.0075, 0.024, 0.003), xf(0.001, -0.106, z * 0.0152), o.brass, R, { noInk: true });
  // the energy core: a line of light up the middle of the blade, shown only while it is open
  if (core) k.put(box(0.006, 0.79, 0.006), xf(0.002, 0.41, 0), o.edge, B.core, { glow: 2.6, noInk: true });
}

const PIV_A: P3 = [0.03, -0.006, 0];
const PIV_B: P3 = [-0.03, -0.006, 0];
const CORE: P3 = [0.002, 0.41, 0];

function pivots(sections: Stn[][], x: [P3, P3, P3, P3], cx = 0.002): P3[] {
  return [
    [0, 0, 0],
    PIV_A,
    PIV_B,
    [cx, midY(sections[0]), 0],
    [cx, midY(sections[1]), 0],
    [cx, midY(sections[2]), 0],
    [cx, midY(sections[3]), 0],
    ...x,
    CORE,
  ];
}

// ----- base --------------------------------------------------------------------------------

/** The base form's guard arms. */
function addBaseGuard(k: Kit, o: Fittings = SWORD) {
  // guard arm A: a swept blade-catcher rising toward the blade
  k.put(
    slab(
      [
        [0.028, -0.014],
        [0.062, -0.011],
        [0.086, 0.008],
        [0.099, 0.036],
        [0.1, 0.058],
        [0.089, 0.04],
        [0.073, 0.018],
        [0.052, 0.004],
        [0.028, 0.001],
      ],
      0.0125,
    ),
    null,
    o.guard,
    B.guardA,
  ).put(
    inlay(
      [
        [0.04, -0.008],
        [0.062, -0.006],
        [0.082, 0.011],
        [0.078, 0.014],
        [0.06, -0.001],
        [0.04, -0.003],
      ],
      0.0067,
    ),
    null,
    o.edge,
    B.guardA,
    { accent: true, noInk: true },
  );
  // guard arm B: a shorter spur drooping toward the knuckles, ending in a brass bead
  k.put(
    slab(
      [
        [-0.028, -0.014],
        [-0.05, -0.017],
        [-0.066, -0.032],
        [-0.071, -0.052],
        [-0.06, -0.038],
        [-0.05, -0.022],
        [-0.04, -0.004],
        [-0.028, 0.001],
      ],
      0.0125,
    ),
    null,
    o.guard,
    B.guardB,
  ).put(new THREE.OctahedronGeometry(0.0075, 0), xf(-0.071, -0.055, 0), o.brass, B.guardB, { inkW: 0.7 });
}

/** A skin's outline: four sections from guard to point, and the blade's bend. */
interface SkinShape {
  sec: Stn[][];
  curve?: (y: number) => number;
  ridge?: number;
}
const FOOT = [S(0, -0.017, 0.019, 0.0105, 0), S(0.04, -0.017, 0.019, 0.0105, 0)];
/** The bone saw's back: teeth raked toward the hilt, from `a` up to `b`. */
const teeth = (a: number, b: number, n: number, xe: number, t: number): Stn[] => {
  const d = (b - a) / n;
  return Array.from({ length: n }, (_, i) => [
    S(a + i * d, -0.015, xe, t),
    S(a + (i + 0.82) * d, -0.031, xe, t),
  ])
    .flat()
    .concat(S(b, -0.015, xe, t));
};
const SKIN_SHAPES: Record<SkinId, SkinShape> = {
  // a sabre: a deeper bend, slim at the forte, full in the belly
  jade: {
    curve: (y) => -0.04 * (y / 0.82) * (y / 0.82),
    sec: [
      [
        ...FOOT,
        S(0.056, -0.02, 0.026, 0.0096, 0),
        S(0.085, -0.02, 0.026, 0.0094),
        S(0.21, -0.018, 0.026, 0.009),
      ],
      [S(0.21, -0.018, 0.026, 0.009), S(0.42, -0.016, 0.031, 0.0085)],
      [S(0.42, -0.016, 0.031, 0.0085), S(0.62, -0.012, 0.042, 0.008)],
      [S(0.62, -0.012, 0.042, 0.008), S(0.73, -0.004, 0.044, 0.007, 0.2), S(0.82, 0.026, 0.026, 0, 0)],
    ],
  },
  // carved bone, its back cut into teeth
  ivory: {
    sec: [
      [
        ...FOOT,
        S(0.056, -0.022, 0.03, 0.0104, 0),
        S(0.085, -0.022, 0.03, 0.0102),
        S(0.21, -0.015, 0.03, 0.01),
      ],
      teeth(0.21, 0.42, 4, 0.03, 0.0098),
      teeth(0.42, 0.62, 4, 0.029, 0.0092),
      [S(0.62, -0.015, 0.029, 0.009), S(0.72, -0.012, 0.026, 0.008, 0.2), S(0.82, 0.002, 0.002, 0, 0)],
    ],
  },
  // volcanic glass: dead straight, a chisel point, a lit edge
  onyx: {
    ridge: 0.7,
    sec: [
      [
        ...FOOT,
        S(0.056, -0.021, 0.032, 0.01, 0),
        S(0.085, -0.021, 0.032, 0.0098),
        S(0.21, -0.021, 0.032, 0.0096),
      ],
      [S(0.21, -0.021, 0.032, 0.0096), S(0.42, -0.021, 0.032, 0.0092)],
      [S(0.42, -0.021, 0.032, 0.0092), S(0.62, -0.021, 0.032, 0.0088)],
      [S(0.62, -0.021, 0.032, 0.0088), S(0.735, -0.021, 0.032, 0.0082), S(0.82, -0.02, -0.018, 0.001, 0)],
    ],
  },
  // cast brass: a broad blade with a square end and two slots cut in its back
  foundry: {
    sec: [
      [
        ...FOOT,
        S(0.06, -0.027, 0.036, 0.0104, 0),
        S(0.085, -0.027, 0.037, 0.0102),
        S(0.21, -0.027, 0.041, 0.01),
      ],
      [
        S(0.21, -0.027, 0.041, 0.01),
        S(0.36, -0.027, 0.045, 0.0098),
        S(0.362, -0.012, 0.045, 0.0098),
        S(0.42, -0.012, 0.047, 0.0096),
      ],
      [
        S(0.42, -0.012, 0.047, 0.0096),
        S(0.422, -0.027, 0.047, 0.0096),
        S(0.56, -0.027, 0.05, 0.0092),
        S(0.562, -0.012, 0.05, 0.0092),
        S(0.62, -0.012, 0.051, 0.009),
      ],
      [
        S(0.62, -0.012, 0.051, 0.009),
        S(0.622, -0.027, 0.051, 0.009),
        S(0.78, -0.027, 0.053, 0.0084),
        S(0.82, -0.02, 0.034, 0.003, 0),
      ],
    ],
  },
};

function formSkin(k: Kit, skin: SkinId): SwordBuild {
  const s = SKINS[skin],
    shape = SKIN_SHAPES[skin],
    o = fittings(skin);
  const L: BladeLook = {
    flat: s.flat,
    bevel: s.bevel,
    fuller: s.fuller,
    spine: s.spine,
    cap: SWORD.edge,
    fullerGlow: s.fullerGlow,
    bevelGlow: s.bevelGlow,
    curve: shape.curve,
    ridge: shape.ridge,
  };
  shape.sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // the run's accent colour: three chevrons up the forte, on both faces
  for (const z of [1, -1])
    for (let i = 0; i < 3; i++) {
      const y = 0.098 + i * 0.03;
      k.put(
        inlay(
          [
            [0.0002, y],
            [0.0098, y + 0.012],
            [0.0098, y + 0.022],
            [0.0002, y + 0.01],
          ],
          z * 0.0056,
        ),
        null,
        o.edge,
        B.blade0,
        { accent: true, noInk: true },
      );
    }
  addBaseGuard(k, o);
  return {
    parts: k.b,
    pivots: pivots(shape.sec, [
      [0, 0.1, 0],
      [0, 0.3, 0],
      [0, 0.5, 0],
      [0, 0.7, 0],
    ]),
    idle: [],
  };
}

function formBase(k: Kit): SwordBuild {
  const o = SWORD;
  const L: BladeLook = {
    flat: o.steel,
    bevel: o.edge,
    fuller: o.edge,
    spine: 0x7c8aa0,
    cap: o.edge,
    fullerGlow: 1.1,
    curve: (y) => -0.018 * (y / 0.82) * (y / 0.82),
  };
  const sec: Stn[][] = [
    [
      S(0, -0.017, 0.019, 0.0105, 0),
      S(0.04, -0.017, 0.019, 0.0105, 0),
      S(0.056, -0.024, 0.032, 0.0096, 0),
      S(0.085, -0.024, 0.032, 0.0094),
      S(0.21, -0.024, 0.032, 0.009),
    ],
    [S(0.21, -0.024, 0.032, 0.009), S(0.42, -0.024, 0.031, 0.0085)],
    [
      S(0.42, -0.024, 0.031, 0.0085),
      S(0.574, -0.024, 0.0305, 0.008),
      // the "shift": the spine steps in
      S(0.592, -0.0135, 0.0305, 0.008),
      S(0.62, -0.0135, 0.0305, 0.0078),
    ],
    [S(0.62, -0.0135, 0.0305, 0.0078), S(0.735, -0.0135, 0.0295, 0.007, 0.2), S(0.82, -0.003, -0.003, 0, 0)],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // inlay: three chevrons up the forte and a maker's diamond on the ricasso, on both faces
  for (const z of [1, -1]) {
    const zz = z * 0.0052;
    for (let i = 0; i < 3; i++) {
      const y = 0.098 + i * 0.03;
      k.put(
        inlay(
          [
            [0.0022, y],
            [0.0108, y + 0.012],
            [0.0108, y + 0.022],
            [0.0022, y + 0.01],
          ],
          zz,
        ),
        null,
        o.edge,
        B.blade0,
        { accent: true, noInk: true },
      );
    }
    k.put(
      inlay(
        [
          [0.001, 0.008],
          [0.0075, 0.021],
          [0.001, 0.034],
          [-0.0055, 0.021],
        ],
        z * 0.0058,
      ),
      null,
      o.brass,
      B.blade0,
      { noInk: true },
    );
    // three kill-marks cut by the spine further up
    for (let i = 0; i < 3; i++)
      k.put(
        inlay(
          [
            [-0.0235, 0.45 + i * 0.022],
            [-0.0155, 0.455 + i * 0.022],
            [-0.0155, 0.461 + i * 0.022],
            [-0.0235, 0.456 + i * 0.022],
          ],
          z * 0.0049,
        ),
        null,
        o.dark,
        B.blade2,
        { noInk: true },
      );
  }
  // the notch carries an accent tick
  k.put(box(0.011, 0.006, 0.0096), xf(-0.03, 0.583, 0), o.edge, B.blade2, { accent: true, noInk: true });
  addBaseGuard(k);
  return {
    parts: k.b,
    pivots: pivots(sec, [
      [0, 0.1, 0],
      [0, 0.3, 0],
      [0, 0.5, 0],
      [0, 0.7, 0],
    ]),
    idle: [],
  };
}

// ----- inferno -------------------------------------------------------------------------------

function formInferno(k: Kit): SwordBuild {
  const f = SWORD_FORM_LOOKS.inferno;
  const L: BladeLook = {
    flat: f.steel,
    bevel: f.edge,
    fuller: f.core,
    spine: f.ink,
    cap: f.core,
    fullerGlow: 2.4,
    bevelGlow: 0.2,
    capGlow: 2.6,
    fd: 0.62,
    ridge: 0.7,
  };
  // four separate plates with a glowing gap between each; every plate flares upward and ends in
  // a hooked barb on both sides, so the edge reads as licks of flame
  const plate = (y0: number, y1: number, i: number): Stn[] => {
    const xs = -0.024 - i * 0.0025,
      xe = 0.027 + i * 0.004;
    return [
      S(y0, xs + 0.004, xe - 0.003, 0.0115),
      S(y1 - 0.032, xs - 0.002, xe + 0.008, 0.011),
      S(y1 - 0.012, xs - 0.009, xe + 0.011, 0.0105),
      S(y1, xs + 0.003, xe - 0.004, 0.0105),
    ];
  };
  const sec: Stn[][] = [
    plate(0, 0.186, 0),
    plate(0.199, 0.39, 1),
    plate(0.403, 0.598, 2),
    [
      S(0.611, -0.027, 0.036, 0.0105),
      S(0.632, -0.031, 0.04, 0.0105),
      S(0.71, -0.03, 0.047, 0.01),
      S(0.745, -0.022, 0.044, 0.009, 0.2),
      S(0.82, 0.016, 0.016, 0, 0),
    ],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // flame tongues rising off the spine, one spur under the edge
  const tongue = (x: number, y: number, s: number): [number, number][] => [
    [x, y],
    [x - 0.02 * s, y + 0.012 * s],
    [x - 0.036 * s, y + 0.05 * s],
    [x - 0.03 * s, y + 0.1 * s],
    [x - 0.022 * s, y + 0.062 * s],
    [x - 0.012 * s, y + 0.04 * s],
    [x, y + 0.036 * s],
  ];
  k.put(slab(tongue(-0.022, 0.07, 1), 0.007), null, f.body, B.x0, { glow: 1.3, inkW: 0.8 })
    .put(slab(tongue(-0.025, 0.25, 0.86), 0.007), null, f.body, B.x1, { glow: 1.3, inkW: 0.8 })
    .put(slab(tongue(-0.028, 0.45, 0.72), 0.007), null, f.body, B.x2, { glow: 1.3, inkW: 0.8 })
    .put(
      slab(
        [
          [0.026, 0.05],
          [0.048, 0.066],
          [0.06, 0.1],
          [0.046, 0.085],
          [0.03, 0.082],
        ],
        0.007,
      ),
      null,
      f.core,
      B.x3,
      { glow: 1.6, inkW: 0.8 },
    );
  // guard: two broad horns thrown open, each with a glowing vent
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.guardA : B.guardB;
    k.put(
      slab(
        [
          [s * 0.028, -0.015],
          [s * 0.07, -0.012],
          [s * 0.098, 0.014],
          [s * 0.112, 0.06],
          [s * 0.094, 0.036],
          [s * 0.076, 0.022],
          [s * 0.05, 0.012],
          [s * 0.028, 0.002],
        ],
        0.014,
      ),
      null,
      f.metal,
      bone,
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [s * 0.044, -0.007],
            [s * 0.068, -0.005],
            [s * 0.09, 0.016],
            [s * 0.084, 0.019],
            [s * 0.064, 0.003],
            [s * 0.044, 0],
          ],
          z * 0.0075,
        ),
        null,
        f.core,
        bone,
        { glow: 2.2, noInk: true },
      );
  }
  return {
    parts: k.b,
    pivots: pivots(sec, [
      [-0.022, 0.085, 0],
      [-0.025, 0.262, 0],
      [-0.028, 0.46, 0],
      [0.028, 0.065, 0],
    ]),
    idle: [
      { bone: B.x0, sway: 0.07, rate: 2.1, phase: 0 },
      { bone: B.x1, sway: 0.08, rate: 2.4, phase: 1.3 },
      { bone: B.x2, sway: 0.09, rate: 2.7, phase: 2.6 },
    ],
  };
}

// ----- void ----------------------------------------------------------------------------------

function formVoid(k: Kit): SwordBuild {
  const f = SWORD_FORM_LOOKS.void;
  const L: BladeLook = {
    flat: f.steel,
    bevel: f.edge,
    fuller: f.body,
    spine: f.ink,
    cap: f.core,
    fullerGlow: 1.6,
    bevelGlow: 0.35,
    capGlow: 2.4,
    ridge: 0.55,
    fd: 0.35,
  };
  // a solid root, then only a thin rail along the edge; the point floats free of it
  const sec: Stn[][] = [
    [
      S(0, -0.018, 0.02, 0.0105, 0),
      S(0.045, -0.02, 0.026, 0.0105, 0),
      S(0.105, -0.024, 0.031, 0.01),
      S(0.135, 0.004, 0.033, 0.0095),
      S(0.205, 0.008, 0.035, 0.009),
    ],
    [S(0.205, 0.008, 0.035, 0.009), S(0.31, 0.011, 0.037, 0.009), S(0.41, 0.009, 0.036, 0.0088)],
    [S(0.41, 0.009, 0.036, 0.0088), S(0.52, 0.012, 0.038, 0.0085), S(0.598, 0.02, 0.037, 0.008)],
    [
      S(0.628, 0.002, 0.03, 0.009, 0),
      S(0.655, -0.02, 0.04, 0.0095),
      S(0.715, -0.026, 0.043, 0.009),
      S(0.75, -0.012, 0.037, 0.008, 0.2),
      S(0.83, 0.012, 0.012, 0, 0),
    ],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // four shards hover where the spine used to be, each with a lit seam on its inner edge
  const shard = (y0: number, y1: number, lean: number, bone: number) => {
    k.put(
      slab(
        [
          [-0.004, y0 + 0.006],
          [-0.02, y0],
          [-0.03 - lean, (y0 + y1) / 2 - 0.01],
          [-0.022, y1],
          [-0.005, y1 - 0.012],
        ],
        0.007,
      ),
      null,
      f.steel,
      bone,
      { inkW: 0.8 },
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [-0.0045, y0 + 0.01],
            [-0.008, y0 + 0.008],
            [-0.0085, y1 - 0.012],
            [-0.0052, y1 - 0.015],
          ],
          z * 0.004,
        ),
        null,
        f.core,
        bone,
        { glow: 2.2, noInk: true },
      );
  };
  shard(0.155, 0.262, 0.004, B.x0);
  shard(0.278, 0.385, 0.01, B.x1);
  shard(0.402, 0.498, 0.002, B.x2);
  shard(0.514, 0.6, 0.008, B.x3);
  // guard: crescent horns curling up round the root of the blade
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.guardA : B.guardB;
    k.put(
      slab(
        [
          [s * 0.028, -0.015],
          [s * 0.058, -0.016],
          [s * 0.08, -0.002],
          [s * 0.088, 0.03],
          [s * 0.076, 0.066],
          [s * 0.058, 0.086],
          [s * 0.066, 0.058],
          [s * 0.068, 0.03],
          [s * 0.058, 0.01],
          [s * 0.028, 0.002],
        ],
        0.012,
      ),
      null,
      f.metal,
      bone,
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [s * 0.062, 0.0],
            [s * 0.074, 0.006],
            [s * 0.08, 0.03],
            [s * 0.074, 0.03],
            [s * 0.068, 0.012],
          ],
          z * 0.0065,
        ),
        null,
        f.body,
        bone,
        { glow: 1.8, noInk: true },
      );
  }
  return {
    parts: k.b,
    pivots: pivots(
      sec,
      [
        [-0.016, 0.208, 0],
        [-0.018, 0.33, 0],
        [-0.016, 0.45, 0],
        [-0.017, 0.557, 0],
      ],
      0.02,
    ),
    idle: [
      { bone: B.x0, bob: [0.003, 0.004, 0], rate: 1.3, phase: 0 },
      { bone: B.x1, bob: [0.004, 0.003, 0], rate: 1.1, phase: 1.7 },
      { bone: B.x2, bob: [0.003, 0.004, 0], rate: 1.5, phase: 3.1 },
      { bone: B.x3, bob: [0.004, 0.003, 0], rate: 1.2, phase: 4.4 },
      { bone: B.blade3, bob: [0, 0.005, 0], rate: 0.9, phase: 0.6 },
    ],
  };
}

// ----- lightning -----------------------------------------------------------------------------

function formLightning(k: Kit): SwordBuild {
  const f = SWORD_FORM_LOOKS.lightning;
  const L: BladeLook = {
    flat: f.steel,
    bevel: f.edge,
    fuller: f.deep,
    spine: f.body,
    cap: f.core,
    fullerGlow: 1.4,
    bevelGlow: 1.2,
    capGlow: 2.6,
    ridge: 0.56,
    spineT: 0.3,
    fd: 0.3,
  };
  // a stepped bolt: every section leans one way, then the next starts with a jump back
  const w = 0.018;
  const leg = (y0: number, y1: number, c0: number, c1: number, t: number): Stn[] => [
    S(y0, c0 - w, c0 + w, t),
    S(y1, c1 - w, c1 + w, t),
  ];
  const sec: Stn[][] = [
    [
      S(0, -0.017, 0.019, 0.0105, 0),
      S(0.04, -0.017, 0.019, 0.0105, 0),
      ...leg(0.06, 0.215, 0.001, 0.014, 0.009),
    ],
    leg(0.2, 0.415, -0.011, 0.012, 0.009),
    leg(0.4, 0.615, -0.013, 0.01, 0.0085),
    [
      S(0.6, -0.015 - w, -0.015 + w, 0.0085),
      S(0.72, -0.004 - w * 0.8, -0.004 + w * 0.8, 0.0075, 0.2),
      S(0.82, 0.012, 0.012, 0, 0),
    ],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // a forked tine off the upper blade and a smaller one lower down on the other side
  k.put(
    slab(
      [
        [0.02, 0.535],
        [0.034, 0.585],
        [0.03, 0.59],
        [0.058, 0.685],
        [0.036, 0.63],
        [0.04, 0.622],
        [0.022, 0.58],
      ],
      0.006,
    ),
    null,
    f.edge,
    B.x0,
    { glow: 1.3, inkW: 0.8 },
  ).put(
    slab(
      [
        [-0.02, 0.3],
        [-0.036, 0.342],
        [-0.03, 0.346],
        [-0.052, 0.418],
        [-0.036, 0.378],
        [-0.041, 0.372],
        [-0.024, 0.335],
      ],
      0.006,
    ),
    null,
    f.edge,
    B.x1,
    { glow: 1.3, inkW: 0.8 },
  );
  // conductor prongs standing either side of the forte
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.x2 : B.x3;
    k.put(taper(0.008, 0.008, 0.005, 0.005, 0.105), xf(s * 0.05, 0.062, 0), f.metal, bone, { inkW: 0.8 }).put(
      new THREE.OctahedronGeometry(0.0085, 0),
      xf(s * 0.05, 0.122, 0, 0, 0, 0, 1, 1.5, 1),
      f.core,
      bone,
      { glow: 2.2, noInk: true },
    );
  }
  // guard: an angular chevron, its arms swept down like a tuning fork's shoulders
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.guardA : B.guardB;
    k.put(
      slab(
        [
          [s * 0.028, -0.016],
          [s * 0.058, -0.03],
          [s * 0.072, -0.02],
          [s * 0.064, 0.01],
          [s * 0.05, 0.014],
          [s * 0.044, 0.002],
          [s * 0.028, 0.002],
        ],
        0.012,
      ),
      null,
      f.metal,
      bone,
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [s * 0.036, -0.012],
            [s * 0.058, -0.022],
            [s * 0.062, -0.017],
            [s * 0.04, -0.006],
          ],
          z * 0.0065,
        ),
        null,
        f.core,
        bone,
        { glow: 2, noInk: true },
      );
  }
  return {
    parts: k.b,
    pivots: pivots(sec, [
      [0.02, 0.55, 0],
      [-0.02, 0.315, 0],
      [0.05, 0.012, 0],
      [-0.05, 0.012, 0],
    ]),
    idle: [],
  };
}

// ----- frost ---------------------------------------------------------------------------------

function formFrost(k: Kit): SwordBuild {
  const f = SWORD_FORM_LOOKS.frost;
  const L: BladeLook = {
    flat: f.steel,
    bevel: f.edge,
    fuller: f.body,
    spine: f.deep,
    cap: f.core,
    fullerGlow: 0.5,
    bevelGlow: 0.25,
    capGlow: 2.2,
    ridge: 0.5,
    spineT: 0.12,
    fd: 0,
  };
  // a thick shard of ice: the outline swells and pinches like a grown crystal
  const sec: Stn[][] = [
    [
      S(0, -0.018, 0.02, 0.014),
      S(0.045, -0.02, 0.024, 0.016),
      S(0.07, -0.031, 0.034, 0.018),
      S(0.21, -0.024, 0.03, 0.017),
    ],
    [S(0.21, -0.024, 0.03, 0.017), S(0.3, -0.034, 0.036, 0.018), S(0.42, -0.022, 0.028, 0.016)],
    [S(0.42, -0.022, 0.028, 0.016), S(0.5, -0.031, 0.035, 0.017), S(0.62, -0.018, 0.026, 0.014)],
    [S(0.62, -0.018, 0.026, 0.014), S(0.685, -0.025, 0.031, 0.014), S(0.83, 0.003, 0.003, 0)],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // crystals grown out of the spine, the edge and the guard
  const spike = (
    bone: number,
    x: number,
    y: number,
    rz: number,
    len: number,
    r: number,
    color: number,
    rx = 0,
  ) => k.put(crystal(4, r, len), xf(x, y, 0, rx, 0.6, rz), color, bone, { inkW: 0.8 });
  spike(B.x0, -0.024, 0.15, 0.95, 0.13, 0.016, f.body);
  spike(B.x0, -0.022, 0.19, 0.55, 0.07, 0.011, f.edge, 0.5);
  spike(B.x1, -0.026, 0.355, 0.75, 0.11, 0.014, f.body);
  spike(B.x2, 0.03, 0.262, -0.8, 0.095, 0.013, f.body);
  spike(B.x2, 0.03, 0.47, -0.6, 0.065, 0.01, f.edge, 0.4);
  spike(B.x3, 0.012, 0.012, -0.35, 0.08, 0.012, f.edge, 0.9);
  spike(B.x3, -0.01, 0.012, 0.4, 0.066, 0.011, f.body, -0.9);
  // guard: icicles pointing out and down
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.guardA : B.guardB;
    k.put(crystal(4, 0.016, 0.088), xf(s * 0.028, -0.006, 0, 0, 0.6, -s * 1.85), f.steel, bone).put(
      crystal(4, 0.01, 0.052),
      xf(s * 0.04, -0.002, 0, 0, 0.6, -s * 1.15),
      f.edge,
      bone,
      { inkW: 0.8 },
    );
  }
  return {
    parts: k.b,
    pivots: pivots(sec, [
      [-0.024, 0.16, 0],
      [-0.026, 0.35, 0],
      [0.03, 0.3, 0],
      [0, 0.012, 0],
    ]),
    idle: [],
  };
}

// ----- celestial -----------------------------------------------------------------------------

function formCelestial(k: Kit): SwordBuild {
  const f = SWORD_FORM_LOOKS.celestial;
  const L: BladeLook = {
    flat: f.steel,
    bevel: f.edge,
    fuller: f.core,
    spine: f.body,
    cap: f.core,
    fullerGlow: 2.6,
    bevelGlow: 0.5,
    capGlow: 2.8,
    ridge: 0.5,
    spineT: 0.25,
    fd: 0.4,
  };
  // a slender leaf: narrow waist, a swell two thirds of the way up, a long needle point
  const sec: Stn[][] = [
    [
      S(0, -0.015, 0.017, 0.0095, 0),
      S(0.045, -0.015, 0.017, 0.0095, 0),
      S(0.07, -0.02, 0.022, 0.008),
      S(0.21, -0.017, 0.019, 0.0075),
    ],
    [S(0.21, -0.017, 0.019, 0.0075), S(0.42, -0.018, 0.02, 0.0075)],
    [S(0.42, -0.018, 0.02, 0.0075), S(0.56, -0.023, 0.025, 0.0075), S(0.62, -0.022, 0.024, 0.0072)],
    [S(0.62, -0.022, 0.024, 0.0072), S(0.7, -0.015, 0.017, 0.0065, 0.2), S(0.84, 0.001, 0.001, 0, 0)],
  ];
  sec.forEach((st, i) => addBlade(k, st, B.blade0 + i, L));
  // a halo ring round the forte, with four beads
  k.put(new THREE.TorusGeometry(0.047, 0.0032, 4, 14), xf(0.001, 0.14, 0, Math.PI / 2), f.body, B.x0, {
    glow: 1.4,
    inkW: 0.7,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    k.put(
      new THREE.OctahedronGeometry(0.0075, 0),
      xf(0.001 + Math.cos(a) * 0.047, 0.14, Math.sin(a) * 0.047),
      f.core,
      B.x0,
      { glow: 2.2, noInk: true },
    );
  }
  // two wing blades floating beside the blade, and a star above the point
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.x1 : B.x2;
    k.put(
      slab(
        [
          [s * 0.04, 0.3],
          [s * 0.054, 0.4],
          [s * 0.047, 0.6],
          [s * 0.036, 0.46],
        ],
        0.005,
      ),
      null,
      f.body,
      bone,
      { glow: 0.5, inkW: 0.8 },
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [s * 0.042, 0.34],
            [s * 0.049, 0.41],
            [s * 0.046, 0.54],
            [s * 0.04, 0.45],
          ],
          z * 0.003,
        ),
        null,
        f.core,
        bone,
        { glow: 2.4, noInk: true },
      );
  }
  k.put(new THREE.OctahedronGeometry(0.014, 0), xf(0.001, 0.89, 0, 0, 0, 0, 0.8, 1.6, 0.8), f.core, B.x3, {
    glow: 2.6,
    inkW: 0.7,
  }).put(box(0.05, 0.004, 0.004), xf(0.001, 0.89, 0), f.core, B.x3, { glow: 2.6, noInk: true });
  // guard: wings, three feathers each, swept up and out
  for (const s of [1, -1] as const) {
    const bone = s > 0 ? B.guardA : B.guardB;
    k.put(
      slab(
        [
          [s * 0.028, -0.016],
          [s * 0.064, -0.014],
          [s * 0.104, 0.018],
          [s * 0.094, 0.02],
          [s * 0.108, 0.05],
          [s * 0.09, 0.044],
          [s * 0.094, 0.076],
          [s * 0.07, 0.05],
          [s * 0.052, 0.022],
          [s * 0.028, 0.002],
        ],
        0.011,
      ),
      null,
      f.metal,
      bone,
    );
    for (const z of [1, -1])
      k.put(
        inlay(
          [
            [s * 0.04, -0.008],
            [s * 0.064, -0.006],
            [s * 0.086, 0.014],
            [s * 0.066, 0.008],
            [s * 0.04, 0],
          ],
          z * 0.006,
        ),
        null,
        f.core,
        bone,
        { glow: 1.6, noInk: true },
      );
  }
  return {
    parts: k.b,
    pivots: pivots(sec, [
      [0.001, 0.14, 0],
      [0.045, 0.45, 0],
      [-0.045, 0.45, 0],
      [0.001, 0.89, 0],
    ]),
    idle: [
      { bone: B.x0, spin: 0.9, rate: 0, phase: 0 },
      { bone: B.x1, bob: [0.003, 0.008, 0], rate: 1.4, phase: 0 },
      { bone: B.x2, bob: [-0.003, 0.008, 0], rate: 1.4, phase: Math.PI },
      { bone: B.x3, spin: 1.6, bob: [0, 0.006, 0], rate: 1.1, phase: 0.8 },
    ],
  };
}

const FORMS: Record<SwordForm, (k: Kit) => SwordBuild> = {
  base: formBase,
  inferno: formInferno,
  void: formVoid,
  lightning: formLightning,
  frost: formFrost,
  celestial: formCelestial,
};

/**
 * Build the sword in one form. `skinned` binds every part to its bone (for `SwordRig`); without
 * it the result is a plain rigid mesh in the settled shape. `skin`: how the base form is worn.
 */
export function buildSwordForm(form: SwordForm, skinned = true, skin: SkinId | null = null): SwordBuild {
  const k = new Kit(skinned, null, new PartBuilder());
  if (form === 'base' && skin) {
    addHilt(k, true, false, fittings(skin));
    return formSkin(k, skin);
  }
  addHilt(k);
  return FORMS[form](k);
}

/** The base sword as one rigid piece (no bones). */
export function buildSword(): PartBuilder {
  return buildSwordForm('base', false).parts;
}

/**
 * The back scabbard with the hilt sticking out of it (for the third-person runner). The mouth is
 * at the origin, the scabbard runs down -Y, the hilt rises out of it up +Y.
 */
export function buildSheathed(): PartBuilder {
  const o = SWORD;
  const k = new Kit(false);
  // the scabbard: a lacquered hexagonal body that follows the blade's faint curve
  const bend = (y: number) => 0.018 * (y / 0.82) * (y / 0.82);
  const hex = (y: number, w: number, t: number): P3[] => {
    const x = bend(y);
    return [
      [x - w / 2, y, 0],
      [x - w * 0.3, y, t / 2],
      [x + w * 0.3, y, t / 2],
      [x + w / 2, y, 0],
      [x + w * 0.3, y, -t / 2],
      [x - w * 0.3, y, -t / 2],
    ];
  };
  const R = B.root;
  k.put(
    loft(
      [hex(-0.03, 0.072, 0.03), hex(-0.3, 0.07, 0.029), hex(-0.56, 0.066, 0.028), hex(-0.79, 0.058, 0.026)],
      {
        capStart: true,
        capEnd: true,
      },
    ),
    null,
    o.lacquer,
    R,
  )
    // mouth collar and chape in brass
    .put(loft([hex(-0.034, 0.08, 0.036), hex(0.004, 0.08, 0.036)], { capEnd: true }), null, o.brass, R)
    .put(
      loft([hex(-0.87, 0.02, 0.012), hex(-0.84, 0.05, 0.026), hex(-0.775, 0.064, 0.031)], {
        capStart: true,
        capEnd: true,
      }),
      null,
      o.brass,
      R,
    )
    // two clasp bands
    .put(loft([hex(-0.315, 0.078, 0.035), hex(-0.285, 0.078, 0.035)]), null, o.guard, R)
    .put(loft([hex(-0.575, 0.074, 0.034), hex(-0.545, 0.074, 0.034)]), null, o.guard, R)
    // the cord knob and its wrap, in the accent colour
    .put(box(0.03, 0.036, 0.016), xf(bend(-0.13), -0.13, 0.02), o.guard, R)
    .put(loft([hex(-0.175, 0.076, 0.034), hex(-0.155, 0.076, 0.034)]), null, o.edge, R, {
      accent: true,
      noInk: true,
    })
    .put(loft([hex(-0.11, 0.076, 0.034), hex(-0.09, 0.076, 0.034)]), null, o.edge, R, {
      accent: true,
      noInk: true,
    })
    // a channel of light down the outer face
    .put(box(0.008, 0.34, 0.004), xf(bend(-0.43) + 0.004, -0.43, 0.0145), o.edge, R, {
      glow: 1,
      noInk: true,
    });
  // the hilt rises out of the mouth: flip it so the grip points up
  const h = new Kit(false, xf(0, 0, 0, 0, 0, Math.PI), k.b);
  addHilt(h, false, true);
  addBaseGuard(h);
  return k.b;
}

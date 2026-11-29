/**
 * Sable's figure: a runner of the same class as Kite (character/Runner.ts: lathed anatomy, flat
 * layered plates, the ink hull) and plainly not Kite. Where Kite is navy and cream with an orange
 * light, a short jacket, a scarf and a sword on the back, Sable is plum-black and bronze with the
 * Still's violet light: a long split coat to the calves, crimson-lined, that streams behind her; a
 * mantle over the RIGHT shoulder (Kite's pauldron is on the left); ash-pale hair cropped short with
 * one long braid; a bone-white half mask with a single lit slit; and her own blade, a long, slightly
 * curved single-edged sabre carried in the right hand, its edge lit violet, its scabbard at her left
 * hip.
 *
 * One skinned, inked geometry (one draw call): every piece follows one bone, posed by her view.
 * Model space: origin between the feet, +Y up, facing -Z, right hand at +X; rest pose standing
 * with the arms hanging.
 */
import * as THREE from 'three';
import { partGeometry, type P3 } from '../../render/convex';
import { lathe, PartBuilder, xf, type PartOpts } from '../../render/ink';
import { box, taper, triangles } from '../shapes';
import { barPart } from '../figures';

export interface SableBone {
  name: string;
  parent: number;
  p: P3;
}

export interface SableModel {
  geometry: THREE.BufferGeometry;
  bones: SableBone[];
  index: Record<string, number>;
  triangles: number;
}

/** Her palette: coat (plate), bronze (trim), under-layer (dark), violet light. */
// ch1-polish: the coat and under-layer a step lighter (0x45355a, 0x261d31 before): at duel range in
// the dusk she read as a dark hole; she is still the darkest figure in the square
export const SABLE_PALETTE = {
  plate: 0x6a5590,
  trim: 0xc39a58,
  dark: 0x33284a,
  light: 0xb07cff,
  stone: 0xc9bb9c,
};
const SKIN = 0xd3a58a,
  HAIR = 0xd8d2c8,
  MASK = 0xece6da,
  LINING = 0x8f2a3c,
  STEEL = 0x5c6070;

const COAT: PartOpts = { tone: 'sleeve' };
const BRONZE: PartOpts = { tone: 'trim', inkW: 0.8 };
const UNDER: PartOpts = { tone: 'glove' };
const LIT = (g: number): PartOpts => ({ glow: g, noInk: true });

class Build {
  readonly bones: SableBone[] = [];
  readonly index: Record<string, number> = {};
  private b = new PartBuilder();
  private cur = 0;
  bone(name: string, parent: string | null, p: P3) {
    this.index[name] = this.bones.length;
    this.bones.push({ name, parent: parent === null ? -1 : this.index[parent], p });
  }
  on(name: string) {
    this.cur = this.index[name];
    return this;
  }
  /** A piece in model space at rest, following the current bone. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4 | null, color: number, o: PartOpts = {}) {
    const bone = this.cur;
    this.b.add(geo, m, color, {
      ...o,
      skin: (_x, _y, _z, out) => {
        out[0] = bone;
        out[1] = 1;
      },
    });
    return this;
  }
  build(ink: number) {
    return this.b.build(ink);
  }
}

export function buildSable(): SableModel {
  const s = new Build();
  // ----- bones -----------------------------------------------------------------------------------
  s.bone('root', null, [0, 0, 0]);
  s.bone('hips', 'root', [0, 0.97, 0]);
  s.bone('chest', 'hips', [0, 1.1, 0]);
  s.bone('neck', 'chest', [0, 1.5, 0]);
  s.bone('head', 'neck', [0, 1.58, 0]);
  s.bone('braid', 'head', [0, 1.72, 0.1]);
  s.bone('braid2', 'braid', [0, 1.5, 0.16]);
  s.bone('mantle', 'chest', [0.17, 1.47, 0.02]);
  for (const [sd, sx] of [
    ['R', 1],
    ['L', -1],
  ] as const) {
    s.bone('armU' + sd, 'chest', [sx * 0.2, 1.44, 0]);
    s.bone('armF' + sd, 'armU' + sd, [sx * 0.22, 1.15, 0]);
    s.bone('hand' + sd, 'armF' + sd, [sx * 0.23, 0.9, 0]);
    s.bone('thigh' + sd, 'hips', [sx * 0.1, 0.93, 0]);
    s.bone('shin' + sd, 'thigh' + sd, [sx * 0.11, 0.52, 0]);
    s.bone('foot' + sd, 'shin' + sd, [sx * 0.11, 0.09, 0]);
  }
  s.bone('blade', 'handR', [0.23, 0.84, 0]);
  // the coat: two long tails behind, a shorter panel each side in front
  s.bone('tailL1', 'hips', [-0.09, 1.0, 0.13]);
  s.bone('tailL2', 'tailL1', [-0.1, 0.64, 0.15]);
  s.bone('tailR1', 'hips', [0.09, 1.0, 0.13]);
  s.bone('tailR2', 'tailR1', [0.1, 0.64, 0.15]);
  s.bone('flapL', 'hips', [-0.16, 1.0, -0.07]);
  s.bone('flapR', 'hips', [0.16, 1.0, -0.07]);

  // ----- hips and legs ---------------------------------------------------------------------------
  s.on('hips')
    .add(
      lathe(
        [
          [0.135, -0.1],
          [0.165, -0.02],
          [0.16, 0.07],
          [0.13, 0.12],
          [0, 0.12],
        ],
        8,
        1.1,
        0.8,
      ),
      xf(0, 0.97),
      SABLE_PALETTE.dark,
      UNDER,
    )
    .add(
      lathe(
        [
          [0.168, 0.05],
          [0.172, 0.1],
        ],
        8,
        1.12,
        0.82,
      ),
      xf(0, 0.97),
      0,
      { ...BRONZE, noInk: true },
    )
    .add(box(0.05, 0.05, 0.02), xf(0, 1.045, -0.15, 0, 0, Math.PI / 4), 0, LIT(1.1))
    // the scabbard at her left hip
    .add(
      partGeometry(
        barPart([-0.2, 0.98, 0.04], [-0.36, 0.2, 0.3], 0.05, 0.07, 0, undefined, undefined, 0.04, 0.05),
      ),
      null,
      SABLE_PALETTE.dark,
      UNDER,
    )
    .add(box(0.07, 0.06, 0.09), xf(-0.21, 0.96, 0.05, 0.3), 0, BRONZE);
  for (const [sd, sx] of [
    ['R', 1],
    ['L', -1],
  ] as const) {
    s.on('thigh' + sd)
      .add(
        lathe(
          [
            [0.075, -0.41],
            [0.085, -0.28],
            [0.09, -0.1],
            [0.075, 0],
          ],
          7,
          1,
          1,
        ),
        xf(sx * 0.1, 0.93),
        SABLE_PALETTE.dark,
        UNDER,
      )
      .add(taper(0.1, 0.03, 0.12, 0.03, 0.2), xf(sx * 0.105, 0.72, -0.085), 0, BRONZE);
    s.on('shin' + sd)
      .add(
        lathe(
          [
            [0.05, -0.43],
            [0.065, -0.3],
            [0.075, -0.08],
            [0.06, 0.02],
          ],
          7,
          1,
          1,
        ),
        xf(sx * 0.11, 0.52),
        SABLE_PALETTE.dark,
        UNDER,
      )
      // tall boots, bronze-capped knees
      .add(
        lathe(
          [
            [0.072, -0.42],
            [0.08, -0.2],
            [0.078, -0.04],
          ],
          7,
          1.05,
          1.1,
        ),
        xf(sx * 0.11, 0.52),
        SABLE_PALETTE.plate,
        COAT,
      )
      .add(box(0.1, 0.09, 0.05), xf(sx * 0.11, 0.53, -0.07), 0, BRONZE);
    s.on('foot' + sd)
      .add(taper(0.1, 0.22, 0.08, 0.16, 0.09), xf(sx * 0.11, 0.045, -0.05), SABLE_PALETTE.plate, COAT)
      .add(box(0.1, 0.02, 0.24), xf(sx * 0.11, 0.005, -0.05), 0, { ...UNDER, noInk: true });
  }

  // ----- chest, mantle, head ---------------------------------------------------------------------
  s.on('chest')
    .add(
      lathe(
        [
          [0.14, 0],
          [0.155, 0.12],
          [0.18, 0.26],
          [0.2, 0.34],
          [0.17, 0.4],
          [0.09, 0.44],
          [0, 0.45],
        ],
        8,
        1.1,
        0.66,
      ),
      xf(0, 1.06),
      SABLE_PALETTE.plate,
      COAT,
    )
    // the coat's lapels, crimson-lined, crossing high
    .add(taper(0.12, 0.02, 0.16, 0.02, 0.3), xf(0.06, 1.3, -0.12, -0.1, 0, -0.35), LINING)
    .add(taper(0.12, 0.02, 0.16, 0.02, 0.3), xf(-0.06, 1.3, -0.12, -0.1, 0, 0.35), SABLE_PALETTE.plate, COAT)
    .add(box(0.012, 0.22, 0.01), xf(0.02, 1.3, -0.135, -0.1, 0, -0.35), 0, LIT(0.9))
    // a high collar, open in front
    .add(
      lathe(
        [
          [0.085, 1.44],
          [0.12, 1.5],
          [0.12, 1.6],
          [0.1, 1.63],
        ],
        7,
        1,
        0.95,
        2.2,
        5.0,
      ),
      null,
      SABLE_PALETTE.plate,
      COAT,
    )
    // the strap of the scabbard belt across the back
    .add(box(0.045, 0.42, 0.012), xf(-0.02, 1.25, 0.13, 0.06, 0, -0.6), 0, { ...UNDER, noInk: true });
  s.on('mantle')
    .add(taper(0.24, 0.16, 0.13, 0.12, 0.34), xf(0.21, 1.33, 0.02, 0, 0, -0.18), SABLE_PALETTE.plate, COAT)
    .add(taper(0.25, 0.02, 0.15, 0.02, 0.36), xf(0.215, 1.32, 0.09, 0.05, 0, -0.18), LINING)
    .add(box(0.2, 0.025, 0.12), xf(0.2, 1.47, 0.02, 0, 0, -0.2), 0, BRONZE);
  s.on('neck').add(
    lathe(
      [
        [0.045, 0],
        [0.05, 0.08],
      ],
      6,
      1,
      1,
    ),
    xf(0, 1.5),
    SKIN,
  );
  s.on('head')
    .add(
      lathe(
        [
          [0.05, -0.04],
          [0.095, 0.03],
          [0.102, 0.1],
          [0.088, 0.17],
          [0.04, 0.205],
          [0, 0.21],
        ],
        7,
        1,
        1.05,
      ),
      xf(0, 1.58),
      SKIN,
    )
    // cropped ash hair, swept back
    .add(
      lathe(
        [
          [0.102, 0.06],
          [0.11, 0.13],
          [0.095, 0.19],
          [0.05, 0.225],
          [0, 0.23],
        ],
        7,
        1.04,
        1.12,
        1.9,
        5.4,
      ),
      xf(0, 1.58, 0.01),
      HAIR,
    )
    .add(taper(0.16, 0.05, 0.06, 0.03, 0.14), xf(0.03, 1.79, 0.05, -0.9, 0, -0.2), HAIR)
    // the half mask: forehead to cheekbones, one lit slit
    .add(
      lathe(
        [
          [0.104, 0.07],
          [0.108, 0.12],
          [0.1, 0.16],
        ],
        7,
        1.02,
        1.07,
        -1.3,
        2.6,
      ),
      xf(0, 1.58),
      MASK,
      { inkW: 0.7 },
    )
    .add(box(0.11, 0.012, 0.01), xf(0, 1.705, -0.107), 0, LIT(1.4));
  s.on('braid').add(taper(0.05, 0.05, 0.035, 0.035, 0.22), xf(0, 1.61, 0.13, 0.25), HAIR);
  s.on('braid2')
    .add(taper(0.035, 0.035, 0.02, 0.02, 0.2), xf(0, 1.4, 0.18, 0.15), HAIR)
    .add(box(0.022, 0.03, 0.022), xf(0, 1.29, 0.2), 0, BRONZE);

  // ----- arms, hands, the blade ------------------------------------------------------------------
  for (const [sd, sx] of [
    ['R', 1],
    ['L', -1],
  ] as const) {
    s.on('armU' + sd).add(
      lathe(
        [
          [0.05, -0.3],
          [0.058, -0.2],
          [0.062, -0.05],
          [0.05, 0.02],
        ],
        6,
        1,
        1,
      ),
      xf(sx * 0.2, 1.44),
      SABLE_PALETTE.plate,
      COAT,
    );
    if (sx < 0) s.add(box(0.07, 0.02, 0.07), xf(-0.21, 1.45, 0), 0, BRONZE);
    s.on('armF' + sd)
      .add(
        lathe(
          [
            [0.04, -0.26],
            [0.048, -0.14],
            [0.052, -0.02],
          ],
          6,
          1,
          1,
        ),
        xf(sx * 0.22, 1.15),
        SABLE_PALETTE.plate,
        COAT,
      )
      .add(
        lathe(
          [
            [0.054, -0.24],
            [0.058, -0.12],
          ],
          6,
          1,
          1,
        ),
        xf(sx * 0.22, 1.15),
        0,
        BRONZE,
      );
    s.on('hand' + sd).add(
      taper(0.065, 0.04, 0.06, 0.03, 0.1),
      xf(sx * 0.23, 0.85),
      SABLE_PALETTE.dark,
      UNDER,
    );
  }
  // the sabre: hilt in the right hand, the blade along -Y at rest (her view turns the hand)
  s.on('blade')
    .add(box(0.11, 0.015, 0.04), xf(0.23, 0.8, 0), 0, BRONZE)
    .add(box(0.018, 0.16, 0.02), xf(0.23, 0.9, 0), SABLE_PALETTE.dark, UNDER)
    .add(taper(0.05, 0.01, 0.022, 0.006, 1.02, 0.004, 0.012), xf(0.23, 0.28, 0, 0, 0, Math.PI), STEEL, {
      inkW: 0.6,
    })
    .add(box(0.006, 0.95, 0.004), xf(0.23, 0.3, -0.012), 0, LIT(1.3));

  // ----- the coat ---------------------------------------------------------------------------------
  for (const [sd, sx] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    s.on('tail' + sd + '1')
      .add(taper(0.25, 0.025, 0.22, 0.025, 0.38, 0, 0), xf(sx * 0.11, 0.82, 0.14), SABLE_PALETTE.plate, COAT)
      .add(taper(0.24, 0.012, 0.21, 0.012, 0.37), xf(sx * 0.11, 0.82, 0.122), LINING, { noInk: true });
    s.on('tail' + sd + '2')
      .add(
        taper(0.22, 0.025, 0.2, 0.022, 0.36, sx * 0.012, 0),
        xf(sx * 0.115, 0.46, 0.16),
        SABLE_PALETTE.plate,
        COAT,
      )
      .add(box(0.21, 0.025, 0.028), xf(sx * 0.115, 0.29, 0.16), 0, BRONZE)
      .add(box(0.2, 0.006, 0.006), xf(sx * 0.115, 0.31, 0.18), 0, LIT(0.7));
    s.on('flap' + sd).add(
      taper(0.15, 0.02, 0.13, 0.02, 0.46),
      xf(sx * 0.16, 0.78, -0.08, 0, 0, sx * 0.06),
      SABLE_PALETTE.plate,
      COAT,
    );
  }

  const geometry = s.build(0.011);
  return { geometry, bones: s.bones, index: s.index, triangles: triangles(geometry) };
}

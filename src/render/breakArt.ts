/**
 * The models of every destructible kind: what each one is built from.
 *
 * A kind is a list of convex parts (render/convex.ts) in its own frame: origin at the placement
 * point (the ground under it, or the centre for hanging kinds), facing -Z. Three lists:
 *
 *   cut     what comes apart when it breaks (the body of the object)
 *   remain  what stays standing afterwards (a plinth, a door frame, the cables a sign hung from)
 *   fine    small surface detail (bolts, straps, seams): drawn only near the camera and broken
 *           along with the body when the break is close enough to see it
 *
 * Colliders are not here (gameplay/breakables.ts): the models are drawn to fit those boxes.
 * The sentinel and training-target figures belong to the character layer and are left as they were.
 */
import * as THREE from 'three';
import type { BreakableKind } from '../levels/types';
import type { PartOpts } from './ink';
import { boxPart, prismPart, type ConvexPart } from './convex';

export interface KindArt {
  cut: ConvexPart[];
  remain: ConvexPart[];
  fine: ConvexPart[];
}

export interface ArtPalette {
  accent: number;
  glass: number;
}

const PI = Math.PI;

const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );

// ----- materials ---------------------------------------------------------------------------------
const WOOD = 0xc98b52,
  WOOD_L = 0xd9a268,
  WOOD_D = 0x8a5630,
  WOOD_DD = 0x5e3a20,
  WOOD_IN = 0xf0c690,
  INKY = 0x1b1d28,
  IRON = 0x34394a,
  IRON_L = 0x59617a,
  IRON_IN = 0x9aa3bd,
  STONE = 0xe9dfcc,
  STONE_D = 0xcfc2aa,
  STONE_DD = 0xa9997f,
  STONE_IN = 0xfff6e8,
  SLATE = 0x70789a,
  SLATE_D = 0x4a5068,
  SLATE_DD = 0x33384c,
  SLATE_IN = 0xc8d0ee,
  CLAY = 0xc9714a,
  CLAY_D = 0x9a4f33,
  CLAY_IN = 0xf0b592,
  HAZ = 0xc23a2c,
  HAZ_D = 0x8c2218,
  WARN = 0xffb347;

/** Options for a part that sits inside the silhouette (no outline hull: half the triangles). */
const FLAT: PartOpts = { noInk: true };
const glow = (g: number): PartOpts => ({ glow: g, noInk: true });

/** Build the parts of a kind in its local frame. `hang`: cable / chain length for hanging kinds. */
export function art(kind: BreakableKind, hang: number, palette: ArtPalette): KindArt {
  const cut: ConvexPart[] = [];
  const remain: ConvexPart[] = [];
  const fine: ConvexPart[] = [];
  const A = palette.accent;
  const G = palette.glass;
  switch (kind) {
    // ----- guardian figures: owned by the character layer, unchanged here ---------------------
    case 'target': {
      remain.push(boxPart(0.035, 0.74, 0.035, WOOD_D, m4(0, 0.74, 0.03)));
      remain.push(boxPart(0.22, 0.03, 0.22, INKY, m4(0, 0.03, 0.03)));
      const disc = (r: number, z: number, c: number, gl = 0) =>
        prismPart(
          18,
          r,
          0.018,
          c,
          m4(0, 1.45, z, PI / 2),
          gl ? { glow: gl, noInk: true } : undefined,
          WOOD_IN,
        );
      cut.push(disc(0.47, 0, 0xe9dcc4));
      cut.push(disc(0.36, -0.021, 0xd8402f));
      cut.push(disc(0.24, -0.026, 0xf2ead8));
      cut.push(disc(0.11, -0.031, A, 0.6));
      break;
    }
    case 'sentinel': {
      const S = 0x3a3f52,
        SI = 0x9098b8;
      remain.push(boxPart(0.36, 0.05, 0.24, INKY, m4(0, 0.05, 0)));
      for (const x of [-0.17, 0.17]) cut.push(boxPart(0.09, 0.38, 0.1, S, m4(x, 0.48, 0), undefined, SI));
      cut.push(prismPart(6, 0.24, 0.42, S, m4(0, 1.3, 0), undefined, SI, 0.34));
      for (const x of [-0.42, 0.42])
        cut.push(boxPart(0.12, 0.1, 0.14, 0x2a2e3e, m4(x, 1.66, 0), undefined, SI));
      cut.push(prismPart(4, 0.16, 0.16, S, m4(0, 1.95, 0), undefined, SI, 0.12, PI / 4));
      cut.push(boxPart(0.12, 0.025, 0.006, A, m4(0, 1.97, -0.15), { glow: 1.8, noInk: true }, A));
      cut.push(boxPart(0.05, 0.16, 0.006, A, m4(0, 1.3, -0.28), { glow: 0.8, noInk: true }, A));
      break;
    }

    // ----- rebuilt: timber ------------------------------------------------------------------------
    case 'barrier': {
      // a road barrier on two trestles: splayed legs, a spreader and a foot each (they stay standing)
      for (const x of [-0.82, 0.82]) {
        for (const s of [-1, 1])
          remain.push(boxPart(0.035, 0.6, 0.035, WOOD_D, m4(x, 0.58, s * 0.13, s * 0.22, 0, 0)));
        remain.push(boxPart(0.03, 0.025, 0.2, WOOD_DD, m4(x, 0.3, 0)));
        remain.push(boxPart(0.06, 0.02, 0.3, INKY, m4(x, 0.02, 0)));
      }
      // two broad boards and a top rail, each board a different plank
      cut.push(boxPart(0.93, 0.115, 0.028, WOOD, m4(0, 0.5, -0.03), undefined, WOOD_IN));
      cut.push(boxPart(0.95, 0.125, 0.028, 0xb5763f, m4(0, 0.82, -0.03, 0, 0, 0.012), undefined, WOOD_IN));
      cut.push(boxPart(0.9, 0.045, 0.04, WOOD_D, m4(0, 1.13, 0), undefined, WOOD_IN));
      // a brace across the back, and a warning lamp on the rail
      cut.push(boxPart(0.72, 0.035, 0.018, WOOD_DD, m4(0, 0.67, 0.035, 0, 0, 0.42), FLAT, WOOD_IN));
      cut.push(boxPart(0.045, 0.05, 0.045, IRON, m4(0.55, 1.22, 0), undefined, IRON_IN));
      cut.push(prismPart(6, 0.07, 0.06, A, m4(0.55, 1.33, 0), { glow: 1.5, noInk: true }, A, 0.045));
      // painted chevrons across the upper board
      for (const x of [-0.62, -0.21, 0.21, 0.62])
        cut.push(boxPart(0.11, 0.045, 0.004, A, m4(x, 0.82, -0.06, 0, 0, 0.7), glow(0.35), A));
      for (const x of [-0.8, 0.8])
        for (const y of [0.5, 0.82]) fine.push(boxPart(0.018, 0.018, 0.008, INKY, m4(x, y, -0.062), FLAT));
      break;
    }
    case 'crate': {
      // a shipping crate: a dark core, three boards a side, corner posts, a framed lid and base
      cut.push(boxPart(0.395, 0.4, 0.395, WOOD_DD, m4(0, 0.45, 0), undefined, WOOD_IN));
      for (let f = 0; f < 4; f++) {
        const ry = (f * PI) / 2;
        for (let i = 0; i < 3; i++)
          cut.push(
            boxPart(
              0.385,
              0.118,
              0.014,
              (i + f) % 2 ? WOOD : WOOD_L,
              m4(-Math.sin(ry) * 0.409, 0.19 + i * 0.26, -Math.cos(ry) * 0.409, 0, ry, 0),
              FLAT,
              WOOD_IN,
            ),
          );
      }
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        cut.push(boxPart(0.048, 0.45, 0.048, WOOD_D, m4(x * 0.4, 0.45, z * 0.4), undefined, WOOD_IN));
      cut.push(boxPart(0.45, 0.032, 0.45, WOOD_D, m4(0, 0.032, 0), undefined, WOOD_IN));
      cut.push(boxPart(0.45, 0.032, 0.45, WOOD_D, m4(0, 0.868, 0), undefined, WOOD_IN));
      // lid boards, and a brace across the front and the back
      for (const x of [-0.27, 0, 0.27])
        cut.push(boxPart(0.125, 0.01, 0.4, x ? WOOD : WOOD_L, m4(x, 0.905, 0), FLAT, WOOD_IN));
      for (const s of [-1, 1])
        cut.push(boxPart(0.5, 0.045, 0.012, WOOD_D, m4(0, 0.45, s * 0.428, 0, 0, s * 0.74), FLAT, WOOD_IN));
      cut.push(boxPart(0.11, 0.11, 0.004, A, m4(0.2, 0.3, -0.445, 0, 0, PI / 4), glow(0.25), A));
      // iron corner brackets and nail heads
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          for (const y of [0.06, 0.84])
            fine.push(boxPart(0.07, 0.05, 0.07, IRON, m4(x * 0.395, y, z * 0.395), FLAT, IRON_IN));
      break;
    }
    // ----- rebuilt: stone ---------------------------------------------------------------------------
    case 'column': {
      // a marble column: plinth, base moulding, a shaft of two drums, necking, capital and abacus
      remain.push(boxPart(0.36, 0.07, 0.36, STONE_D, m4(0, 0.07, 0)));
      remain.push(prismPart(10, 0.33, 0.035, STONE, m4(0, 0.175, 0), undefined, STONE_IN, 0.29));
      cut.push(prismPart(10, 0.265, 0.5, STONE, m4(0, 0.71, 0), undefined, STONE_IN, 0.25, PI / 10));
      cut.push(prismPart(10, 0.25, 0.42, 0xf2e8d6, m4(0, 1.63, 0), undefined, STONE_IN, 0.225, PI / 10));
      cut.push(prismPart(10, 0.275, 0.022, A, m4(0, 1.21, 0), glow(0.5), A, 0.275, PI / 10));
      cut.push(prismPart(10, 0.24, 0.03, STONE_D, m4(0, 2.08, 0), undefined, STONE_IN, 0.24, PI / 10));
      cut.push(prismPart(10, 0.235, 0.07, STONE, m4(0, 2.18, 0), undefined, STONE_IN, 0.33, PI / 10));
      cut.push(boxPart(0.34, 0.045, 0.34, STONE_D, m4(0, 2.295, 0), undefined, STONE_IN));
      // age: a chipped corner of the abacus, and flutes scored down the lower drum
      cut.push(boxPart(0.07, 0.05, 0.07, STONE_DD, m4(0.3, 2.3, -0.3, 0.3, 0.6, 0.2), FLAT, STONE_IN));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.3;
        fine.push(
          boxPart(
            0.012,
            0.4,
            0.006,
            STONE_DD,
            m4(Math.cos(a) * 0.262, 0.72, Math.sin(a) * 0.262, 0, -a + PI / 2, 0),
            FLAT,
          ),
        );
      }
      break;
    }
    case 'pillar': {
      // a tall slate pillar: stepped plinth, three drums with lit joints, a flared capital
      remain.push(boxPart(0.55, 0.08, 0.55, SLATE_DD, m4(0, 0.08, 0)));
      remain.push(boxPart(0.47, 0.06, 0.47, SLATE_D, m4(0, 0.22, 0)));
      cut.push(prismPart(8, 0.4, 0.5, SLATE, m4(0, 0.78, 0), undefined, SLATE_IN, 0.38, PI / 8));
      cut.push(prismPart(8, 0.38, 0.62, 0x7a82a4, m4(0, 1.93, 0), undefined, SLATE_IN, 0.36, PI / 8));
      cut.push(prismPart(8, 0.36, 0.5, SLATE, m4(0, 3.08, 0), undefined, SLATE_IN, 0.34, PI / 8));
      cut.push(prismPart(8, 0.405, 0.028, A, m4(0, 1.3, 0), glow(0.8), A, 0.405, PI / 8));
      cut.push(prismPart(8, 0.385, 0.028, A, m4(0, 2.57, 0), glow(0.8), A, 0.385, PI / 8));
      cut.push(prismPart(8, 0.35, 0.1, SLATE_D, m4(0, 3.69, 0), undefined, SLATE_IN, 0.5, PI / 8));
      cut.push(boxPart(0.52, 0.065, 0.52, SLATE_D, m4(0, 3.86, 0), undefined, SLATE_IN));
      cut.push(boxPart(0.4, 0.035, 0.4, SLATE_DD, m4(0, 3.96, 0), undefined, SLATE_IN));
      // damage: a bite out of the capital and a crack climbing the middle drum
      cut.push(boxPart(0.1, 0.07, 0.1, SLATE_DD, m4(-0.46, 3.86, -0.46, 0.2, 0.7, 0.3), FLAT, SLATE_IN));
      for (const [y, rz, x] of [
        [1.55, 0.5, -0.04],
        [1.85, -0.4, 0.02],
        [2.15, 0.35, -0.03],
      ])
        fine.push(boxPart(0.01, 0.19, 0.006, INKY, m4(x, y, -0.352, 0, 0, rz), FLAT));
      break;
    }
    case 'wall': {
      // a weak wall: small, weathered bricks in running bond (the walls that stay are big dressed
      // blocks), mortar gaps, two bricks already gone, and a crack with light behind it
      const tones = [0x8a90ae, 0x747c9c, 0x9a9db8, 0x666e90];
      const H = 0.32,
        rows = 5;
      // the bed the bricks sit in: dark mortar showing in every joint
      cut.push(boxPart(1.98, 1.58, 0.07, 0x23263a, m4(0, 1.6, 0.05), undefined, SLATE_IN));
      for (let r = 0; r < rows; r++) {
        const odd = r % 2 === 1;
        const xs = odd ? [-1.6, -0.8, 0, 0.8, 1.6] : [-1.5, -0.5, 0.5, 1.5];
        xs.forEach((x, i) => {
          if ((r === 3 && i === 1) || (r === 1 && i === 3)) return; // fallen out
          const hw = odd ? 0.375 : 0.475;
          cut.push(
            boxPart(
              hw,
              H - 0.025,
              0.13 + ((r * 3 + i) % 3) * 0.018,
              tones[(r * 2 + i * 3) % 4],
              m4(x, H + r * 2 * H, -0.02),
              undefined,
              SLATE_IN,
            ),
          );
        });
      }
      // the crack: a broken line down the face, a seam of light in it
      const crack: [number, number, number, number][] = [
        [-0.42, 2.75, 0.36, 0.5],
        [-0.16, 2.2, 0.34, -0.35],
        [-0.2, 1.62, 0.3, 0.3],
        [0.06, 1.1, 0.33, -0.55],
        [0.2, 0.52, 0.3, 0.2],
      ];
      for (const [x, y, h, rz] of crack) {
        cut.push(boxPart(0.05, h, 0.012, 0x10121a, m4(x, y, -0.2, 0, 0, rz), FLAT, A));
        cut.push(boxPart(0.016, h * 0.92, 0.006, A, m4(x, y, -0.214, 0, 0, rz), glow(1.3), A));
      }
      for (const [x, y, rz] of [
        [-0.75, 2.5, 1.1],
        [0.5, 1.45, -1.0],
        [-0.45, 0.85, 1.2],
      ])
        fine.push(boxPart(0.02, 0.2, 0.008, 0x10121a, m4(x, y, -0.198, 0, 0, rz), FLAT));
      // rubble already shed at its foot
      for (const [x, s, ry] of [
        [-1.3, 0.09, 0.4],
        [-0.9, 0.06, 1.1],
        [0.7, 0.08, 0.2],
        [1.25, 0.05, 0.8],
      ])
        fine.push(boxPart(s * 1.4, s, s, tones[1], m4(x, s, -0.38 - s, 0.2, ry, 0.1), FLAT));
      break;
    }
    // ----- rebuilt: steel ----------------------------------------------------------------------------
    case 'container': {
      // a steel container: corner castings, top and bottom rails, corrugated sides, doors with
      // locking bars on the front, fork pockets, a ridged roof
      const C = 0x3d6f8f,
        CD = 0x2b4f68,
        CI = 0x9fd4f2;
      cut.push(boxPart(0.77, 0.55, 0.57, C, m4(0, 0.6, 0), undefined, CI));
      for (const y of [0.045, 1.155]) {
        cut.push(boxPart(0.8, 0.045, 0.6, CD, m4(0, y, 0), undefined, CI));
      }
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          cut.push(boxPart(0.04, 0.6, 0.04, CD, m4(x * 0.765, 0.6, z * 0.565), undefined, CI));
      // corrugation on the two long sides (front is a long side at yaw 0) and the far end
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++)
          cut.push(boxPart(0.045, 0.5, 0.012, CD, m4(-0.62 + i * 0.25, 0.6, s * 0.582), FLAT, CI));
      for (let i = 0; i < 4; i++)
        cut.push(boxPart(0.012, 0.5, 0.045, CD, m4(0.782, 0.6, -0.39 + i * 0.26), FLAT, CI));
      // the door end (-X): two leaves, a seam, locking bars with handles, a lit lock plate
      cut.push(boxPart(0.01, 0.5, 0.012, INKY, m4(-0.782, 0.6, 0), FLAT, CI));
      for (const z of [-0.36, -0.14, 0.14, 0.36])
        cut.push(boxPart(0.014, 0.52, 0.014, IRON_L, m4(-0.792, 0.6, z), FLAT, IRON_IN));
      for (const z of [-0.25, 0.25])
        cut.push(boxPart(0.012, 0.022, 0.14, IRON_L, m4(-0.8, 0.52, z), FLAT, IRON_IN));
      cut.push(boxPart(0.008, 0.07, 0.07, A, m4(-0.8, 0.72, 0), glow(1.1), A));
      cut.push(boxPart(0.12, 0.12, 0.006, A, m4(0.42, 0.72, -0.597), glow(0.6), A));
      // roof ridges and fork pockets
      for (const x of [-0.5, 0, 0.5]) cut.push(boxPart(0.03, 0.012, 0.56, CD, m4(x, 1.21, 0), FLAT, CI));
      for (const x of [-0.35, 0.35])
        for (const s of [-1, 1]) fine.push(boxPart(0.12, 0.03, 0.008, INKY, m4(x, 0.045, s * 0.603), FLAT));
      for (const x of [-1, 1])
        for (const z of [-1, 1])
          for (const y of [0.05, 1.15])
            fine.push(boxPart(0.055, 0.055, 0.055, IRON, m4(x * 0.77, y, z * 0.57), FLAT, IRON_IN));
      break;
    }
    case 'sign': {
      // a hanging sign box: a framed housing, three rows of lettering strokes, a lit tab, end
      // caps and a mounting rail; the cables it hangs from stay behind
      cut.push(boxPart(0.72, 0.28, 0.05, 0x231c3e, m4(0, 0, 0), undefined, 0x5a4c8c));
      for (const y of [-0.3, 0.3])
        cut.push(boxPart(0.75, 0.025, 0.065, 0x3a2f66, m4(0, y, 0), undefined, 0x5a4c8c));
      for (const x of [-0.74, 0.74])
        cut.push(boxPart(0.025, 0.3, 0.065, 0x3a2f66, m4(x, 0, 0), undefined, 0x5a4c8c));
      for (const [y, w, x] of [
        [0.14, 0.26, -0.3],
        [0.14, 0.14, 0.2],
        [0, 0.36, -0.2],
        [-0.14, 0.16, -0.4],
        [-0.14, 0.24, 0.1],
      ] as const)
        cut.push(boxPart(w, 0.03, 0.006, A, m4(x, y, -0.056), glow(1.4), A));
      cut.push(boxPart(0.05, 0.2, 0.006, G, m4(0.6, 0, -0.056), glow(1.2), 0xffffff));
      cut.push(boxPart(0.66, 0.02, 0.03, IRON, m4(0, 0.345, 0), FLAT, IRON_IN));
      for (const x of [-0.6, 0.6]) {
        cut.push(boxPart(0.035, 0.03, 0.04, IRON_L, m4(x, 0.36, 0), FLAT, IRON_IN));
        remain.push(boxPart(0.012, hang / 2, 0.012, INKY, m4(x, 0.38 + hang / 2, 0)));
      }
      for (const x of [-0.45, 0, 0.45])
        fine.push(boxPart(0.02, 0.26, 0.012, 0x3a2f66, m4(x, 0, 0.056), FLAT));
      break;
    }
    case 'pylon': {
      // an energy pylon: a stepped hex base with three claws holding a tapered crystal and its tip
      remain.push(prismPart(6, 0.42, 0.05, 0x1c2a40, m4(0, 0.05, 0), undefined, undefined, 0.38));
      remain.push(prismPart(6, 0.3, 0.04, 0x26374f, m4(0, 0.14, 0), undefined, undefined, 0.26));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * PI * 2 + PI / 6;
        remain.push(
          boxPart(0.035, 0.17, 0.05, 0x1c2a40, m4(Math.cos(a) * 0.33, 0.3, Math.sin(a) * 0.33, 0, -a, 0.3)),
        );
      }
      cut.push(prismPart(6, 0.2, 0.16, G, m4(0, 0.36, 0), { glow: 0.35 }, 0xffffff, 0.3));
      cut.push(prismPart(6, 0.3, 0.5, G, m4(0, 1.02, 0), { glow: 0.35 }, 0xffffff, 0.2));
      cut.push(prismPart(6, 0.2, 0.14, G, m4(0, 1.66, 0), { glow: 0.5 }, 0xffffff, 0.015));
      cut.push(prismPart(6, 0.292, 0.022, A, m4(0, 0.62, 0), glow(1.2), A, 0.28));
      cut.push(prismPart(6, 0.235, 0.022, A, m4(0, 1.26, 0), glow(1.2), A, 0.225));
      // a splinter of crystal growing beside it
      cut.push(prismPart(5, 0.07, 0.2, G, m4(0.3, 0.42, 0.14, 0.2, 0, -0.35), { glow: 0.4 }, 0xffffff, 0.01));
      break;
    }
    case 'lantern': {
      // Drift Lantern: a hot core in a hexagonal cage with a roof, rings and a pendant
      cut.push(prismPart(6, 0.02, 0.11, A, m4(0, -0.1, 0), glow(2), A, 0.19));
      cut.push(prismPart(6, 0.19, 0.11, A, m4(0, 0.12, 0), glow(2), A, 0.02));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        cut.push(
          boxPart(
            0.022,
            0.36,
            0.022,
            INKY,
            m4(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34),
            undefined,
            0x55607a,
          ),
        );
      }
      cut.push(prismPart(6, 0.4, 0.035, 0x2b3348, m4(0, 0.37, 0), undefined, 0x55607a, 0.36));
      cut.push(prismPart(6, 0.34, 0.07, 0x343d56, m4(0, 0.475, 0), undefined, 0x55607a, 0.1));
      cut.push(prismPart(4, 0.035, 0.05, A, m4(0, 0.59, 0), glow(1.2), A, 0.01));
      cut.push(prismPart(6, 0.2, 0.05, 0x2b3348, m4(0, -0.4, 0), undefined, 0x55607a, 0.38));
      cut.push(prismPart(4, 0.05, 0.08, A, m4(0, -0.54, 0), glow(1.4), A, 0.01));
      for (const y of [-0.16, 0.16])
        fine.push(prismPart(6, 0.365, 0.012, 0x55607a, m4(0, y, 0), FLAT, 0x55607a, 0.365));
      break;
    }

    // ----- unchanged kinds -----------------------------------------------------------------------
    case 'relic': {
      remain.push(prismPart(6, 0.36, 0.34, 0xcbb89e, m4(0, 0.34, 0), undefined, undefined, 0.3));
      remain.push(prismPart(6, 0.31, 0.02, A, m4(0, 0.69, 0), { glow: 0.8, noInk: true }, A, 0.31));
      cut.push(prismPart(4, 0.27, 0.68, 0xf0e6d6, m4(0, 1.75, 0), undefined, 0xfff4e0, 0.13, PI / 4));
      cut.push(boxPart(0.035, 0.42, 0.006, A, m4(0, 1.72, -0.21, -0.1), { glow: 1.4, noInk: true }, A));
      cut.push(prismPart(4, 0.14, 0.07, 0xe3b44a, m4(0, 2.48, 0), undefined, 0xffd77a, 0.02, PI / 4));
      break;
    }
    case 'panel': {
      cut.push(boxPart(0.74, 0.54, 0.018, G, m4(0, 0, 0), { glow: 0.12 }, 0xffffff));
      for (const y of [-0.57, 0.57])
        cut.push(boxPart(0.8, 0.035, 0.035, 0x2a2646, m4(0, y, 0), undefined, 0x6b6796));
      for (const x of [-0.77, 0.77])
        cut.push(boxPart(0.035, 0.54, 0.035, 0x2a2646, m4(x, 0, 0), undefined, 0x6b6796));
      cut.push(boxPart(0.6, 0.018, 0.006, A, m4(0, -0.46, -0.022), { glow: 1.1, noInk: true }, A));
      for (const x of [-0.6, 0.6])
        remain.push(boxPart(0.008, hang / 2, 0.008, INKY, m4(x, 0.6 + hang / 2, 0)));
      break;
    }
    case 'energy': {
      for (const x of [-1.24, 1.24]) {
        remain.push(prismPart(6, 0.1, 1.15, 0x24344d, m4(x, 1.15, 0), undefined, undefined, 0.08));
        remain.push(prismPart(6, 0.11, 0.05, A, m4(x, 2.32, 0), { glow: 1.4, noInk: true }, A, 0.06));
        remain.push(prismPart(6, 0.12, 0.04, A, m4(x, 0.08, 0), { glow: 0.8, noInk: true }, A));
      }
      break; // the membrane is its own shader quad
    }
    case 'prism': {
      cut.push(prismPart(5, 0.02, 0.26, G, m4(0, 1.08, 0), { glow: 0.45 }, 0xffffff, 0.32));
      cut.push(prismPart(5, 0.32, 0.3, G, m4(0, 1.64, 0), { glow: 0.45 }, 0xffffff, 0.02));
      cut.push(prismPart(10, 0.42, 0.02, A, m4(0, 1.36, 0), { glow: 1.6, noInk: true }, A, 0.42));
      break;
    }
    case 'bloom': {
      remain.push(prismPart(6, 0.16, 0.04, 0x1f2a3c, m4(0, 0.04, 0), undefined, undefined, 0.1));
      cut.push(prismPart(5, 0.04, 0.28, 0x2f6b55, m4(0, 0.33, 0), undefined, 0x88ffcc, 0.035));
      cut.push(prismPart(8, 0.15, 0.13, A, m4(0, 0.68, 0), { glow: 2.2, noInk: true }, A, 0.08));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2;
        cut.push(
          boxPart(
            0.11,
            0.025,
            0.24,
            G,
            m4(Math.cos(a) * 0.22, 0.66, Math.sin(a) * 0.22, 0.5, -a + PI / 2, 0),
            { glow: 0.6 },
            A,
          ),
        );
      }
      break;
    }
    case 'spindle': {
      remain.push(prismPart(6, 0.26, 0.05, 0x1c2232, m4(0, 0.05, 0), undefined, undefined, 0.2));
      cut.push(prismPart(4, 0.07, 1.0, 0x9aa6c4, m4(0, 1.12, 0), undefined, 0xe8f0ff, 0.04, PI / 4));
      for (const y of [0.55, 1.15, 1.75])
        cut.push(prismPart(8, 0.17, 0.035, A, m4(0, y, 0), { glow: 1.5, noInk: true }, A, 0.17));
      cut.push(prismPart(4, 0.11, 0.12, A, m4(0, 2.22, 0), { glow: 1.8, noInk: true }, A, 0.01, PI / 4));
      break;
    }
    case 'glass': {
      for (let ix = 0; ix < 3; ix++)
        for (let iy = 0; iy < 3; iy++)
          cut.push(
            boxPart(
              0.44,
              0.44,
              0.025,
              G,
              m4(-0.92 + ix * 0.92, 0.53 + iy * 0.92, 0),
              { glow: 0.18 },
              0xffffff,
            ),
          );
      for (const x of [-1.42, 1.42]) remain.push(boxPart(0.05, 1.45, 0.06, INKY, m4(x, 1.45, 0)));
      remain.push(boxPart(1.47, 0.05, 0.06, INKY, m4(0, 2.9, 0)));
      remain.push(boxPart(1.47, 0.05, 0.08, A, m4(0, 0.03, 0), { glow: 0.9, noInk: true }, A));
      break;
    }
    case 'core': {
      cut.push(prismPart(10, 0.3, 0.3, A, m4(0, 1.35, 0), { glow: 2.4, noInk: true }, A, 0.3));
      cut.push(prismPart(10, 0.2, 0.08, 0xffffff, m4(0, 1.69, 0), { glow: 2, noInk: true }, A, 0.05));
      cut.push(prismPart(10, 0.05, 0.08, 0xffffff, m4(0, 1.01, 0), { glow: 2, noInk: true }, A, 0.2));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + PI / 4;
        cut.push(
          boxPart(
            0.03,
            0.5,
            0.03,
            INKY,
            m4(Math.cos(a) * 0.42, 1.35, Math.sin(a) * 0.42),
            undefined,
            0x55607a,
          ),
        );
      }
      break;
    }
    case 'conduit': {
      remain.push(boxPart(0.08, 0.6, 0.08, INKY, m4(0, 0.6, 0)));
      cut.push(boxPart(0.3, 0.5, 0.2, 0x3a3f52, m4(0, 1.15, 0), undefined, 0x9098b8));
      cut.push(boxPart(0.2, 0.36, 0.01, A, m4(0, 1.15, -0.21), { glow: 1.8, noInk: true }, A));
      for (const y of [0.85, 1.45])
        cut.push(boxPart(0.32, 0.03, 0.22, A, m4(0, y, 0), { glow: 0.8, noInk: true }, A));
      break;
    }
    case 'chain': {
      for (let i = 0; i < 8; i++) {
        const y = -1.4 + i * 0.4;
        cut.push(
          boxPart(i % 2 ? 0.03 : 0.11, 0.17, i % 2 ? 0.11 : 0.03, 0x9aa6c4, m4(0, y, 0), undefined, 0xe8f0ff),
        );
      }
      cut.push(boxPart(0.06, 0.06, 0.06, A, m4(0, -1.62, 0), { glow: 1.5, noInk: true }, A));
      break;
    }
    case 'mote': {
      cut.push(prismPart(4, 0.01, 0.18, A, m4(0, 1.22, 0), { glow: 1.4, noInk: true }, A, 0.2, PI / 4));
      cut.push(prismPart(4, 0.2, 0.18, A, m4(0, 1.58, 0), { glow: 1.4, noInk: true }, A, 0.01, PI / 4));
      break;
    }
    case 'seal': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        cut.push(
          boxPart(
            0.27,
            0.06,
            0.08,
            0x2b2f44,
            m4(Math.cos(a) * 0.66, 1.45 + Math.sin(a) * 0.66, 0, 0, 0, a + PI / 2),
            undefined,
            0x8088aa,
          ),
        );
      }
      cut.push(prismPart(12, 0.56, 0.02, A, m4(0, 1.45, 0, PI / 2), { glow: 1.1, noInk: true }, A, 0.56));
      cut.push(
        prismPart(
          4,
          0.12,
          0.04,
          0xffffff,
          m4(0, 1.45, -0.04, PI / 2),
          { glow: 2.2, noInk: true },
          A,
          0.12,
          PI / 4,
        ),
      );
      break;
    }

    // ----- new: everyday destructibles -----------------------------------------------------------
    case 'barrel': {
      // a coopered barrel: bulging staves in two courses, three iron hoops, a sunk head and a bung
      cut.push(prismPart(10, 0.285, 0.26, WOOD, m4(0, 0.26, 0), undefined, WOOD_IN, 0.36));
      cut.push(prismPart(10, 0.36, 0.26, 0xbd8048, m4(0, 0.78, 0), undefined, WOOD_IN, 0.285));
      for (const [y, r] of [
        [0.13, 0.33],
        [0.52, 0.368],
        [0.91, 0.33],
      ])
        cut.push(prismPart(10, r, 0.028, IRON, m4(0, y, 0), FLAT, IRON_IN, r));
      cut.push(prismPart(10, 0.25, 0.012, WOOD_D, m4(0, 1.025, 0), FLAT, WOOD_IN, 0.25));
      cut.push(prismPart(6, 0.045, 0.02, WOOD_DD, m4(0.1, 1.05, 0.05), FLAT, WOOD_IN, 0.035));
      // stave seams scored down the bulge
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.2;
        fine.push(
          boxPart(
            0.008,
            0.2,
            0.005,
            WOOD_DD,
            m4(Math.cos(a) * 0.335, 0.3, Math.sin(a) * 0.335, 0, -a + PI / 2, 0),
            FLAT,
          ),
        );
        fine.push(
          boxPart(
            0.008,
            0.2,
            0.005,
            WOOD_DD,
            m4(Math.cos(a) * 0.335, 0.75, Math.sin(a) * 0.335, 0, -a + PI / 2, 0),
            FLAT,
          ),
        );
      }
      break;
    }
    case 'blastBarrel': {
      // a volatile drum: a red steel body with rolled ribs, a black warning band, a lit flame
      // mark on two sides and a glowing vent cap
      cut.push(prismPart(12, 0.335, 0.5, HAZ, m4(0, 0.5, 0), undefined, WARN, 0.335));
      for (const y of [0.03, 0.36, 0.7, 1.0])
        cut.push(prismPart(12, 0.355, 0.026, HAZ_D, m4(0, y, 0), FLAT, WARN, 0.355));
      cut.push(prismPart(12, 0.341, 0.085, INKY, m4(0, 0.53, 0), FLAT, WARN, 0.341));
      for (const s of [-1, 1]) {
        // the mark: a flame built from a diamond and a tongue
        cut.push(boxPart(0.075, 0.075, 0.004, WARN, m4(0, 0.53, s * 0.345, 0, 0, PI / 4), glow(1.6), WARN));
        cut.push(boxPart(0.03, 0.06, 0.004, 0xfff0c0, m4(0, 0.56, s * 0.35, 0, 0, 0.3), glow(2), WARN));
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        cut.push(
          boxPart(
            0.05,
            0.03,
            0.004,
            WARN,
            m4(Math.cos(a) * 0.343, 0.86, Math.sin(a) * 0.343, 0, -a + PI / 2, 0.7),
            glow(0.7),
            WARN,
          ),
        );
      }
      cut.push(prismPart(8, 0.27, 0.012, HAZ_D, m4(0, 1.022, 0), FLAT, WARN, 0.27));
      cut.push(prismPart(6, 0.06, 0.03, IRON, m4(0.12, 1.06, 0), FLAT, IRON_IN, 0.05));
      cut.push(prismPart(6, 0.035, 0.012, WARN, m4(0.12, 1.1, 0), glow(2.2), WARN, 0.02));
      break;
    }
    case 'bench': {
      // a street bench: two cast-iron ends (legs, armrest, foot), three seat slats and a raked back
      for (const x of [-0.76, 0.76]) {
        cut.push(boxPart(0.03, 0.22, 0.03, IRON, m4(x, 0.22, -0.2), undefined, IRON_IN));
        cut.push(boxPart(0.03, 0.42, 0.03, IRON, m4(x, 0.42, 0.2, -0.12), undefined, IRON_IN));
        cut.push(boxPart(0.035, 0.02, 0.27, IRON, m4(x, 0.03, 0), FLAT, IRON_IN));
        cut.push(boxPart(0.035, 0.022, 0.24, IRON_L, m4(x, 0.62, -0.02, 0.06), undefined, IRON_IN));
        cut.push(boxPart(0.02, 0.09, 0.02, IRON, m4(x, 0.53, -0.2), FLAT, IRON_IN));
      }
      for (const [z, c] of [
        [-0.17, WOOD],
        [-0.02, WOOD_L],
        [0.13, WOOD],
      ] as const)
        cut.push(boxPart(0.84, 0.022, 0.068, c, m4(0, 0.45, z), undefined, WOOD_IN));
      for (const [y, c] of [
        [0.62, WOOD_L],
        [0.78, WOOD],
      ] as const)
        cut.push(
          boxPart(0.84, 0.062, 0.02, c, m4(0, y, 0.225 + (y - 0.6) * 0.12, -0.12), undefined, WOOD_IN),
        );
      cut.push(boxPart(0.74, 0.02, 0.02, IRON, m4(0, 0.2, 0), FLAT, IRON_IN));
      for (const x of [-0.5, 0, 0.5])
        for (const z of [-0.17, -0.02, 0.13])
          fine.push(boxPart(0.012, 0.006, 0.012, INKY, m4(x, 0.474, z), FLAT));
      break;
    }
    case 'lamp': {
      // a street lamp: an octagonal stepped base (it stays), a tapered post with a collar and a
      // ladder bar, and a four-paned lantern under a peaked cap
      remain.push(prismPart(8, 0.2, 0.06, IRON, m4(0, 0.06, 0), undefined, IRON_IN, 0.18, PI / 8));
      remain.push(prismPart(8, 0.15, 0.1, IRON_L, m4(0, 0.22, 0), undefined, IRON_IN, 0.1, PI / 8));
      cut.push(prismPart(8, 0.075, 0.62, IRON, m4(0, 0.94, 0), undefined, IRON_IN, 0.06, PI / 8));
      cut.push(prismPart(8, 0.095, 0.035, IRON_L, m4(0, 1.58, 0), FLAT, IRON_IN, 0.095, PI / 8));
      cut.push(prismPart(8, 0.058, 0.6, IRON, m4(0, 2.2, 0), undefined, IRON_IN, 0.045, PI / 8));
      cut.push(boxPart(0.26, 0.018, 0.018, IRON_L, m4(0, 2.62, 0), undefined, IRON_IN));
      for (const x of [-0.26, 0.26])
        cut.push(boxPart(0.028, 0.028, 0.028, IRON_L, m4(x, 2.62, 0), FLAT, IRON_IN));
      // the lantern: a flared seat, a lit core behind four panes, corner bars, cap and finial
      cut.push(prismPart(4, 0.05, 0.05, IRON_L, m4(0, 2.85, 0), undefined, IRON_IN, 0.15, PI / 4));
      cut.push(prismPart(4, 0.105, 0.16, A, m4(0, 3.06, 0), glow(1.7), A, 0.14, PI / 4));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + PI / 4;
        cut.push(
          boxPart(
            0.014,
            0.17,
            0.014,
            IRON,
            m4(Math.cos(a) * 0.15, 3.06, Math.sin(a) * 0.15, 0, 0, 0),
            FLAT,
            IRON_IN,
          ),
        );
      }
      cut.push(prismPart(4, 0.24, 0.07, IRON, m4(0, 3.3, 0), undefined, IRON_IN, 0.05, PI / 4));
      cut.push(prismPart(4, 0.03, 0.06, IRON_L, m4(0, 3.43, 0), FLAT, IRON_IN, 0.004, PI / 4));
      break;
    }
    case 'fence': {
      // a run of picket fence: two capped posts, two rails, pickets of uneven height (one broken
      // short, one leaning)
      for (const x of [-0.98, 0.98]) {
        cut.push(boxPart(0.05, 0.6, 0.05, WOOD_D, m4(x, 0.6, 0), undefined, WOOD_IN));
        cut.push(prismPart(4, 0.085, 0.035, WOOD_DD, m4(x, 1.235, 0), FLAT, WOOD_IN, 0.02, PI / 4));
      }
      for (const y of [0.34, 0.86])
        cut.push(boxPart(0.95, 0.035, 0.018, WOOD_D, m4(0, y, 0.03), FLAT, WOOD_IN));
      const hs = [0.52, 0.56, 0.5, 0.34, 0.55, 0.51, 0.57];
      hs.forEach((h, i) => {
        const x = -0.72 + i * 0.24;
        const lean = i === 5 ? 0.16 : 0;
        cut.push(
          boxPart(
            0.075,
            h,
            0.014,
            i % 2 ? WOOD : WOOD_L,
            m4(x, 0.06 + h, -0.012, 0, 0, lean),
            undefined,
            WOOD_IN,
          ),
        );
        if (i !== 3)
          cut.push(
            prismPart(
              4,
              0.075,
              0.045,
              i % 2 ? WOOD : WOOD_L,
              m4(x - Math.sin(lean) * h, 0.105 + 2 * h, -0.012, 0, 0, lean),
              FLAT,
              WOOD_IN,
              0.004,
              PI / 4,
            ),
          );
      });
      for (let i = 0; i < 7; i++)
        for (const y of [0.34, 0.86])
          if (!(i === 3 && y > 0.5))
            fine.push(boxPart(0.01, 0.01, 0.004, INKY, m4(-0.72 + i * 0.24, y, -0.03), FLAT));
      break;
    }
    case 'urn': {
      // a fired clay urn: foot, a swelling body, shoulder, neck and lip, two handles, a painted band
      cut.push(prismPart(8, 0.15, 0.04, CLAY_D, m4(0, 0.04, 0), undefined, CLAY_IN, 0.11));
      cut.push(prismPart(10, 0.12, 0.2, CLAY, m4(0, 0.28, 0), undefined, CLAY_IN, 0.3));
      cut.push(prismPart(10, 0.3, 0.16, CLAY, m4(0, 0.64, 0), undefined, CLAY_IN, 0.15));
      cut.push(prismPart(8, 0.125, 0.08, CLAY_D, m4(0, 0.88, 0), undefined, CLAY_IN, 0.115));
      cut.push(prismPart(8, 0.14, 0.03, CLAY, m4(0, 0.99, 0), undefined, CLAY_IN, 0.18));
      cut.push(prismPart(8, 0.13, 0.008, 0x2a1a14, m4(0, 1.02, 0), FLAT, CLAY_IN, 0.13));
      for (const s of [-1, 1]) {
        cut.push(boxPart(0.02, 0.1, 0.03, CLAY_D, m4(s * 0.25, 0.8, 0, 0, 0, s * 0.5), undefined, CLAY_IN));
        cut.push(boxPart(0.05, 0.02, 0.03, CLAY_D, m4(s * 0.2, 0.92, 0), FLAT, CLAY_IN));
      }
      cut.push(prismPart(10, 0.304, 0.02, A, m4(0, 0.5, 0), glow(0.55), A, 0.304));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2;
        fine.push(
          boxPart(
            0.03,
            0.03,
            0.004,
            0x2a1a14,
            m4(Math.cos(a) * 0.27, 0.62, Math.sin(a) * 0.27, 0, -a + PI / 2, PI / 4),
            FLAT,
          ),
        );
      }
      break;
    }
    case 'window': {
      // a window standing in what is left of its wall: a stone sill course (it stays), a timber
      // frame with a mullion and two transoms, six panes, a lintel
      remain.push(boxPart(0.8, 0.11, 0.1, STONE_D, m4(0, 0.11, 0)));
      remain.push(boxPart(0.84, 0.025, 0.12, STONE, m4(0, 0.245, 0)));
      for (const x of [-0.68, 0.68])
        cut.push(boxPart(0.04, 0.9, 0.05, WOOD_D, m4(x, 1.17, 0), undefined, WOOD_IN));
      for (const y of [0.31, 2.03])
        cut.push(boxPart(0.72, 0.04, 0.05, WOOD_D, m4(0, y, 0), undefined, WOOD_IN));
      cut.push(boxPart(0.022, 0.82, 0.035, WOOD_DD, m4(0, 1.17, 0), FLAT, WOOD_IN));
      for (const y of [0.9, 1.46]) cut.push(boxPart(0.64, 0.022, 0.035, WOOD_DD, m4(0, y, 0), FLAT, WOOD_IN));
      for (const x of [-0.33, 0.33])
        for (const [y, h] of [
          [0.62, 0.26],
          [1.18, 0.26],
          [1.73, 0.25],
        ])
          cut.push(boxPart(0.3, h, 0.01, G, m4(x, y, 0), { glow: 0.16 }, 0xffffff));
      cut.push(boxPart(0.82, 0.06, 0.09, STONE, m4(0, 2.13, 0), undefined, STONE_IN));
      // a glint across two panes, a latch
      for (const [x, y] of [
        [-0.33, 1.2],
        [0.36, 1.7],
      ])
        fine.push(boxPart(0.012, 0.16, 0.003, 0xffffff, m4(x, y, -0.013, 0, 0, 0.6), glow(0.5)));
      fine.push(boxPart(0.02, 0.035, 0.012, IRON, m4(0, 1.17, -0.04), FLAT));
      break;
    }
    case 'door': {
      // a ledged-and-braced door in its frame: the frame and step stay, the leaf is five boards,
      // three ledges and a brace, strap hinges, a ring pull and a barred peep
      for (const x of [-0.63, 0.63]) remain.push(boxPart(0.06, 1.12, 0.09, SLATE_D, m4(x, 1.12, 0)));
      remain.push(boxPart(0.74, 0.07, 0.1, SLATE, m4(0, 2.3, 0)));
      remain.push(boxPart(0.72, 0.025, 0.14, SLATE_DD, m4(0, 0.025, 0)));
      for (let i = 0; i < 5; i++)
        cut.push(
          boxPart(
            0.108,
            1.07,
            0.022,
            i % 2 ? WOOD : 0xb97c45,
            m4(-0.44 + i * 0.22, 1.13, 0),
            undefined,
            WOOD_IN,
          ),
        );
      for (const y of [0.32, 1.13, 1.94])
        cut.push(boxPart(0.53, 0.05, 0.014, WOOD_D, m4(0, y, -0.034), FLAT, WOOD_IN));
      cut.push(boxPart(0.6, 0.04, 0.012, WOOD_D, m4(0, 0.72, -0.032, 0, 0, 0.62), FLAT, WOOD_IN));
      cut.push(boxPart(0.6, 0.04, 0.012, WOOD_D, m4(0, 1.54, -0.032, 0, 0, 0.62), FLAT, WOOD_IN));
      for (const y of [0.32, 1.94])
        cut.push(boxPart(0.2, 0.028, 0.008, IRON, m4(0.36, y, -0.05), FLAT, IRON_IN));
      // the plain side: two battens and a bolt
      for (const y of [0.5, 1.76])
        cut.push(boxPart(0.5, 0.04, 0.012, WOOD_D, m4(0, y, 0.032), FLAT, WOOD_IN));
      cut.push(boxPart(0.11, 0.022, 0.014, IRON, m4(0.36, 1.13, 0.036), FLAT, IRON_IN));
      cut.push(prismPart(8, 0.06, 0.008, IRON_L, m4(-0.38, 1.1, -0.05, PI / 2), FLAT, IRON_IN, 0.06));
      cut.push(boxPart(0.09, 0.07, 0.008, INKY, m4(0, 1.72, -0.026), FLAT, IRON_IN));
      for (const x of [-0.045, 0, 0.045])
        fine.push(boxPart(0.008, 0.07, 0.008, IRON_L, m4(x, 1.72, -0.036), FLAT));
      for (const y of [0.32, 1.13, 1.94])
        for (const x of [-0.44, -0.22, 0, 0.22, 0.44])
          fine.push(boxPart(0.012, 0.012, 0.005, INKY, m4(x, y, -0.05), FLAT));
      break;
    }
    case 'hangSign': {
      // a board sign on two chains: three boards in an iron band, a carved mark picked out in
      // light, links up to the bracket it hangs from
      for (const [y, c] of [
        [0.22, WOOD],
        [0, WOOD_L],
        [-0.22, WOOD],
      ] as const)
        cut.push(boxPart(0.58, 0.105, 0.03, c, m4(0, y, 0), undefined, WOOD_IN));
      for (const y of [-0.345, 0.345])
        cut.push(boxPart(0.62, 0.02, 0.04, IRON, m4(0, y, 0), undefined, IRON_IN));
      for (const x of [-0.6, 0.6]) cut.push(boxPart(0.02, 0.36, 0.04, IRON, m4(x, 0, 0), undefined, IRON_IN));
      // the mark: an arrowhead over a bar (both faces)
      for (const s of [-1, 1]) {
        cut.push(boxPart(0.2, 0.035, 0.004, A, m4(-0.1, 0.07, s * 0.034, 0, 0, 0.6), glow(1.1), A));
        cut.push(boxPart(0.2, 0.035, 0.004, A, m4(0.1, 0.07, s * 0.034, 0, 0, -0.6), glow(1.1), A));
        cut.push(boxPart(0.3, 0.03, 0.004, A, m4(0, -0.17, s * 0.034), glow(1.1), A));
      }
      // chains: alternating links
      const n = Math.max(2, Math.round(hang / 0.22));
      for (const x of [-0.46, 0.46])
        for (let i = 0; i < n; i++) {
          const y = 0.37 + (i + 0.5) * (hang / n);
          cut.push(
            boxPart(
              i % 2 ? 0.012 : 0.035,
              (hang / n) * 0.56,
              i % 2 ? 0.035 : 0.012,
              IRON_L,
              m4(x, y, 0),
              FLAT,
              IRON_IN,
            ),
          );
        }
      // the bracket tears away with it
      cut.push(boxPart(0.6, 0.03, 0.03, IRON, m4(0, 0.4 + hang, 0), undefined, IRON_IN));
      for (const x of [-0.46, 0.46])
        cut.push(boxPart(0.03, 0.05, 0.05, IRON_L, m4(x, 0.37 + hang, 0), FLAT, IRON_IN));
      for (const x of [-0.52, 0.52])
        for (const y of [-0.3, 0.3]) fine.push(boxPart(0.015, 0.015, 0.006, INKY, m4(x, y, -0.034), FLAT));
      break;
    }
  }
  return { cut, remain, fine };
}

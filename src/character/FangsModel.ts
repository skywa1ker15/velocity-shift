/**
 * The Twin Fangs: two short blades made as a pair, in the sword's design language (the same steel,
 * white bevel, lacquered grip, brass collar and lit channel, the spine's stepped notch grown into a
 * hooked tooth) but clearly another weapon: a third of the sword's length, broad in the belly, the
 * point curving forward like a fang, a short swept guard, a wrapped hexagonal grip and a lit
 * pommel stone.
 *
 * ATTACHMENT FRAME (as the sword's): the origin is where the blade meets the guard, +Y runs up the
 * blade, +X is the cutting edge, the grip runs down -Y; the hand holds the hilt at y = FANG.grip.
 *
 * The pair: the right fang (`hand` 1) carries two chevrons on its forte and a gem in the accent's
 * glow; the left (`hand` -1) one chevron and a ring, and its tooth sits a little higher, so laid
 * across each other they read as one X. Built from code, inked and cel-shaded. Pure: no randomness.
 */
import type * as THREE from 'three';
import { PartBuilder, xf } from '../render/ink';
import { box, column, crystal, loft, slab, taper, type P3 } from './shapes';

export const FANG = {
  steel: 0x9fb0c6,
  edge: 0xf6f9ff,
  dark: 0x1a1e2b,
  guard: 0x2c3346,
  lacquer: 0x171b29,
  brass: 0xc9a25a,
  /** Blade length (to the point) and where the hand grips the hilt (fang-local y). */
  bladeLength: 0.425,
  grip: -0.068,
};

/** One cross-section: height, spine x, edge x, thickness. */
type Stn = [number, number, number, number];
const STATIONS: Stn[] = [
  [0.0, -0.017, 0.02, 0.0105],
  [0.05, -0.019, 0.026, 0.0102],
  [0.13, -0.02, 0.034, 0.0095],
  [0.21, -0.016, 0.04, 0.0086],
  [0.28, -0.007, 0.042, 0.0076],
  [0.34, 0.008, 0.041, 0.0062],
  [0.385, 0.024, 0.039, 0.0044],
  [FANG.bladeLength, 0.0385, 0.0395, 0.0012],
];

/** A section loop: spine top, ridge top, edge, ridge bottom, spine bottom. */
function ring([y, xs, xe, t]: Stn): P3[] {
  const h = t / 2;
  const r = xs + (xe - xs) * 0.55;
  return [
    [xs, y, h * 0.8],
    [r, y, h],
    [xe, y, 0],
    [r, y, -h],
    [xs, y, -h * 0.8],
  ];
}

/** One fang (geometry built and inked). `ink` is the outline thickness in metres. */
export function buildFang(hand: 1 | -1, ink: number, tint?: (c: number) => number): THREE.BufferGeometry {
  const b = new PartBuilder(tint);
  const rings = STATIONS.map(ring);
  // the blade: flats, a white bevel to the edge, the spine
  b.add(loft(rings, { edges: [0, 3] }), null, FANG.steel, { inkW: 0.9 });
  b.add(loft(rings, { edges: [1, 2] }), null, FANG.edge, { inkW: 0.9 });
  b.add(loft(rings, { edges: [4], capStart: true }), null, FANG.dark, { inkW: 0.9 });
  // the lit channel down the flat (it shows through both faces)
  b.add(box(0.0045, 0.19, 0.0112), xf(0.004, 0.13, 0, 0, 0, -0.03), FANG.dark, { glow: 1, noInk: true });
  b.add(box(0.0028, 0.08, 0.0094), xf(0.016, 0.285, 0, 0, 0, -0.22), FANG.dark, { glow: 0.8, noInk: true });
  // the tooth: the sword's spine notch grown into a hook (a little higher on the left fang)
  const ty = hand > 0 ? 0.06 : 0.085;
  b.add(
    slab(
      [
        [-0.016, ty],
        [-0.04, ty + 0.008],
        [-0.046, ty + 0.03],
        [-0.034, ty + 0.026],
        [-0.018, ty + 0.056],
      ],
      0.0075,
    ),
    null,
    FANG.dark,
    { inkW: 0.8 },
  );
  // chevrons on the forte (two on the right fang, one and a ring on the left)
  const chev = (y: number) => {
    for (const z of [0.0056, -0.0056]) {
      b.add(box(0.016, 0.0035, 0.0012), xf(-0.002, y, z, 0, 0, 0.55), FANG.edge, {
        accent: true,
        noInk: true,
      });
      b.add(box(0.016, 0.0035, 0.0012), xf(0.011, y, z, 0, 0, -0.55), FANG.edge, {
        accent: true,
        noInk: true,
      });
    }
  };
  chev(0.022);
  if (hand > 0) chev(0.038);
  else
    for (const z of [0.0056, -0.0056])
      b.add(
        column(6, [
          [0.0045, 0.0045, -0.0006],
          [0.0045, 0.0045, 0.0006],
        ]),
        xf(0.005, 0.042, z, Math.PI / 2),
        FANG.brass,
        {
          noInk: true,
        },
      );
  // collar and guard: a brass collar, a short guard swept forward on the edge side and down on the spine's
  b.add(box(0.044, 0.012, 0.016), xf(0.002, -0.004, 0), FANG.brass, { inkW: 0.7 });
  b.add(taper(0.02, 0.026, 0.016, 0.02, 0.07), xf(0.004, -0.014, 0, 0, 0, Math.PI / 2), FANG.guard, {
    inkW: 0.9,
  });
  b.add(
    slab(
      [
        [0.03, -0.022],
        [0.05, -0.012],
        [0.058, 0.012],
        [0.044, -0.004],
        [0.03, -0.008],
      ],
      0.012,
    ),
    null,
    FANG.guard,
    { inkW: 0.8 },
  );
  b.add(
    slab(
      [
        [-0.026, -0.006],
        [-0.04, -0.016],
        [-0.046, -0.04],
        [-0.034, -0.024],
        [-0.024, -0.02],
      ],
      0.011,
    ),
    null,
    FANG.guard,
    { inkW: 0.8 },
  );
  b.add(box(0.012, 0.006, 0.018), xf(0.045, -0.008, 0), FANG.guard, { accent: true, noInk: true });
  // the grip: lacquered hexagon under three wraps
  b.add(
    column(6, [
      [0.0135, 0.0115, -0.13],
      [0.015, 0.0125, -0.075],
      [0.013, 0.011, -0.022],
    ]),
    null,
    FANG.lacquer,
    { inkW: 0.8 },
  );
  for (const y of [-0.04, -0.068, -0.096])
    b.add(
      column(6, [
        [0.0158, 0.0134, y - 0.004],
        [0.0158, 0.0134, y + 0.004],
      ]),
      null,
      FANG.guard,
      {
        tone: 'trim',
        noInk: true,
      },
    );
  // the pommel: a brass cap holding a lit stone
  b.add(
    column(6, [
      [0.016, 0.014, -0.148],
      [0.018, 0.016, -0.138],
      [0.0145, 0.0125, -0.13],
    ]),
    null,
    FANG.brass,
    { inkW: 0.8 },
  );
  b.add(crystal(5, 0.009, 0.026, 0.45), xf(0, -0.146, 0, Math.PI), FANG.edge, { glow: 1.4, inkW: 0.6 });
  return b.build(ink);
}

/** The pair, right fang first. */
export function buildFangs(
  ink: number,
  tint?: (c: number) => number,
  tintLeft = tint,
): [THREE.BufferGeometry, THREE.BufferGeometry] {
  return [buildFang(1, ink, tint), buildFang(-1, ink, tintLeft)];
}

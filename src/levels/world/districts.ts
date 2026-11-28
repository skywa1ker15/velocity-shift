/**
 * Districts: the kinds of place a stretch of course can pass through.
 *
 * Every course used to be dressed by the same few calls (an avenue of columns and lintels, two
 * monoliths and a ring per section), so every level's second half looked alike whatever its
 * theme. A district is a recipe instead: what stands beside, below and above the line, how dense,
 * how far out, how tall, how regular. The composer (compose.ts) walks the line and chooses one
 * district per stretch from the level's own weighted mix, never the same twice running, so a
 * level reads as a journey through places rather than one template rearranged.
 *
 * Each district has a kit of structures. A structure is built in the local space of a point on the
 * line (x right, y up from the floor, z ahead) on one side, `lat` metres out, and is kept whole or
 * dropped whole by the dresser. All of it is decoration: no collision, nothing on a floor.
 */
import type { MatId } from '../types';
import type { Dresser } from './dresser';
import { choose, range, type Rng } from './pool';
import type { Frame } from './space';

export type DistrictId =
  | 'metropolis'
  | 'rooftops'
  | 'foundry'
  | 'drift'
  | 'colonnade'
  | 'canyon'
  | 'expanse'
  | 'scaffold'
  | 'ruins'
  | 'machine';

export const DISTRICT_IDS: readonly DistrictId[] = [
  'metropolis',
  'rooftops',
  'foundry',
  'drift',
  'colonnade',
  'canyon',
  'expanse',
  'scaffold',
  'ruins',
  'machine',
];

/** Builds one structure; returns whether it was kept. */
export type Build = (dr: Dresser, fr: Frame, rng: Rng, side: number, lat: number) => boolean;

export interface Structure {
  id: string;
  weight: number;
  /** Lateral distance band (m from the line). */
  lat: [number, number];
  build: Build;
}

export interface District {
  id: DistrictId;
  label: string;
  /** Structures per 10 m of line (both sides together). */
  density: [number, number];
  /** Length of one stretch of this district (m). */
  span: [number, number];
  /** How the sides are used: both, mostly one, or mirrored pairs (a passage). */
  sides: 'both' | 'one' | 'pair';
  kit: Structure[];
  /** Built once per stretch, over or across the line (a bridge, a gantry, an arch), if it fits. */
  feature?: Build;
  /** Material accents of the district (which tones dominate its silhouettes). */
  mats: { mass: MatId; trim: MatId; light: MatId };
}

const PI = Math.PI;

// ----- metropolis: a dense city of towers -------------------------------------------------------
const tower: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 7, 15),
    d = range(rng, 7, 16),
    H = range(rng, 10, 52);
  const x = side * (lat + w / 2);
  dr.begin(fr, 0, 0, range(rng, -4, 4), choose(rng, [0, 0, 0.12, -0.12]));
  const bottom = -60;
  dr.box(x, (H + bottom) / 2, 0, w, H - bottom, d, 'dark');
  // a setback crown and a lit cornice
  const cw = w * range(rng, 0.5, 0.8);
  const ch = range(rng, 3, 9);
  dr.box(x, H + ch / 2, 0, cw, ch, d * 0.7, 'alt');
  dr.box(x, H + 0.1, 0, w * 1.02, 0.25, d * 1.02, 'accent', { glow: 0.7 });
  // a lit seam down the face that looks at the line, and glazed panels beside it
  const face = x - side * (w / 2 + 0.06);
  dr.box(face, H * 0.45, 0, 0.12, H * 0.8, 0.35, 'accent', { glow: 0.9 });
  for (const zz of [-d * 0.28, d * 0.28]) dr.box(face, H * 0.55, zz, 0.1, H * 0.6, d * 0.2, 'glass');
  if (rng() < 0.4) {
    const ah = range(rng, 5, 12);
    dr.box(x, H + ch + ah / 2, 0, 0.25, ah, 0.25, 'dark');
    dr.orb(x, H + ch + ah, 0, 0.45, 'accent', { glow: 1 });
  }
  return dr.commit();
};
const skyline: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, 0, 0, range(rng, -10, 10));
  const n = 2 + Math.floor(rng() * 3);
  let x = side * lat;
  for (let i = 0; i < n; i++) {
    const w = range(rng, 12, 26),
      H = range(rng, 40, 130);
    dr.box(x + (side * w) / 2, H / 2 - 50, range(rng, -8, 8), w, H + 100, w * range(rng, 0.6, 1.2), 'dark');
    dr.box(x + (side * w) / 2, H - 50 + 0.3, 0, w * 0.4, 0.6, 2, 'accent', { glow: 1 });
    x += side * (w + range(rng, 4, 14));
  }
  return dr.commit();
};
const skybridge: Build = (dr, fr, rng) => {
  const y = range(rng, 13, 22),
    L = range(rng, 34, 52);
  dr.begin(fr, 0, 0, 0);
  dr.box(0, y, 0, L, 2.2, 4.2, 'alt');
  dr.box(0, y + 1.35, 0, L, 0.5, 4.6, 'dark');
  dr.box(0, y - 0.2, -2.15, L - 2, 1.1, 0.1, 'glass');
  dr.box(0, y - 1.15, 0, L - 4, 0.12, 0.4, 'accent', { glow: 1 });
  return dr.commit();
};

// ----- rooftops: the line runs at roof height ----------------------------------------------------
const roof: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 10, 22),
    d = range(rng, 12, 28),
    top = -range(rng, 1.5, 7);
  const x = side * (lat + w / 2);
  dr.begin(fr, 0, 0, range(rng, -4, 4), choose(rng, [0, 0, 0.08, -0.08]));
  dr.box(x, top - 30, 0, w, 60, d, 'dark');
  dr.box(x, top + 0.35, 0, w + 0.4, 0.7, d + 0.4, 'alt'); // parapet
  const k = rng();
  if (k < 0.4) {
    // a water tower on stilts
    const tx = x + range(rng, -w / 4, w / 4);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      dr.box(tx + a * 1.1, top + 2, b * 1.1, 0.2, 4, 0.2, 'dark');
    dr.pillar(tx, top + 5.4, 0, 1.6, 3.2, 'alt');
    dr.box(tx, top + 7.2, 0, 2.2, 0.4, 2.2, 'dark');
  } else if (k < 0.75) {
    // a billboard frame facing the line
    const bw = range(rng, 6, 10),
      bh = bw * 0.45;
    const bx = x - side * (w / 2 - 1);
    dr.box(bx, top + 2 + bh / 2, 0, 0.25, bh, bw, 'glass', { glow: 0.35 });
    dr.box(bx, top + 2 + bh + 0.2, 0, 0.35, 0.3, bw + 0.4, 'dark');
    for (const zz of [-bw / 3, bw / 3]) dr.box(bx + side * 0.3, top + 1.2, zz, 0.2, 2.4, 0.2, 'dark');
    dr.box(bx - side * 0.15, top + 2.1, 0, 0.08, 0.1, bw - 0.5, 'accent', { glow: 1 });
  } else {
    // air-handling boxes and a vent stack
    for (let i = 0; i < 3; i++)
      dr.box(
        x + range(rng, -w / 3, w / 3),
        top + 0.9,
        range(rng, -d / 3, d / 3),
        range(rng, 1.4, 3),
        1.8,
        range(rng, 1.4, 3),
        'base',
      );
    dr.pillar(x, top + 2.5, d / 4, 0.4, 5, 'dark');
  }
  return dr.commit();
};
const antennaMast: Build = (dr, fr, rng, side, lat) => {
  const h = range(rng, 14, 28);
  dr.begin(fr, side * lat, -range(rng, 2, 6), range(rng, -3, 3));
  dr.box(0, h / 2 - 20, 0, 0.6, h + 40, 0.6, 'dark');
  for (let y = 4; y < h; y += 5) dr.box(0, y, 0, 2.6 - y * 0.05, 0.12, 0.12, 'dark');
  dr.orb(0, h + 0.4, 0, 0.35, 'accent', { glow: 1.2 });
  return dr.commit();
};

// ----- foundry: industry ------------------------------------------------------------------------
const tank: Build = (dr, fr, rng, side, lat) => {
  const r = range(rng, 3, 6),
    h = range(rng, 8, 18);
  dr.begin(fr, side * (lat + r), -8, range(rng, -3, 3));
  dr.pillar(0, h / 2, 0, r, h, 'alt');
  dr.pillar(0, h + 0.3, 0, r * 0.85, 0.6, 'dark');
  dr.pillar(0, h * 0.62, 0, r + 0.08, 0.35, 'accent', { glow: 0.6 });
  dr.box(-side * r * 0.9, h / 2, 0, 0.3, h, 0.3, 'dark'); // ladder
  return dr.commit();
};
const stack: Build = (dr, fr, rng, side, lat) => {
  const r = range(rng, 1.2, 2.2),
    h = range(rng, 35, 70);
  dr.begin(fr, side * (lat + r), -30, range(rng, -4, 4));
  dr.pillar(0, h / 2, 0, r, h, 'dark');
  dr.pillar(0, h - 2.5, 0, r + 0.12, 0.6, 'accent', { glow: 0.8 });
  dr.pillar(0, h - 6, 0, r + 0.12, 0.6, 'alt');
  return dr.commit();
};
const pipeRun: Build = (dr, fr, rng, side, lat) => {
  const L = range(rng, 18, 34),
    n = 2 + Math.floor(rng() * 2);
  dr.begin(fr, side * lat, range(rng, -3, 2), L / 2);
  for (let i = 0; i < n; i++) {
    const s = range(rng, 0.6, 1.1);
    dr.box(side * i * 1.4, i * 0.5, 0, s, s, L, i % 2 ? 'alt' : 'dark');
  }
  dr.box(side * (n - 1) * 0.7, -0.6, 0, n * 1.4 + 0.4, 0.2, L - 1, 'accent', { glow: 0.5 });
  for (let z = -L / 2 + 2; z < L / 2; z += 8) dr.box(side * (n - 1) * 0.7, -7, z, n * 1.4, 12, 0.5, 'dark');
  return dr.commit();
};
const gantry: Build = (dr, fr, rng) => {
  const y = range(rng, 13, 18),
    half = range(rng, 14, 20);
  dr.begin(fr, 0, 0, 0);
  for (const sx of [-1, 1]) dr.box(sx * half, y / 2 - 15, 0, 1.4, y + 30, 1.4, 'dark');
  dr.box(0, y, 0, half * 2 + 2, 1.6, 1.8, 'alt');
  dr.box(0, y - 0.9, 0, half * 2, 0.12, 0.3, 'accent', { glow: 1 });
  // a trolley and a load hanging off it, well above head height
  const tx = range(rng, -half * 0.6, half * 0.6);
  dr.box(tx, y - 1.1, 0, 2.4, 0.8, 2.4, 'dark');
  dr.box(tx, y - 3, 0, 0.12, 3, 0.12, 'dark');
  dr.box(tx, y - 5, 0, 3, 1.4, 2, 'base');
  return dr.commit();
};

// ----- drift: surreal floating structures --------------------------------------------------------
const island: Build = (dr, fr, rng, side, lat) => {
  const r = range(rng, 4, 9);
  dr.begin(fr, side * (lat + r), range(rng, -8, 16), range(rng, -5, 5), rng() * PI);
  const tilt: [number, number, number] = [range(rng, -0.15, 0.15), 0, range(rng, -0.15, 0.15)];
  dr.box(0, 0, 0, r * 2, 1.2, r * 1.6, 'base', { rot: tilt });
  dr.box(0, -2, 0, r * 1.4, 2.8, r * 1.1, 'dark', { rot: tilt });
  dr.box(0, -5, 0, r * 0.7, 3.4, r * 0.6, 'dark', { rot: tilt });
  dr.shard(0, -8.5, 0, r * 0.5, 4, 'alt', { rot: tilt });
  if (rng() < 0.5) dr.box(r * 0.4, 2.2, 0, 1.6, 3.2, 1.6, 'alt', { rot: tilt });
  if (rng() < 0.35 && dr.canMove())
    dr.shard(-r * 0.5, 4, r * 0.2, 1.2, 2.4, 'glass', { bob: 0.6, glow: 0.4 });
  return dr.commit();
};
const hangingTower: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 6, 11),
    h = range(rng, 14, 30),
    y0 = range(rng, 12, 20);
  dr.begin(fr, side * (lat + w / 2), y0, range(rng, -4, 4), range(rng, -0.4, 0.4));
  // an upside-down building: its crown points at the ground
  dr.box(0, h / 2, 0, w, h, w * 0.8, 'dark');
  dr.box(0, -1.5, 0, w * 0.6, 3, w * 0.5, 'alt');
  dr.box(0, -3.4, 0, 0.3, 2.8, 0.3, 'dark');
  dr.orb(0, -5, 0, 0.5, 'accent', { glow: 1 });
  dr.box(-side * (w / 2 + 0.05), h * 0.5, 0, 0.1, h * 0.8, 0.35, 'accent', { glow: 0.8 });
  return dr.commit();
};
const shardCloud: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, side * lat, range(rng, 2, 14), 0);
  const n = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const s = range(rng, 0.8, 3.2);
    dr.shard(
      side * range(rng, 0, 10),
      range(rng, -4, 6),
      range(rng, -8, 8),
      s * 0.6,
      s * 1.6,
      i % 3 ? 'alt' : 'glass',
      {
        rot: [rng() * PI, rng() * PI, rng() * PI],
        glow: i % 3 ? 0 : 0.5,
      },
    );
  }
  return dr.commit();
};
const haloGate: Build = (dr, fr, rng) => {
  const R = range(rng, 10, 15);
  dr.begin(fr, 0, range(rng, 1, 4), 0);
  const spin: [number, number, number] | undefined = dr.canMove() ? [0, 0, 0.05] : undefined;
  dr.ring(0, 0, 0, R, range(rng, 0.35, 0.7), 'accent', { glow: 0.6, spin });
  return dr.commit();
};

// ----- colonnade: architecture in formation ------------------------------------------------------
const arcade: Build = (dr, fr, rng, side, lat) => {
  const n = 4 + Math.floor(rng() * 3),
    gap = range(rng, 5, 7),
    h = range(rng, 9, 14),
    r = range(rng, 0.6, 0.95);
  const L = (n - 1) * gap;
  dr.begin(fr, side * (lat + r), -0.5, L / 2);
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + i * gap;
    dr.pillar(0, h / 2, z, r, h, 'base');
    dr.box(0, 0.25, z, r * 3, 0.5, r * 3, 'alt');
    dr.box(0, h + 0.3, z, r * 3, 0.6, r * 3, 'alt');
  }
  dr.box(0, h + 1.1, 0, r * 3.4, 1, L + r * 3.4, 'base'); // entablature
  dr.box(0, h + 1.9, 0, r * 3.8, 0.5, L + r * 4.4, 'alt');
  dr.box(-side * r * 1.75, h + 0.9, 0, 0.06, 0.12, L, 'accent', { glow: 0.8 });
  dr.box(0, -30, 0, r * 4, 59, L + r * 4, 'dark'); // the plinth it stands on
  return dr.commit();
};
const ziggurat: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 24, 40),
    steps = 4 + Math.floor(rng() * 3);
  dr.begin(fr, side * (lat + w / 2), -range(rng, 10, 20), range(rng, -10, 10), rng() * 0.6);
  let y = 0;
  for (let i = 0; i < steps; i++) {
    const k = 1 - i / (steps + 0.5),
      h = range(rng, 3, 5);
    dr.box(0, y + h / 2, 0, w * k, h, w * k, i % 2 ? 'alt' : 'base');
    y += h;
  }
  dr.box(0, y + 0.2, 0, w * 0.18, 0.4, w * 0.18, 'accent', { glow: 1 });
  dr.box(0, -30, 0, w, 60, w, 'dark');
  return dr.commit();
};
const obelisk: Build = (dr, fr, rng, side, lat) => {
  const h = range(rng, 18, 40),
    w = range(rng, 1.6, 3);
  dr.begin(fr, side * (lat + w), -2, range(rng, -3, 3), rng() * 0.8);
  dr.box(0, h / 2, 0, w, h, w, 'base');
  dr.shard(0, h + w * 0.7, 0, w * 1.2, w * 1.6, 'accent', { glow: 0.8 });
  dr.box(0, 0.6, 0, w * 2.2, 1.2, w * 2.2, 'alt');
  dr.box(0, -20, 0, w * 2, 40, w * 2, 'dark');
  return dr.commit();
};
const grandArch: Build = (dr, fr, rng) => {
  const half = range(rng, 9, 13),
    h = range(rng, 13, 18);
  dr.begin(fr, 0, 0, 0);
  for (const sx of [-1, 1]) {
    dr.box(sx * half, h / 2 - 20, 0, 2.4, h + 40, 3, 'base');
    dr.box(sx * half, h + 0.4, 0, 3.2, 0.8, 3.6, 'alt');
  }
  dr.box(0, h + 1.6, 0, half * 2 + 4, 2.2, 3.4, 'base');
  dr.box(0, h + 3.1, 0, half * 2 + 6, 0.8, 4, 'alt');
  dr.box(0, h + 0.45, -1.75, half * 2 - 3, 0.1, 0.1, 'accent', { glow: 1 });
  dr.shard(0, h + 4.5, 0, 1.4, 2.4, 'accent', { glow: 0.9 });
  return dr.commit();
};

// ----- canyon: a narrow passage between walls ----------------------------------------------------
const cliff: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, side * lat, 0, 0);
  const n = 3 + Math.floor(rng() * 3);
  let z = -12;
  for (let i = 0; i < n; i++) {
    const L = range(rng, 6, 12),
      h = range(rng, 12, 38),
      w = range(rng, 8, 16),
      off = range(rng, 0, 5);
    dr.box(side * (off + w / 2), h / 2 - 30, z + L / 2, w, h + 60, L, i % 2 ? 'alt' : 'dark', {
      rot: [0, range(rng, -0.12, 0.12), 0],
    });
    // strata: a lighter ledge across the face
    dr.box(side * (off + 0.3), range(rng, 2, h * 0.6), z + L / 2, 0.8, 0.5, L * 0.9, 'base');
    z += L - 0.5;
  }
  return dr.commit();
};
const overhang: Build = (dr, fr, rng, side, lat) => {
  const y = range(rng, 14, 22),
    reach = range(rng, 6, 10);
  dr.begin(fr, side * lat, 0, range(rng, -4, 4));
  dr.box(side * 6, y / 2 - 25, 0, 12, y + 50, 10, 'dark');
  dr.box(side * (6 - reach / 2), y + 1.5, 0, 12 + reach, 3, 9, 'alt', { rot: [0, 0, side * 0.08] });
  dr.shard(side * (1 - reach / 2), y - 1.5, 0, 1.4, 3, 'dark', { rot: [PI, 0, 0] });
  return dr.commit();
};
const hoodoos: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, side * lat, -6, range(rng, -4, 4));
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const h = range(rng, 8, 24),
      r = range(rng, 1, 2.6);
    const x = side * range(rng, 0, 8),
      z = range(rng, -6, 6);
    dr.pillar(x, h / 2, z, r, h, i % 2 ? 'alt' : 'base');
    dr.box(x, h + 0.5, z, r * 2.6, 1, r * 2.4, 'dark', { rot: [0, rng(), 0] });
  }
  return dr.commit();
};
const rockArch: Build = (dr, fr, rng) => {
  const y = range(rng, 14, 20),
    half = range(rng, 11, 16);
  dr.begin(fr, 0, 0, 0);
  for (const sx of [-1, 1]) dr.box(sx * (half + 3), y / 2 - 20, 0, 8, y + 40, 9, 'dark');
  dr.box(0, y + 2, 0, half * 2 + 10, 4.5, 8, 'alt', { rot: [0, 0, range(rng, -0.05, 0.05)] });
  dr.box(0, y - 0.3, 0, half * 2 - 2, 0.12, 0.2, 'accent', { glow: 0.6 });
  return dr.commit();
};

// ----- expanse: open space, a few enormous silhouettes ------------------------------------------
const farMonolith: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 10, 26),
    h = range(rng, 60, 160);
  dr.begin(fr, side * (lat + w), -70, range(rng, -20, 20), rng() * PI);
  if (rng() < 0.5) dr.box(0, h / 2, 0, w, h, w * range(rng, 0.3, 1), 'dark');
  else dr.shard(0, h / 2, 0, w, h, 'dark');
  dr.box(0, h * 0.7, 0, w * 1.05, 0.6, 1, 'accent', { glow: 0.9 });
  return dr.commit();
};
const sheet: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 30, 70),
    d = range(rng, 30, 70);
  dr.begin(fr, side * (lat + w / 2), -range(rng, 22, 36), range(rng, -20, 20), rng());
  dr.box(0, 0, 0, w, 1.5, d, 'base');
  dr.box(0, -6, 0, w * 0.7, 10, d * 0.7, 'dark');
  dr.box(0, 0.8, 0, w * 0.9, 0.1, 0.3, 'accent', { glow: 0.6 });
  return dr.commit();
};

// ----- scaffold: verticality ----------------------------------------------------------------------
const scaffoldTower: Build = (dr, fr, rng, side, lat) => {
  const w = range(rng, 4, 7),
    h = range(rng, 18, 42),
    y0 = -25;
  dr.begin(fr, side * (lat + w / 2), y0, range(rng, -3, 3), rng() * 0.5);
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    dr.box((a * w) / 2, (h - y0) / 2, (b * w) / 2, 0.35, h - y0, 0.35, 'dark');
  for (let y = 4; y < h - y0; y += 6) {
    dr.box(0, y, -w / 2, w, 0.25, 0.25, 'alt');
    dr.box(0, y, w / 2, w, 0.25, 0.25, 'alt');
    dr.box(-w / 2, y, 0, 0.25, 0.25, w, 'alt');
    dr.box(w / 2, y, 0, 0.25, 0.25, w, 'alt');
    dr.box(0, y + 3, -w / 2, 0.2, 6.6, 0.2, 'dark', { rot: [0, 0, 0.75] });
  }
  dr.box(0, h - y0 + 0.2, 0, w + 1.5, 0.4, w + 1.5, 'base');
  dr.box(0, h - y0 + 0.5, 0, w * 0.6, 0.1, 0.15, 'accent', { glow: 1 });
  return dr.commit();
};
const crane: Build = (dr, fr, rng, side, lat) => {
  const h = range(rng, 30, 50),
    jib = range(rng, 18, 30);
  dr.begin(fr, side * lat, -20, range(rng, -6, 6));
  dr.box(0, (h + 20) / 2, 0, 1.6, h + 20, 1.6, 'dark');
  // the jib runs along the line, never over it
  dr.box(0, h + 21, jib / 3, 1, 1, jib, 'alt');
  dr.box(0, h + 21, -jib / 4, 2.4, 2.4, 3, 'dark');
  dr.box(0, h + 23, 0, 0.3, 4, 0.3, 'dark');
  dr.box(0, h + 14, jib * 0.7, 0.1, 13, 0.1, 'dark');
  dr.box(0, h + 7, jib * 0.7, 1.6, 1.2, 1.6, 'base');
  dr.orb(0, h + 25.2, 0, 0.35, 'accent', { glow: 1.2 });
  return dr.commit();
};
const walkway: Build = (dr, fr, rng) => {
  const y = range(rng, 12, 18),
    L = range(rng, 30, 44);
  dr.begin(fr, 0, 0, 0, range(rng, -0.5, 0.5));
  dr.box(0, y, 0, L, 0.4, 2.4, 'alt');
  for (const zz of [-1.2, 1.2]) dr.box(0, y + 0.6, zz, L, 0.1, 0.1, 'dark');
  dr.box(0, y - 0.25, 0, L - 1, 0.08, 0.3, 'accent', { glow: 0.9 });
  for (const sx of [-1, 1]) dr.box((sx * L) / 2, y / 2 - 15, 0, 0.6, y + 30, 0.6, 'dark');
  return dr.commit();
};

// ----- ruins: broken architecture -----------------------------------------------------------------
const brokenColumns: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, side * lat, -0.5, range(rng, -4, 4));
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const h = range(rng, 2, 9),
      r = range(rng, 0.6, 0.9),
      z = i * range(rng, 3.5, 5);
    dr.pillar(0, h / 2, z, r, h, 'base', { rot: [range(rng, -0.06, 0.06), 0, range(rng, -0.06, 0.06)] });
    dr.box(0, 0.3, z, r * 3, 0.6, r * 3, 'alt');
  }
  // one has fallen and lies on the plinth
  dr.pillar(side * 3, 0.9, n * 2, 0.75, 8, 'base', { rot: [0, rng(), PI / 2] });
  dr.box(side * 2, -20, n * 2, 9, 40, n * 5 + 4, 'dark');
  return dr.commit();
};
const tumbled: Build = (dr, fr, rng, side, lat) => {
  dr.begin(fr, side * lat, range(rng, -4, 4), 0);
  for (let i = 0; i < 4; i++) {
    const s = range(rng, 1.5, 4.5);
    dr.box(
      side * range(rng, 0, 7),
      range(rng, -1, 6),
      range(rng, -7, 7),
      s,
      s * range(rng, 0.6, 1.2),
      s,
      i % 2 ? 'alt' : 'base',
      {
        rot: [rng() * PI, rng() * PI, rng() * PI],
      },
    );
  }
  return dr.commit();
};
const halfArch: Build = (dr, fr, rng, side, lat) => {
  const h = range(rng, 9, 14);
  dr.begin(fr, side * (lat + 1.2), -1, range(rng, -3, 3));
  dr.box(0, h / 2 - 15, 0, 2.2, h + 30, 2.6, 'base');
  dr.box(-side * 3, h + 0.8, 0, 8.5, 1.6, 2.4, 'base', { rot: [0, 0, side * 0.22] });
  dr.box(-side * 6.4, h - 1.6, 0, 1.4, 1.1, 1.6, 'alt', { rot: [0.4, 0.3, 0.9] });
  return dr.commit();
};

// ----- machine: a working engine ------------------------------------------------------------------
const gear: Build = (dr, fr, rng, side, lat) => {
  const R = range(rng, 5, 10);
  dr.begin(fr, side * (lat + 1), range(rng, 2, 10), range(rng, -3, 3));
  const spin: [number, number, number] | undefined = dr.canMove()
    ? [0, 0, side * range(rng, 0.08, 0.2)]
    : undefined;
  // seen side-on as you pass: its axle points at the line
  dr.ring(0, 0, 0, R, R * 0.12, 'alt', { rot: [0, PI / 2, 0], spin });
  dr.orb(0, 0, 0, R * 0.25, 'accent', { glow: 0.8 });
  dr.box(side * 2, 0, 0, 4, 0.8, 0.8, 'dark');
  dr.box(side * 0.5, -R - 10, 0, 1.5, 20, 1.5, 'dark');
  return dr.commit();
};
const pistons: Build = (dr, fr, rng, side, lat) => {
  const n = 3 + Math.floor(rng() * 3),
    gap = range(rng, 3, 4.5);
  dr.begin(fr, side * lat, -6, 0);
  for (let i = 0; i < n; i++) {
    const h = range(rng, 5, 14);
    dr.box(side * 1.5, h / 2, i * gap, 2.4, h, 2.4, 'dark');
    dr.box(side * 1.5, h + 1.2, i * gap, 1, 2.4, 1, 'alt');
    dr.box(side * 0.25, h * 0.6, i * gap, 0.1, h * 0.5, 0.3, 'accent', { glow: 1 });
  }
  dr.box(side * 1.5, -0.5, ((n - 1) * gap) / 2, 3.4, 1, n * gap + 1, 'alt');
  return dr.commit();
};
const coreColumn: Build = (dr, fr, rng, side, lat) => {
  const h = range(rng, 18, 36),
    r = range(rng, 1.4, 2.6);
  dr.begin(fr, side * (lat + r), -14, range(rng, -4, 4));
  dr.pillar(0, h / 2, 0, r, h, 'dark');
  for (let y = 6; y < h; y += range(rng, 5, 8)) dr.pillar(0, y, 0, r + 0.12, 0.4, 'accent', { glow: 0.9 });
  dr.orb(0, h + r * 0.6, 0, r * 0.9, 'glass', { glow: 0.6 });
  return dr.commit();
};

// ----- the districts --------------------------------------------------------------------------------
export const DISTRICTS: Record<DistrictId, District> = {
  metropolis: {
    id: 'metropolis',
    label: 'dense city',
    density: [1.4, 2.2],
    span: [60, 110],
    sides: 'both',
    kit: [
      { id: 'tower', weight: 5, lat: [9, 22], build: tower },
      { id: 'skyline', weight: 1.5, lat: [35, 70], build: skyline },
      { id: 'mast', weight: 0.8, lat: [10, 18], build: antennaMast },
    ],
    feature: skybridge,
    mats: { mass: 'dark', trim: 'alt', light: 'accent' },
  },
  rooftops: {
    id: 'rooftops',
    label: 'rooftop run',
    density: [1, 1.6],
    span: [50, 90],
    sides: 'both',
    kit: [
      { id: 'roof', weight: 5, lat: [8, 16], build: roof },
      { id: 'mast', weight: 1.4, lat: [9, 20], build: antennaMast },
      { id: 'skyline', weight: 1, lat: [40, 80], build: skyline },
    ],
    mats: { mass: 'dark', trim: 'alt', light: 'glass' },
  },
  foundry: {
    id: 'foundry',
    label: 'industrial yard',
    density: [1, 1.7],
    span: [50, 90],
    sides: 'both',
    kit: [
      { id: 'tank', weight: 3, lat: [9, 18], build: tank },
      { id: 'stack', weight: 2, lat: [14, 34], build: stack },
      { id: 'pipes', weight: 2.5, lat: [8.5, 12], build: pipeRun },
    ],
    feature: gantry,
    mats: { mass: 'dark', trim: 'alt', light: 'accent' },
  },
  drift: {
    id: 'drift',
    label: 'floating fragments',
    density: [0.7, 1.3],
    span: [55, 100],
    sides: 'both',
    kit: [
      { id: 'island', weight: 4, lat: [10, 34], build: island },
      { id: 'hanging', weight: 2, lat: [10, 26], build: hangingTower },
      { id: 'shards', weight: 2.5, lat: [9, 20], build: shardCloud },
    ],
    feature: haloGate,
    mats: { mass: 'base', trim: 'alt', light: 'glass' },
  },
  colonnade: {
    id: 'colonnade',
    label: 'grand architecture',
    density: [0.6, 1.1],
    span: [60, 100],
    sides: 'pair',
    kit: [
      { id: 'arcade', weight: 4, lat: [8.5, 13], build: arcade },
      { id: 'ziggurat', weight: 1.2, lat: [30, 60], build: ziggurat },
      { id: 'obelisk', weight: 2, lat: [10, 22], build: obelisk },
    ],
    feature: grandArch,
    mats: { mass: 'base', trim: 'alt', light: 'accent' },
  },
  canyon: {
    id: 'canyon',
    label: 'narrow passage',
    density: [1.2, 1.8],
    span: [45, 80],
    sides: 'pair',
    kit: [
      { id: 'cliff', weight: 5, lat: [8, 11], build: cliff },
      { id: 'overhang', weight: 1.5, lat: [8, 10], build: overhang },
      { id: 'hoodoos', weight: 1.5, lat: [12, 24], build: hoodoos },
    ],
    feature: rockArch,
    mats: { mass: 'dark', trim: 'alt', light: 'base' },
  },
  expanse: {
    id: 'expanse',
    label: 'open space',
    density: [0.25, 0.5],
    span: [50, 90],
    sides: 'one',
    kit: [
      { id: 'monolith', weight: 3, lat: [45, 110], build: farMonolith },
      { id: 'sheet', weight: 2, lat: [14, 40], build: sheet },
    ],
    mats: { mass: 'dark', trim: 'base', light: 'accent' },
  },
  scaffold: {
    id: 'scaffold',
    label: 'vertical works',
    density: [0.9, 1.5],
    span: [50, 90],
    sides: 'both',
    kit: [
      { id: 'scaffold', weight: 4, lat: [9, 18], build: scaffoldTower },
      { id: 'crane', weight: 1.5, lat: [14, 26], build: crane },
      { id: 'mast', weight: 1, lat: [9, 16], build: antennaMast },
    ],
    feature: walkway,
    mats: { mass: 'dark', trim: 'alt', light: 'accent' },
  },
  ruins: {
    id: 'ruins',
    label: 'broken ruins',
    density: [0.8, 1.3],
    span: [50, 90],
    sides: 'both',
    kit: [
      { id: 'columns', weight: 3, lat: [8.5, 14], build: brokenColumns },
      { id: 'tumbled', weight: 2.5, lat: [9, 20], build: tumbled },
      { id: 'halfarch', weight: 2, lat: [8.5, 12], build: halfArch },
    ],
    mats: { mass: 'base', trim: 'alt', light: 'accent' },
  },
  machine: {
    id: 'machine',
    label: 'engine room',
    density: [1, 1.6],
    span: [45, 80],
    sides: 'both',
    kit: [
      { id: 'gear', weight: 2, lat: [9, 16], build: gear },
      { id: 'pistons', weight: 3, lat: [8.5, 12], build: pistons },
      { id: 'core', weight: 2.5, lat: [10, 22], build: coreColumn },
    ],
    feature: gantry,
    mats: { mass: 'dark', trim: 'alt', light: 'accent' },
  },
};

/**
 * A threshold: two pylons and a lintel in the arriving district's tones, standing where one district
 * gives way to the next, so the change reads as a deliberate transition, not a seam.
 */
export const threshold = (dr: Dresser, fr: Frame, rng: Rng, to: District): boolean => {
  const half = range(rng, 8.5, 11),
    h = range(rng, 9, 13);
  dr.begin(fr, 0, 0, 0);
  for (const sx of [-1, 1]) {
    dr.box(sx * half, h / 2 - 12, 0, 1.4, h + 24, 1.4, to.mats.mass);
    dr.box(sx * (half - 0.75), h * 0.45, 0, 0.12, h * 0.7, 0.4, 'accent', { glow: 1 });
  }
  dr.box(0, h + 0.5, 0, half * 2 + 2, 1, 1.4, to.mats.trim);
  dr.box(0, h - 0.1, 0, half * 2 - 2, 0.1, 0.3, 'accent', { glow: 1 });
  return dr.commit();
};

/**
 * Landmarks: the few enormous things a run is remembered by.
 *
 * A course gets several, spread along its length, chosen from the level's own weighted list with
 * no repeats within a course, so two levels with the same theme still pass different monuments in
 * a different order. They stand well off the line or high over it, sized to read from far away.
 * All of it is decoration on the existing decoration path.
 */
import type { Dresser } from './dresser';
import { choose, range, type Rng } from './pool';
import type { Frame } from './space';

export type LandmarkId =
  | 'colossus'
  | 'brokenHalo'
  | 'frozenCollapse'
  | 'megaArch'
  | 'skyBridges'
  | 'spire'
  | 'stairway'
  | 'panelBoard'
  | 'turbine'
  | 'cascade';

export const LANDMARK_IDS: readonly LandmarkId[] = [
  'colossus',
  'brokenHalo',
  'frozenCollapse',
  'megaArch',
  'skyBridges',
  'spire',
  'stairway',
  'panelBoard',
  'turbine',
  'cascade',
];

type Build = (dr: Dresser, fr: Frame, rng: Rng, side: number) => boolean;
const PI = Math.PI;

/** A giant figure of stacked blocks standing astride the course: you run between its feet. */
const colossus: Build = (dr, fr, rng) => {
  const stance = range(rng, 13, 17),
    leg = range(rng, 22, 30);
  dr.begin(fr, 0, -20, 0, range(rng, -0.25, 0.25));
  for (const sx of [-1, 1]) {
    dr.box(sx * stance, leg / 2, 0, 4.5, leg, 5, 'dark');
    dr.box(sx * stance, 1, -1, 6, 2.6, 8, 'alt'); // feet
  }
  const hip = leg + 2;
  dr.box(0, hip, 0, stance * 2 + 6, 5, 6, 'dark');
  dr.box(0, hip + 11, 0, stance * 1.4, 18, 7, 'base'); // torso
  dr.box(0, hip + 8, -3.6, stance * 0.9, 0.3, 0.2, 'accent', { glow: 1 });
  for (const sx of [-1, 1])
    dr.box(sx * (stance * 0.7 + 3), hip + 12, 0, 3.4, 22, 3.6, 'dark', { rot: [0, 0, sx * 0.35] }); // arms
  dr.box(0, hip + 25, 0, 6, 7, 6, 'base'); // head
  dr.box(0, hip + 25.5, -3.05, 4, 0.6, 0.12, 'accent', { glow: 1.4 }); // a visor that looks down the line
  return dr.commit();
};

/** A colossal ring broken into arcs, the pieces hanging where they fell. */
const brokenHalo: Build = (dr, fr, rng, side) => {
  const R = range(rng, 22, 34);
  dr.begin(fr, side * (R + range(rng, 14, 24)), range(rng, 8, 20), 0, range(rng, 0.6, 1.2));
  const n = 18;
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) continue; // the breaks
    const a = (i / n) * PI * 2,
      drop = i % 6 === 5 ? range(rng, 2, 6) : 0;
    dr.box(
      Math.cos(a) * R,
      Math.sin(a) * R - drop,
      0,
      (PI * 2 * R) / n + 0.6,
      2.2,
      2.6,
      i % 2 ? 'alt' : 'base',
      {
        rot: [0, 0, a + PI / 2 + (drop ? 0.25 : 0)],
      },
    );
  }
  dr.box(0, -R + 1.2, 0, 4, 0.3, 0.3, 'accent', { glow: 1 });
  dr.orb(0, 0, 0, 2.5, 'accent', { glow: 1.2 });
  return dr.commit();
};

/** A tower caught mid-fall, leaning over the course, its broken pieces held in the air. */
const frozenCollapse: Build = (dr, fr, rng, side) => {
  const h = range(rng, 38, 56),
    w = range(rng, 7, 10);
  const lean = side * range(rng, 0.32, 0.45);
  dr.begin(fr, side * range(rng, 18, 24), -30, 0);
  // the stump, still standing
  dr.box(0, 12, 0, w, 24, w, 'dark');
  // the upper tower, tipping toward the line (pivot at the break)
  const base = 24;
  const seg = h / 4;
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) * seg;
    const gap = i * 0.9; // the floors open up as it breaks
    dr.box(
      -Math.sin(lean) * (t + gap),
      base + Math.cos(lean) * (t + gap),
      0,
      w,
      seg - 0.4,
      w,
      i % 2 ? 'alt' : 'dark',
      {
        rot: [0, 0, lean],
      },
    );
  }
  // debris hanging in the moment
  for (let i = 0; i < 7; i++) {
    const t = range(rng, 0.2, 1) * h;
    const s = range(rng, 1, 3.2);
    dr.box(
      -Math.sin(lean) * t + range(rng, -6, 6),
      base + Math.cos(lean) * t + range(rng, -8, 2),
      range(rng, -8, 8),
      s,
      s,
      s,
      'base',
      { rot: [rng() * PI, rng() * PI, rng() * PI] },
    );
  }
  dr.box(0, base + 0.2, 0, w + 0.4, 0.4, w + 0.4, 'accent', { glow: 1 }); // the hot break line
  return dr.commit();
};

/** An arch so big the course is a thread through it. */
const megaArch: Build = (dr, fr, rng) => {
  const half = range(rng, 24, 34),
    h = range(rng, 30, 44);
  dr.begin(fr, 0, -40, 0, range(rng, -0.3, 0.3));
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * PI;
    const x = Math.cos(a) * half,
      y = Math.sin(a) * h + 40;
    dr.box(x, y, 0, 7, 7, 8, i % 2 ? 'base' : 'alt', { rot: [0, 0, a - PI / 2] });
  }
  for (const sx of [-1, 1]) dr.box(sx * half, 20, 0, 7, 40, 8, 'base');
  dr.shard(0, h + 46, 0, 3, 6, 'accent', { glow: 1 });
  return dr.commit();
};

/** Layered bridges crossing high over the course at different heights and angles. */
const skyBridges: Build = (dr, fr, rng) => {
  dr.begin(fr, 0, 0, 0);
  const n = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const y = 15 + i * range(rng, 6, 9),
      L = range(rng, 60, 90),
      turn = range(rng, -0.6, 0.6);
    dr.box(0, y, i * 6, L, 2.4, 4.5, i % 2 ? 'alt' : 'dark', { rot: [0, turn, 0] });
    dr.box(0, y - 1.3, i * 6, L - 2, 0.12, 0.3, 'accent', { glow: 1, rot: [0, turn, 0] });
  }
  for (const sx of [-1, 1]) dr.box(sx * 32, -10, 4, 6, 70, 6, 'dark');
  return dr.commit();
};

/** A needle tower ringed with halos. */
const spire: Build = (dr, fr, rng, side) => {
  const h = range(rng, 90, 140);
  dr.begin(fr, side * range(rng, 30, 46), -60, 0);
  dr.box(0, h / 2, 0, 6, h, 6, 'dark');
  dr.shard(0, h + 10, 0, 5, 20, 'alt');
  for (let i = 0; i < 3; i++) {
    const y = h * (0.55 + i * 0.15);
    const spin: [number, number, number] | undefined = dr.canMove()
      ? [0, 0, 0.1 * (i % 2 ? -1 : 1)]
      : undefined;
    dr.ring(0, y, 0, 9 - i * 2, 0.4, 'accent', { glow: 0.9, rot: [PI / 2, 0, 0], spin });
  }
  return dr.commit();
};

/** A stair to nowhere, spiralling up beside the course. */
const stairway: Build = (dr, fr, rng, side) => {
  dr.begin(fr, side * range(rng, 26, 36), -20, 0);
  const R = range(rng, 9, 13),
    n = 34;
  for (let i = 0; i < n; i++) {
    const a = i * 0.36;
    dr.box(Math.cos(a) * R, i * 1.4, Math.sin(a) * R, 4.5, 0.6, 2.2, i % 4 ? 'base' : 'alt', {
      rot: [0, -a, 0],
    });
  }
  dr.pillar(0, n * 0.7, 0, 1.8, n * 1.4 + 4, 'dark');
  dr.orb(0, n * 1.4 + 4, 0, 2.2, 'accent', { glow: 1.2 });
  return dr.commit();
};

/** A giant comic page standing beside the course: panels framed in ink, lit from inside. */
const panelBoard: Build = (dr, fr, rng, side) => {
  const W = range(rng, 34, 46),
    H = W * 0.66;
  dr.begin(fr, side * range(rng, 22, 30), range(rng, 4, 10), 0, side * range(rng, 0.35, 0.6));
  dr.box(0, H / 2, 0, W + 2, H + 2, 0.8, 'dark'); // the ink frame
  // panels of different sizes, the way a page is cut up
  const cols = choose(rng, [
    [0.5, 0.5],
    [0.62, 0.38],
    [0.3, 0.4, 0.3],
  ]);
  let x = -W / 2;
  cols.forEach((c, i) => {
    const pw = W * c;
    const split = rng() < 0.6;
    const rows = split ? [0.55, 0.45] : [1];
    let y = 0;
    rows.forEach((rr, j) => {
      const ph = H * rr;
      dr.box(x + pw / 2, y + ph / 2, -0.45, pw - 1.2, ph - 1.2, 0.1, (i + j) % 2 ? 'glass' : 'base', {
        glow: (i + j) % 2 ? 0.35 : 0,
      });
      y += ph;
    });
    x += pw;
  });
  dr.box(0, -12, 0.6, 3, 28, 3, 'dark');
  return dr.commit();
};

/** A turbine the size of a building, turning slowly. */
const turbine: Build = (dr, fr, rng, side) => {
  const R = range(rng, 16, 24);
  dr.begin(fr, side * (R + range(rng, 14, 22)), range(rng, 4, 14), 0);
  const spin: [number, number, number] | undefined = dr.canMove(2) ? [0, 0, side * 0.12] : undefined;
  dr.ring(0, 0, 0, R, 1.1, 'dark', { rot: [0, PI / 2, 0] });
  dr.ring(0, 0, 0, R * 0.7, 0.5, 'accent', { glow: 0.8, rot: [0, PI / 2, 0], spin });
  dr.orb(0, 0, 0, R * 0.16, 'alt');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    dr.box(0, Math.sin(a) * R * 0.45, Math.cos(a) * R * 0.45, 0.6, R * 0.85, 3, 'alt', { rot: [a, 0, 0] });
  }
  dr.box(0, -R - 20, 0, 4, 40, 4, 'dark');
  return dr.commit();
};

/** A cascade of huge slabs stepping down past the course into the void. */
const cascade: Build = (dr, fr, rng, side) => {
  dr.begin(fr, side * range(rng, 16, 24), 8, 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const w = range(rng, 10, 16);
    dr.box(
      side * i * 3,
      -i * 5.5,
      (i % 2 ? 1 : -1) * range(rng, 0, 6),
      w,
      2,
      w * 0.8,
      i % 2 ? 'alt' : 'base',
      {
        rot: [range(rng, -0.1, 0.1), rng(), range(rng, -0.1, 0.1)],
      },
    );
    dr.box(side * i * 3, -i * 5.5 + 1.05, 0, w * 0.8, 0.08, 0.25, 'accent', { glow: 0.7 });
  }
  return dr.commit();
};

export const LANDMARKS: Record<LandmarkId, { build: Build; label: string }> = {
  colossus: { build: colossus, label: 'a colossus astride the course' },
  brokenHalo: { build: brokenHalo, label: 'a broken halo' },
  frozenCollapse: { build: frozenCollapse, label: 'a tower frozen mid-collapse' },
  megaArch: { build: megaArch, label: 'a mega-arch' },
  skyBridges: { build: skyBridges, label: 'layered sky bridges' },
  spire: { build: spire, label: 'a haloed spire' },
  stairway: { build: stairway, label: 'a stair to nowhere' },
  panelBoard: { build: panelBoard, label: 'a giant comic page' },
  turbine: { build: turbine, label: 'a turning turbine' },
  cascade: { build: cascade, label: 'a slab cascade' },
};

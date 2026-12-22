/**
 * Endless run: the sector generator.
 *
 * A sector is an ordinary course, composed from the same section library the authored courses use
 * (levels/sections.ts), so every move it asks for is one the reference autopilot can make. The run's
 * seed and the sector's number decide everything: same seed, same run. Later sectors are longer,
 * draw from more kinds of section, and use harder versions of them.
 */
import { makeRng } from '../core/math';
import { levels } from '../levels/registry';
import { Course } from '../levels/sections';
import { LevelBuilder } from '../levels/LevelBuilder';
import type { LevelData, LevelMeta, PowerKind } from '../levels/types';

type Rng = () => number;

interface SectionKind {
  id: string;
  /** First sector it appears in. */
  from: number;
  weight: number;
  /** Lays it; `h` is how hard this sector is, 0..1. */
  lay(c: Course, r: Rng, h: number): void;
}

const either = (r: Rng): 1 | -1 => (r() < 0.5 ? 1 : -1);
/** A whole number from `a` to `b`, leaning toward `b` as the run gets harder. */
const scaled = (r: Rng, h: number, a: number, b: number) =>
  Math.round(a + (b - a) * Math.min(1, h * 0.7 + r() * 0.5));

export const SECTIONS: readonly SectionKind[] = [
  { id: 'hurdles', from: 1, weight: 3, lay: (c, r, h) => c.hurdles(scaled(r, h, 2, 5)) },
  // (the islands stretch as the run goes on: upgrades and a sprint make the runner faster too)
  { id: 'gaps', from: 1, weight: 3, lay: (c, r, h) => c.gaps(scaled(r, h, 3, 6), 3.5, 0.4 + 0.6 * h) },
  { id: 'wallChain', from: 1, weight: 3, lay: (c) => c.wallChain() },
  // (never steeper than 6 m in 26: past that the beams leave too little room to slide under)
  {
    id: 'chute',
    from: 1,
    weight: 2,
    lay: (c, r, h) => {
      const drop = scaled(r, h, 4, 9);
      c.chute(drop, Math.max(26, Math.ceil((drop * 26) / 6)));
    },
  },
  { id: 'doubleGap', from: 1, weight: 2, lay: (c) => c.doubleGap() },
  { id: 'stairs', from: 1, weight: 1.5, lay: (c, r) => c.stairs(3 + Math.floor(r() * 3), 0.6) },
  { id: 'pillarHall', from: 1, weight: 1, lay: (c) => c.pillarHall() },
  { id: 'collapseRun', from: 2, weight: 3, lay: (c, r, h) => c.collapseRun(scaled(r, h, 4, 8)) },
  { id: 'breakWall', from: 2, weight: 1.5, lay: (c) => c.breakWall() },
  { id: 'splitRoute', from: 2, weight: 2, lay: (c) => c.splitRoute() },
  { id: 'sBend', from: 2, weight: 1.5, lay: (c, r) => c.sBend(either(r)) },
  { id: 'laserGate', from: 3, weight: 2, lay: (c) => c.laserGate() },
  { id: 'drawbridge', from: 3, weight: 1.5, lay: (c) => c.drawbridge() },
  { id: 'roll', from: 3, weight: 2, lay: (c, r, h) => c.roll(either(r), h > 0.6 && r() < 0.4 ? 180 : 90) },
  { id: 'climbOver', from: 4, weight: 1.5, lay: (c) => c.climbOver() },
];

/** Raise when a seed no longer gives the route it used to: stored ghosts then no longer apply. */
export const ROUTE_GEN = 1;

const POWERS: readonly PowerKind[] = ['haste', 'sky', 'blade', 'wave', 'burst'];

/** The looks a run passes through: each authored course lends its place, light and music. */
const LOOKS = levels.filter((l) => !l.meta.training).map((l) => l.meta);

export interface Sector {
  /** From 1. */
  n: number;
  /** The course whose place this sector is set in. */
  look: string;
  meta: LevelMeta;
  data: LevelData;
  /** Section ids in order (tests, tools). */
  plan: string[];
}

/** How hard sector `n` is, 0..1: gentle to start, near its ceiling by the tenth. */
export const hardness = (n: number) => 1 - Math.exp(-(n - 1) / 4);

const mix = (seed: number, n: number) => (Math.imul(seed ^ (n * 0x9e3779b9), 2654435761) >>> 0) % 0x7fffffff;

/** The order of looks: all of them, shuffled by the seed, before any comes round again. */
function lookOf(seed: number, n: number): LevelMeta {
  const lap = Math.floor((n - 1) / LOOKS.length);
  const shuffled = (k: number) => {
    const r = makeRng(mix(seed, 7919 + k));
    const list = [...LOOKS];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const list = shuffled(lap);
  // never the same place twice running across the seam between two laps
  if (lap > 0 && shuffled(lap - 1)[LOOKS.length - 1] === list[0]) list.push(list.shift()!);
  return list[(n - 1) % LOOKS.length];
}

export function buildSector(seed: number, n: number): Sector {
  const r = makeRng(mix(seed, n));
  const h = hardness(n);
  const look = lookOf(seed, n);
  const b = new LevelBuilder();
  b.spawnCheckpoint(0, 0, 4);
  const c = new Course(b, [0, 0, 0], { id: `e${n}`, level: Math.min(9, 1 + n), fresh: true });
  const plan: string[] = [];

  // Turns only ever go out to one side and come back, so the course is a staircase that can never
  // cross itself.
  const side = either(r);
  let turned = false;
  const turn = () => {
    c.turn((turned ? -side : side) as 1 | -1);
    turned = !turned;
    plan.push('turn');
  };

  const count = 7 + Math.min(5, Math.floor((n - 1) / 2));
  const recent: string[] = [];
  c.runway(40);
  plan.push('runway');
  for (let i = 0; i < count; i++) {
    // two turns never touch (each needs a straight before it, for its checkpoint), and a chute's
    // speed never runs straight into short islands: it would carry the runner past them
    const last = plan[plan.length - 1];
    const pool = SECTIONS.filter(
      (s) =>
        n >= s.from &&
        !recent.includes(s.id) &&
        !(last === 'turn' && s.id === 'sBend') &&
        !(last === 'chute' && s.id === 'gaps'),
    );
    let pick = r() * pool.reduce((t, s) => t + s.weight, 0);
    const s = pool.find((x) => (pick -= x.weight) < 0) ?? pool[pool.length - 1];
    if (i > 0 && i % 3 === 0) c.power(POWERS[Math.floor(r() * POWERS.length)]);
    s.lay(c, r, h);
    plan.push(s.id);
    recent.push(s.id);
    if (recent.length > 3) recent.shift();
    // a turn every second or third section, and a breather about half way
    if (i < count - 1 && s.id !== 'sBend' && r() < 0.4) turn();
    if (i === Math.floor(count / 2)) {
      c.runway(36);
      plan.push('runway');
    }
  }
  c.runway(48);
  plan.push('runway');
  c.finish(c.z - 9);
  const data = b.data;
  data.bot = c.bot.map((p) => (Array.isArray(p) ? { p: [p[0], p[1], p[2]], act: p[3], r: p[4] } : p));

  let lowest = Infinity;
  for (const s of data.solids) lowest = Math.min(lowest, s.p[1] - s.s[1] / 2);
  return {
    n,
    look: look.id,
    plan,
    data,
    meta: {
      id: `endless-${n}`,
      index: n,
      name: `Sector ${n}`,
      subtitle: 'Endless',
      description: '',
      env: look.env,
      music: look.music,
      spawn: { p: [0, 0, 4], yaw: Math.PI },
      killY: lowest - 25,
      medals: { bronze: 4, silver: 3, gold: 2, platinum: 1 },
      objectives: [],
      seed: mix(seed, n),
    },
  };
}

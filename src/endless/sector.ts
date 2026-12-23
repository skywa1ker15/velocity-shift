/**
 * Endless run: the sector generator.
 *
 * A sector is an ordinary course, composed from the same section library the authored courses use
 * (levels/sections.ts), so every move it asks for is one the reference autopilot can make. The run's
 * seed and the sector's number decide everything: same seed, same run. Later sectors are longer,
 * draw from more kinds of section, and use harder versions of them.
 *
 * The first few are short, so that worlds change often at the start and a first run meets the best
 * of the game: sector 1 asks for one move at a time (levels/firsts.ts) and ends at the first doors by
 * about 250 m, sector 2 opens with a ride and a set piece, sector 3 has a twist.
 */
import { makeRng } from '../core/math';
import { levels } from '../levels/registry';
import { Course } from '../levels/sections';
import { LevelBuilder } from '../levels/LevelBuilder';
import type { LevelData, LevelMeta, PowerKind } from '../levels/types';
import { layDoors } from './doors';
import type { Risk, SetPieceId, TwistId } from './kinds';
import { EASIEST, laySetPiece, placeSetPiece, setPieceOf, type SetPiece } from './setpieces';
import { LOW_GRAVITY, TWIST_FROM, twistOf } from './twists';

type Rng = () => number;

interface SectionKind {
  id: string;
  /** First sector it appears in. */
  from: number;
  weight: number;
  /** Twists it is left out of: ones that would make it unfair, or take the point out of it. */
  not?: readonly TwistId[];
  /** The runner may have to stop on it: its floor stays whole in a crumbling sector. */
  waits?: boolean;
  /** The last level it is laid with a floor under it (SAFE_TO unless given). */
  safeTo?: number;
  /** Lays it; `h` is how hard this sector is, 0..1. `safe`: early enough for a floor under the gaps. */
  lay(c: Course, r: Rng, h: number, twist: TwistId | null, safe?: boolean): void;
}

const either = (r: Rng): 1 | -1 => (r() < 0.5 ? 1 : -1);
/** A whole number from `a` to `b`, leaning toward `b` as the run gets harder. */
const scaled = (r: Rng, h: number, a: number, b: number) =>
  Math.round(a + (b - a) * Math.min(1, h * 0.7 + r() * 0.5));

export const SECTIONS: readonly SectionKind[] = [
  // (low gravity carries a hurdle jump much further: more room before the next arch)
  {
    id: 'hurdles',
    from: 1,
    weight: 3,
    lay: (c, r, h, twist, safe) =>
      twist === 'lowGravity'
        ? c.hurdles(safe ? 2 : scaled(r, h, 2, 3), 32)
        : c.hurdles(safe ? 2 : scaled(r, h, 2, 5)),
  },
  // (the islands stretch as the run goes on: upgrades and a sprint make the runner faster too)
  {
    id: 'gaps',
    from: 1,
    weight: 3,
    lay: (c, r, h, twist, safe) =>
      // (in low gravity a jump goes half as far again: islands as long as a fast runner's jump, each lower
      // than the last, so that a jump is a long float down and a missed one still lands on the next)
      twist === 'lowGravity'
        ? c.gaps(safe ? 3 : scaled(r, h, 3, 6), 4.5, 2.2, safe, 2.2)
        : c.gaps(safe ? 3 : scaled(r, h, 3, 6), safe ? 3 : 3.5, 0.4 + 0.6 * h, safe),
  },
  {
    id: 'wallChain',
    from: 1,
    weight: 3,
    lay: (c, _r, _h, twist) => (twist === 'lowGravity' ? c.wallChain(16, 22) : c.wallChain()),
  },
  // (never steeper than 6 m in 26: past that the beams leave too little room to slide under. In low
  // gravity a slide leaves the ramp and meets the beams)
  {
    id: 'chute',
    from: 1,
    weight: 2,
    not: ['lowGravity'],
    lay: (c, r, h) => {
      const drop = scaled(r, h, 4, 9);
      c.chute(drop, Math.max(26, Math.ceil((drop * 26) / 6)), true);
    },
  },
  {
    id: 'doubleGap',
    from: 1,
    weight: 2,
    safeTo: 4, // (the longest jump there is)
    lay: (c, _r, _h, _t, safe) => c.doubleGap(safe),
  },
  {
    id: 'stairs',
    from: 1,
    weight: 1.5,
    lay: (c, r, _h, twist) => c.stairs(3 + Math.floor(r() * 3), 0.6, twist === 'lowGravity' ? 16 : 10),
  },
  { id: 'pillarHall', from: 1, weight: 1, lay: (c) => c.pillarHall() },
  { id: 'collapseRun', from: 2, weight: 3, lay: (c, r, h) => c.collapseRun(scaled(r, h, 4, 8)) },
  { id: 'breakWall', from: 2, weight: 1.5, lay: (c) => c.breakWall() },
  { id: 'splitRoute', from: 2, weight: 2, not: ['lowGravity'], lay: (c) => c.splitRoute() },
  { id: 'sBend', from: 2, weight: 1.5, lay: (c, r) => c.sBend(either(r)) },
  { id: 'laserGate', from: 4, weight: 2, waits: true, lay: (c) => c.laserGate() },
  { id: 'drawbridge', from: 3, weight: 1.5, waits: true, lay: (c) => c.drawbridge() },
  { id: 'roll', from: 3, weight: 2, lay: (c, r, h) => c.roll(either(r), h > 0.6 && r() < 0.4 ? 180 : 90) },
  // rides: things that carry the runner. Harder ones are longer, weave and climb; rails switch
  // sides, at first by themselves (their throws are measured for ordinary gravity)
  {
    id: 'bouncePads',
    from: 1,
    weight: 2.5,
    not: ['lowGravity'],
    lay: (c, r, h) =>
      c.bouncePads(scaled(r, h, 1, 3), Math.round(r() * (2 + 4 * h)), 5.5 - 1.7 * h, h * (0.5 + r()) * 1.6),
  },
  {
    id: 'grindRails',
    from: 2,
    weight: 3,
    not: ['lowGravity'],
    lay: (c, r, h) =>
      c.grindRails(
        h < 0.5 ? 1 : h < 0.8 ? 2 : 3,
        h < 0.5 ? 40 + 20 * h : 48 + 36 * h,
        0.5 + 0.9 * h,
        either(r),
        h < 0.75,
      ),
  },
  {
    id: 'swingBars',
    from: 2,
    weight: 3,
    not: ['lowGravity'],
    lay: (c, r, h) => c.swingBars(scaled(r, h, 2, 4), 11.5 + 2 * h, h * r() * 1.4),
  },
  { id: 'climbOver', from: 5, weight: 1.5, lay: (c) => c.climbOver() },
];

/** Raise when a seed no longer gives the route it used to: stored ghosts then no longer apply. */
export const ROUTE_GEN = 5;

/** Sections that hand the runner on at speed: never straight into short islands. */
const FAST = new Set(['chute', 'bouncePads', 'grindRails', 'swingBars', 'longSlide']);

const POWERS: readonly PowerKind[] = ['haste', 'sky', 'blade', 'wave', 'burst'];

/** The looks a run passes through: each authored course lends its place, light and music. */
const LOOKS = levels.filter((l) => !l.meta.training).map((l) => l.meta);

export interface Sector {
  /** From 1. */
  n: number;
  /** The door that led here (sector 1 is always 'safe'). */
  risk: Risk;
  twist: TwistId | null;
  setPiece: SetPieceId | null;
  /** Where it is and how it is laid. */
  piece: SetPiece | null;
  /** The course whose place this sector is set in. */
  look: string;
  meta: LevelMeta;
  data: LevelData;
  /** Section ids in order (tests, tools). */
  plan: string[];
}

/** How hard sector `n` is, 0..1: gentle to start (the first are short), then a smooth climb. */
export const hardness = (n: number) => 1 - Math.exp(-(n - 1) / 6);

/** How many sections sector `n` has: three first moves and one more in sector 1, full length from the sixth. */
const COUNT = [4, 4, 5, 6, 7];
const sectionCount = (n: number) => COUNT[n - 1] ?? 7 + Math.min(5, Math.floor((n - 1) / 2));
/** Up to this level a missed gap lands on a floor under it. */
const SAFE_TO = 4;
/** What carries the runner: sector 2 opens with one. */
const RIDES = new Set(['bouncePads', 'grindRails', 'swingBars']);
/** What sector 1 can end on, after its three first moves. */
const FIRST_LAST = new Set(['gaps', 'hurdles', 'stairs', 'bouncePads']);

const mix = (seed: number, n: number) => (Math.imul(seed ^ (n * 0x9e3779b9), 2654435761) >>> 0) % 0x7fffffff;

/** Places a run can open in: bright, and easy to read at a glance. */
export const BRIGHT = new Set(['awakening', 'breakpoint', 'faceted', 'blockfall']);
/** Places as unlike those as can be, for sector 2: nights, ink and neon. */
export const CONTRAST = new Set(['verticality', 'momentum', 'inkfalls', 'shiftpoint']);

/**
 * The order of looks: all of them, shuffled by the seed, before any comes round again. A run opens in
 * a bright one and goes on into one that is nothing like it.
 */
function lookOf(seed: number, n: number): LevelMeta {
  const lap = Math.floor((n - 1) / LOOKS.length);
  const shuffled = (k: number) => {
    const r = makeRng(mix(seed, 7919 + k));
    const list = [...LOOKS];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    if (k === 0)
      [BRIGHT, CONTRAST].forEach((set, i) => {
        const j = list.findIndex((l) => set.has(l.id));
        [list[i], list[j]] = [list[j], list[i]];
      });
    return list;
  };
  const list = shuffled(lap);
  // never the same place twice running across the seam between two laps
  if (lap > 0 && shuffled(lap - 1)[LOOKS.length - 1] === list[0]) list.push(list.shift()!);
  return list[(n - 1) % LOOKS.length];
}

/**
 * The look behind a door. The safe one follows the order above; the risky one is somewhere else
 * again, and neither is ever the place on either side of it, whichever doors are taken.
 */
function lookBehind(seed: number, n: number, risk: Risk): LevelMeta {
  if (risk === 'safe') return lookOf(seed, n);
  let last: LevelMeta | null = null;
  for (let k = 2; k <= n; k++) {
    const not: (LevelMeta | null)[] = [lookOf(seed, k - 1), lookOf(seed, k), lookOf(seed, k + 1), last];
    const free = LOOKS.filter((l) => !not.includes(l) && (k > 2 || CONTRAST.has(l.id)));
    last = free[Math.floor(makeRng(mix(seed, 104729 + k))() * free.length)];
  }
  return last ?? lookOf(seed, n);
}

/** Behind the risky door, a sector is built as if it were this many sectors further on. */
export const RISKY_AHEAD = 4;

/** Crumbling sector, before it is bent: the piece of floor under each checkpoint never falls. */
function firmCheckpoints(b: LevelBuilder) {
  const d = b.data;
  b.crumble = false;
  d.entities = d.entities.filter((e) => {
    if (e.type !== 'collapse' || !e.trail) return true;
    const top = e.p[1] + e.s[1] / 2;
    const held = d.checkpoints.some(
      (c) =>
        Math.abs(c.p[2] - e.p[2]) < e.s[2] / 2 + 2 &&
        Math.abs(c.p[0] - e.p[0]) < e.s[0] / 2 &&
        Math.abs(c.p[1] - top) < 0.5,
    );
    if (held) b.plat(e.p[0], top, e.p[2], e.s[0], e.s[2], { h: e.s[1], mat: e.mat });
    return !held;
  });
}

/** A sector depends on the seed, its number and the door taken into it, and on nothing before that. */
export function buildSector(seed: number, n: number, risk: Risk = 'safe'): Sector {
  const risky = risk === 'risky';
  // how far into the run it plays like
  const level = risky ? n + RISKY_AHEAD : n;
  const r = makeRng(mix(risky ? seed ^ 0x2f6e2b1 : seed, n));
  const h = hardness(level);
  const look = lookBehind(seed, n, risk);
  const twist = twistOf(seed, n);
  const loose = twist === 'crumble';
  const b = new LevelBuilder();
  b.spawnCheckpoint(0, 0, 4);
  const c = new Course(b, [0, 0, 0], { id: `e${n}`, level: Math.min(9, 1 + level), fresh: true });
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

  const count = sectionCount(n);
  const recent: string[] = [];
  // its set piece takes the place of the two sections about two thirds of the way through (in sector 2,
  // of the ones straight after its ride: nobody should have to run far for their first)
  const setPiece = setPieceOf(seed, n);
  const setAt = !setPiece ? -1 : n === 2 ? 1 : Math.round((count - 2) * 0.76);
  let piece: SetPiece | null = null;
  // the first moves, each on its own, in an order of the seed's (never the wall-run first)
  const firsts: ['firstJump' | 'firstSlide' | 'firstWall', number][] =
    n > 1
      ? []
      : [
          ['firstJump', r()],
          ['firstSlide', r()],
          ['firstWall', 0.35 + r()],
        ];
  firsts.sort((a, b) => a[1] - b[1]);
  if (firsts[0]?.[0] === 'firstWall') firsts.push(firsts.shift()!);
  c.runway(n < 2 ? 18 : n < 4 ? 24 : 40);
  plan.push('runway');
  for (let i = 0; i < count; i++) {
    if (i < firsts.length) {
      const id = firsts[i][0];
      c[id](r);
      plan.push(id);
      // (the first bend, once the moves are behind them)
      if (i === firsts.length - 1 && r() < 0.5) turn();
      continue;
    }
    if (setPiece && i === setAt) {
      // (from a sequence of its own, like its choice; its floor stays whole in a crumbling sector)
      const own = makeRng(mix(seed ^ 0x51ed27, n + (risky ? 7001 : 0)));
      const e = Math.max(EASIEST, (h - hardness(6)) / (1 - hardness(6)));
      b.crumble = false;
      c.place((l) => {
        const laid = laySetPiece(l, setPiece, own, e, twist);
        piece = laid.piece;
        return laid.next;
      });
      b.crumble = loose;
      plan.push(setPiece);
      i++;
      continue;
    }
    // two turns never touch (each needs a straight before it, for its checkpoint), and a chute's
    // speed never runs straight into short islands: it would carry the runner past them
    const last = plan[plan.length - 1];
    // (a turn between does not slow anyone down)
    const fast = FAST.has(last) || (last === 'turn' && FAST.has(recent[recent.length - 1]));
    const pool = SECTIONS.filter(
      (s) =>
        level >= s.from &&
        !(twist && s.not?.includes(twist)) &&
        !recent.includes(s.id) &&
        !(last === 'turn' && s.id === 'sBend') &&
        !(fast && s.id === 'gaps') &&
        (n > 1 || FIRST_LAST.has(s.id)) &&
        // (three kicks in a row, each carrying further than usual, is no gentle first twist)
        !(n === TWIST_FROM && twist === 'lowGravity' && s.id === 'wallChain') &&
        (n !== 2 || i > 0 || RIDES.has(s.id)),
    );
    let pick = r() * pool.reduce((t, s) => t + s.weight, 0);
    const s = pool.find((x) => (pick -= x.weight) < 0) ?? pool[pool.length - 1];
    if (i > 0 && i % 3 === 0) c.power(POWERS[Math.floor(r() * POWERS.length)]);
    b.crumble = loose && !s.waits;
    s.lay(c, r, h, twist, level <= (s.safeTo ?? SAFE_TO));
    b.crumble = loose;
    plan.push(s.id);
    recent.push(s.id);
    if (recent.length > 3) recent.shift();
    // a turn every second or third section, and a breather about half way (none behind a risky door)
    if (i < count - 1 && s.id !== 'sBend' && r() < 0.4) turn();
    if (!risky && n > 3 && i === Math.floor(count / 2)) {
      c.runway(36);
      plan.push('runway');
    }
  }
  b.crumble = false; // (the doors' own floor stays)
  // a long straight to the two doors: time to read them and choose
  c.runway(60);
  plan.push('runway');
  if (loose) firmCheckpoints(b);
  // (the doors are drawn on their own, in place of a course's single gate; the finish is wider than
  // the floor, so nobody runs past them)
  const drawn = b.data.decor.length;
  c.finish(c.z - 9, 15);
  b.data.decor.length = drawn;
  const data = b.data;
  // (no laser hung in a jump, and islands at their widest, however well the first sectors go)
  if (level <= SAFE_TO)
    for (const e of data.encounters!) if (e.kind === 'hurdles' || e.kind === 'gaps') e.max = 0;
  if (piece) placeSetPiece(piece, c.bends, data);
  data.bot = c.bot.map((p) => (Array.isArray(p) ? { p: [p[0], p[1], p[2]], act: p[3], r: p[4] } : p));
  const to = (door: Risk) => {
    const l = lookBehind(seed, n + 1, door);
    return { look: l.id, env: l.env, name: l.name };
  };
  layDoors(data, mix(seed, 1299709 + n) % 2 ? 1 : -1, { safe: to('safe'), risky: to('risky') });

  let lowest = Infinity;
  for (const s of data.solids) lowest = Math.min(lowest, s.p[1] - s.s[1] / 2);
  for (const e of data.entities)
    if (e.type === 'collapse' && e.trail) lowest = Math.min(lowest, e.p[1] - e.s[1] / 2);
  return {
    n,
    risk,
    twist,
    setPiece,
    piece,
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
      ...(twist === 'lowGravity' && { gravity: LOW_GRAVITY }),
      medals: { bronze: 4, silver: 3, gold: 2, platinum: 1 },
      objectives: [],
      seed: mix(seed, n),
    },
  };
}

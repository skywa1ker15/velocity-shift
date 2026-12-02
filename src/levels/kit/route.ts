/**
 * Overhaul phase 4: route styles. Each chapter's runs wind in their own way: how often they turn,
 * how tight, how often they climb or drop and how far, and whether a turn becomes an S-bend. The
 * choices are seeded from the zone (the same zone always has the same route) and drawn from their
 * own stream, so the rest of a zone's random content is unchanged. Later levels of a chapter wind
 * more (the difficulty curve).
 *
 * The heading is kept within a quarter turn of the run's axis (a turn left is followed, sooner or
 * later, by a turn right), so a run never doubles back over itself.
 */
export interface RouteStyle {
  /** Chance a checkpoint lane is preceded by a turn. */
  turn: number;
  /** Turn radius range (m). */
  radius: [number, number];
  /** Chance a turn is an S-bend (a turn, a straight, a turn back). */
  sBend: number;
  /** Chance of a climb or drop before a checkpoint lane, and its range (m; drops are negative). */
  climb: number;
  rise: [number, number];
  /** Share of elevation changes that go down. */
  down: number;
  /**
   * Hand-built chapters (1 and 3) place their set pieces (and their shard routes' wall-runs and
   * long jumps) around the old rhythm: they keep it exactly (a turn before every other checkpoint
   * lane, left and right in turn; a climb or drop every third). Their variety is in the pieces.
   */
  fixed?: boolean;
}

/** Each chapter's way of winding (chapter 2's water is laid out by hand and does not wind). */
export const ROUTE_STYLE: Record<string, RouteStyle> = {
  // Dead Air (Halcyon): city blocks: steady sweeping turns, terraces up and down
  '1': { turn: 0.45, radius: [22, 30], sBend: 0.15, climb: 0.35, rise: [2.4, 3.6], down: 0.4, fixed: true },
  // Emberlock: the foundry: tight turns between furnaces, drops down into the works
  '3': { turn: 0.5, radius: [18, 24], sBend: 0.2, climb: 0.4, rise: [2.4, 4.2], down: 0.55, fixed: true },
  // Glass Wilds: a canyon: wide sweeping curves, big climbs and falls
  '4': { turn: 0.55, radius: [30, 42], sBend: 0.3, climb: 0.55, rise: [3.6, 6], down: 0.5 },
  // The Still (the Gallery): halls and corners: tight, regular, flat floors
  '5': { turn: 0.5, radius: [16, 20], sBend: 0.1, climb: 0.2, rise: [2.4, 3], down: 0.5 },
  // First Line (the Tear): everything at once: S-bends, sudden rises and drops
  '6': { turn: 0.6, radius: [20, 36], sBend: 0.45, climb: 0.5, rise: [3, 6], down: 0.5 },
};

export interface RouteState {
  style: RouteStyle | null;
  /** -1, 0 or 1 quarter turns off the run's axis. */
  heading: number;
  /** 1 … 5: the level within its chapter (more winding later). */
  level: number;
  next: () => number;
}

function stream(seed: number) {
  let a = (seed ^ 0x5bd1e995) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function routeState(id: string, seed: number): RouteState {
  const m = /^c(\d)-(\d\d)/.exec(id);
  return {
    style: m ? (ROUTE_STYLE[m[1]] ?? null) : null,
    heading: 0,
    level: m ? Number(m[2]) : 1,
    next: stream(seed * 31 + id.length),
  };
}

/** What to build before the next checkpoint lane: a turn (and which way), and a climb or drop. */
/**
 * `above`: how far the run is above its zone's ground now (m). The run never winds down within
 * 9 m of the ground (where the void takes the runner) and leans down again above 30 m.
 */
export function nextBend(
  r: RouteState,
  n = 0,
  above = 20,
): {
  turn: 0 | 1 | -1;
  radius: number;
  sBend: boolean;
  rise: number;
} {
  const s = r.style;
  if (!s) return { turn: 0, radius: 0, sBend: false, rise: 0 };
  const ramp = 0.8 + 0.1 * Math.min(5, r.level); // 0.9 … 1.3: later levels wind more
  let turn: 0 | 1 | -1 = 0;
  if (s.fixed)
    return {
      turn: n % 2 === 1 ? ((n % 4 === 1 ? 1 : -1) as 1 | -1) : 0,
      radius: 20 + (n % 3) * 6,
      sBend: false,
      rise: n % 3 === 2 ? (n % 2 ? -2.4 : 3) : 0,
    };
  if (r.next() < s.turn * ramp) {
    // back toward the axis when off it; either way when on it
    turn = r.heading !== 0 ? (-r.heading as 1 | -1) : r.next() < 0.5 ? 1 : -1;
  }
  const radius = s.radius[0] + r.next() * (s.radius[1] - s.radius[0]);
  // an S-bend only from the axis (it ends back on it)
  const sBend = turn !== 0 && r.heading === 0 && r.next() < s.sBend * ramp;
  if (turn && !sBend) r.heading += turn;
  let rise = 0;
  if (r.next() < s.climb * ramp) {
    rise = s.rise[0] + r.next() * (s.rise[1] - s.rise[0]);
    if (r.next() < s.down) rise = -rise;
    if (above + rise < 9) rise = Math.abs(rise);
    else if (above + rise > 30) rise = -Math.abs(rise);
  }
  return { turn, radius: Math.round(radius), sBend, rise: Math.round(rise * 10) / 10 };
}

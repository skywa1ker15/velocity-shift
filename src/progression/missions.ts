/**
 * Run missions: three small goals open at a time in the endless run, from a hand-written list that
 * gets harder. A finished one makes way for the next after the run, and every few of them raise the
 * runner's rank, which unlocks something to wear (see `cosmetics` in Progression.ts).
 *
 *  - A mission reads one figure of a run (`RunTally`). Most ask for it within one run; those that say
 *    "in total" add it up over runs.
 *  - One is only handed out once the player can do it: `from` is the sector they must have reached
 *    before, `needs` something else that has to exist first. A set piece mission waits until the
 *    player has cleared a set piece, which is proof that there are any.
 *  - Once a day (UTC) an open mission can be swapped for another. It goes to the back of the list and
 *    keeps what was done of it.
 *  - The list never runs dry: when nothing new is left, finished ones come round again, longest ago
 *    first.
 *
 * Headless and deterministic: everything comes from the run and the save, and the only date is the
 * day passed in.
 */
import type { EndlessRun, RunKind } from '../endless/EndlessRun';
import { TWIST_FROM, twistOf } from '../endless/twists';

/** How many are open at a time. */
export const OPEN = 3;

/** What missions look at in a run, at any moment of it. Every figure only ever goes up. */
export interface RunTally {
  kind: RunKind;
  sector: number;
  distance: number;
  /** The sector reached before the first fall. */
  clean: number;
  /** Risky doors taken, and risky sectors finished. */
  risky: number;
  riskyDone: number;
  /** Sectors with a twist finished. */
  twists: number;
  setPieces: number;
  style: number;
  /** The highest style multiplier. */
  mult: number;
  /** Moves made, by StyleScore's kind of move ('grind', 'roll' …). */
  moves: Readonly<Record<string, number>>;
}

export function tallyRun(run: EndlessRun): RunTally {
  const s = run.snapshot();
  let twists = 0;
  for (let n = TWIST_FROM; n < s.sector; n++) if (twistOf(run.seed, n)) twists++;
  const risky = run.doors.filter((d) => d === 'risky').length;
  return {
    kind: run.kind,
    sector: s.sector,
    distance: s.distance,
    clean: run.story.falls[0]?.sector ?? s.sector,
    risky,
    riskyDone: risky - (s.risk === 'risky' ? 1 : 0),
    twists,
    setPieces: s.setPieces,
    style: s.style,
    mult: run.score.topMult,
    moves: run.score.counts,
  };
}

export interface MissionDef {
  id: string;
  text: string;
  target: number;
  /** Two of a family are not open at once while there is something else to offer. */
  family: string;
  read(t: RunTally): number;
  /** Adds up over runs. */
  total?: true;
  /** A level that starts at 1 and that the HUD shows anyway: on the way there is no news in it. */
  level?: true;
  /** The furthest sector the player must have reached before it is offered. */
  from?: number;
  needs?: 'setPiece' | 'ghost';
}

const move =
  (...kinds: string[]) =>
  (t: RunTally) =>
    kinds.reduce((n, k) => n + (t.moves[k] ?? 0), 0);
const far = (t: RunTally) => t.distance;
const inKind = (kind: RunKind) => (t: RunTally) => (t.kind === kind ? t.distance : 0);
const m = (
  id: string,
  text: string,
  target: number,
  family: string,
  read: MissionDef['read'],
  o: Pick<MissionDef, 'total' | 'level' | 'from' | 'needs'> = {},
): MissionDef => ({ id, text, target, family, read, ...o });
const total = true as const,
  level = true as const;

/**
 * In order, easiest first. Measured against the autopilot, which makes about 250 m in sector 1, 600 m
 * in sector 4 and 1,000 m from sector 7 on, with one to three surges a sector. An id is kept in saves: never give one a new meaning.
 */
export const MISSIONS: readonly MissionDef[] = [
  m('surge-1', 'Outrun a surge of the Fade', 1, 'surge', move('surge')),
  m('sector-2', 'Reach sector 2', 2, 'sector', (t) => t.sector, { level }),
  m('under-10', 'Slide under 10 beams in total', 10, 'slide', move('under'), { total }),
  m('style-1k', 'Score 1,000 style in one run', 1000, 'style', (t) => t.style),
  m('risky-1', 'Take a risky door', 1, 'door', (t) => t.risky),
  m('slash-15', 'Cut 15 things in total', 15, 'blade', move('cut', 'cut-air', 'cut-wall'), { total }),
  m('roll-3', 'Roll out of 3 hard landings in total', 3, 'roll', move('roll'), { total }),
  m('daily-500', 'Run 500 m in a daily run', 500, 'kind', inKind('daily')),
  m('surge-2', 'Outrun 2 surges in one run', 2, 'surge', move('surge')),
  m('run-3k', 'Run 3,000 m in total', 3000, 'distance', far, { total }),
  m('clean-2', 'Reach sector 3 without a fall', 3, 'clean', (t) => t.clean, { level }),
  m('bounce-6', 'Bounce off 6 pads in total', 6, 'ride', move('bounce'), { total }),
  m('sector-3', 'Reach sector 3', 3, 'sector', (t) => t.sector, { level }),
  m('style-3k', 'Score 3,000 style in one run', 3000, 'style', (t) => t.style, { from: 2 }),
  m('chain-4', 'Make 4 wall chains in total', 4, 'wall', move('chain'), { total }),
  m('piece-2', 'Clear 2 set pieces in total', 2, 'piece', (t) => t.setPieces, { total, needs: 'setPiece' }),
  m('grind-5', 'Grind 5 rails in total', 5, 'ride', move('grind'), { total, from: 2 }),
  m('ghost-1k', 'Run 1,000 m in a ghost race', 1000, 'kind', inKind('race'), { from: 2, needs: 'ghost' }),
  m('air-5', 'Land 5 air slashes in total', 5, 'blade', move('cut-air'), { total }),
  m('risky-3', 'Take 3 risky doors in one run', 3, 'door', (t) => t.risky, { from: 3 }),
  m('gap-8', 'Cross 8 long gaps in total', 8, 'gap', move('gap'), { total }),
  m('sector-5', 'Reach sector 5', 5, 'sector', (t) => t.sector, { level, from: 3 }),
  m('swing-8', 'Swing from 8 bars in total', 8, 'ride', move('swing'), { total, from: 3 }),
  m('daily-1k', 'Run 1,000 m in a daily run', 1000, 'kind', inKind('daily'), { from: 2 }),
  m('mult-4', 'Raise the style multiplier to ×4', 4, 'style', (t) => t.mult, { level, from: 3 }),
  m('clean-4', 'Reach sector 4 without a fall', 4, 'clean', (t) => t.clean, { level, from: 3 }),
  m('near-6', 'Get 6 near misses in total', 6, 'near', move('near'), { total, from: 3 }),
  m('surge-6', 'Outrun 6 surges in one run', 6, 'surge', move('surge'), { from: 4 }),
  m('twist-2', 'Finish 2 sectors with a twist in total', 2, 'twist', (t) => t.twists, { total, from: 3 }),
  m('run-20k', 'Run 20,000 m in total', 20_000, 'distance', far, { total, from: 3 }),
  m('ghost-3k', 'Run 3,000 m in a ghost race', 3000, 'kind', inKind('race'), { from: 4, needs: 'ghost' }),
  m('roll-15', 'Roll out of 15 hard landings in total', 15, 'roll', move('roll'), { total, from: 3 }),
  m('piece-1x2', 'Clear 3 set pieces in one run', 3, 'piece', (t) => t.setPieces, {
    from: 5,
    needs: 'setPiece',
  }),
  m('grind-1x6', 'Grind 6 rails in one run', 6, 'ride', move('grind'), { from: 5 }),
  m('style-10k', 'Score 10,000 style in one run', 10_000, 'style', (t) => t.style, { from: 5 }),
  m('clean-6', 'Reach sector 6 without a fall', 6, 'clean', (t) => t.clean, { level, from: 5 }),
  m('risky-1x4', 'Finish 4 risky sectors in one run', 4, 'door', (t) => t.riskyDone, { from: 5 }),
  m('sector-8', 'Reach sector 8', 8, 'sector', (t) => t.sector, { level, from: 6 }),
  m('daily-4k', 'Run 4,000 m in a daily run', 4000, 'kind', inKind('daily'), { from: 8 }),
  m('mult-5', 'Raise the style multiplier to ×5', 5, 'style', (t) => t.mult, { level, from: 5 }),
  m('piece-12', 'Clear 12 set pieces in total', 12, 'piece', (t) => t.setPieces, {
    total,
    from: 6,
    needs: 'setPiece',
  }),
  m('surge-1x16', 'Outrun 16 surges in one run', 16, 'surge', move('surge'), { from: 7 }),
  m('run-7k', 'Run 7,000 m in one run', 7000, 'distance', far, { from: 9 }),
  m('sector-10', 'Reach sector 10', 10, 'sector', (t) => t.sector, { level, from: 8 }),
  m('style-25k', 'Score 25,000 style in one run', 25_000, 'style', (t) => t.style, { from: 8 }),
];
const BY_ID = new Map(MISSIONS.map((d) => [d.id, d]));
/** Finished ones that come round again start here: the first few are too easy to ask for twice. */
const AGAIN_FROM = 12;

// ----- rank ----------------------------------------------------------------------------------
/** Missions finished to reach each rank, from 1. After the last, one more rank for every five. */
export const RANK_AT: readonly number[] = [1, 3, 5, 7, 10, 13, 16, 19, 23, 27, 31, 36];
const PAST = 5;

/** Missions finished in all when rank `n` comes (rank 0 is where everyone starts). */
export const countForRank = (n: number): number =>
  n <= 0 ? 0 : (RANK_AT[n - 1] ?? RANK_AT[RANK_AT.length - 1] + (n - RANK_AT.length) * PAST);
export function rankOf(finished: number): number {
  let n = 0;
  while (countForRank(n + 1) <= finished) n++;
  return n;
}

// ----- the save --------------------------------------------------------------------------------
export interface MissionSave {
  open: string[];
  /** What earlier runs added to missions that count in total. */
  progress: Record<string, number>;
  /** Finished, the longest ago first. */
  done: string[];
  /** Swapped away: offered again once the rest are done. */
  later: string[];
  /** Missions finished in all; it decides the rank. */
  finished: number;
  /** The day (yyyymmdd, UTC) one was last swapped. */
  swapDay: number;
  /** Set pieces cleared in all. */
  setPieces: number;
  /** Things to wear unlocked and not looked at yet, as 'category:id'. */
  unseen: string[];
}

export const newMissions = (): MissionSave => ({
  open: [],
  progress: {},
  done: [],
  later: [],
  finished: 0,
  swapDay: 0,
  setPieces: 0,
  unseen: [],
});

/** Whatever a save holds, as valid mission progress: each part that is damaged falls back alone. */
export function repairMissions(raw: unknown): MissionSave {
  const out = newMissions();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const whole = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(1e9, Math.max(0, Math.floor(v))) : 0;
  const strings = (v: unknown) => [
    ...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []),
  ];
  const ids = (v: unknown) => strings(v).filter((id) => BY_ID.has(id));
  out.open = ids(r.open).slice(0, OPEN);
  out.done = ids(r.done);
  out.later = ids(r.later);
  if (r.progress && typeof r.progress === 'object')
    for (const [id, v] of Object.entries(r.progress)) {
      const d = BY_ID.get(id);
      // (short of its target: only a run can finish one)
      if (d?.total && whole(v) > 0) out.progress[id] = Math.min(d.target - 1, whole(v));
    }
  // (the count is worth at least the missions on the finished list)
  out.finished = Math.max(Math.min(99_999, whole(r.finished)), out.done.length);
  out.swapDay = whole(r.swapDay);
  out.setPieces = whole(r.setPieces);
  out.unseen = strings(r.unseen);
  return out;
}

// ----- handing them out --------------------------------------------------------------------------
/** What the player has shown they can do. */
export interface MissionCtx {
  bestSector: number;
  /** There is a recorded run to race. */
  ghost: boolean;
}

export function canDo(d: MissionDef, s: MissionSave, ctx: MissionCtx): boolean {
  if ((d.from ?? 0) > ctx.bestSector) return false;
  return d.needs === 'setPiece' ? s.setPieces > 0 : d.needs === 'ghost' ? ctx.ghost : true;
}

/** The next mission to open beside `open`, or undefined (only while almost nothing can be done). */
function pick(s: MissionSave, ctx: MissionCtx, open: string[], not?: string): MissionDef | undefined {
  const free = (d: MissionDef | undefined): d is MissionDef =>
    !!d && !open.includes(d.id) && d.id !== not && canDo(d, s, ctx);
  const families = open.map((id) => BY_ID.get(id)!.family);
  const best = (list: MissionDef[]) => list.find((d) => !families.includes(d.family)) ?? list[0];
  const fresh = MISSIONS.filter((d) => free(d) && !s.done.includes(d.id));
  const again = s.done.map((id) => BY_ID.get(id)).filter(free);
  return (
    best(fresh.filter((d) => !s.later.includes(d.id))) ??
    best(fresh) ??
    best(again.filter((d) => MISSIONS.indexOf(d) >= AGAIN_FROM)) ??
    best(again)
  );
}

/** Fill the empty places. A mission that is open stays open, in its place. */
export function refill(s: MissionSave, ctx: MissionCtx) {
  while (s.open.length < OPEN) {
    const d = pick(s, ctx, s.open);
    if (!d) return;
    s.open.push(d.id);
    s.later = s.later.filter((id) => id !== d.id);
  }
}

export const canSwap = (s: MissionSave, day: number) => s.swapDay !== day;

/** Trade an open mission for another. False when today's swap is used, or there is nothing else. */
export function swap(s: MissionSave, id: string, day: number, ctx: MissionCtx): boolean {
  const at = s.open.indexOf(id);
  if (at < 0 || !canSwap(s, day)) return false;
  const d = pick(
    s,
    ctx,
    s.open.filter((x) => x !== id),
    id,
  );
  if (!d) return false;
  s.open[at] = d.id;
  s.later = [...s.later.filter((x) => x !== id && x !== d.id), id];
  s.swapDay = day;
  return true;
}

// ----- progress ------------------------------------------------------------------------------------
export interface MissionRow {
  id: string;
  text: string;
  now: number;
  target: number;
  /** 0..1 of the way there. */
  part: number;
  done: boolean;
}

/** The open missions and how far each is, with what the run under way (if any) adds. */
export function missionRows(s: MissionSave, t: RunTally | null): MissionRow[] {
  return s.open.map((id) => {
    const d = BY_ID.get(id)!;
    const now = Math.min(d.target, (s.progress[id] ?? 0) + (t ? d.read(t) : 0));
    const from = d.level ? 1 : 0;
    const part = Math.max(0, (now - from) / (d.target - from));
    return { id, text: d.text, now, target: d.target, part, done: now >= d.target };
  });
}

/** What a run did for its missions (the end screen). */
export interface MissionReport {
  /** The three it was run with, as they stood when it ended. */
  rows: MissionRow[];
  rank: number;
  rankUp: boolean;
  /** Missions finished in all, and the count at which this rank began and the next one comes. */
  finished: number;
  rankFrom: number;
  rankNext: number;
}

/**
 * A run is over, or was left: keep what it earned and open the next missions. Call it once a run.
 * `ctx` is what the player can do now, this run included.
 */
export function bankMissions(s: MissionSave, t: RunTally, ctx: MissionCtx): MissionReport {
  const was = rankOf(s.finished);
  const rows = missionRows(s, t);
  s.setPieces += t.setPieces;
  for (const r of rows) {
    if (r.done) {
      delete s.progress[r.id];
      s.done = [...s.done.filter((id) => id !== r.id), r.id];
      s.finished++;
    } else if (BY_ID.get(r.id)!.total && r.now > 0) s.progress[r.id] = r.now;
  }
  // each finished one is replaced where it stood
  const slots = s.open.map((id, i) => (rows[i].done ? null : id));
  slots.forEach((id, i) => {
    if (id) return;
    const d = pick(
      s,
      ctx,
      slots.filter((x) => x !== null),
    );
    slots[i] = d?.id ?? null;
    if (d) s.later = s.later.filter((x) => x !== d.id);
  });
  s.open = slots.filter((x) => x !== null);
  refill(s, ctx);
  const rank = rankOf(s.finished);
  return {
    rows,
    rank,
    rankUp: rank > was,
    finished: s.finished,
    rankFrom: countForRank(rank),
    rankNext: countForRank(rank + 1),
  };
}

// ----- news for the HUD ------------------------------------------------------------------------------
export interface MissionNews extends MissionRow {
  /** How much it is worth showing before other news (HeldLine). */
  points: number;
}

/** How many steps of a mission are worth a line on the way: each of a few, or halves of a long one. */
const steps = (r: MissionRow) => (BY_ID.get(r.id)!.level ? 1 : r.target <= 6 ? r.target : 2);

/**
 * Watches the open missions during a run and says when one is worth a line: a step nearer, or done.
 * What was already so when the run began is not news.
 */
export class MissionWatch {
  private at: number[];

  constructor(
    private readonly s: MissionSave,
    t: RunTally,
  ) {
    this.at = missionRows(s, t).map((r) => this.step(r));
  }

  private step(r: MissionRow) {
    return Math.floor(r.part * steps(r) + 1e-9);
  }

  /** The biggest news since the last call, or null. */
  update(t: RunTally): MissionNews | null {
    let news: MissionNews | null = null;
    missionRows(this.s, t).forEach((r, i) => {
      const k = this.step(r);
      if (k <= this.at[i]) return;
      this.at[i] = k;
      const points = r.done ? 2 : 1;
      if (!news || points > news.points) news = { ...r, points };
    });
    return news;
  }
}

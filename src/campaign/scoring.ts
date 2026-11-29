/**
 * Campaign ranks: a finished level is scored out of 1,000 and given a rank from D to S+
 * (docs/campaign/05). Deterministic and pure: the same result always earns the same score, and
 * nothing here reads or writes the save.
 *
 * The existing courses are not scored here. They keep their own D to S rating
 * (progression/Rating.ts) and their medals, untouched.
 *
 * Public API
 *   scoreLevel(level, result, ctx?)  the score, its rank, the five parts and a tip
 *   rankOf(score)                    the rank a score earns
 *   rankIndex(rank)                  0 (D) … 5 (S+), for comparing ranks
 *   RANK_AT                          the score each rank starts at
 *   RANK_WEIGHTS                     points each part is worth, by rank kind (each row sums to 1,000)
 *   timeValue(seconds, par)          the time curve on its own
 *   types: LevelScore, ScorePart, ScorePartId, ScoreContext
 *
 * The five parts. Each is a value from 0 to 1, multiplied by its weight for the level's rank kind;
 * the score is the rounded sum. The formulas are written out above each function below.
 *   Time         against the level's par, on a forgiving curve
 *   Combat       how the fighting was done: variety, chains, the environment, accuracy
 *   Integrity    damage taken, falls and restarts
 *   Exploration  the shard, secrets, pages and the share of breakable objects broken
 *   Objectives   the level's two optional objectives
 *
 * What counts as found. Exploration and Objectives count what the player holds after this run:
 * anything banked on an earlier run (`ctx.held`) or found on this one. A shard taken last week is
 * not in the level to be taken again, so a replay is not marked down for it. The existing course
 * rating treats its objectives and shards the same way.
 *
 * All numbers are starting values, as document 05 says of its own.
 */
import { RANKS, type LevelResult, type Rank, type RankKind } from './contract';
import { defaultPar, type CampaignLevelMeta } from './levels';

export type ScorePartId = 'time' | 'combat' | 'integrity' | 'exploration' | 'objectives';

/** Score needed for each rank (docs/campaign/05). */
export const RANK_AT: Record<Rank, number> = { D: 0, C: 350, B: 550, A: 720, S: 850, 'S+': 940 };

/** Points each part is worth, by rank kind (docs/campaign/05). Every row sums to 1,000. */
export const RANK_WEIGHTS: Record<RankKind, Record<ScorePartId, number>> = {
  traversal: { time: 450, combat: 100, integrity: 150, exploration: 150, objectives: 150 },
  combat: { time: 150, combat: 400, integrity: 250, exploration: 50, objectives: 150 },
  exploration: { time: 150, combat: 150, integrity: 150, exploration: 350, objectives: 200 },
  mixed: { time: 250, combat: 250, integrity: 200, exploration: 150, objectives: 150 },
  boss: { time: 200, combat: 350, integrity: 300, exploration: 0, objectives: 150 },
};

export interface ScorePart {
  id: ScorePartId;
  label: string;
  /** 0 … 1 */
  value: number;
  /** Points this part is worth on this level. */
  weight: number;
  /** value × weight, unrounded (the length of the bar). */
  points: number;
  /** One line on how to do better at this part. */
  tip: string;
}

export interface LevelScore {
  /** 0 … 1000 */
  score: number;
  rank: Rank;
  /** Time, Combat, Integrity, Exploration, Objectives, in that order. */
  parts: ScorePart[];
  /** The tip of the part that lost the most points; null when nothing was lost. */
  tip: string | null;
  /** The par the time was measured against, in seconds. */
  par: number;
}

/** What scoring needs to know beyond the result itself. Every field has a default. */
export interface ScoreContext {
  /** Par in seconds, from the level's reference run. Default: defaultPar(level). */
  par?: number;
  /** How many weapons the player owns (variety is not asked of a player who has only the sword). Default 1. */
  weaponsOwned?: number;
  /** How many pages the level has. Default: unknown, and pages are then left out of Exploration. */
  pagesTotal?: number;
  /** What the player already held before this run (from the level's saved record). */
  held?: {
    shard?: boolean;
    objectives?: readonly string[];
    secrets?: readonly string[];
    pages?: readonly string[];
  };
}

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
const clampInt = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(x)));
const nonNeg = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
const union = (a: readonly string[] = [], b: readonly string[] = []) => new Set([...a, ...b]).size;

export const rankIndex = (rank: Rank): number => RANKS.indexOf(rank);

export function rankOf(score: number): Rank {
  let rank: Rank = 'D';
  for (const r of RANKS) if (score >= RANK_AT[r]) rank = r;
  return rank;
}

/**
 * Time. r = seconds / par.
 *   r ≤ 1       1                      at or under par: full marks
 *   1 < r ≤ 2   1 − 0.5 (r − 1)        a quarter over par still keeps 87%; twice par keeps half
 *   2 < r ≤ 4   0.5 − 0.25 (r − 2)     nothing left at four times par
 * Continuous, never rising, and gentle near par: a first playthrough is not punished for looking around.
 */
export function timeValue(seconds: number, par: number): number {
  if (!(par > 0) || !Number.isFinite(seconds)) return 0;
  const r = Math.max(0, seconds) / par;
  if (r <= 1) return 1;
  return clamp01(r <= 2 ? 1 - 0.5 * (r - 1) : 0.5 - 0.25 * (r - 2));
}

/**
 * Combat. How the fighting was done, not how many fell. With N = enemies in the level:
 *   N = 0                   1 (nothing to judge: a level without enemies is not marked down)
 *   defeated  D = min(1, defeated / (0.6 N))       60% of the level's enemies is enough; a
 *                                                  player may slip past the rest
 *   variety   V = 0.6 min(1, moveKinds / mk) + 0.4 min(1, weaponsUsed / wk)
 *                 mk = N clamped to 1 … 4          one enemy cannot ask for four kinds of move
 *                 wk = min(weapons owned, N) clamped to 1 … 2
 *   chain     C = min(1, bestChain / ck)           ck = 0.4 N, rounded, clamped to 1 … 5
 *   accuracy  A = shots hit / shots fired          only when shots were fired
 *   environment E = min(1, envKills / ek)          ek = 0.15 N, rounded, clamped to 1 … 3
 *
 *   base   = (0.35 D + 0.35 V + 0.30 C) with no shots fired
 *          = (0.35 D + 0.35 V + 0.30 C + 0.25 A) / 1.25 with shots fired
 *   combat = min(1, base + 0.15 E)
 *
 * Kills made with the environment add on top, so a level with no traps can still reach full marks,
 * and one with traps lets them make up for a short chain or a narrow set of moves.
 */
function combatValue(r: LevelResult, weaponsOwned: number): number {
  const defeated = nonNeg(r.enemies.standard) + nonNeg(r.enemies.elite);
  const n = Math.max(nonNeg(r.enemies.total), defeated);
  if (n <= 0) return 1;
  const d = clamp01(defeated / (0.6 * n));
  const mk = clampInt(n, 1, 4);
  const wk = clampInt(Math.min(Math.max(1, weaponsOwned), n), 1, 2);
  const v = 0.6 * clamp01(nonNeg(r.moveKinds) / mk) + 0.4 * clamp01(new Set(r.weaponsUsed).size / wk);
  const c = clamp01(nonNeg(r.bestChain) / clampInt(0.4 * n, 1, 5));
  let base = 0.35 * d + 0.35 * v + 0.3 * c;
  const fired = nonNeg(r.shots.fired);
  if (fired > 0) base = (base + 0.25 * clamp01(nonNeg(r.shots.hit) / fired)) / 1.25;
  const e = clamp01(nonNeg(r.envKills) / clampInt(0.15 * n, 1, 3));
  return clamp01(base + 0.15 * e);
}

/**
 * Integrity. Starts at 1 and loses
 *   0.06 for each pip of damage taken (a full bar of five pips costs 0.30)
 *   0.05 for each fall (a fall costs no pip, but document 07 counts it here)
 *   0.10 for each restart from a checkpoint with Integrity at zero
 * and stops at 0.
 */
function integrityValue(r: LevelResult): number {
  return clamp01(1 - 0.06 * nonNeg(r.damageTaken) - 0.05 * nonNeg(r.falls) - 0.1 * nonNeg(r.deaths));
}

/**
 * Exploration. A weighted mean of the parts the level has:
 *   0.40  the Keystone shard (held before, or found on this run)
 *   0.25  secrets found / secrets in the level (level.secrets)
 *   0.15  pages collected / pages in the level
 *   0.20  min(1, objects broken / (0.8 × objects in the level))   four in five is enough
 * A part the level does not have (no secrets, no pages, nothing breakable) or whose total is not
 * known is left out, and the others are scaled up to fill its place.
 */
function explorationValue(level: CampaignLevelMeta, r: LevelResult, ctx: ScoreContext): number {
  const held = ctx.held ?? {};
  let sum = 0.4 * (r.shard || held.shard ? 1 : 0);
  let of = 0.4;
  if (level.secrets > 0) {
    sum += 0.25 * clamp01(union(held.secrets, r.secretsFound) / level.secrets);
    of += 0.25;
  }
  if (ctx.pagesTotal !== undefined && ctx.pagesTotal > 0) {
    sum += 0.15 * clamp01(union(held.pages, r.pagesFound) / ctx.pagesTotal);
    of += 0.15;
  }
  const objects = nonNeg(r.objects.total);
  if (objects > 0) {
    sum += 0.2 * clamp01(nonNeg(r.objects.broken) / (0.8 * objects));
    of += 0.2;
  }
  return clamp01(sum / of);
}

/** Objectives. Each of the level's two optional objectives, done on this run or before, is worth half. */
function objectivesValue(level: CampaignLevelMeta, r: LevelResult, ctx: ScoreContext): number {
  const have = new Set([...(ctx.held?.objectives ?? []), ...r.optionalDone]);
  return level.optional.filter((o) => have.has(o.id)).length / level.optional.length;
}

const LABEL: Record<ScorePartId, string> = {
  time: 'Time',
  combat: 'Combat',
  integrity: 'Integrity',
  exploration: 'Exploration',
  objectives: 'Objectives',
};

function tipFor(
  id: ScorePartId,
  level: CampaignLevelMeta,
  r: LevelResult,
  par: number,
  ctx: ScoreContext,
): string {
  const held = ctx.held ?? {};
  switch (id) {
    case 'time': {
      const m = Math.floor(par / 60);
      const s = String(Math.round(par % 60)).padStart(2, '0');
      return `Par is ${m}:${s}. Keep moving between fights and carry speed through landings.`;
    }
    case 'combat':
      if (r.enemies.standard + r.enemies.elite === 0)
        return 'The fights were left unfought. Take on at least some of them.';
      if (r.bestChain < 2) return 'Chain defeats: take the next enemy before the chain runs out.';
      if (r.moveKinds < 3)
        return 'Vary your attacks: different moves and weapons count for more than repeats.';
      if (r.shots.fired > 0 && r.shots.hit / r.shots.fired < 0.5)
        return 'Make your shots count: accuracy is part of the Combat score.';
      return 'Use the level against them: traps, drops and beams add to the Combat score.';
    case 'integrity':
      if (r.deaths > 0) return 'Watch for the tell before each attack. Restarts cost the most Integrity.';
      if (r.falls > r.damageTaken) return 'Falls count against Integrity. Slow down for the hard jumps.';
      return 'Watch for the tell before each attack, and step out of it.';
    case 'exploration':
      if (!r.shard && !held.shard) return `The Keystone shard is still here. ${level.shardHint}`;
      if (union(held.secrets, r.secretsFound) < level.secrets)
        return 'There are secret areas still unfound. Cracked walls and odd ledges hide rooms.';
      return 'Break more of what can be broken, and pick up any pages on the way.';
    case 'objectives': {
      const have = new Set([...(held.objectives ?? []), ...r.optionalDone]);
      const open = level.optional.find((o) => !have.has(o.id));
      return open ? `Still open: ${open.label}.` : 'Both optional objectives are done.';
    }
  }
}

/** Score a finished level. `level` is the level's metadata; `ctx` is described on ScoreContext. */
export function scoreLevel(
  level: CampaignLevelMeta,
  result: LevelResult,
  ctx: ScoreContext = {},
): LevelScore {
  const par = ctx.par !== undefined && ctx.par > 0 ? ctx.par : defaultPar(level);
  const weights = RANK_WEIGHTS[level.rankKind];
  const values: Record<ScorePartId, number> = {
    time: timeValue(result.seconds, par),
    combat: combatValue(result, ctx.weaponsOwned ?? 1),
    integrity: integrityValue(result),
    exploration: explorationValue(level, result, ctx),
    objectives: objectivesValue(level, result, ctx),
  };
  const parts = (Object.keys(LABEL) as ScorePartId[]).map((id): ScorePart => ({
    id,
    label: LABEL[id],
    value: values[id],
    weight: weights[id],
    points: values[id] * weights[id],
    tip: tipFor(id, level, result, par, ctx),
  }));
  const score = Math.round(parts.reduce((n, p) => n + p.points, 0));
  // the part that lost the most points (the first of them on a tie)
  let worst: ScorePart | null = null;
  for (const p of parts) if (p.weight - p.points > (worst ? worst.weight - worst.points : 0.5)) worst = p;
  return { score, rank: rankOf(score), parts, tip: worst ? worst.tip : null, par };
}

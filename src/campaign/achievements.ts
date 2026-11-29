/**
 * Campaign achievements: the framework, the lifetime counters they read, and the rules that pay
 * them. The definitions themselves are configuration: the achievements every chapter shares are
 * below, and each chapter adds its own with `registerAchievements` (Chapter 1: achievements-ch1.ts).
 * A future chapter adds one file and one import, and nothing here changes.
 *
 * Public API
 *   registerAchievements(defs)          add achievements (ids must be unique; prefix 'c:')
 *   campaignAchievements()              every registered achievement, in display order
 *   campaignAchievement(id)             one, or undefined
 *   recordRunStats(save, result)        fold a finished level into the lifetime counters
 *   bumpStat(save, key, by?)            count one thing (a purchase, an equip, a weapon claimed)
 *   checkCampaignAchievements(save, run?)  award every achievement whose condition now holds; pays
 *                                       its Credits; returns what was earned (in award order)
 *   achievementState(save, def)         'locked' | 'open' | 'done', with progress and goal
 *   ACH_CREDITS                         Credits per tier
 *   types: CampaignAchievementDef, AchCategory, AchTier, AchRun, AchView, Earned
 *
 * Rules
 *  - An achievement is earned once. Its id goes into the save's `achievements` map (the same map
 *    the time-trial achievements use; campaign ids start with 'c:' so they never collide) with the
 *    time it was earned. Its Credits are paid in the same step, so they can never be paid twice.
 *  - 'locked' means its chapter is not open yet: the name shows, the details do not. A `secret`
 *    one shows as '???' until earned.
 *  - Counters live in `save.campaign.stats` and only ever go up, so progress survives a refresh.
 */
import type { ChapterId, LevelResult, Rank } from './contract';
import { CAMPAIGN_LEVELS, chapterLevels, type CampaignLevelMeta } from './levels';
import { chapterOpen, ownedWeapons, shardCount } from './progress';
import type { LevelOutcome } from './rewards';
import type { CampaignBlocks } from './saveBlocks';
import { rankIndex } from './scoring';

export type AchCategory = 'levels' | 'chapters' | 'combat' | 'collection' | 'mastery';
export type AchTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export const ACH_CATEGORIES: readonly { id: AchCategory; label: string }[] = [
  { id: 'levels', label: 'Levels' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'combat', label: 'Combat' },
  { id: 'collection', label: 'Collection' },
  { id: 'mastery', label: 'Mastery' },
];

/** Credits paid when an achievement of each tier is earned. */
export const ACH_CREDITS: Record<AchTier, number> = { bronze: 100, silver: 250, gold: 500, platinum: 1000 };

export type AchSave = CampaignBlocks & { achievements: Record<string, number> };

/** The level that just finished, when the check follows one. */
export interface AchRun {
  level: CampaignLevelMeta;
  result: LevelResult;
  outcome: LevelOutcome;
}

export interface AchContext {
  save: AchSave;
  run: AchRun | null;
  stat(key: string): number;
}

export interface CampaignAchievementDef {
  id: string;
  name: string;
  desc: string;
  category: AchCategory;
  tier: AchTier;
  /** Shown as locked until this chapter is open. Absent: always open. */
  chapter?: ChapterId;
  /** Name and description hidden until earned. */
  secret?: boolean;
  /** A counter achievement: earned when `progress` reaches `goal`; the list shows a bar. */
  goal?: number;
  progress?(c: AchContext): number;
  /** Any other condition (a run's result, a state of the save). */
  test?(c: AchContext): boolean;
}

export interface Earned {
  def: CampaignAchievementDef;
  credits: number;
}

const registry: CampaignAchievementDef[] = [];
const byId = new Map<string, CampaignAchievementDef>();

export function registerAchievements(defs: readonly CampaignAchievementDef[]) {
  for (const d of defs) {
    if (!d.id.startsWith('c:')) throw new Error(`Campaign achievement ids start with 'c:': ${d.id}`);
    if (byId.has(d.id)) throw new Error(`Duplicate campaign achievement: ${d.id}`);
    registry.push(d);
    byId.set(d.id, d);
  }
}

export const campaignAchievements = (): readonly CampaignAchievementDef[] => registry;
export const campaignAchievement = (id: string) => byId.get(id);

// ----- counters ---------------------------------------------------------------------------------
export function bumpStat(save: CampaignBlocks, key: string, by = 1) {
  if (!(by > 0)) return;
  save.campaign.stats[key] = Math.floor((save.campaign.stats[key] ?? 0) + by);
}

/** Fold a finished level into the lifetime counters. Call once per finished run, before checking. */
export function recordRunStats(save: CampaignBlocks, result: LevelResult) {
  const kills = result.enemies.standard + result.enemies.elite;
  bumpStat(save, 'runs');
  bumpStat(save, 'kills', kills);
  bumpStat(save, 'elites', result.enemies.elite);
  bumpStat(save, 'envKills', result.envKills);
  for (const [kind, n] of Object.entries(result.kills ?? {})) bumpStat(save, `kills:${kind}`, n ?? 0);
  if (result.damageTaken === 0 && result.deaths === 0 && result.falls === 0) bumpStat(save, 'flawless');
  if (result.difficulty === 'hard') bumpStat(save, `hard:${result.levelId}`);
  const chain = Math.floor(result.bestChain);
  if (chain > (save.campaign.stats.bestChain ?? 0)) save.campaign.stats.bestChain = chain;
}

// ----- state and awarding -----------------------------------------------------------------------
const ctxOf = (save: AchSave, run: AchRun | null): AchContext => ({
  save,
  run,
  stat: (k) => save.campaign.stats[k] ?? 0,
});

export interface AchView {
  state: 'locked' | 'open' | 'done';
  /** For counter achievements: how far along, capped at the goal. */
  progress: number;
  goal: number;
  earnedAt: number | null;
}

export function achievementState(save: AchSave, def: CampaignAchievementDef): AchView {
  const at = save.achievements[def.id];
  const goal = def.goal ?? 0;
  if (at) return { state: 'done', progress: goal, goal, earnedAt: at };
  const locked = def.chapter !== undefined && !chapterOpen(save, def.chapter);
  let progress = 0;
  if (goal && def.progress && !locked) {
    try {
      progress = Math.max(0, Math.min(goal, Math.floor(def.progress(ctxOf(save, null)))));
    } catch {
      progress = 0;
    }
  }
  return { state: locked ? 'locked' : 'open', progress, goal, earnedAt: null };
}

/**
 * Award every achievement whose condition now holds, pay their Credits into the wallet, and
 * return them. Safe to call at any time and as often as wanted: an earned one is never earned again.
 */
export function checkCampaignAchievements(
  save: AchSave,
  run: AchRun | null = null,
  now = Date.now(),
): Earned[] {
  const c = ctxOf(save, run);
  const out: Earned[] = [];
  // two passes: some achievements count others earned in the same sweep
  for (let pass = 0; pass < 2; pass++) {
    for (const def of registry) {
      if (save.achievements[def.id]) continue;
      if (def.chapter !== undefined && !chapterOpen(save, def.chapter)) continue;
      let ok: boolean;
      try {
        ok =
          (def.goal !== undefined && !!def.progress && def.progress(c) >= def.goal) ||
          (!!def.test && def.test(c));
      } catch {
        ok = false;
      }
      if (!ok) continue;
      save.achievements[def.id] = now;
      const credits = ACH_CREDITS[def.tier];
      save.wallet.credits += credits;
      save.wallet.earnedTotal += credits;
      out.push({ def, credits });
    }
  }
  return out;
}

// ----- helpers for definitions ------------------------------------------------------------------
export const levelDone = (save: CampaignBlocks, id: string) => !!save.campaign.levels[id]?.done;
export const levelRankAtLeast = (save: CampaignBlocks, id: string, rank: Rank) => {
  const r = save.campaign.levels[id]?.bestRank;
  return !!r && rankIndex(r) >= rankIndex(rank);
};
export const chapterCount = (save: CampaignBlocks, ch: ChapterId, f: (id: string) => boolean) =>
  chapterLevels(ch).filter((l) => f(l.id)).length;
export const campaignAchievementCount = (save: AchSave) =>
  registry.filter((d) => save.achievements[d.id]).length;

// ----- the achievements every chapter shares ----------------------------------------------------
registerAchievements([
  {
    id: 'c:kills-100',
    name: 'Rubble Maker',
    desc: 'Defeat 100 Wardens in the campaign.',
    category: 'combat',
    tier: 'bronze',
    goal: 100,
    progress: (c) => c.stat('kills'),
  },
  {
    id: 'c:kills-500',
    name: 'Quarry Run',
    desc: 'Defeat 500 Wardens in the campaign.',
    category: 'combat',
    tier: 'silver',
    goal: 500,
    progress: (c) => c.stat('kills'),
  },
  {
    id: 'c:elites-15',
    name: 'Perfection Is Brittle',
    desc: 'Defeat 15 perfected (elite) Wardens.',
    category: 'combat',
    tier: 'silver',
    goal: 15,
    progress: (c) => c.stat('elites'),
  },
  {
    id: 'c:env-10',
    name: 'Let the City Help',
    desc: 'Defeat 10 enemies with the environment: traps, presses and falling things.',
    category: 'combat',
    tier: 'bronze',
    goal: 10,
    progress: (c) => c.stat('envKills'),
  },
  {
    id: 'c:chain-25',
    name: 'Unbroken',
    desc: 'Reach a chain of 25 in a campaign level.',
    category: 'combat',
    tier: 'silver',
    goal: 25,
    progress: (c) => c.stat('bestChain'),
  },
  {
    id: 'c:flawless-1',
    name: 'Untouched',
    desc: 'Finish a campaign level without taking a hit, falling or going down.',
    category: 'mastery',
    tier: 'silver',
    goal: 1,
    progress: (c) => c.stat('flawless'),
  },
  {
    id: 'c:credits-5000',
    name: 'Paid in Full',
    desc: 'Earn 5,000 Credits in total.',
    category: 'collection',
    tier: 'bronze',
    goal: 5000,
    progress: (c) => c.save.wallet.earnedTotal,
  },
  {
    id: 'c:credits-25000',
    name: 'Courier of the Year',
    desc: 'Earn 25,000 Credits in total.',
    category: 'collection',
    tier: 'gold',
    goal: 25000,
    progress: (c) => c.save.wallet.earnedTotal,
  },
  {
    id: 'c:shop-first',
    name: 'Window Shopping, Then Not',
    desc: 'Buy something in the shop.',
    category: 'collection',
    tier: 'bronze',
    goal: 1,
    progress: (c) => c.save.owned.length,
  },
  {
    id: 'c:shop-5',
    name: 'Fresh Coat',
    desc: 'Own 5 shop items.',
    category: 'collection',
    tier: 'silver',
    goal: 5,
    progress: (c) => c.save.owned.length,
  },
  {
    id: 'c:equip',
    name: 'Dressed for the Route',
    desc: 'Equip a finish, effect or trail you bought.',
    category: 'collection',
    tier: 'bronze',
    goal: 1,
    progress: (c) => c.stat('equips'),
  },
  {
    id: 'c:weapons-2',
    name: 'Second Edge',
    desc: 'Own two weapons.',
    category: 'collection',
    tier: 'silver',
    goal: 2,
    progress: (c) => ownedWeapons(c.save).length,
  },
  {
    id: 'c:shards-all',
    name: 'Every Keystone',
    desc: 'Hold all sixty Keystone shards.',
    category: 'collection',
    tier: 'platinum',
    goal: CAMPAIGN_LEVELS.length,
    progress: (c) => shardCount(c.save),
  },
]);

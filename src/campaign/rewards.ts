/**
 * Finishing a campaign level: the record, the rank, the Credits and what it unlocked
 * (docs/campaign/05). This is the only place that pays Credits.
 *
 * Public API
 *   completeLevel(save, level, result, ctx?)  apply a finished level to the save; returns everything
 *                                             the results screen shows (LevelOutcome)
 *   leaveLevel(save, level, kept)             the level was left through the menu: bank the shard
 *                                             and pages picked up, and nothing else
 *   CREDITS                                   the reward table
 *   chapterMultiplier(chapter)                1.0 … 1.5
 *   types: LevelOutcome, LeaveOutcome, RewardLine, RewardKind, Unlocked, CompleteContext
 *
 * Both functions change `save` in memory. The caller writes it to storage (SaveSystem.flush()).
 * `level` is a level id or its metadata; it is the caller's job to start only levels whose state
 * is 'open' or 'done' (progress.ts), and these functions do not check it again.
 *
 * The reward table (docs/campaign/05), with m = 1.0, 1.1, 1.2, 1.3, 1.4, 1.5 for chapters 1 … 6:
 *   First completion      300 × m                       once
 *   Replay completion     75 × m (a quarter)            every replay, instead of the 300 × m
 *   Keystone shard        200                           once, when the level is first finished
 *                                                       (or the shard is found and the level left)
 *   Seeker bonus          150                           once: the shard found where it hides
 *   Optional objective    100 each                      once each
 *   Secret area           75 each                       once each, up to the level's count
 *   Best rank             D 0, C 50, B 100, A 200,      the difference, when the best rank is beaten
 *                         S 350, S+ 500
 *   Enemies               5 standard, 15 elite,         every run; a quarter on replays
 *                         at most 150 a run
 *   Destruction           1 per 5 objects,              every run; a quarter on replays
 *                         at most 40 a run
 *   Boss, first defeat    600                           once
 *   Chapter completed     1,000                         once
 *   All ten shards        500                           once per chapter
 * Amounts are whole Credits: 75 × m is rounded to the nearest, and a quarter is rounded down.
 *
 * Rules that keep it honest
 *  - One-off rewards are paid from the level's saved record, so a replay cannot earn them again.
 *  - A found shard is never awarded twice, and is kept whether the level is finished or left.
 *  - The balance only ever goes up here. Credits leave the wallet only through shop.buy().
 *  - Ranks are recorded on Standard and Hard (docs/campaign/07). On Story the rank is worked out
 *    and shown, but the best rank is not changed and no rank reward is paid.
 *  - A chapter's weapon unlocks at the moment its final level is done and all ten of its shards
 *    are held, whichever comes last. The next chapter opens on the tenth level, shards or not.
 */
import {
  CHAPTER_WEAPON,
  type ChapterId,
  type Difficulty,
  type LevelResult,
  type Rank,
  type WeaponId,
} from './contract';
import {
  CAMPAIGN_LEVELS,
  LEVELS_PER_CHAPTER,
  campaignLevel,
  chapterLevels,
  levelAfter,
  type CampaignLevelMeta,
} from './levels';
import { levelState, missingShards, ownedWeapons, shardCount, type Built, type LevelState } from './progress';
import { emptyLevelRecord, hasWeapon, type CampaignBlocks } from './saveBlocks';
import { rankIndex, scoreLevel, type LevelScore } from './scoring';

/**
 * The reward table (document 05), for runs of five a chapter: each run is two of the original
 * levels back to back, so what a run pays (completion, rank, shard, objectives, secrets, caps) is
 * what two levels paid, and the campaign's total is what it was with sixty levels. Kills pay per
 * kill; the boss, the chapter and the shard set pay once, as before.
 */
export const CREDITS = {
  firstCompletion: 600,
  replayCompletion: 150,
  shard: 400,
  seeker: 300,
  objective: 200,
  secret: 135,
  rank: { D: 0, C: 100, B: 200, A: 400, S: 700, 'S+': 1000 } as Record<Rank, number>,
  enemy: 5,
  eliteEnemy: 15,
  enemyCap: 300,
  objectsPerCredit: 5,
  destructionCap: 80,
  /** Enemies and destruction pay this fraction on a replay. */
  replayShare: 1 / 4,
  boss: 600,
  chapter: 1000,
  shardSet: 500,
} as const;

/** 1.0 for chapter 1, rising by 0.1 a chapter to 1.5. */
export const chapterMultiplier = (chapter: ChapterId): number => (9 + chapter) / 10;

export type RewardKind =
  | 'completion'
  | 'replay'
  | 'rank'
  | 'shard'
  | 'seeker'
  | 'objective'
  | 'secret'
  | 'enemies'
  | 'destruction'
  | 'boss'
  | 'chapter'
  | 'shard-set'
  | 'achievement';

/** One line of the itemised list. Only lines that paid something are listed. */
export interface RewardLine {
  kind: RewardKind;
  label: string;
  credits: number;
}

export interface Unlocked {
  /** The level this run opened, by the rules. It may not be built: see LevelOutcome.next. */
  level: string | null;
  /** This run finished the chapter's tenth level. */
  chapterComplete: ChapterId | null;
  /** The chapter that opened as a result. */
  chapterOpened: ChapterId | null;
  /** This run unlocked the weapon: play its assembly. */
  weapon: WeaponId | null;
  /** The final level is now done but shards are missing: the assembly waits, and these levels hold them. */
  weaponWaiting: { weapon: WeaponId; missing: string[] } | null;
  /** This run finished the sixtieth level. */
  campaignComplete: boolean;
  /** This run brought the count to all sixty shards (the added closing panel). */
  allShards: boolean;
}

export interface LevelOutcome {
  level: CampaignLevelMeta;
  difficulty: Difficulty;
  /** This was the first time the level was finished. */
  first: boolean;
  /** The score, its five parts and the tip. */
  score: LevelScore;
  rank: Rank;
  /** False on Story: the rank is shown, not recorded, and pays nothing. */
  rankRecorded: boolean;
  /** The best rank before this run, and whether this run beat it. */
  previousRank: Rank | null;
  newBestRank: boolean;
  time: { seconds: number; par: number; previousBest: number | null; isBest: boolean };
  /**
   * The level's Keystone shard: unlocked by finishing the level this run, found in the level on
   * this run (which also unlocks it), or already held from before.
   */
  shard: 'unlocked' | 'found' | 'held';
  /** The Seeker find: the shard picked up where it hides. Missed: `shardHint` says roughly where. */
  seeker: 'found' | 'held' | 'missed';
  shardHint: string | null;
  /** The two optional objectives: done on this run, newly done, and done ever. */
  objectives: { id: string; label: string; done: boolean; newly: boolean; ever: boolean }[];
  secrets: { found: number; total: number; newly: number };
  /** Pages collected for the first time on this run. */
  newPages: string[];
  enemies: { standard: number; elite: number; total: number };
  objects: { broken: number; total: number };
  /** Credits earned, itemised; their sum; and the balance afterwards. */
  rewards: RewardLine[];
  credits: number;
  balance: number;
  unlocked: Unlocked;
  /** progression: achievements this run earned (added by the game after completeLevel; their Credits are in `rewards`). */
  achievements?: { id: string; name: string; desc: string; tier: string; credits: number }[];
  /** The level after this one and its state now ('unbuilt' means it is not out yet); null after the last. */
  next: { id: string; state: LevelState } | null;
}

export interface LeaveOutcome {
  level: CampaignLevelMeta;
  /** The shard was picked up and is now banked, was already held, or was not picked up. */
  shard: 'found' | 'held' | 'none';
  newPages: string[];
  rewards: RewardLine[];
  credits: number;
  balance: number;
  /** A banked shard can complete the set, and with the final level done, the weapon. */
  weapon: WeaponId | null;
  allShards: boolean;
}

/** What `completeLevel` needs from the level that was played. All optional. */
export interface CompleteContext {
  /** Par in seconds from the level's reference run. Default: levels.defaultPar. */
  par?: number;
  /** How many pages the level has. Default: unknown; pages are then left out of the Exploration score. */
  pagesTotal?: number;
  /** Which levels exist in this build, for `next.state`. Default: levels/campaign isBuilt. */
  built?: Built;
  // story: the chapter's weapon is not unlocked here but held for its assembly (the game passes
  // true): `unlocked.weapon` then means "the assembly is ready to play", and the weapon is owned
  // once campaign/story claimWeapon runs (after the assembly plays or is skipped).
  holdWeapon?: boolean;
}

type Save = CampaignBlocks;
const whole = (x: number) => (Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);

function resolve(level: string | CampaignLevelMeta): CampaignLevelMeta {
  const meta = typeof level === 'string' ? campaignLevel(level) : level;
  if (!meta) throw new Error(`Unknown campaign level: ${String(level)}`);
  return meta;
}

const doneIn = (save: Save, chapter: ChapterId) =>
  chapterLevels(chapter).filter((l) => save.campaign.levels[l.id]?.done).length;

function addNew(into: string[], ids: readonly string[]): string[] {
  const added: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !id || into.includes(id)) continue;
    into.push(id);
    added.push(id);
  }
  return added;
}

function pay(save: Save, rewards: RewardLine[]): number {
  const credits = rewards.reduce((n, r) => n + r.credits, 0);
  save.wallet.credits += credits;
  save.wallet.earnedTotal += credits;
  return credits;
}

/**
 * After a shard was banked or a level finished: pay the all-ten-shards reward once, and unlock the
 * chapter's weapon once its final level is done and all ten shards are held.
 */
function settleChapter(
  save: Save,
  chapter: ChapterId,
  rewards: RewardLine[],
  // story: true when the weapon waits for its assembly (claimed by campaign/story claimWeapon)
  hold = false,
): WeaponId | null {
  const c = save.campaign;
  const levels = chapterLevels(chapter);
  if (shardCount(save, chapter) < levels.length) return null;
  if (!c.shardSets.includes(chapter)) {
    c.shardSets.push(chapter);
    rewards.push({ kind: 'shard-set', label: 'All five Keystone shards', credits: CREDITS.shardSet });
  }
  const weapon = CHAPTER_WEAPON[chapter];
  if (hasWeapon(save, weapon) || !c.levels[levels[levels.length - 1].id]?.done) return null;
  // story: a held weapon stays 'ready' (progress.weaponAssembly) until its assembly is shown, and
  // every run that settles the chapter meanwhile reports it as ready to assemble
  if (hold) return weapon;
  c.weapons.push(weapon);
  return weapon;
}

/**
 * Apply a finished level to the save and return what the results screen shows.
 *
 * In order: score the run (scoring.ts), update the level's record (best time, best rank, shard,
 * objectives, secrets, pages), work out the rewards by the table above, pay them, then report what
 * the run unlocked.
 */
export function completeLevel(
  save: Save,
  level: string | CampaignLevelMeta,
  result: LevelResult,
  ctx: CompleteContext = {},
): LevelOutcome {
  const meta = resolve(level);
  const c = save.campaign;
  const rec = (c.levels[meta.id] ??= emptyLevelRecord());
  const first = !rec.done;
  const m10 = 9 + meta.chapter; // the chapter multiplier in tenths, so the sums stay whole
  const shardsBefore = shardCount(save);
  const doneBefore = CAMPAIGN_LEVELS.filter((l) => c.levels[l.id]?.done).length;

  // ----- the score, against what was held before this run
  const score = scoreLevel(meta, result, {
    par: ctx.par,
    pagesTotal: ctx.pagesTotal,
    weaponsOwned: ownedWeapons(save).length,
    held: { shard: rec.seeker, objectives: rec.objectives, secrets: rec.secrets, pages: rec.pages },
  });

  // ----- the record
  const rewards: RewardLine[] = [];
  rec.done = true;
  rec.completions++;
  rewards.push(
    first
      ? { kind: 'completion', label: 'Level complete', credits: (CREDITS.firstCompletion * m10) / 10 }
      : { kind: 'replay', label: 'Replay', credits: Math.round((CREDITS.replayCompletion * m10) / 10) },
  );

  const previousBest = rec.bestTime;
  const timed = Number.isFinite(result.seconds) && result.seconds > 0;
  const isBest = timed && (previousBest === null || result.seconds < previousBest);
  if (isBest) rec.bestTime = result.seconds;

  const previousRank = rec.bestRank;
  const rankRecorded = result.difficulty !== 'story';
  const newBestRank =
    rankRecorded && (previousRank === null || rankIndex(score.rank) > rankIndex(previousRank));
  if (rankRecorded) rec.bestScore = Math.max(rec.bestScore, score.score);
  if (newBestRank) {
    rec.bestRank = score.rank;
    const gain = CREDITS.rank[score.rank] - (previousRank ? CREDITS.rank[previousRank] : 0);
    if (gain > 0)
      rewards.push({
        kind: 'rank',
        label: previousRank ? `Rank ${score.rank} (was ${previousRank})` : `Rank ${score.rank}`,
        credits: gain,
      });
  }

  // version 5: finishing the level unlocks its shard, found or not; finding it where it hides is
  // the Seeker bonus, paid once (and the Exploration score's share for the shard)
  let shard: LevelOutcome['shard'] = 'held';
  if (!rec.shard) {
    rec.shard = true;
    shard = result.shard ? 'found' : 'unlocked';
    rewards.push({ kind: 'shard', label: 'Keystone shard unlocked', credits: CREDITS.shard });
  }
  let seeker: LevelOutcome['seeker'] = rec.seeker ? 'held' : 'missed';
  if (result.shard && !rec.seeker) {
    rec.seeker = true;
    seeker = 'found';
    rewards.push({ kind: 'seeker', label: 'Seeker: found where it hid', credits: CREDITS.seeker });
  }

  const objectives = meta.optional.map((o) => {
    const done = result.optionalDone.includes(o.id);
    const newly = done && !rec.objectives.includes(o.id);
    if (newly) {
      rec.objectives.push(o.id);
      rewards.push({ kind: 'objective', label: o.label, credits: CREDITS.objective });
    }
    return { id: o.id, label: o.label, done, newly, ever: rec.objectives.includes(o.id) };
  });

  // secrets pay once each, and never for more than the level is said to have
  const paidBefore = Math.min(meta.secrets, rec.secrets.length);
  addNew(rec.secrets, result.secretsFound);
  const found = Math.min(meta.secrets, rec.secrets.length);
  if (found > paidBefore)
    rewards.push({
      kind: 'secret',
      label: found - paidBefore > 1 ? `Secret areas × ${found - paidBefore}` : 'Secret area',
      credits: (found - paidBefore) * CREDITS.secret,
    });

  const newPages = addNew(rec.pages, result.pagesFound);

  // enemies and destruction pay on every run, capped, and a quarter on replays
  const share = first ? 1 : CREDITS.replayShare;
  const standard = whole(result.enemies.standard);
  const elite = whole(result.enemies.elite);
  const enemies = Math.floor(
    Math.min(CREDITS.enemyCap, standard * CREDITS.enemy + elite * CREDITS.eliteEnemy) * share,
  );
  if (enemies > 0) rewards.push({ kind: 'enemies', label: 'Enemies defeated', credits: enemies });
  const broken = whole(result.objects.broken);
  const destruction = Math.floor(
    Math.min(CREDITS.destructionCap, Math.floor(broken / CREDITS.objectsPerCredit)) * share,
  );
  if (destruction > 0)
    rewards.push({ kind: 'destruction', label: 'Objects destroyed', credits: destruction });

  if (first && meta.kind === 'boss')
    rewards.push({ kind: 'boss', label: 'Boss defeated', credits: CREDITS.boss });

  // ----- the chapter
  const unlocked: Unlocked = {
    level: null,
    chapterComplete: null,
    chapterOpened: null,
    weapon: null,
    weaponWaiting: null,
    campaignComplete: false,
    allShards: false,
  };
  const after = levelAfter(meta.id);
  if (doneIn(save, meta.chapter) === LEVELS_PER_CHAPTER && !c.chaptersDone.includes(meta.chapter)) {
    c.chaptersDone.push(meta.chapter);
    rewards.push({ kind: 'chapter', label: 'Chapter completed', credits: CREDITS.chapter });
    unlocked.chapterComplete = meta.chapter;
    if (after) {
      unlocked.chapterOpened = after.chapter;
      unlocked.level = after.id;
    }
  } else if (first && after && after.chapter === meta.chapter) unlocked.level = after.id;

  unlocked.weapon = settleChapter(save, meta.chapter, rewards, ctx.holdWeapon);
  if (
    first &&
    meta.index === LEVELS_PER_CHAPTER &&
    !hasWeapon(save, CHAPTER_WEAPON[meta.chapter]) &&
    !unlocked.weapon && // story: a held weapon is ready, not waiting
    missingShards(save, meta.chapter).length > 0
  )
    unlocked.weaponWaiting = {
      weapon: CHAPTER_WEAPON[meta.chapter],
      missing: missingShards(save, meta.chapter),
    };
  unlocked.campaignComplete = first && doneBefore + 1 === CAMPAIGN_LEVELS.length;
  unlocked.allShards = shardsBefore < CAMPAIGN_LEVELS.length && shardCount(save) === CAMPAIGN_LEVELS.length;

  const credits = pay(save, rewards);
  return {
    level: meta,
    difficulty: result.difficulty,
    first,
    score,
    rank: score.rank,
    rankRecorded,
    previousRank,
    newBestRank,
    time: { seconds: result.seconds, par: score.par, previousBest, isBest },
    shard,
    seeker,
    shardHint: seeker === 'missed' ? meta.shardHint : null,
    objectives,
    secrets: { found, total: meta.secrets, newly: found - paidBefore },
    newPages,
    enemies: { standard, elite, total: Math.max(whole(result.enemies.total), standard + elite) },
    objects: { broken, total: Math.max(whole(result.objects.total), broken) },
    rewards,
    credits,
    balance: save.wallet.credits,
    unlocked,
    next: after ? { id: after.id, state: levelState(save, after.id, ctx.built) } : null,
  };
}

/**
 * The level was left through the menu without being finished. Document 05: a shard, once picked
 * up, is kept. Pages are kept the same way (they are pickups, and pay nothing). Everything else
 * (completion, time, rank, objectives, secrets, enemies, destruction) needs a finished level.
 */
export function leaveLevel(
  save: Save,
  level: string | CampaignLevelMeta,
  // story: `holdWeapon` as in CompleteContext
  kept: { shard: boolean; pagesFound?: readonly string[]; holdWeapon?: boolean },
): LeaveOutcome {
  const meta = resolve(level);
  const rewards: RewardLine[] = [];
  const existing = save.campaign.levels[meta.id];
  const shardsBefore = shardCount(save);
  let shard: LeaveOutcome['shard'] = existing?.shard ? 'held' : 'none';
  let newPages: string[] = [];
  let weapon: WeaponId | null = null;
  if ((kept.shard && !existing?.seeker) || kept.pagesFound?.length) {
    const rec = (save.campaign.levels[meta.id] ??= emptyLevelRecord());
    newPages = addNew(rec.pages, kept.pagesFound ?? []);
    if (kept.shard && !rec.seeker) {
      // a shard picked up is kept: it is held and the Seeker find counts, finished or not
      rec.seeker = true;
      rewards.push({ kind: 'seeker', label: 'Seeker: found where it hid', credits: CREDITS.seeker });
      if (!rec.shard) {
        rec.shard = true;
        shard = 'found';
        rewards.push({ kind: 'shard', label: 'Keystone shard unlocked', credits: CREDITS.shard });
        weapon = settleChapter(save, meta.chapter, rewards, kept.holdWeapon);
      }
    }
  }
  const credits = pay(save, rewards);
  return {
    level: meta,
    shard,
    newPages,
    rewards,
    credits,
    balance: save.wallet.credits,
    weapon,
    allShards: shardsBefore < CAMPAIGN_LEVELS.length && shardCount(save) === CAMPAIGN_LEVELS.length,
  };
}

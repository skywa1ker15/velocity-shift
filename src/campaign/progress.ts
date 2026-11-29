/**
 * Campaign progression: what is locked, open or done, Keystone shards, and weapon assembly.
 * Read-only over the save, except the three small setters at the bottom. Finishing a level, which
 * is what changes progress, is rewards.ts.
 *
 * Public API
 *   levelState(save, levelId, built?)      'locked' | 'unbuilt' | 'open' | 'done'
 *   levelRecord(save, levelId)             the level's saved record (an empty one if never played)
 *   chapterOpen(save, chapter)             have the rules opened this chapter
 *   chapterProgress(save, chapter, built?) levels done, shards held, percentage, what is built
 *   campaignProgress(save)                 the same for all sixty levels
 *   nextLevel(save, built?)                the first level that is open and not yet done, or null
 *   hasShard(save, levelId)
 *   shardCount(save, chapter?)             shards held in a chapter, or in the whole campaign
 *   missingShards(save, chapter?)          ids of the levels that still hold their shard
 *   weaponAssembly(save, chapter)          is the chapter's weapon owned, ready, or waiting on shards
 *   ownedWeapons(save)                     weapons unlocked, sword first
 *   hasWeapon(save, weapon)
 *   setLastWeapon(save, weapon)            remember the weapon in hand (only one that is unlocked)
 *   setDifficulty(save, difficulty)
 *   campaignSimOptions(save)               difficulty, weapons owned and weapon in hand, for the Simulation
 *   types: LevelState, Built, ChapterProgress, CampaignProgress, WeaponAssembly
 *
 * `built` says which levels exist in this build. It defaults to `isBuilt` from levels/campaign;
 * tests pass their own.
 *
 * The rules (docs/campaign/05, 08)
 *  - Chapter 1 is open from the start. A chapter opens when all ten levels of the one before it
 *    are done. Shards have no say in it.
 *  - Inside an open chapter, the first level is open and each other level opens when the one
 *    before it is done. A done level stays playable. Nothing can be skipped: a level is open only
 *    when every level before it in the campaign is done.
 *  - A level that is not built is 'unbuilt', whatever else is true of it, and is never offered as
 *    playable. Its saved record, if it has one, is untouched.
 *  - Everything above is worked out from the level records themselves, so no stored flag can
 *    disagree with it.
 */
import { isBuilt } from '../levels/campaign';
import {
  CHAPTER_WEAPON,
  WEAPON_IDS,
  type CampaignSimOptions,
  type ChapterId,
  type Difficulty,
  type WeaponId,
} from './contract';
import {
  CAMPAIGN_LEVELS,
  CHAPTERS,
  LEVELS_PER_CHAPTER,
  campaignLevel,
  chapterLevels,
  type CampaignLevelMeta,
} from './levels';
import { emptyLevelRecord, hasWeapon, type CampaignBlocks, type CampaignLevelRecord } from './saveBlocks';

export { hasWeapon };

type Save = CampaignBlocks;
/** Whether a level exists in this build. */
export type Built = (levelId: string) => boolean;
/**
 * locked   the rules have not opened it yet
 * unbuilt  it does not exist in this build
 * open     playable, not yet finished
 * done     finished; playable again
 */
export type LevelState = 'locked' | 'unbuilt' | 'open' | 'done';

const EMPTY: Readonly<CampaignLevelRecord> = Object.freeze({
  ...emptyLevelRecord(),
  objectives: Object.freeze([]) as unknown as string[],
  secrets: Object.freeze([]) as unknown as string[],
  pages: Object.freeze([]) as unknown as string[],
});

/** The level's saved record. A level never played gives an empty record; nothing is created. */
export const levelRecord = (save: Save, levelId: string): Readonly<CampaignLevelRecord> =>
  save.campaign.levels[levelId] ?? EMPTY;

const done = (save: Save, levelId: string) => save.campaign.levels[levelId]?.done === true;
const doneIn = (save: Save, chapter: ChapterId) =>
  chapterLevels(chapter).filter((l) => done(save, l.id)).length;
const pct = (have: number, of: number) => (have >= of ? 100 : Math.min(99, Math.round((100 * have) / of)));

/** Every level of every chapter before this one is done. */
export function chapterOpen(save: Save, chapter: ChapterId): boolean {
  return CAMPAIGN_LEVELS.every((l) => l.chapter >= chapter || done(save, l.id));
}

/**
 * The rules alone, ignoring whether the level is built or already done: a level is reachable when
 * every level before it in the campaign is done. For a save made by playing, that is the same as
 * "the chapter is open and the level before is done"; for a damaged or edited save it also means
 * a level marked done out of turn opens nothing beyond the first gap.
 */
function reachable(save: Save, level: CampaignLevelMeta): boolean {
  for (const l of CAMPAIGN_LEVELS) {
    if (l.id === level.id) return true;
    if (!done(save, l.id)) return false;
  }
  return false;
}

export function levelState(save: Save, levelId: string, built: Built = isBuilt): LevelState {
  const level = campaignLevel(levelId);
  if (!level) return 'locked';
  if (!built(levelId)) return 'unbuilt';
  if (done(save, levelId)) return 'done';
  return reachable(save, level) ? 'open' : 'locked';
}

export interface ChapterProgress {
  chapter: ChapterId;
  /** The rules have opened it (it may still have nothing built). */
  open: boolean;
  /** How many of its ten levels exist in this build. */
  built: number;
  levelsDone: number;
  levelsTotal: number;
  shards: number;
  shardsTotal: number;
  /** All ten levels done. */
  complete: boolean;
  /** 0 … 100: levels done and shards held, counted equally. 100 only when both are complete. */
  percent: number;
}

export function chapterProgress(save: Save, chapter: ChapterId, built: Built = isBuilt): ChapterProgress {
  const levels = chapterLevels(chapter);
  const levelsDone = doneIn(save, chapter);
  const shards = shardCount(save, chapter);
  return {
    chapter,
    open: chapterOpen(save, chapter),
    built: levels.filter((l) => built(l.id)).length,
    levelsDone,
    levelsTotal: levels.length,
    shards,
    shardsTotal: levels.length,
    complete: levelsDone === levels.length,
    percent: pct(levelsDone + shards, 2 * levels.length),
  };
}

export interface CampaignProgress {
  levelsDone: number;
  levelsTotal: number;
  shards: number;
  shardsTotal: number;
  chaptersDone: number;
  /** All sixty levels done (the ending has been reached). */
  complete: boolean;
  /** 0 … 100, as for a chapter. */
  percent: number;
}

export function campaignProgress(save: Save): CampaignProgress {
  const total = CAMPAIGN_LEVELS.length;
  const levelsDone = CAMPAIGN_LEVELS.filter((l) => done(save, l.id)).length;
  const shards = shardCount(save);
  return {
    levelsDone,
    levelsTotal: total,
    shards,
    shardsTotal: total,
    chaptersDone: CHAPTERS.filter((c) => doneIn(save, c.id) === LEVELS_PER_CHAPTER).length,
    complete: levelsDone === total,
    percent: pct(levelsDone + shards, 2 * total),
  };
}

/** Where "Continue" goes: the first level that is open and not yet done. Null when there is none in this build. */
export function nextLevel(save: Save, built: Built = isBuilt): CampaignLevelMeta | null {
  return CAMPAIGN_LEVELS.find((l) => levelState(save, l.id, built) === 'open') ?? null;
}

// ----- Keystone shards ------------------------------------------------------------------------
export const hasShard = (save: Save, levelId: string): boolean =>
  save.campaign.levels[levelId]?.shard === true;

const inScope = (chapter?: ChapterId) => (chapter ? chapterLevels(chapter) : CAMPAIGN_LEVELS);

/** The level's shard was found where it hides (the Seeker find); until then it is still placed in the level. */
export const hasSeeker = (save: Save, levelId: string): boolean => !!save.campaign.levels[levelId]?.seeker;

export const shardCount = (save: Save, chapter?: ChapterId): number =>
  inScope(chapter).filter((l) => hasShard(save, l.id)).length;

/** Levels that still hold their shard, in order, whether or not they have been played. */
export const missingShards = (save: Save, chapter?: ChapterId): string[] =>
  inScope(chapter)
    .filter((l) => !hasShard(save, l.id))
    .map((l) => l.id);

// ----- weapons --------------------------------------------------------------------------------
export interface WeaponAssembly {
  chapter: ChapterId;
  weapon: WeaponId;
  /** The weapon is unlocked. */
  owned: boolean;
  /** The chapter's final level is done. */
  finalDone: boolean;
  shards: number;
  /** Levels that still hold a shard: what the Keystone socket lists while the assembly waits. */
  missing: string[];
  /**
   * locked    the final level is not done yet
   * waiting   the final level is done and shards are missing: `missing` says where
   * ready     story: the final level is done and all ten shards are held, but the assembly has not
   *           played yet (the game holds the weapon back until it has: campaign/story claimWeapon)
   * assembled the weapon is unlocked
   */
  state: 'locked' | 'waiting' | 'ready' | 'assembled';
}

/**
 * A chapter's weapon needs its final level done and all ten of its shards. rewards.ts unlocks the
 * weapon at the moment both hold, unless the caller holds it for its assembly (`holdWeapon`): then
 * the state is 'ready' until campaign/story claimWeapon. 'waiting' always means shards are missing.
 */
export function weaponAssembly(save: Save, chapter: ChapterId): WeaponAssembly {
  const weapon = CHAPTER_WEAPON[chapter];
  const levels = chapterLevels(chapter);
  const owned = hasWeapon(save, weapon);
  const finalDone = done(save, levels[levels.length - 1].id);
  const missing = missingShards(save, chapter);
  return {
    chapter,
    weapon,
    owned,
    finalDone,
    shards: levels.length - missing.length,
    missing,
    state: owned ? 'assembled' : !finalDone ? 'locked' : missing.length ? 'waiting' : 'ready',
  };
}

/** Weapons unlocked, in the fixed order of WEAPON_IDS. The sword is always the first. */
export const ownedWeapons = (save: Save): WeaponId[] => WEAPON_IDS.filter((w) => hasWeapon(save, w));

// ----- small setters --------------------------------------------------------------------------
/** Remember the weapon in hand. Ignored (false) for a weapon that is not unlocked. */
export function setLastWeapon(save: Save, weapon: WeaponId): boolean {
  if (!hasWeapon(save, weapon)) return false;
  save.campaign.lastWeapon = weapon;
  return true;
}

export function setDifficulty(save: Save, difficulty: Difficulty): void {
  if (difficulty === 'story' || difficulty === 'standard' || difficulty === 'hard')
    save.campaign.difficulty = difficulty;
}

/**
 * What the Simulation is given for a campaign zone (contract.CampaignSimOptions), read from the
 * save: the difficulty setting, the weapons unlocked and the one last in hand. The zone runtime
 * adds the Integrity carried in from the previous zone.
 */
export function campaignSimOptions(save: Save): CampaignSimOptions {
  const weapons = ownedWeapons(save);
  const last = save.campaign.lastWeapon;
  return { difficulty: save.campaign.difficulty, weapons, weapon: weapons.includes(last) ? last : 'edge' };
}

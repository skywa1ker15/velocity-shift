/**
 * The campaign's part of the save: the four blocks that save version 4 adds (docs/campaign/08 §4).
 *
 *   campaign  level records, chapters paid for, weapons, last weapon, difficulty, story seen
 *   wallet    Credits held, earned and spent
 *   owned     shop item ids
 *   loadout   what is equipped, per weapon and on the runner
 *
 * This file is types, defaults and validation only. The rules that change these blocks live in
 * progress.ts (unlocking), rewards.ts (finishing a level) and shop.ts (buying and equipping).
 * SaveData (src/save/SaveSystem.ts) includes these four blocks, so every function in the campaign
 * folder that takes `CampaignBlocks` accepts `save.data` as it is.
 *
 * Public API
 *   types      CampaignBlocks, CampaignSave, CampaignLevelRecord, Wallet, Loadout, WeaponLoadout,
 *              RunnerLoadout, WeaponSlot, RunnerSlot
 *   RUNNER_SLOTS                     the eight places the runner wears something
 *   defaultCampaignBlocks()          the four blocks for a new player
 *   emptyLevelRecord(layout?)        a level record with nothing in it
 *   sanitizeCampaignBlocks(raw)      validate and repair the four blocks of a parsed save
 *   hasWeapon(save, weapon)          is this weapon unlocked (the sword always is)
 *   applyCampaignLayouts(save, map)  a rebuilt level loses its best time and nothing else
 *
 * Validation is per field. A value that is missing or malformed falls back on its own, and where
 * another field still says what it should have been, it is rebuilt from that field instead of being
 * zeroed (a level with a rank is a level that was finished; a balance is what was earned less what
 * was spent). Nothing here throws, and nothing here resets a block because one value in it is bad.
 * Shop ids this build does not know are kept in `owned`: a purchase must survive a build that
 * renames or removes an item.
 */
import {
  CHAPTER_WEAPON,
  RANKS,
  WEAPON_IDS,
  type ChapterId,
  type Difficulty,
  type Rank,
  type WeaponId,
} from './contract';
import { CHAPTERS } from './levels';
import { shopItem } from './shop';

export interface CampaignLevelRecord {
  /** Finished at least once. */
  done: boolean;
  completions: number;
  /** Seconds; null until finished. Cleared when the level is rebuilt (see applyCampaignLayouts). */
  bestTime: number | null;
  /** 0 … 1000 and its rank. Recorded on Standard and Hard only; null and 0 until then. */
  bestScore: number;
  bestRank: Rank | null;
  /** The level's Keystone shard is held. Since save version 5 it unlocks when the level is finished. */
  shard: boolean;
  /** The shard was found where it hides in the level (the Seeker bonus), not only earned at the end. */
  seeker: boolean;
  /** Ids of optional objectives done, secret areas found and pages collected, ever. */
  objectives: string[];
  secrets: string[];
  pages: string[];
  /** Layout version the best time was set on. */
  layout: number;
}

export interface CampaignSave {
  levels: Record<string, CampaignLevelRecord>;
  /** Chapters whose completion reward has been paid. Unlocking is worked out from `levels`, not this. */
  chaptersDone: ChapterId[];
  /** Chapters whose all-ten-shards reward has been paid. */
  shardSets: ChapterId[];
  /** Weapons unlocked. Always contains 'edge'. */
  weapons: WeaponId[];
  lastWeapon: WeaponId;
  difficulty: Difficulty;
  /** Ids of story panels, comms cues and assembly sequences already shown. Owned by the story layer. */
  storySeen: string[];
  /**
   * Lifetime campaign counters (version 5): kills by kind, elites, flawless fights and the like.
   * Achievements read them (campaign/achievements.ts). Keys are free-form so a new chapter can count
   * new things without a save change; values are whole numbers.
   */
  stats: Record<string, number>;
}

export interface Wallet {
  credits: number;
  earnedTotal: number;
  spentTotal: number;
}

export type WeaponSlot = 'tier' | 'finish' | 'effect' | 'trail' | 'flourish';
export type RunnerSlot = 'outfit' | 'hands' | 'shoulders' | 'legs' | 'visor' | 'scarf' | 'charm' | 'wrap';
export const RUNNER_SLOTS: readonly RunnerSlot[] = [
  'outfit',
  'hands',
  'shoulders',
  'legs',
  'visor',
  'scarf',
  'charm',
  'wrap',
];

export interface WeaponLoadout {
  /** 1 … 5. Tier 1 is the weapon as found and is always owned. */
  tier: number;
  /** Shop item ids; null is the weapon's own look. */
  finish: string | null;
  effect: string | null;
  trail: string | null;
  flourish: string | null;
}

export type RunnerLoadout = Record<RunnerSlot, string | null>;
export type Loadout = Record<WeaponId, WeaponLoadout> & { runner: RunnerLoadout };

export interface CampaignBlocks {
  campaign: CampaignSave;
  wallet: Wallet;
  owned: string[];
  loadout: Loadout;
}

export const emptyLevelRecord = (layout = 1): CampaignLevelRecord => ({
  done: false,
  completions: 0,
  bestTime: null,
  bestScore: 0,
  bestRank: null,
  shard: false,
  seeker: false,
  objectives: [],
  secrets: [],
  pages: [],
  layout,
});

const defaultWeaponLoadout = (): WeaponLoadout => ({
  tier: 1,
  finish: null,
  effect: null,
  trail: null,
  flourish: null,
});

const defaultLoadout = (): Loadout => {
  const out = { runner: {} } as Loadout;
  for (const w of WEAPON_IDS) out[w] = defaultWeaponLoadout();
  for (const s of RUNNER_SLOTS) out.runner[s] = null;
  return out;
};

export const defaultCampaignBlocks = (): CampaignBlocks => ({
  campaign: {
    levels: {},
    chaptersDone: [],
    shardSets: [],
    weapons: ['edge'],
    lastWeapon: 'edge',
    difficulty: 'standard',
    storySeen: [],
    stats: {},
  },
  wallet: { credits: 0, earnedTotal: 0, spentTotal: 0 },
  owned: [],
  loadout: defaultLoadout(),
});

export const hasWeapon = (save: CampaignBlocks, weapon: WeaponId): boolean =>
  weapon === 'edge' || save.campaign.weapons.includes(weapon);

/**
 * A campaign level was rebuilt: a record set on an older layout loses its best time, because that
 * time was set on a different level. Completion, rank, shard, objectives, secrets, pages and every
 * Credit already paid are kept. Returns the ids whose best time was cleared.
 */
export function applyCampaignLayouts(save: CampaignBlocks, layouts: Record<string, number>): string[] {
  const reset: string[] = [];
  for (const [id, layout] of Object.entries(layouts)) {
    const r = save.campaign.levels[id];
    if (!r || r.layout === layout) continue;
    if (r.layout < layout && r.bestTime !== null) {
      r.bestTime = null;
      reset.push(id);
    }
    r.layout = layout;
  }
  return reset;
}

// ----- validation -----------------------------------------------------------------------------
const LEVEL_ID = /^c[1-6]-(0[1-9]|10)$/;
const MAX_IDS = 2048;
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const count = (v: unknown): number => (finite(v) && v > 0 ? Math.floor(v) : 0);

/** Strings only, no duplicates, nothing absurdly long, and a cap so a damaged save cannot grow without bound. */
function idList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== 'string' || !x || x.length > 64 || out.includes(x)) continue;
    out.push(x);
    if (out.length >= MAX_IDS) break;
  }
  return out;
}

function chapterList(v: unknown): ChapterId[] {
  if (!Array.isArray(v)) return [];
  const out: ChapterId[] = [];
  for (const x of v)
    if (Number.isInteger(x) && x >= 1 && x <= 6 && !out.includes(x as ChapterId)) out.push(x as ChapterId);
  return out.sort((a, b) => a - b);
}

function levelRecord(raw: unknown): CampaignLevelRecord {
  const r = isObj(raw) ? raw : {};
  const bestTime = finite(r.bestTime) && r.bestTime > 0 ? r.bestTime : null;
  const bestRank = RANKS.includes(r.bestRank) ? (r.bestRank as Rank) : null;
  const bestScore = Math.min(1000, count(r.bestScore));
  const completions = count(r.completions);
  // a level with a time, a rank or a completion count was finished, whatever `done` says
  const done = r.done === true || completions > 0 || bestTime !== null || bestRank !== null;
  return {
    done,
    completions: done ? Math.max(1, completions) : 0,
    bestTime,
    bestScore,
    bestRank,
    // version 5: finishing a level unlocks its shard, so a level finished on an older save holds it.
    // Before version 5 a shard was only ever held by finding it, so an old `shard` is a Seeker find.
    shard: r.shard === true || done,
    seeker: typeof r.seeker === 'boolean' ? r.seeker : r.shard === true,
    objectives: idList(r.objectives),
    secrets: idList(r.secrets),
    pages: idList(r.pages),
    layout: Math.max(1, count(r.layout)),
  };
}

function campaignBlock(raw: unknown): CampaignSave {
  const c = isObj(raw) ? raw : {};
  const levels: Record<string, CampaignLevelRecord> = {};
  if (isObj(c.levels))
    for (const id of Object.keys(c.levels)) if (LEVEL_ID.test(id)) levels[id] = levelRecord(c.levels[id]);
  const chaptersDone = chapterList(c.chaptersDone);
  const shardSets = chapterList(c.shardSets);
  const owned = new Set<WeaponId>(['edge']);
  if (Array.isArray(c.weapons)) for (const w of WEAPON_IDS) if (c.weapons.includes(w)) owned.add(w);
  // The three lists above record things that are always done at the moment the level records come
  // to say so (rewards.ts). If a list is lost or damaged, the records put it back: a reward that
  // was paid stays paid, and a weapon that was earned stays owned.
  for (const ch of CHAPTERS) {
    const allDone = ch.levels.every((id) => levels[id]?.done);
    const allShards = ch.levels.every((id) => levels[id]?.shard);
    if (allDone && !chaptersDone.includes(ch.id)) chaptersDone.push(ch.id);
    if (allShards && !shardSets.includes(ch.id)) shardSets.push(ch.id);
    // story: a weapon is owned once its assembly has been shown (or skipped): a lost list puts back
    // the weapons whose assembly is recorded; one never shown stays ready to assemble (progress.ts)
    const weapon = CHAPTER_WEAPON[ch.id];
    const shown = !Array.isArray(c.storySeen) || c.storySeen.includes(`assembly:${weapon}`);
    if (allShards && levels[ch.levels[ch.levels.length - 1]]?.done && (owned.has(weapon) || shown))
      owned.add(weapon);
  }
  const weapons = WEAPON_IDS.filter((w) => owned.has(w));
  return {
    levels,
    chaptersDone: chaptersDone.sort((a, b) => a - b),
    shardSets: shardSets.sort((a, b) => a - b),
    weapons,
    lastWeapon: weapons.includes(c.lastWeapon) ? c.lastWeapon : 'edge',
    difficulty: c.difficulty === 'story' || c.difficulty === 'hard' ? c.difficulty : 'standard',
    storySeen: idList(c.storySeen),
    stats: statBlock(c.stats),
  };
}

const STAT_KEY = /^[a-z0-9:_-]{1,48}$/;
function statBlock(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObj(raw)) return out;
  let n = 0;
  for (const k of Object.keys(raw)) {
    if (!STAT_KEY.test(k)) continue;
    const v = count(raw[k]);
    if (v > 0) out[k] = v;
    if (++n >= 512) break;
  }
  return out;
}

function walletBlock(raw: unknown): Wallet {
  const w = isObj(raw) ? raw : {};
  const ok = (v: unknown) => finite(v) && v >= 0;
  const spentTotal = count(w.spentTotal);
  // a bad balance is rebuilt from the totals, and bad totals from the balance
  const credits = ok(w.credits) ? count(w.credits) : Math.max(0, count(w.earnedTotal) - spentTotal);
  const earnedTotal = ok(w.earnedTotal) ? count(w.earnedTotal) : credits + spentTotal;
  return { credits, earnedTotal, spentTotal };
}

function loadoutBlock(raw: unknown, owned: string[]): Loadout {
  const l = isObj(raw) ? raw : {};
  const out = defaultLoadout();
  /** An equipped id is kept only when it is an owned item of the right category (and weapon or slot). */
  const worn = (id: unknown, category: string, where?: { weapon?: WeaponId; slot?: RunnerSlot }) => {
    if (typeof id !== 'string' || !owned.includes(id)) return null;
    const item = shopItem(id);
    if (!item || item.category !== category) return null;
    if (where?.weapon && item.weapon !== where.weapon) return null;
    if (where?.slot && item.slot !== where.slot) return null;
    return id;
  };
  for (const w of WEAPON_IDS) {
    const s = isObj(l[w]) ? l[w] : {};
    const tier = Number.isInteger(s.tier) && s.tier >= 1 && s.tier <= 5 ? s.tier : 1;
    out[w] = {
      tier: tier === 1 || owned.includes(`tier-${w}-${tier}`) ? tier : 1,
      finish: worn(s.finish, 'finish', { weapon: w }),
      effect: worn(s.effect, 'effect'),
      trail: worn(s.trail, 'trail'),
      flourish: worn(s.flourish, 'flourish', { weapon: w }),
    };
  }
  const r = isObj(l.runner) ? l.runner : {};
  for (const slot of RUNNER_SLOTS) {
    const id = r[slot];
    const item = typeof id === 'string' ? shopItem(id) : undefined;
    out.runner[slot] = item ? worn(id, item.category, { slot }) : null;
  }
  return out;
}

/** Validate and repair the four campaign blocks of a parsed save of any version. Never throws. */
export function sanitizeCampaignBlocks(raw: unknown): CampaignBlocks {
  const d = isObj(raw) ? raw : {};
  const owned = idList(d.owned);
  return {
    campaign: campaignBlock(d.campaign),
    wallet: walletBlock(d.wallet),
    owned,
    loadout: loadoutBlock(d.loadout, owned),
  };
}

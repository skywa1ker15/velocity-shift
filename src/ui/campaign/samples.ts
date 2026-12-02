/**
 * Sample campaign progress and sample level results, for the `__vsUi` debug hook, the browser
 * tests and the captures. Never used by the game itself.
 *
 * Nothing here invents a state by hand: every sample save is made by finishing levels in order
 * through campaign/rewards.completeLevel, so it is a save the rules can really produce, and every
 * sample outcome is what completeLevel returns for a sample result.
 */
import { CHAPTER_WEAPON, type ChapterId, type Difficulty, type LevelResult } from '../../campaign/contract';
import { CAMPAIGN_LEVELS, campaignLevel, defaultPar, type CampaignLevelMeta } from '../../campaign/levels';
import type { Built } from '../../campaign/progress';
import { completeLevel, type LevelOutcome } from '../../campaign/rewards';
import { levelPages } from '../../campaign/story';
import { defaultCampaignBlocks, type CampaignBlocks } from '../../campaign/saveBlocks';

export type RunQuality = 'rough' | 'fair' | 'good' | 'perfect';

/** A finished run of `level`, of a given quality. Deterministic: the same inputs, the same result. */
export function sampleResult(
  level: CampaignLevelMeta,
  quality: RunQuality,
  over: Partial<LevelResult> = {},
): LevelResult {
  const par = defaultPar(level);
  const q = { rough: 0, fair: 1, good: 2, perfect: 3 }[quality];
  const fighting = level.kind !== 'traversal' && level.kind !== 'chase' ? 1 : 0;
  const standard = [6, 9, 12, 14][q] + fighting * 6;
  const elite = level.kind === 'boss' ? 1 : [0, 1, 2, 3][q];
  const total = 60 + level.index * 7;
  return {
    levelId: level.id,
    difficulty: 'standard',
    seconds: Math.round(par * [2.1, 1.45, 1.08, 0.86][q] * 100) / 100 + level.index * 0.37,
    deaths: [4, 1, 0, 0][q],
    falls: [3, 1, 0, 0][q],
    damageTaken: [9, 4, 1, 0][q],
    enemies: { standard, elite, total: standard + elite + [5, 2, 0, 0][q] },
    envKills: [0, 1, 3, 5][q],
    weaponsUsed: ['edge'],
    moveKinds: [2, 4, 6, 8][q],
    bestChain: [2, 5, 9, 14][q],
    shots: { fired: 0, hit: 0 },
    objects: { broken: Math.round(total * [0.2, 0.45, 0.7, 1][q]), total },
    shard: q >= 2,
    optionalDone: level.optional.slice(0, [0, 1, 1, 2][q]).map((o) => o.id),
    secretsFound: Array.from(
      { length: Math.min(level.secrets, [0, 1, 1, 2][q]) },
      (_, i) => `${level.id}-s${i + 1}`,
    ),
    // story: the level's first real page where it has one (the Archive shows it)
    pagesFound: q >= 1 ? [levelPages(level.id)[0]?.id ?? `${level.id}-p1`] : [],
    ...over,
  };
}

// ----- sample saves --------------------------------------------------------------------------------
export const SAVE_SAMPLES = ['fresh', 'early', 'waiting', 'assembled', 'late', 'complete'] as const;
export type SaveSample = (typeof SAVE_SAMPLES)[number];

const everything: Built = () => true;

/** Finish the first `count` levels of the campaign in order. `plan` picks each run. */
function play(
  count: number,
  plan: (level: CampaignLevelMeta, i: number) => { quality: RunQuality; over?: Partial<LevelResult> },
): CampaignBlocks {
  const save = defaultCampaignBlocks();
  CAMPAIGN_LEVELS.slice(0, count).forEach((level, i) => {
    const { quality, over } = plan(level, i);
    completeLevel(save, level, sampleResult(level, quality, over), { built: everything });
  });
  return save;
}

/**
 * progression (save 5): finishing a level unlocks its shard, so a chapter finished with shards
 * missing only exists in a save carried over from before (or one that lost shards). The 'waiting'
 * samples recreate that: the levels are played, then those shards taken back.
 */
function withoutShards(save: CampaignBlocks, ids: string[]): CampaignBlocks {
  for (const id of ids) {
    const r = save.campaign.levels[id];
    if (r) r.shard = r.seeker = false;
  }
  const ch = Number(ids[0]?.[1]);
  save.campaign.weapons = save.campaign.weapons.filter((w) => w !== CHAPTER_WEAPON[ch as ChapterId]);
  save.campaign.shardSets = save.campaign.shardSets.filter((c) => c !== ch);
  return save;
}

const MIXED: RunQuality[] = [
  'good',
  'fair',
  'perfect',
  'good',
  'rough',
  'good',
  'fair',
  'perfect',
  'good',
  'good',
];

export function sampleSave(name: SaveSample): CampaignBlocks {
  switch (name) {
    case 'fresh':
      return defaultCampaignBlocks();
    case 'early':
      // two levels in: one clean with its shard, one scraped through without it
      return play(2, (_l, i) => ({ quality: i === 0 ? 'good' : 'fair' }));
    case 'waiting':
      // chapter 1 finished with two shards still out there (the weapon waits; an older save, see
      // withoutShards); four levels into chapter 2
      return withoutShards(
        play(9, (_l, i) => ({ quality: MIXED[i % 10] })),
        ['c1-02', 'c1-04'],
      );
    case 'assembled':
      // chapter 1 finished with every shard (Twin Fangs assembled); three levels into chapter 2
      return play(8, (l, i) => ({ quality: MIXED[i % 10], over: l.chapter === 1 ? { shard: true } : {} }));
    case 'late':
      // four chapters finished, three levels into the fifth
      return play(23, (l, i) => ({
        quality: MIXED[(i * 3) % 10],
        over: l.chapter % 2 ? { shard: true } : {},
      }));
    case 'complete':
      return play(CAMPAIGN_LEVELS.length, () => ({ quality: 'perfect' }));
  }
}

// ----- which levels are built ------------------------------------------------------------------------
export const BUILT_SAMPLES = ['all', 'chapter1', 'slice', 'two-chapters'] as const;
export type BuiltSample = (typeof BUILT_SAMPLES)[number];

export function sampleBuilt(spec: BuiltSample | readonly string[]): Built {
  if (typeof spec !== 'string') return (id) => spec.includes(id);
  switch (spec) {
    case 'all':
      return everything;
    case 'chapter1':
      return (id) => id.startsWith('c1-');
    case 'two-chapters':
      return (id) => id.startsWith('c1-') || id.startsWith('c2-');
    case 'slice':
      // the three-level slice of the roadmap (docs/campaign/08, phase 2a), as five-a-chapter runs
      return (id) => id === 'c1-01' || id === 'c1-02' || id === 'c1-04';
  }
}

// ----- sample outcomes -------------------------------------------------------------------------------
export const OUTCOME_SAMPLES = [
  'first',
  'missed',
  'replay',
  'story',
  'chapter-weapon',
  'chapter-waiting',
  'next-unbuilt',
  'longest-name',
  'longest-objective',
  'last',
] as const;
export type OutcomeSample = (typeof OUTCOME_SAMPLES)[number];

/** Finish `id` on a copy of `save` and return what the results screen is given. */
export function finishOn(
  save: CampaignBlocks,
  id: string,
  quality: RunQuality,
  over: Partial<LevelResult> = {},
  built: Built = everything,
): { outcome: LevelOutcome; save: CampaignBlocks } {
  const level = campaignLevel(id);
  if (!level) throw new Error(`Unknown campaign level: ${id}`);
  const next = structuredClone(save);
  const outcome = completeLevel(next, level, sampleResult(level, quality, over), { built });
  return { outcome, save: next };
}

const LONGEST = (() => {
  let at = 0;
  CAMPAIGN_LEVELS.forEach((l, i) => {
    if (l.name.length > CAMPAIGN_LEVELS[at].name.length) at = i;
  });
  return { at, id: CAMPAIGN_LEVELS[at].id };
})();

export function sampleOutcome(name: OutcomeSample, difficulty: Difficulty = 'standard'): LevelOutcome {
  const through = (n: number, shards = true) =>
    play(n, (_l, i) => ({ quality: MIXED[i % 10], over: { shard: shards } }));
  switch (name) {
    case 'first':
      // a first clear with the shard, one objective and a secret
      return finishOn(sampleSave('early'), 'c1-03', 'good', { difficulty }).outcome;
    case 'missed':
      // a first clear that scraped through: the shard unlocked by finishing, its Seeker find missed
      // (its hint shows), low rank
      return finishOn(sampleSave('early'), 'c1-03', 'rough', { difficulty }).outcome;
    case 'replay':
      // a replay that beats the old time and rank; the shard was already held
      return finishOn(sampleSave('early'), 'c1-01', 'perfect', { difficulty }).outcome;
    case 'story':
      // Story difficulty: the rank is shown, not recorded, and pays nothing
      return finishOn(sampleSave('early'), 'c1-03', 'good', { difficulty: 'story' }).outcome;
    case 'chapter-weapon':
      // the boss falls with all five shards held: chapter done, next chapter open, weapon unlocked
      return finishOn(through(4), 'c1-05', 'good', { difficulty, shard: true }).outcome;
    case 'chapter-waiting':
      // the boss falls with shards missing: the weapon waits, and the missing levels are listed
      return finishOn(
        withoutShards(
          play(4, (_l, i) => ({ quality: MIXED[i % 10] })),
          ['c1-02', 'c1-04'],
        ),
        'c1-05',
        'fair',
        { difficulty, shard: false },
      ).outcome;
    case 'next-unbuilt':
      // the level after this one is not in this build
      return finishOn(
        sampleSave('early'),
        'c1-03',
        'good',
        { difficulty },
        sampleBuilt(['c1-01', 'c1-02', 'c1-03']),
      ).outcome;
    case 'longest-name':
      // the longest level name in the campaign, reached in order
      return finishOn(through(LONGEST.at), LONGEST.id, 'fair', { difficulty }).outcome;
    case 'longest-objective':
      // the longest optional objective in the campaign, done on this run
      return finishOn(through(6), 'c2-02', 'perfect', { difficulty }).outcome;
    case 'last': {
      // the last level: nothing comes after it
      const last = CAMPAIGN_LEVELS.length - 1;
      return finishOn(through(last), CAMPAIGN_LEVELS[last].id, 'perfect', { difficulty }).outcome;
    }
  }
}

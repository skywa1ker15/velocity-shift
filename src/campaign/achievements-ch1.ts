/**
 * Chapter 1 · Dead Air: its achievements, as configuration (the framework is achievements.ts).
 * A later chapter adds a file like this one and imports it in achievements-all.ts.
 */
import {
  registerAchievements,
  chapterCount,
  levelDone,
  levelRankAtLeast,
  type CampaignAchievementDef,
} from './achievements';
import { chapterLevels, sourceLevelsOf } from './levels';

const CH = 1 as const;
const ids = chapterLevels(CH).map((l) => l.id);

/** One per level: finishing it. Names in the chapter's own voice. */
const LEVEL_NAMES: Record<string, [string, string]> = {
  'c1-01': ['Signed For', 'Deliver the last parcel in Last Delivery.'],
  'c1-02': ['They Blinked', "Clear the courts in Statues Don't Blink."],
  'c1-03': ['Over the Valley', 'Finish Aqueduct Run.'],
  'c1-04': ['Down the Drain', 'Find the way through The Undercroft.'],
  'c1-05': ['Closing Time', 'Break the hold on the Market of Echoes.'],
  'c1-06': ['Spire Light', 'Finish Signal Climb.'],
  'c1-07': ['Out of Reach', 'Survive the chase and the duel with Sable.'],
  'c1-08': ['Doors Open', 'Hold out through Lockdown.'],
  'c1-09': ['Every Step', 'Climb The Long Stair.'],
  'c1-10': ['The Gate Falls', 'Defeat the Gatekeeper.'],
};

const levelAchievements: CampaignAchievementDef[] = ids.map((id) => ({
  id: `c:${id}`,
  name: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[0] ?? id,
  desc: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[1] ?? `Finish ${id}.`,
  category: 'levels',
  tier: id === 'c1-05' ? 'silver' : 'bronze',
  chapter: CH,
  test: (c) => levelDone(c.save, id),
}));

registerAchievements([
  ...levelAchievements,
  // ----- the chapter
  {
    id: 'c:ch1',
    name: 'Dead Air, Broken',
    desc: 'Complete Chapter 1 and restart the signal over Halcyon.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelDone(c.save, id)),
  },
  {
    id: 'c:ch1-seeker',
    name: 'Nothing Stays Hidden',
    desc: 'Find all five Chapter 1 Keystone shards where they hide.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => !!c.save.campaign.levels[id]?.seeker),
  },
  {
    id: 'c:ch1-a',
    name: 'Halcyon Honours',
    desc: 'Earn rank A or better on every Chapter 1 level.',
    category: 'mastery',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'A')),
  },
  {
    id: 'c:ch1-s',
    name: 'Signal Perfect',
    desc: 'Earn rank S or better on every Chapter 1 level.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'S')),
  },
  {
    id: 'c:ch1-hard',
    name: 'The Hard Way Home',
    desc: 'Finish every Chapter 1 level on Hard.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => (c.save.campaign.stats[`hard:${id}`] ?? 0) > 0),
  },
  {
    id: 'c:ch1-objectives',
    name: 'Above and Beyond',
    desc: 'Complete all ten optional objectives in Chapter 1.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length * 2,
    progress: (c) =>
      ids.reduce((n, id) => n + Math.min(2, c.save.campaign.levels[id]?.objectives.length ?? 0), 0),
  },
  {
    id: 'c:fangs',
    name: 'Bared',
    desc: 'Assemble the Twin Fangs.',
    category: 'collection',
    tier: 'gold',
    chapter: CH,
    test: (c) => c.save.campaign.weapons.includes('fangs'),
  },
  // ----- combat in Chapter 1
  {
    id: 'c:mason-first',
    name: 'Bigger They Come',
    desc: 'Bring down a Mason.',
    category: 'combat',
    tier: 'bronze',
    chapter: CH,
    goal: 1,
    progress: (c) => c.stat('kills:mason'),
  },
  {
    id: 'c:mason-10',
    name: 'Demolition Crew',
    desc: 'Bring down 10 Masons.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 10,
    progress: (c) => c.stat('kills:mason'),
  },
  {
    id: 'c:skitter-50',
    name: 'Pest Control',
    desc: 'Defeat 50 Skitters.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 50,
    progress: (c) => c.stat('kills:skitter'),
  },
  {
    id: 'c:bulwark-20',
    name: 'Shields Down',
    desc: 'Defeat 20 Bulwarks.',
    category: 'combat',
    tier: 'bronze',
    chapter: CH,
    goal: 20,
    progress: (c) => c.stat('kills:bulwark'),
  },
  // ----- hard things
  {
    id: 'c:gatekeeper-clean',
    name: 'Not a Scratch',
    desc: 'Defeat the Gatekeeper without taking a hit.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    secret: true,
    test: (c) =>
      !!c.run && c.run.level.id === 'c1-05' && c.run.result.damageTaken === 0 && c.run.result.deaths === 0,
  },
  {
    id: 'c:splus',
    name: 'Beyond the Scale',
    desc: 'Earn rank S+ on any campaign level.',
    category: 'mastery',
    tier: 'gold',
    test: (c) => !!c.run && c.run.outcome.rank === 'S+',
  },
  {
    id: 'c:ch1-speed',
    name: 'Express Post',
    desc: 'Finish Last Delivery in under 6½ minutes.',
    category: 'mastery',
    tier: 'silver',
    chapter: CH,
    test: (c) =>
      !!c.run && c.run.level.id === 'c1-01' && c.run.result.seconds > 0 && c.run.result.seconds < 390,
  },
]);

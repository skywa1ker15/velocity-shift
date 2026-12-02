/**
 * Chapter 2 · Undertow: its achievements, as configuration (the framework is achievements.ts).
 */
import {
  registerAchievements,
  chapterCount,
  levelDone,
  levelRankAtLeast,
  type CampaignAchievementDef,
} from './achievements';
import { chapterLevels, sourceLevelsOf } from './levels';

const CH = 2 as const;
const ids = chapterLevels(CH).map((l) => l.id);

/** One per level: finishing it. Names in the chapter's own voice. */
const LEVEL_NAMES: Record<string, [string, string]> = {
  'c2-01': ['Ferry Fare', 'Reach the ferry quay in Rainfall District.'],
  'c2-02': ['Overdue', 'Find the catalogue in The Stacks.'],
  'c2-03': ['Right of Way', "Get the barges through in Ferryman's Run."],
  'c2-04': ['Held Breath', 'Cross the Frozen Wave.'],
  'c2-05': ['Heartbreaker', 'Break the three hearts of the Pump Works.'],
  'c2-06': ['All the Way Down', 'Reach the bottom of Blackwater Descent.'],
  'c2-07': ['Keeper of the Light', 'Burn the three barriers in Lighthouse Protocol.'],
  'c2-08': ['High and Dry', 'Outrun the Flood Line.'],
  'c2-09': ['A Name at Last', 'Open the inner vault of the First Runner.'],
  'c2-10': ['The Rain Stops', 'Break the Tidemother.'],
};

const levelAchievements: CampaignAchievementDef[] = ids.map((id) => ({
  id: `c:${id}`,
  name: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[0] ?? id,
  desc: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[1] ?? `Finish ${id}.`,
  category: 'levels',
  tier: id === 'c2-05' ? 'silver' : 'bronze',
  chapter: CH,
  test: (c) => levelDone(c.save, id),
}));

registerAchievements([
  ...levelAchievements,
  // ----- the chapter
  {
    id: 'c:ch2',
    name: 'Undertow, Weathered',
    desc: 'Complete Chapter 2 and see the rain stop over Maren.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelDone(c.save, id)),
  },
  {
    id: 'c:ch2-seeker',
    name: 'Nothing Stays Sunk',
    desc: 'Find all five Chapter 2 Keystone shards where they hide.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => !!c.save.campaign.levels[id]?.seeker),
  },
  {
    id: 'c:ch2-a',
    name: 'Maren Honours',
    desc: 'Earn rank A or better on every Chapter 2 level.',
    category: 'mastery',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'A')),
  },
  {
    id: 'c:ch2-s',
    name: 'Still Waters',
    desc: 'Earn rank S or better on every Chapter 2 level.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'S')),
  },
  {
    id: 'c:ch2-hard',
    name: 'Against the Current',
    desc: 'Finish every Chapter 2 level on Hard.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => (c.save.campaign.stats[`hard:${id}`] ?? 0) > 0),
  },
  {
    id: 'c:ch2-objectives',
    name: 'Bram Would Approve',
    desc: 'Complete all ten optional objectives in Chapter 2.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length * 2,
    progress: (c) =>
      ids.reduce((n, id) => n + Math.min(2, c.save.campaign.levels[id]?.objectives.length ?? 0), 0),
  },
  {
    id: 'c:caster',
    name: 'Fully Charged',
    desc: 'Assemble the Arc Caster.',
    category: 'collection',
    tier: 'gold',
    chapter: CH,
    test: (c) => c.save.campaign.weapons.includes('caster'),
  },
  // ----- combat in Chapter 2
  {
    id: 'c:lancer-first',
    name: 'Off the Line',
    desc: 'Defeat a Lancer.',
    category: 'combat',
    tier: 'bronze',
    chapter: CH,
    goal: 1,
    progress: (c) => c.stat('kills:lancer'),
  },
  {
    id: 'c:lancer-25',
    name: 'Line Breaker',
    desc: 'Defeat 25 Lancers.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 25,
    progress: (c) => c.stat('kills:lancer'),
  },
  {
    id: 'c:skimmer-25',
    name: 'Clipped Wings',
    desc: 'Defeat 25 Skimmers.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 25,
    progress: (c) => c.stat('kills:skimmer'),
  },
  // ----- hard things
  {
    id: 'c:tidemother-clean',
    name: 'Bone Dry',
    desc: 'Break the Tidemother without taking a hit.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    secret: true,
    test: (c) =>
      !!c.run && c.run.level.id === 'c2-05' && c.run.result.damageTaken === 0 && c.run.result.deaths === 0,
  },
  {
    id: 'c:ch2-flood',
    name: 'Ahead of the Tide',
    desc: 'Finish Lighthouse Protocol, flood and all, in under 4 minutes.',
    category: 'mastery',
    tier: 'silver',
    chapter: CH,
    test: (c) =>
      !!c.run && c.run.level.id === 'c2-04' && c.run.result.seconds > 0 && c.run.result.seconds < 240,
  },
]);

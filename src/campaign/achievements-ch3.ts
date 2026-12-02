/**
 * Chapter 3 · The Foundry of Hours (Emberlock): its achievements, as configuration (the framework is achievements.ts).
 */
import {
  registerAchievements,
  chapterCount,
  levelDone,
  levelRankAtLeast,
  type CampaignAchievementDef,
} from './achievements';
import { chapterLevels, sourceLevelsOf } from './levels';

const CH = 3 as const;
const ids = chapterLevels(CH).map((l) => l.id);

/** One per level: finishing it. Names in the chapter's own voice. */
const LEVEL_NAMES: Record<string, [string, string]> = {
  'c3-01': ['Glass Underfoot', 'Reach the intake gate across the Slag Coast.'],
  'c3-02': ['Raw Material', 'Ride the Intake up to the smelter level.'],
  'c3-03': ['Uncoupled', 'Cut the Warden shipment loose in the Rail Yard.'],
  'c3-04': ['Line Stop', 'Break the four stations of Assembly Line Nine.'],
  'c3-05': ['Deep Breath', 'Rise through the Bellows to the clock level.'],
  'c3-06': ['On the Hour', 'Cross the hour bridge in the Clockface.'],
  'c3-07': ['Ahead of the Pour', 'Outrun the Meltdown to the blast doors.'],
  'c3-08': ['Proven', 'Survive all five waves of the Proving Ground.'],
  'c3-09': ['Gate Breaker', "Break the three gate engines on Regent's Causeway."],
  'c3-10': ['The Forge Cools', 'Bring down Regent Anvil.'],
};

const levelAchievements: CampaignAchievementDef[] = ids.map((id) => ({
  id: `c:${id}`,
  name: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[0] ?? id,
  desc: LEVEL_NAMES[sourceLevelsOf(id)[1]]?.[1] ?? `Finish ${id}.`,
  category: 'levels',
  tier: id === 'c3-05' ? 'silver' : 'bronze',
  chapter: CH,
  test: (c) => levelDone(c.save, id),
}));

registerAchievements([
  ...levelAchievements,
  // ----- the chapter
  {
    id: 'c:ch3',
    name: 'The Foundry of Hours, Banked',
    desc: 'Complete Chapter 3 and see the forge go quiet.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelDone(c.save, id)),
  },
  {
    id: 'c:ch3-seeker',
    name: 'Nothing Left in the Slag',
    desc: 'Find all five Chapter 3 Keystone shards where they hide.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => !!c.save.campaign.levels[id]?.seeker),
  },
  {
    id: 'c:ch3-a',
    name: 'Emberlock Honours',
    desc: 'Earn rank A or better on every Chapter 3 level.',
    category: 'mastery',
    tier: 'gold',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'A')),
  },
  {
    id: 'c:ch3-s',
    name: 'Tempered',
    desc: 'Earn rank S or better on every Chapter 3 level.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => levelRankAtLeast(c.save, id, 'S')),
  },
  {
    id: 'c:ch3-hard',
    name: 'Hammered Hard',
    desc: 'Finish every Chapter 3 level on Hard.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    goal: ids.length,
    progress: (c) => chapterCount(c.save, CH, (id) => (c.save.campaign.stats[`hard:${id}`] ?? 0) > 0),
  },
  {
    id: 'c:ch3-objectives',
    name: 'Quality Control',
    desc: 'Complete all ten optional objectives in Chapter 3.',
    category: 'chapters',
    tier: 'gold',
    chapter: CH,
    goal: ids.length * 2,
    progress: (c) =>
      ids.reduce((n, id) => n + Math.min(2, c.save.campaign.levels[id]?.objectives.length ?? 0), 0),
  },
  {
    id: 'c:breaker',
    name: 'Heavy Handed',
    desc: 'Assemble the Breaker.',
    category: 'collection',
    tier: 'gold',
    chapter: CH,
    test: (c) => c.save.campaign.weapons.includes('breaker'),
  },
  // ----- combat in Chapter 3
  {
    id: 'c:forgehand-first',
    name: 'Round the Back',
    desc: 'Defeat a Forgehand.',
    category: 'combat',
    tier: 'bronze',
    chapter: CH,
    goal: 1,
    progress: (c) => c.stat('kills:forgehand'),
  },
  {
    id: 'c:forgehand-25',
    name: 'Scrap Iron',
    desc: 'Defeat 25 Forgehands.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 25,
    progress: (c) => c.stat('kills:forgehand'),
  },
  {
    id: 'c:tinker-25',
    name: 'No More Repairs',
    desc: 'Defeat 25 Tinkers.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 25,
    progress: (c) => c.stat('kills:tinker'),
  },
  {
    id: 'c:turret-25',
    name: 'Out of Line',
    desc: 'Defeat 25 turrets.',
    category: 'combat',
    tier: 'silver',
    chapter: CH,
    goal: 25,
    progress: (c) => c.stat('kills:turret'),
  },
  // ----- hard things
  {
    id: 'c:anvil-clean',
    name: 'Not a Scratch on the Plate',
    desc: 'Bring down Regent Anvil without taking a hit.',
    category: 'mastery',
    tier: 'platinum',
    chapter: CH,
    secret: true,
    test: (c) =>
      !!c.run && c.run.level.id === 'c3-05' && c.run.result.damageTaken === 0 && c.run.result.deaths === 0,
  },
  {
    id: 'c:ch3-melt',
    name: 'Cool Head',
    desc: 'Finish Meltdown, waves and all, in under 3½ minutes.',
    category: 'mastery',
    tier: 'silver',
    chapter: CH,
    test: (c) =>
      !!c.run && c.run.level.id === 'c3-04' && c.run.result.seconds > 0 && c.run.result.seconds < 210,
  },
]);

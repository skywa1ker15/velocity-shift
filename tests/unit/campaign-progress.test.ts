import { beforeEach, describe, expect, test, vi } from 'vitest';

// Which levels "exist" is the level author's registry. The tests decide it themselves, so they do
// not change when levels are built.
const registry = vi.hoisted(() => ({ built: new Set<string>() }));
vi.mock('../../src/levels/campaign', () => ({ isBuilt: (id: string) => registry.built.has(id) }));

import type { ChapterId, LevelResult } from '../../src/campaign/contract';
import { CAMPAIGN_LEVELS, CHAPTERS, chapterLevels } from '../../src/campaign/levels';
import {
  campaignProgress,
  campaignSimOptions,
  chapterOpen,
  chapterProgress,
  hasShard,
  hasWeapon,
  levelRecord,
  levelState,
  missingShards,
  nextLevel,
  ownedWeapons,
  setDifficulty,
  setLastWeapon,
  shardCount,
  weaponAssembly,
  type Built,
} from '../../src/campaign/progress';
import { completeLevel, leaveLevel } from '../../src/campaign/rewards';
import { defaultSave } from '../../src/save/SaveSystem';

const all: Built = () => true;
const result = (levelId: string, over: Partial<LevelResult> = {}): LevelResult => ({
  levelId,
  difficulty: 'standard',
  seconds: 400,
  deaths: 0,
  falls: 0,
  damageTaken: 0,
  enemies: { standard: 0, elite: 0, total: 0 },
  envKills: 0,
  weaponsUsed: ['edge'],
  moveKinds: 1,
  bestChain: 0,
  shots: { fired: 0, hit: 0 },
  objects: { broken: 0, total: 0 },
  shard: false,
  optionalDone: [],
  secretsFound: [],
  pagesFound: [],
  ...over,
});
const finish = (save: ReturnType<typeof defaultSave>, id: string, over: Partial<LevelResult> = {}) =>
  completeLevel(save, id, result(id, over), { built: all });
const finishChapter = (save: ReturnType<typeof defaultSave>, chapter: ChapterId, shard = false) => {
  for (const l of chapterLevels(chapter)) finish(save, l.id, { shard });
};
const states = (save: ReturnType<typeof defaultSave>, built: Built = all) =>
  CAMPAIGN_LEVELS.map((l) => levelState(save, l.id, built));

beforeEach(() => registry.built.clear());

describe('level and chapter locking', () => {
  test('a new save: the first level is open and the other fifty-nine are locked', () => {
    const save = defaultSave();
    expect(states(save)).toEqual(['open', ...Array(59).fill('locked')]);
    expect(CHAPTERS.map((c) => chapterOpen(save, c.id))).toEqual([true, false, false, false, false, false]);
    expect(nextLevel(save, all)!.id).toBe('c1-01');
    expect(levelState(save, 'not-a-level', all)).toBe('locked');
  });

  test('levels open one at a time, in order, and a finished level stays playable', () => {
    const save = defaultSave();
    finish(save, 'c1-01');
    expect(levelState(save, 'c1-01', all)).toBe('done');
    expect(levelState(save, 'c1-02', all)).toBe('open');
    expect(levelState(save, 'c1-03', all)).toBe('locked');
    finish(save, 'c1-02');
    finish(save, 'c1-01'); // a replay changes nothing about what is open
    expect(states(save).slice(0, 4)).toEqual(['done', 'done', 'open', 'locked']);
    expect(levelRecord(save, 'c1-01').completions).toBe(2);
  });

  test('played in order, exactly one level is open at every step and nothing ahead of it is', () => {
    const save = defaultSave();
    CAMPAIGN_LEVELS.forEach((level, i) => {
      const now = states(save);
      expect(now[i], level.id).toBe('open');
      expect(
        now.slice(0, i).every((s) => s === 'done'),
        level.id,
      ).toBe(true);
      expect(
        now.slice(i + 1).every((s) => s === 'locked'),
        level.id,
      ).toBe(true);
      expect(nextLevel(save, all)!.id).toBe(level.id);
      finish(save, level.id);
    });
    expect(states(save).every((s) => s === 'done')).toBe(true);
    expect(nextLevel(save, all)).toBeNull();
    expect(campaignProgress(save).complete).toBe(true);
  });

  test('the next chapter opens on the tenth level and not before', () => {
    const save = defaultSave();
    for (const l of chapterLevels(1).slice(0, 9)) finish(save, l.id);
    expect(chapterOpen(save, 2)).toBe(false);
    expect(levelState(save, 'c2-01', all)).toBe('locked');
    const out = finish(save, 'c1-10');
    expect(chapterOpen(save, 2)).toBe(true);
    expect(levelState(save, 'c2-01', all)).toBe('open');
    expect(levelState(save, 'c2-02', all)).toBe('locked');
    expect(chapterOpen(save, 3)).toBe(false);
    expect(out.unlocked).toMatchObject({ chapterComplete: 1, chapterOpened: 2, level: 'c2-01' });
    expect(out.next).toEqual({ id: 'c2-01', state: 'open' });
  });

  test('a save that claims levels out of order opens nothing beyond the first gap', () => {
    const save = defaultSave();
    // nine of chapter 1 and then, as a damaged or edited save might claim, all of chapter 2
    for (const l of chapterLevels(1).slice(0, 9)) finish(save, l.id);
    finishChapter(save, 2);
    expect(chapterOpen(save, 2)).toBe(false);
    expect(chapterOpen(save, 3)).toBe(false);
    expect(levelState(save, 'c1-10', all)).toBe('open');
    expect(levelState(save, 'c3-01', all)).toBe('locked');
    expect(nextLevel(save, all)!.id).toBe('c1-10');
    // the gap closed: everything the records hold now counts
    finish(save, 'c1-10');
    expect(chapterOpen(save, 3)).toBe(true);
    expect(levelState(save, 'c3-01', all)).toBe('open');

    // inside a chapter too: 3-1 and 3-3 done does not open 3-4
    finish(save, 'c3-01');
    finish(save, 'c3-03');
    expect(states(save).slice(20, 25)).toEqual(['done', 'open', 'done', 'locked', 'locked']);
  });
});

describe('levels that are not built', () => {
  test('an unbuilt level is reported as unbuilt, never as open, whatever the save says', () => {
    const save = defaultSave();
    const built: Built = (id) => id === 'c1-01' || id === 'c1-02' || id === 'c1-08';
    expect(levelState(save, 'c1-01', built)).toBe('open');
    expect(levelState(save, 'c1-03', built)).toBe('unbuilt');
    finish(save, 'c1-01');
    const out = completeLevel(save, 'c1-02', result('c1-02'), { built });
    // the rules have opened 1-3, but it does not exist yet
    expect(out.unlocked.level).toBe('c1-03');
    expect(out.next).toEqual({ id: 'c1-03', state: 'unbuilt' });
    expect(levelState(save, 'c1-03', built)).toBe('unbuilt');
    // a built level further on stays locked: nothing can be skipped
    expect(levelState(save, 'c1-08', built)).toBe('locked');
    expect(nextLevel(save, built)).toBeNull();
    expect(states(save, built).filter((s) => s === 'open')).toEqual([]);
    const p = chapterProgress(save, 1, built);
    expect(p).toMatchObject({ open: true, built: 3, levelsDone: 2, complete: false });
    expect(chapterProgress(save, 2, built)).toMatchObject({ open: false, built: 0 });
  });

  test('a level that was finished and is missing from this build is unbuilt, and its record is kept', () => {
    const save = defaultSave();
    finish(save, 'c1-01', { shard: true });
    expect(levelState(save, 'c1-01', () => false)).toBe('unbuilt');
    expect(levelRecord(save, 'c1-01')).toMatchObject({ done: true, shard: true });
    expect(levelState(save, 'c1-01', all)).toBe('done');
  });

  test('by default, what is built comes from the level registry', () => {
    const save = defaultSave();
    expect(levelState(save, 'c1-01')).toBe('unbuilt');
    expect(nextLevel(save)).toBeNull();
    expect(chapterProgress(save, 1).built).toBe(0);
    registry.built.add('c1-01');
    expect(levelState(save, 'c1-01')).toBe('open');
    expect(levelState(save, 'c1-02')).toBe('unbuilt');
    expect(nextLevel(save)!.id).toBe('c1-01');
    expect(chapterProgress(save, 1).built).toBe(1);
    const out = completeLevel(save, 'c1-01', result('c1-01'));
    expect(out.next).toEqual({ id: 'c1-02', state: 'unbuilt' });
  });
});

describe('progress', () => {
  test('chapter progress counts levels and shards, and reaches 100% only with both', () => {
    const save = defaultSave();
    expect(chapterProgress(save, 1, all)).toEqual({
      chapter: 1,
      open: true,
      built: 10,
      levelsDone: 0,
      levelsTotal: 10,
      shards: 0,
      shardsTotal: 10,
      complete: false,
      percent: 0,
    });
    // progression (save 5): a finished level holds its shard, found or not
    finish(save, 'c1-01', { shard: true });
    finish(save, 'c1-02');
    expect(chapterProgress(save, 1, all)).toMatchObject({ levelsDone: 2, shards: 2, percent: 20 });
    // a shard found and the level left through the menu: held, the level not yet done
    leaveLevel(save, 'c1-03', { shard: true });
    expect(chapterProgress(save, 1, all)).toMatchObject({ levelsDone: 2, shards: 3, percent: 25 });
    for (const l of chapterLevels(1).slice(2)) finish(save, l.id);
    expect(chapterProgress(save, 1, all)).toMatchObject({ levelsDone: 10, shards: 10, percent: 100 });
    expect(campaignProgress(save)).toEqual({
      levelsDone: 10,
      levelsTotal: 60,
      shards: 10,
      shardsTotal: 60,
      chaptersDone: 1,
      complete: false,
      percent: 17,
    });
  });

  test('the campaign never reads 100% while anything is missing', () => {
    const save = defaultSave();
    for (const l of CAMPAIGN_LEVELS) if (l.id !== 'c4-04') finish(save, l.id);
    const p = campaignProgress(save);
    expect(p).toMatchObject({ levelsDone: 59, shards: 59, complete: false });
    expect(p.percent).toBeLessThan(100);
    finish(save, 'c4-04');
    expect(campaignProgress(save)).toMatchObject({ complete: true, percent: 100 });
  });
});

describe('Keystone shards', () => {
  test('one per level, tracked per level, per chapter and in total', () => {
    const save = defaultSave();
    expect(shardCount(save)).toBe(0);
    expect(missingShards(save)).toHaveLength(60);
    finish(save, 'c1-01', { shard: true });
    finish(save, 'c1-02');
    expect(hasShard(save, 'c1-01')).toBe(true);
    // progression: finishing unlocks it, found or not
    expect(hasShard(save, 'c1-02')).toBe(true);
    expect(hasShard(save, 'c1-03')).toBe(false);
    expect(hasShard(save, 'c2-01')).toBe(false);
    expect(shardCount(save, 1)).toBe(2);
    expect(shardCount(save, 2)).toBe(0);
    expect(shardCount(save)).toBe(2);
    expect(missingShards(save, 1)).toEqual([
      'c1-03',
      'c1-04',
      'c1-05',
      'c1-06',
      'c1-07',
      'c1-08',
      'c1-09',
      'c1-10',
    ]);
    expect(missingShards(save)).toHaveLength(58);
  });

  test('a shard is never awarded twice, and a replay that misses it does not lose it', () => {
    const save = defaultSave();
    const first = finish(save, 'c1-01', { shard: true });
    expect(first.shard).toBe('found');
    expect(first.rewards.filter((r) => r.kind === 'shard')).toHaveLength(1);
    const again = finish(save, 'c1-01', { shard: true });
    expect(again.shard).toBe('held');
    expect(again.rewards.some((r) => r.kind === 'shard')).toBe(false);
    const without = finish(save, 'c1-01', { shard: false });
    expect(without.shard).toBe('held');
    expect(hasShard(save, 'c1-01')).toBe(true);
    expect(shardCount(save)).toBe(1);
  });

  test('finishing unlocks the shard; the Seeker find can still be made on a replay', () => {
    const save = defaultSave();
    const first = finish(save, 'c1-01');
    expect(first.shard).toBe('unlocked');
    expect(first.seeker).toBe('missed');
    expect(first.shardHint).toBe('Behind cracked brick, under the first terrace.');
    expect(first.rewards.find((r) => r.kind === 'shard')!.credits).toBe(200);
    const replay = finish(save, 'c1-01', { shard: true });
    expect(replay.shard).toBe('held');
    expect(replay.seeker).toBe('found');
    expect(replay.shardHint).toBeNull();
    expect(replay.rewards.some((r) => r.kind === 'shard')).toBe(false);
    expect(replay.rewards.find((r) => r.kind === 'seeker')!.credits).toBe(150);
    // and only once
    expect(finish(save, 'c1-01', { shard: true }).rewards.some((r) => r.kind === 'seeker')).toBe(false);
  });

  test('a shard picked up is kept when the level is left through the menu, and is not paid for again', () => {
    const save = defaultSave();
    const left = leaveLevel(save, 'c1-01', { shard: true, pagesFound: ['p1'] });
    expect(left).toMatchObject({
      shard: 'found',
      credits: 350,
      balance: 350,
      newPages: ['p1'],
      weapon: null,
    });
    expect(hasShard(save, 'c1-01')).toBe(true);
    // leaving is not finishing: the level is still to do, and the next one is still locked
    expect(levelRecord(save, 'c1-01').done).toBe(false);
    expect(levelState(save, 'c1-01', all)).toBe('open');
    expect(levelState(save, 'c1-02', all)).toBe('locked');
    expect(leaveLevel(save, 'c1-01', { shard: true })).toMatchObject({
      shard: 'held',
      credits: 0,
      balance: 350,
    });
    const done = finish(save, 'c1-01', { shard: false });
    expect(done.shard).toBe('held');
    expect(done.first).toBe(true);
    expect(done.rewards.some((r) => r.kind === 'shard')).toBe(false);
    // leaving with nothing in hand writes nothing
    const idle = leaveLevel(save, 'c1-02', { shard: false });
    expect(idle).toMatchObject({ shard: 'none', credits: 0 });
    expect(save.campaign.levels['c1-02']).toBeUndefined();
  });
});

describe('weapon assembly', () => {
  test('the sword is always owned, and nothing else is at the start', () => {
    const save = defaultSave();
    expect(ownedWeapons(save)).toEqual(['edge']);
    expect(hasWeapon(save, 'edge')).toBe(true);
    save.campaign.weapons = [];
    expect(hasWeapon(save, 'edge')).toBe(true);
    expect(ownedWeapons(save)).toEqual(['edge']);
    for (const c of CHAPTERS) expect(weaponAssembly(save, c.id).state).toBe('locked');
  });

  test('all ten shards and the final level done: the weapon assembles on the tenth level', () => {
    const save = defaultSave();
    for (const l of chapterLevels(1).slice(0, 9)) finish(save, l.id, { shard: true });
    expect(weaponAssembly(save, 1)).toMatchObject({
      state: 'locked',
      owned: false,
      finalDone: false,
      shards: 9,
    });
    const out = finish(save, 'c1-10', { shard: true });
    expect(out.unlocked.weapon).toBe('fangs');
    expect(out.unlocked.weaponWaiting).toBeNull();
    expect(weaponAssembly(save, 1)).toEqual({
      chapter: 1,
      weapon: 'fangs',
      owned: true,
      finalDone: true,
      shards: 10,
      missing: [],
      state: 'assembled',
    });
    expect(ownedWeapons(save)).toEqual(['edge', 'fangs']);
    // once
    expect(finish(save, 'c1-10', { shard: true }).unlocked.weapon).toBeNull();
    expect(save.campaign.weapons).toEqual(['edge', 'fangs']);
  });

  test('with shards missing the weapon waits, the socket lists exactly where, and the next chapter opens anyway', () => {
    // (only a save that lost shards can be here since save 5: finishing a level unlocks its shard)
    const save = defaultSave();
    for (const l of chapterLevels(1)) finish(save, l.id);
    save.campaign.weapons = ['edge'];
    save.campaign.shardSets = [];
    save.campaign.levels['c1-04'].shard = save.campaign.levels['c1-07'].shard = false;
    const a = weaponAssembly(save, 1);
    expect(a).toMatchObject({ state: 'waiting', owned: false, finalDone: true, shards: 8 });
    expect(a.missing).toEqual(['c1-04', 'c1-07']);
    expect(hasWeapon(save, 'fangs')).toBe(false);
    expect(chapterOpen(save, 2)).toBe(true);
    expect(levelState(save, 'c2-01', all)).toBe('open');

    // one of the two fetched: still waiting, one level listed
    expect(finish(save, 'c1-04', { shard: true }).unlocked.weapon).toBeNull();
    expect(weaponAssembly(save, 1).missing).toEqual(['c1-07']);
    expect(hasWeapon(save, 'fangs')).toBe(false);
    // the last one: assembled
    expect(finish(save, 'c1-07', { shard: true }).unlocked.weapon).toBe('fangs');
    expect(weaponAssembly(save, 1).state).toBe('assembled');
  });

  test('finishing the final level with shards missing reports the wait and the levels', () => {
    // (a save that lost two shards: see above)
    const save = defaultSave();
    for (const l of chapterLevels(1).slice(0, 9)) finish(save, l.id);
    save.campaign.levels['c1-01'].shard = save.campaign.levels['c1-02'].shard = false;
    const out = finish(save, 'c1-10', { shard: true });
    expect(out.unlocked.weapon).toBeNull();
    expect(out.unlocked.weaponWaiting).toEqual({ weapon: 'fangs', missing: ['c1-01', 'c1-02'] });
    expect(out.unlocked.chapterOpened).toBe(2);
    // said once, on the first completion
    expect(finish(save, 'c1-10').unlocked.weaponWaiting).toBeNull();
  });

  test('ten shards without the final level is not enough', () => {
    const save = defaultSave();
    for (const l of chapterLevels(1).slice(0, 9)) finish(save, l.id, { shard: true });
    leaveLevel(save, 'c1-10', { shard: true });
    expect(shardCount(save, 1)).toBe(10);
    expect(hasWeapon(save, 'fangs')).toBe(false);
    expect(weaponAssembly(save, 1)).toMatchObject({ state: 'locked', finalDone: false, shards: 10 });
    expect(finish(save, 'c1-10').unlocked.weapon).toBe('fangs');
  });

  test('the last shard banked by leaving a level assembles the weapon too', () => {
    // (a save missing one shard: see above)
    const save = defaultSave();
    for (const l of chapterLevels(1)) finish(save, l.id);
    save.campaign.weapons = ['edge'];
    save.campaign.shardSets = [];
    save.campaign.levels['c1-03'].shard = false;
    const left = leaveLevel(save, 'c1-03', { shard: true });
    expect(left.weapon).toBe('fangs');
    expect(left.rewards.map((r) => r.kind)).toEqual(['seeker', 'shard', 'shard-set']);
    expect(hasWeapon(save, 'fangs')).toBe(true);
  });

  test('each chapter gives its own weapon, in order, and sixty shards are reported once', () => {
    const save = defaultSave();
    const got: string[] = [];
    let allShards = 0;
    for (const l of CAMPAIGN_LEVELS) {
      const out = finish(save, l.id, { shard: true });
      if (out.unlocked.weapon) got.push(out.unlocked.weapon);
      if (out.unlocked.allShards) allShards++;
      expect(out.unlocked.campaignComplete).toBe(l.id === 'c6-10');
    }
    expect(got).toEqual(['fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line']);
    expect(ownedWeapons(save)).toEqual(['edge', 'fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line']);
    expect(allShards).toBe(1);
    expect(finish(save, 'c6-10', { shard: true }).unlocked).toMatchObject({
      campaignComplete: false,
      allShards: false,
    });
  });
});

describe('small setters', () => {
  test('the last weapon can only be one that is unlocked', () => {
    const save = defaultSave();
    expect(setLastWeapon(save, 'fangs')).toBe(false);
    expect(save.campaign.lastWeapon).toBe('edge');
    finishChapter(save, 1, true);
    expect(setLastWeapon(save, 'fangs')).toBe(true);
    expect(save.campaign.lastWeapon).toBe('fangs');
  });

  test('the Simulation is given the difficulty, the weapons unlocked and the weapon in hand', () => {
    const save = defaultSave();
    expect(campaignSimOptions(save)).toEqual({ difficulty: 'standard', weapons: ['edge'], weapon: 'edge' });
    finishChapter(save, 1, true);
    setLastWeapon(save, 'fangs');
    setDifficulty(save, 'hard');
    expect(campaignSimOptions(save)).toEqual({
      difficulty: 'hard',
      weapons: ['edge', 'fangs'],
      weapon: 'fangs',
    });
    // a weapon in hand that is no longer unlocked falls back to the sword
    save.campaign.weapons = ['edge'];
    expect(campaignSimOptions(save).weapon).toBe('edge');
  });

  test('difficulty accepts the three settings and ignores anything else', () => {
    const save = defaultSave();
    expect(save.campaign.difficulty).toBe('standard');
    setDifficulty(save, 'hard');
    expect(save.campaign.difficulty).toBe('hard');
    setDifficulty(save, 'impossible' as any);
    expect(save.campaign.difficulty).toBe('hard');
    setDifficulty(save, 'story');
    expect(save.campaign.difficulty).toBe('story');
  });
});

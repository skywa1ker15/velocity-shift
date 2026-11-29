/**
 * Save version 4: per-field validation, the rolling backup, export and import as a text code,
 * reset, and the promise that a new build never resets progress.
 * Migration from versions 1, 2 and 3 is in campaign-save-migration.test.ts.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { LevelResult } from '../../src/campaign/contract';
import { CAMPAIGN_LEVELS, chapterLevels } from '../../src/campaign/levels';
import { completeLevel } from '../../src/campaign/rewards';
import {
  applyCampaignLayouts,
  defaultCampaignBlocks,
  emptyLevelRecord,
  sanitizeCampaignBlocks,
} from '../../src/campaign/saveBlocks';
import { buy, equip } from '../../src/campaign/shop';
import {
  SAVE_KEYS,
  SaveSystem,
  clearProgress,
  decodeSaveCode,
  defaultSave,
  emptyRecord,
  encodeSaveCode,
  loadSave,
  upgradeSave,
  type SaveData,
  type StorageLike,
} from '../../src/save/SaveSystem';
import { defaultSettings } from '../../src/settings/settings';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  /** Make reads or writes throw, as a browser that refuses storage does. */
  refuse: 'all' | 'writes' | null = null;
  /** Keys whose writes throw (a full store). */
  full = new Set<string>();
  writes = 0;
  getItem(key: string) {
    if (this.refuse === 'all') throw new Error('SecurityError');
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.refuse || this.full.has(key)) throw new Error('QuotaExceededError');
    this.writes++;
    this.map.set(key, value);
  }
  removeItem(key: string) {
    if (this.refuse) throw new Error('SecurityError');
    this.map.delete(key);
  }
  main() {
    return this.map.get(SAVE_KEYS.main) ?? null;
  }
  backup() {
    return this.map.get(SAVE_KEYS.backup) ?? null;
  }
}

const all = () => true;
const result = (levelId: string, over: Partial<LevelResult> = {}): LevelResult => ({
  levelId,
  difficulty: 'standard',
  seconds: 420,
  deaths: 0,
  falls: 1,
  damageTaken: 2,
  enemies: { standard: 12, elite: 1, total: 16 },
  envKills: 1,
  weaponsUsed: ['edge'],
  moveKinds: 3,
  bestChain: 3,
  shots: { fired: 0, hit: 0 },
  objects: { broken: 90, total: 150 },
  shard: true,
  optionalDone: [],
  secretsFound: ['s1'],
  pagesFound: ['p1'],
  ...over,
});

/** A save with Trials records, the whole of chapter 1 played, Credits earned and spent, and a loadout. */
function played(): SaveData {
  const save = defaultSave();
  save.settings.fov = 96;
  save.settings.reduceMotion = true;
  save.bindings.dash = ['KeyF'];
  save.levels.awakening = {
    ...emptyRecord(2),
    best: 38.6,
    splits: [0, 8, 19.5],
    medal: 4,
    collectibles: ['a1', 'a2'],
    completions: 31,
    bestScore: 944,
    bestCombo: 11,
  };
  save.levels.momentum = {
    ...emptyRecord(3),
    best: 47.3,
    medal: 2,
    objectives: ['mo-clean'],
    completions: 6,
  };
  save.achievements = { awakened: 1730000100000, srank: 1730000500000 };
  save.equipped.blade = 'celestial';
  save.totals.runs = 312;
  save.totals.topSpeed = 34.9;
  save.seenPrompts = ['move', 'jump'];
  for (const l of chapterLevels(1))
    completeLevel(save, l, result(l.id, { optionalDone: [l.optional[0].id] }), { built: all });
  completeLevel(save, 'c2-01', result('c2-01', { shard: false }), { built: all });
  save.campaign.difficulty = 'hard';
  save.campaign.lastWeapon = 'fangs';
  save.campaign.storySeen = ['c1-open', 'assembly:fangs'];
  for (const id of ['tier-edge-2', 'finish-edge-gilt', 'tier-fangs-2', 'trail-chalk', 'accessory-parcel-tag'])
    expect(buy(save, id).ok, id).toBe(true);
  equip(save, 'tier-edge-2');
  equip(save, 'finish-edge-gilt');
  equip(save, 'trail-chalk', 'fangs');
  equip(save, 'accessory-parcel-tag');
  return save;
}
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const stored = (save: SaveData) => {
  const storage = new MemoryStorage();
  storage.setItem(SAVE_KEYS.main, JSON.stringify(save));
  return storage;
};

describe('a version 4 save', () => {
  test('the played save used below is what it claims to be', () => {
    const s = played();
    expect(s.campaign.weapons).toEqual(['edge', 'fangs']);
    expect(s.campaign.chaptersDone).toEqual([1]);
    expect(s.campaign.shardSets).toEqual([1]);
    expect(Object.keys(s.campaign.levels)).toHaveLength(11);
    expect(s.wallet.credits).toBeGreaterThan(5000);
    expect(s.wallet.spentTotal).toBe(800 + 300 + 800 + 600 + 300);
    expect(s.wallet.earnedTotal - s.wallet.spentTotal).toBe(s.wallet.credits);
    expect(s.owned).toHaveLength(5);
    expect(s.loadout.edge).toMatchObject({ tier: 2, finish: 'finish-edge-gilt' });
  });

  test('written out and read back, it is the same save', () => {
    const s = played();
    expect(upgradeSave(copy(s))).toEqual(s);
    // twice over, and through storage
    expect(upgradeSave(copy(upgradeSave(copy(s))))).toEqual(s);
    expect(loadSave(stored(s)).data).toEqual(s);
  });
});

describe('validation: one bad value falls back alone', () => {
  /** Break one thing in a played save and return [the repaired save, the good save it came from]. */
  const broken = (edit: (raw: any) => void): [SaveData, SaveData] => {
    const good = played();
    const raw = copy(good) as any;
    edit(raw);
    return [upgradeSave(raw), good];
  };
  /** Everything outside the campaign blocks is as it was. */
  const trialsIntact = (s: SaveData, good: SaveData) => {
    expect(s.levels).toEqual(good.levels);
    expect(s.achievements).toEqual(good.achievements);
    expect(s.equipped).toEqual(good.equipped);
    expect(s.totals).toEqual(good.totals);
    expect(s.settings).toEqual(good.settings);
    expect(s.bindings).toEqual(good.bindings);
  };

  test('a bad field in one level record: that field only', () => {
    const [s, good] = broken((raw) => {
      raw.campaign.levels['c1-03'].bestTime = -4;
      raw.campaign.levels['c1-04'].bestRank = 'SSS';
      raw.campaign.levels['c1-05'].bestScore = 99999;
      raw.campaign.levels['c1-06'].objectives = 'all of them';
      raw.campaign.levels['c1-07'].secrets = [1, 's1', null, 's1'];
      raw.campaign.levels['c1-08'].layout = 'new';
    });
    const g = good.campaign.levels;
    expect(s.campaign.levels['c1-03']).toEqual({ ...g['c1-03'], bestTime: null });
    expect(s.campaign.levels['c1-04']).toEqual({ ...g['c1-04'], bestRank: null });
    expect(s.campaign.levels['c1-05']).toEqual({ ...g['c1-05'], bestScore: 1000 });
    expect(s.campaign.levels['c1-06']).toEqual({ ...g['c1-06'], objectives: [] });
    expect(s.campaign.levels['c1-07']).toEqual({ ...g['c1-07'], secrets: ['s1'] });
    expect(s.campaign.levels['c1-08']).toEqual({ ...g['c1-08'], layout: 1 });
    // every other record, and every other block, is untouched
    for (const id of ['c1-01', 'c1-02', 'c1-09', 'c1-10', 'c2-01'])
      expect(s.campaign.levels[id]).toEqual(g[id]);
    expect(s.wallet).toEqual(good.wallet);
    expect(s.owned).toEqual(good.owned);
    expect(s.loadout).toEqual(good.loadout);
    expect(s.campaign.weapons).toEqual(good.campaign.weapons);
    trialsIntact(s, good);
  });

  test('a level whose `done` flag is lost is still done if its record shows it was finished', () => {
    const [s, good] = broken((raw) => {
      delete raw.campaign.levels['c1-01'].done;
      raw.campaign.levels['c1-02'].done = 'yes';
      raw.campaign.levels['c1-02'].completions = null;
      raw.campaign.levels['c1-03'] = { bestRank: 'B' };
    });
    expect(s.campaign.levels['c1-01']).toEqual(good.campaign.levels['c1-01']);
    expect(s.campaign.levels['c1-02']).toMatchObject({ done: true, completions: 1 });
    // (version 5: a finished level holds its shard)
    expect(s.campaign.levels['c1-03']).toMatchObject({
      done: true,
      completions: 1,
      bestRank: 'B',
      shard: true,
      seeker: false,
    });
    // a shard alone does not make a level finished
    expect(
      sanitizeCampaignBlocks({ campaign: { levels: { 'c1-01': { shard: true } } } }).campaign.levels['c1-01'],
    ).toEqual({
      ...emptyLevelRecord(),
      shard: true,
      // (from before version 5, a held shard was a found one: the Seeker find counts)
      seeker: true,
    });
  });

  test('one record that is not a record at all: an empty record there, the rest kept', () => {
    const [s, good] = broken((raw) => {
      raw.campaign.levels['c1-05'] = 'gone';
      raw.campaign.levels['c2-01'] = null;
    });
    expect(s.campaign.levels['c1-05']).toEqual(emptyLevelRecord());
    expect(s.campaign.levels['c2-01']).toEqual(emptyLevelRecord());
    expect(s.campaign.levels['c1-04']).toEqual(good.campaign.levels['c1-04']);
    expect(s.wallet).toEqual(good.wallet);
    trialsIntact(s, good);
  });

  test('keys that are not campaign levels are dropped; real ones are kept', () => {
    const [s, good] = broken((raw) => {
      raw.campaign.levels['c7-01'] = { done: true };
      raw.campaign.levels['c1-11'] = { done: true };
      raw.campaign.levels.awakening = { done: true };
      raw.campaign.levels['__proto__x'] = { done: true };
    });
    expect(Object.keys(s.campaign.levels).sort()).toEqual(Object.keys(good.campaign.levels).sort());
  });

  test('the wallet: a bad balance is rebuilt from the totals, and bad totals from the balance', () => {
    const [a, good] = broken((raw) => (raw.wallet.credits = 'lots'));
    expect(a.wallet).toEqual(good.wallet);
    const [b] = broken((raw) => (raw.wallet.credits = -500));
    expect(b.wallet).toEqual(good.wallet);
    const [c] = broken((raw) => (raw.wallet.earnedTotal = null));
    expect(c.wallet).toEqual(good.wallet);
    const [d] = broken((raw) => delete raw.wallet.spentTotal);
    expect(d.wallet).toEqual({
      credits: good.wallet.credits,
      earnedTotal: good.wallet.earnedTotal,
      spentTotal: 0,
    });
    const [e] = broken((raw) => (raw.wallet = 'empty'));
    expect(e.wallet).toEqual({ credits: 0, earnedTotal: 0, spentTotal: 0 });
    // …and a lost wallet takes nothing else with it
    expect(e.campaign).toEqual(good.campaign);
    expect(e.owned).toEqual(good.owned);
    expect(e.loadout).toEqual(good.loadout);
    const [f] = broken((raw) => (raw.wallet.credits = 1234.9));
    expect(f.wallet.credits).toBe(1234);
    expect(
      Number.isFinite(upgradeSave({ wallet: { credits: Infinity, earnedTotal: NaN } }).wallet.credits),
    ).toBe(true);
  });

  test('owned: junk entries and repeats go, real purchases stay, and ids this build does not know are kept', () => {
    const [s, good] = broken((raw) => {
      raw.owned = [
        7,
        'trail-chalk',
        null,
        'trail-chalk',
        'tier-edge-2',
        { id: 'x' },
        'finish-edge-gilt',
        'item-from-a-later-build',
        '',
        'tier-fangs-2',
        'accessory-parcel-tag',
      ];
    });
    expect(s.owned).toEqual([
      'trail-chalk',
      'tier-edge-2',
      'finish-edge-gilt',
      'item-from-a-later-build',
      'tier-fangs-2',
      'accessory-parcel-tag',
    ]);
    expect(s.loadout).toEqual(good.loadout);
    const [t] = broken((raw) => (raw.owned = { 'trail-chalk': true }));
    expect(t.owned).toEqual([]);
    expect(t.wallet).toEqual(good.wallet); // what was paid is not handed back, and nothing else moves
    expect(t.campaign).toEqual(good.campaign);
  });

  test('the loadout: a slot wearing something not owned, unknown or for another weapon goes back to plain, alone', () => {
    const [s, good] = broken((raw) => {
      raw.loadout.edge.finish = 'finish-edge-plate'; // real, not owned
      raw.loadout.edge.effect = 'made-up'; // unknown
      raw.loadout.fangs.finish = 'finish-edge-gilt'; // owned, but the sword's
      raw.loadout.fangs.flourish = 'trail-chalk'; // owned, wrong kind
      raw.loadout.fangs.tier = 4; // tier 4 was never bought
      raw.loadout.caster = 'nothing';
      raw.loadout.runner.outfit = 'accessory-parcel-tag'; // owned, wrong slot
      raw.loadout.runner.visor = 42;
    });
    expect(s.loadout.edge).toEqual({ ...good.loadout.edge, finish: null, effect: null });
    expect(s.loadout.edge.tier).toBe(2);
    expect(s.loadout.fangs).toEqual({
      tier: 1,
      finish: null,
      effect: null,
      trail: 'trail-chalk',
      flourish: null,
    });
    expect(s.loadout.caster).toEqual({ tier: 1, finish: null, effect: null, trail: null, flourish: null });
    expect(s.loadout.runner).toEqual({ ...good.loadout.runner, outfit: null, visor: null });
    expect(s.loadout.runner.charm).toBe('accessory-parcel-tag');
    expect(s.owned).toEqual(good.owned);
    const [t] = broken((raw) => delete raw.loadout);
    expect(t.loadout).toEqual(defaultCampaignBlocks().loadout);
    expect(t.owned).toEqual(good.owned);
    const [u] = broken((raw) => (raw.loadout.edge.tier = 2.5));
    expect(u.loadout.edge).toEqual({ ...good.loadout.edge, tier: 1 });
  });

  test('difficulty, last weapon and story seen each fall back on their own', () => {
    const [s, good] = broken((raw) => {
      raw.campaign.difficulty = 'nightmare';
      raw.campaign.lastWeapon = 'line'; // not unlocked
      raw.campaign.storySeen = ['c1-open', 5, 'c1-open', 'x'.repeat(200)];
    });
    expect(s.campaign.difficulty).toBe('standard');
    expect(s.campaign.lastWeapon).toBe('edge');
    expect(s.campaign.storySeen).toEqual(['c1-open']);
    expect(s.campaign.levels).toEqual(good.campaign.levels);
    expect(s.campaign.weapons).toEqual(good.campaign.weapons);
    for (const d of ['story', 'standard', 'hard'] as const)
      expect(upgradeSave({ campaign: { difficulty: d } }).campaign.difficulty).toBe(d);
  });

  test('weapons: unknown names go, the sword is always there, and the order is fixed', () => {
    expect(
      upgradeSave({ campaign: { weapons: ['line', 'bogus', 'fangs', 'fangs', 3] } }).campaign.weapons,
    ).toEqual(['edge', 'fangs', 'line']);
    expect(upgradeSave({ campaign: { weapons: 'all' } }).campaign.weapons).toEqual(['edge']);
    expect(upgradeSave({ campaign: {} }).campaign.weapons).toEqual(['edge']);
  });

  test('lost lists are put back from the level records: nothing earned is taken, nothing paid is paid again', () => {
    const [s, good] = broken((raw) => {
      raw.campaign.weapons = null;
      raw.campaign.chaptersDone = 'one';
      delete raw.campaign.shardSets;
    });
    expect(s.campaign.weapons).toEqual(['edge', 'fangs']);
    expect(s.campaign.chaptersDone).toEqual([1]);
    expect(s.campaign.shardSets).toEqual([1]);
    expect(s.loadout.fangs).toEqual(good.loadout.fangs);
    // replaying the chapter's last level pays neither one-off again
    const out = completeLevel(s, 'c1-10', result('c1-10'), { built: all });
    expect(out.rewards.map((r) => r.kind)).toEqual(['replay', 'enemies', 'destruction']);
    expect(out.unlocked.weapon).toBeNull();
    // out-of-range and repeated chapters go
    expect(
      upgradeSave({ campaign: { chaptersDone: [3, 0, 7, 3, '2', 1.5, 2] } }).campaign.chaptersDone,
    ).toEqual([2, 3]);
  });

  test('a whole block that is the wrong shape becomes its default, and the other three stay', () => {
    const [s, good] = broken((raw) => (raw.campaign = 'nope'));
    expect(s.campaign).toEqual(defaultCampaignBlocks().campaign);
    expect(s.wallet).toEqual(good.wallet);
    expect(s.owned).toEqual(good.owned);
    trialsIntact(s, good);
    const [t] = broken((raw) => (raw.campaign.levels = []));
    expect(t.campaign.levels).toEqual({});
    expect(t.campaign.difficulty).toBe('hard');
    expect(t.campaign.storySeen).toEqual(good.campaign.storySeen);
  });

  test('damage outside the campaign blocks leaves the campaign alone, and the reverse', () => {
    const [s, good] = broken((raw) => {
      raw.settings.fov = 'wide';
      raw.levels.awakening.medal = 99;
      raw.totals = null;
      raw.equipped.suit = 5;
    });
    expect(s.campaign).toEqual(good.campaign);
    expect(s.wallet).toEqual(good.wallet);
    expect(s.owned).toEqual(good.owned);
    expect(s.loadout).toEqual(good.loadout);
    expect(s.settings).toEqual({ ...good.settings, fov: defaultSettings.fov });
    expect(s.levels.awakening).toEqual({ ...good.levels.awakening, medal: 4 });
    expect(s.levels.momentum).toEqual(good.levels.momentum);
    expect(s.equipped).toEqual({ ...good.equipped, suit: 'ion' });
  });

  test('nothing throws, whatever is thrown at it', () => {
    const junk = [
      null,
      undefined,
      0,
      'x',
      [],
      [1, 2],
      {},
      { campaign: [] },
      { wallet: [] },
      { owned: 'a' },
      { loadout: [] },
      { loadout: { runner: [] } },
      { campaign: { levels: { 'c1-01': [] } } },
    ];
    for (const j of junk) {
      const blocks = sanitizeCampaignBlocks(j);
      expect(blocks.campaign.weapons).toEqual(['edge']);
      expect(blocks.wallet).toEqual({ credits: 0, earnedTotal: 0, spentTotal: 0 });
      expect(blocks.owned).toEqual([]);
      expect(blocks.loadout).toEqual(defaultCampaignBlocks().loadout);
      expect(upgradeSave(j).version).toBe(5);
    }
  });
});

describe('the rolling backup', () => {
  test('nothing stored: a new save, and nothing is written', () => {
    const storage = new MemoryStorage();
    const report = loadSave(storage);
    expect(report).toMatchObject({
      source: 'fresh',
      available: true,
      campaignRestored: false,
      mergedBests: [],
    });
    expect(report.data).toEqual(defaultSave());
    expect(storage.map.size).toBe(0);
  });

  test('a save that loads becomes the backup, byte for byte', () => {
    const save = played();
    const storage = stored(save);
    const sys = new SaveSystem(storage);
    expect(sys.loadedFrom).toBe('main');
    expect(sys.data).toEqual(save);
    expect(storage.backup()).toBe(JSON.stringify(save));
    expect(storage.map.has(SAVE_KEYS.corrupt)).toBe(false);
  });

  test('ordinary saving writes the main key only: the backup stays the last save that loaded', () => {
    const storage = stored(played());
    const atStart = storage.main();
    const sys = new SaveSystem(storage);
    completeLevel(sys.data, 'c2-01', result('c2-01'), { built: all });
    sys.flush();
    expect(storage.main()).not.toBe(atStart);
    expect(storage.backup()).toBe(atStart);
    // the next start-up rolls it forward
    const next = new SaveSystem(storage);
    expect(storage.backup()).toBe(storage.main());
    expect(next.data).toEqual(sys.data);
  });

  for (const [what, blob] of [
    ['cut short', '{"version":4,"settings":{"fov":96},"levels":{"awakening":{"best":38.6,"spl'],
    ['not JSON', 'ÿþ garbage'],
    ['an array', '[1,2,3]'],
    ['a number', '42'],
    ['null', 'null'],
    ['a string', '"save"'],
    ['an empty object', '{}'],
    ['an object that is not a save', '{"theme":"dark","count":3}'],
  ] as const) {
    test(`a main save that is ${what}: the backup is restored, and the broken blob is kept`, () => {
      const save = played();
      const storage = stored(save);
      new SaveSystem(storage); // a good start-up: the backup now exists
      storage.map.set(SAVE_KEYS.main, blob);
      const sys = new SaveSystem(storage);
      expect(sys.loadedFrom).toBe('backup');
      expect(sys.available).toBe(true);
      expect(sys.data).toEqual(save);
      expect(storage.map.get(SAVE_KEYS.corrupt)).toBe(blob);
      // the main key is good again, so the next start-up is an ordinary one
      expect(JSON.parse(storage.main()!)).toEqual(copy(save));
      const next = new SaveSystem(storage);
      expect(next.loadedFrom).toBe('main');
      expect(next.data).toEqual(save);
    });
  }

  test('the restored save is the one from the last start-up that could read it', () => {
    const storage = stored(played());
    const first = new SaveSystem(storage);
    const atStart = copy(first.data);
    completeLevel(first.data, 'c2-01', result('c2-01'), { built: all });
    completeLevel(first.data, 'c2-02', result('c2-02'), { built: all });
    first.flush();
    storage.map.set(SAVE_KEYS.main, '{"broken');
    const second = new SaveSystem(storage);
    expect(second.loadedFrom).toBe('backup');
    expect(copy(second.data)).toEqual(atStart);
    expect(second.data.campaign.levels['c2-02']).toBeUndefined();
  });

  test('a main save that has vanished is restored from the backup too', () => {
    const save = played();
    const storage = stored(save);
    new SaveSystem(storage);
    storage.map.delete(SAVE_KEYS.main);
    const sys = new SaveSystem(storage);
    expect(sys.loadedFrom).toBe('backup');
    expect(sys.data).toEqual(save);
    expect(storage.map.has(SAVE_KEYS.corrupt)).toBe(false);
    expect(storage.main()).not.toBeNull();
  });

  test('main and backup both unreadable: a new save, and the broken main is still kept', () => {
    const storage = new MemoryStorage();
    storage.map.set(SAVE_KEYS.main, '{"broken');
    storage.map.set(SAVE_KEYS.backup, 'also broken');
    const sys = new SaveSystem(storage);
    expect(sys.loadedFrom).toBe('fresh');
    expect(sys.data).toEqual(defaultSave());
    expect(storage.map.get(SAVE_KEYS.corrupt)).toBe('{"broken');
  });

  test('a broken main save with no backup is kept under the corrupt key, as before', () => {
    const storage = new MemoryStorage();
    storage.map.set(SAVE_KEYS.main, 'not a save');
    const sys = new SaveSystem(storage);
    expect(sys.loadedFrom).toBe('fresh');
    expect(storage.map.get(SAVE_KEYS.corrupt)).toBe('not a save');
    expect(SAVE_KEYS).toEqual({
      main: 'velocity-shift.save',
      backup: 'velocity-shift.save.backup',
      corrupt: 'velocity-shift.save.corrupt',
    });
  });

  test('storage that refuses everything: the game runs on a new save and never throws', () => {
    const storage = new MemoryStorage();
    storage.refuse = 'all';
    const sys = new SaveSystem(storage);
    expect(sys.available).toBe(false);
    expect(sys.loadedFrom).toBe('unavailable');
    expect(sys.data).toEqual(defaultSave());
    expect(() => {
      sys.flush();
      sys.save();
      sys.resetProgress('all');
      sys.importCode(encodeSaveCode(played()));
    }).not.toThrow();
    const none = new SaveSystem(null);
    expect(none.available).toBe(false);
    expect(none.loadedFrom).toBe('unavailable');
    expect(() => none.flush()).not.toThrow();
  });

  test('storage that reads but will not write: the save in it still loads, and nothing is written', () => {
    const save = played();
    const locked = stored(save);
    const before = new Map(locked.map);
    locked.refuse = 'writes';
    const sys = new SaveSystem(locked);
    expect(sys.loadedFrom).toBe('main');
    expect(sys.available).toBe(false);
    expect(sys.data).toEqual(save);
    expect(() => sys.flush()).not.toThrow();
    expect(locked.map).toEqual(before);
    // a store too full for the backup alone does not stop the save loading, or saving
    const tight = stored(save);
    tight.full.add(SAVE_KEYS.backup);
    const other = new SaveSystem(tight);
    expect(other.loadedFrom).toBe('main');
    expect(other.available).toBe(true);
    expect(other.data).toEqual(save);
    expect(tight.backup()).toBeNull();
  });

  test('one start-up writes the backup once and nothing else', () => {
    const storage = stored(played());
    storage.writes = 0;
    new SaveSystem(storage);
    // the storage probe and the backup
    expect(storage.writes).toBe(2);
    expect([...storage.map.keys()].sort()).toEqual([SAVE_KEYS.main, SAVE_KEYS.backup].sort());
  });
});

describe("the browser's own storage", () => {
  afterEach(() => vi.unstubAllGlobals());

  test('with no argument the save system uses localStorage, as the game does', () => {
    const storage = stored(played());
    vi.stubGlobal('localStorage', storage);
    const sys = new SaveSystem();
    expect(sys.loadedFrom).toBe('main');
    expect(sys.available).toBe(true);
    expect(sys.data).toEqual(played());
    sys.data.settings.fov = 101;
    sys.flush();
    expect(JSON.parse(storage.main()!).settings.fov).toBe(101);
    expect(new SaveSystem().data.settings.fov).toBe(101);
  });

  test('where there is no localStorage at all, the game runs without saving', () => {
    vi.stubGlobal('localStorage', undefined);
    const sys = new SaveSystem();
    expect(sys.available).toBe(false);
    expect(sys.loadedFrom).toBe('unavailable');
    expect(sys.data).toEqual(defaultSave());
    expect(() => sys.flush()).not.toThrow();
  });

  test('where even reaching for localStorage throws, the game runs without saving', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      const sys = new SaveSystem();
      expect(sys.available).toBe(false);
      expect(sys.data).toEqual(defaultSave());
    } finally {
      delete (globalThis as any).localStorage;
    }
  });
});

describe('a build from before the campaign cannot erase campaign progress', () => {
  /** What a version-3 build writes: it reads the save, keeps the blocks it knows and drops the rest. */
  const asOldBuildWrites = (save: SaveData, edit: (old: any) => void = () => {}) => {
    const { campaign: _c, wallet: _w, owned: _o, loadout: _l, ...old } = copy(save) as any;
    old.version = 3;
    edit(old);
    return JSON.stringify(old);
  };

  test('an old build rewrites the save without the campaign: the campaign comes back from the backup', () => {
    const save = played();
    const storage = stored(save);
    new SaveSystem(storage); // the campaign build ran: the backup holds the campaign
    // an old tab or a rolled-back deploy then saves, with a new Trials record of its own
    storage.map.set(
      SAVE_KEYS.main,
      asOldBuildWrites(save, (old) => {
        old.levels.faceted = { ...emptyRecord(), best: 39.2, medal: 3, completions: 5 };
        old.totals.runs = 320;
      }),
    );
    const sys = new SaveSystem(storage);
    expect(sys.loadedFrom).toBe('main');
    expect(sys.campaignRestored).toBe(true);
    // the campaign, the Credits, the purchases and the loadout are all back
    expect(sys.data.campaign).toEqual(save.campaign);
    expect(sys.data.wallet).toEqual(save.wallet);
    expect(sys.data.owned).toEqual(save.owned);
    expect(sys.data.loadout).toEqual(save.loadout);
    // and what the old build did in the Trials is kept
    expect(sys.data.levels.faceted).toMatchObject({ best: 39.2, medal: 3 });
    expect(sys.data.totals.runs).toBe(320);
    // both keys now hold the merged save, so it does not depend on the backup any more
    expect(JSON.parse(storage.main()!).campaign).toEqual(copy(save.campaign));
    expect(storage.backup()).toBe(storage.main());
    const next = new SaveSystem(storage);
    expect(next.campaignRestored).toBe(false);
    expect(next.data).toEqual(sys.data);
  });

  test('a first upgrade from version 3 has nothing to restore, and starts the campaign fresh', () => {
    const storage = new MemoryStorage();
    storage.map.set(SAVE_KEYS.main, asOldBuildWrites(played()));
    const sys = new SaveSystem(storage);
    expect(sys.campaignRestored).toBe(false);
    expect(sys.data.campaign).toEqual(defaultCampaignBlocks().campaign);
    expect(sys.data.levels.awakening.best).toBe(38.6);
  });

  test('a version 4 save is never overridden by its backup, even when the backup holds more', () => {
    const more = played();
    const less = defaultSave();
    const storage = stored(less);
    storage.map.set(SAVE_KEYS.backup, JSON.stringify(more));
    const sys = new SaveSystem(storage);
    expect(sys.campaignRestored).toBe(false);
    expect(sys.data).toEqual(less);
  });
});

describe('export and import as a text code', () => {
  test('a code is one line of safe characters: VS5, a checksum, a payload', () => {
    const code = encodeSaveCode(played());
    expect(code).toMatch(/^VS5\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/);
    expect(encodeSaveCode(played())).toBe(code);
    expect(encodeSaveCode(defaultSave())).not.toBe(code);
  });

  test('a save survives the round trip exactly', () => {
    const save = played();
    const back = decodeSaveCode(encodeSaveCode(save));
    expect(back).toEqual({ ok: true, data: save });
    expect(decodeSaveCode(encodeSaveCode(defaultSave()))).toEqual({ ok: true, data: defaultSave() });
  });

  test('text outside ASCII survives too', () => {
    const save = played();
    save.seenPrompts = ['naïve', 'Ünïcödé ✓', '日本語', '🙂'];
    save.campaign.storySeen = ['café'];
    const back = decodeSaveCode(encodeSaveCode(save));
    expect(back.ok && back.data.seenPrompts).toEqual(save.seenPrompts);
    expect(back.ok && back.data.campaign.storySeen).toEqual(['café']);
  });

  test('white space picked up by pasting is ignored', () => {
    const save = played();
    const code = encodeSaveCode(save);
    const wrapped = `  ${code.replace(/(.{60})/g, '$1\n')}\r\n\t `;
    expect(wrapped).not.toBe(code);
    expect(decodeSaveCode(wrapped)).toEqual({ ok: true, data: save });
  });

  test('what is not a code is refused as such', () => {
    for (const bad of [
      '',
      '   ',
      'hello',
      '{"levels":{}}',
      'VS5',
      'VS5..',
      'VS5.zzzzzzzz.AAAA',
      'XX4.00000000.AAAA',
      'VS5.00000000.',
      'VS5.00000000.AA$A',
      'VS0.00000000.AAAA',
      'VS.00000000.AAAA',
    ])
      expect(decodeSaveCode(bad), JSON.stringify(bad)).toEqual({ ok: false, reason: 'format' });
    expect(decodeSaveCode(undefined as any)).toEqual({ ok: false, reason: 'format' });
    expect(decodeSaveCode(null as any)).toEqual({ ok: false, reason: 'format' });
  });

  test('a damaged code fails its checksum: cut short, a character changed, a character dropped', () => {
    const code = encodeSaveCode(played());
    expect(decodeSaveCode(code.slice(0, -1))).toEqual({ ok: false, reason: 'checksum' });
    expect(decodeSaveCode(code.slice(0, -40))).toEqual({ ok: false, reason: 'checksum' });
    expect(decodeSaveCode(code.slice(0, Math.floor(code.length / 2)))).toEqual({
      ok: false,
      reason: 'checksum',
    });
    const at = code.length - 100;
    const flipped = code.slice(0, at) + (code[at] === 'A' ? 'B' : 'A') + code.slice(at + 1);
    expect(decodeSaveCode(flipped)).toEqual({ ok: false, reason: 'checksum' });
    expect(decodeSaveCode(code.slice(0, at) + code.slice(at + 1))).toEqual({ ok: false, reason: 'checksum' });
    // a changed checksum
    const sum = code.slice(4, 12);
    const other = sum.replace(/.$/, sum.endsWith('0') ? '1' : '0');
    expect(decodeSaveCode(code.replace(sum, other))).toEqual({ ok: false, reason: 'checksum' });
    // every single-character change in a stretch of the payload is caught
    for (let i = 200; i < 260; i++) {
      const c = code.slice(0, i) + (code[i] === 'x' ? 'y' : 'x') + code.slice(i + 1);
      expect(decodeSaveCode(c).ok, String(i)).toBe(false);
    }
  });

  test('a code from a newer version of the game is refused, and one from an older version is read', () => {
    const code = encodeSaveCode(played());
    expect(decodeSaveCode(code.replace(/^VS5/, 'VS6'))).toEqual({ ok: false, reason: 'version' });
    expect(decodeSaveCode(code.replace(/^VS5/, 'VS12'))).toEqual({ ok: false, reason: 'version' });
    const v3 = {
      version: 3,
      levels: { awakening: { best: 41, medal: 3, completions: 2 } },
      totals: { runs: 9 },
    };
    const old = decodeSaveCode(encodeSaveCode(v3 as any).replace(/^VS5/, 'VS3'));
    expect(old.ok).toBe(true);
    if (old.ok) {
      expect(old.data.version).toBe(5);
      expect(old.data.levels.awakening).toMatchObject({ best: 41, medal: 3, completions: 2 });
      expect(old.data.totals.runs).toBe(9);
      expect(old.data.campaign).toEqual(defaultCampaignBlocks().campaign);
    }
  });

  test('an intact code that does not hold a save is refused', () => {
    for (const payload of [[1, 2, 3], 'text', 42, null, { settings: {} }])
      expect(decodeSaveCode(encodeSaveCode(payload as any)), JSON.stringify(payload)).toEqual({
        ok: false,
        reason: 'data',
      });
  });

  test('what a code holds is validated like any other save', () => {
    const raw = copy(played()) as any;
    raw.wallet.credits = 'all of it';
    raw.campaign.difficulty = 'nightmare';
    raw.owned.push(null, 'trail-chalk');
    const back = decodeSaveCode(encodeSaveCode(raw));
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.data.wallet).toEqual(played().wallet);
      expect(back.data.campaign.difficulty).toBe('standard');
      expect(back.data.owned).toEqual(played().owned);
    }
  });

  test('importing a bad code touches nothing: not the save in memory, not a byte in storage', () => {
    const storage = stored(played());
    const sys = new SaveSystem(storage);
    completeLevel(sys.data, 'c2-01', result('c2-01'), { built: all });
    sys.flush();
    const memory = copy(sys.data);
    const data = sys.data;
    const disk = new Map(storage.map);
    const good = encodeSaveCode(defaultSave());
    const bad: [string, string][] = [
      ['', 'format'],
      ['not a code', 'format'],
      [good.slice(0, -3), 'checksum'],
      [good.replace(/^VS5/, 'VS9'), 'version'],
      [encodeSaveCode([] as any), 'data'],
    ];
    for (const [code, reason] of bad) {
      expect(sys.importCode(code), code.slice(0, 20)).toEqual({ ok: false, reason });
      expect(sys.data).toBe(data);
      expect(copy(sys.data)).toEqual(memory);
      expect(new Map(storage.map)).toEqual(disk);
    }
  });

  test('importing a good code replaces the save, in memory and in storage, and it is still there after a restart', () => {
    const source = new SaveSystem(stored(played()));
    const code = source.exportCode();
    const storage = new MemoryStorage();
    const target = new SaveSystem(storage);
    expect(target.data).toEqual(defaultSave());
    expect(target.importCode(code)).toEqual({ ok: true });
    expect(target.data).toEqual(source.data);
    expect(JSON.parse(storage.main()!)).toEqual(copy(source.data));
    expect(storage.backup()).toBe(storage.main());
    expect(new SaveSystem(storage).data).toEqual(source.data);
  });

  test('the JSON file export and import still work, and now carry the campaign', () => {
    const source = new SaveSystem(stored(played()));
    const file = source.exportJson();
    expect(JSON.parse(file).version).toBe(5);
    const target = new SaveSystem(new MemoryStorage());
    expect(target.importJson(file)).toBe(true);
    expect(target.data).toEqual(source.data);
    expect(target.importJson('not json')).toBe(false);
    expect(target.importJson('{"no":"levels"}')).toBe(false);
    expect(target.importJson('[]')).toBe(false);
    expect(target.data).toEqual(source.data);
  });

  test('importing a file from before the campaign brings its records and keeps the campaign already here', () => {
    const here = new SaveSystem(stored(played()));
    const campaign = copy(here.data.campaign);
    const wallet = copy(here.data.wallet);
    const old = {
      version: 3,
      levels: { core: { best: 88.8, medal: 3, completions: 3 } },
      achievements: { 'core-done': 5 },
      totals: { runs: 40 },
    };
    expect(here.importJson(JSON.stringify(old))).toBe(true);
    expect(here.data.version).toBe(5);
    expect(Object.keys(here.data.levels)).toEqual(['core']);
    expect(here.data.achievements).toEqual({ 'core-done': 5 });
    expect(copy(here.data.campaign)).toEqual(campaign);
    expect(copy(here.data.wallet)).toEqual(wallet);
    expect(here.data.owned).toHaveLength(5);
  });
});

describe('reset progress', () => {
  test("'campaign' removes the campaign, Credits, purchases and loadout, and leaves the Trials alone", () => {
    const save = played();
    const out = clearProgress(save, 'campaign');
    const fresh = defaultCampaignBlocks();
    expect(out.campaign).toEqual({ ...fresh.campaign, difficulty: 'hard' });
    expect(out.wallet).toEqual(fresh.wallet);
    expect(out.owned).toEqual([]);
    expect(out.loadout).toEqual(fresh.loadout);
    expect(out.levels).toEqual(save.levels);
    expect(out.achievements).toEqual(save.achievements);
    expect(out.equipped).toEqual(save.equipped);
    expect(out.totals).toEqual(save.totals);
    expect(out.seenPrompts).toEqual(save.seenPrompts);
    expect(out.settings).toEqual(save.settings);
    expect(out.bindings).toEqual(save.bindings);
    expect(out.version).toBe(5);
  });

  test("'all' removes the Trials' records too, and keeps settings, bindings and difficulty", () => {
    const save = played();
    const out = clearProgress(save, 'all');
    expect(out).toEqual({
      ...defaultSave(),
      settings: save.settings,
      bindings: save.bindings,
      campaign: { ...defaultCampaignBlocks().campaign, difficulty: 'hard' },
    });
    expect(out.settings.fov).toBe(96);
    expect(out.bindings.dash).toEqual(['KeyF']);
  });

  test('it returns a new save and does not touch the one it was given', () => {
    const save = played();
    const before = copy(save);
    const out = clearProgress(save, 'campaign');
    out.levels.awakening.best = 1;
    out.settings.fov = 80;
    out.bindings.dash.push('KeyZ');
    expect(copy(save)).toEqual(before);
  });

  test('through the save system it is written at once, and the backup cannot bring the progress back', () => {
    const storage = stored(played());
    const sys = new SaveSystem(storage);
    expect(JSON.parse(storage.backup()!).campaign.levels['c1-01'].done).toBe(true);
    sys.resetProgress('campaign');
    expect(sys.data.campaign.levels).toEqual({});
    expect(sys.data.wallet.credits).toBe(0);
    expect(sys.data.levels.awakening.best).toBe(38.6);
    expect(JSON.parse(storage.main()!).campaign.levels).toEqual({});
    expect(storage.backup()).toBe(storage.main());
    // even if the main save is then lost, the old progress does not return
    storage.map.set(SAVE_KEYS.main, '{"broken');
    const next = new SaveSystem(storage);
    expect(next.loadedFrom).toBe('backup');
    expect(next.data.campaign.levels).toEqual({});
    expect(next.data.levels.awakening.best).toBe(38.6);
  });

  test("the save system's own reset still works: everything goes, settings stay when asked", () => {
    const storage = stored(played());
    const sys = new SaveSystem(storage);
    sys.resetProgress();
    expect(sys.data.levels).toEqual({});
    expect(sys.data.campaign.levels).toEqual({});
    expect(sys.data.settings.fov).toBe(96);
    expect(sys.data.campaign.difficulty).toBe('hard');

    const kept = new SaveSystem(stored(played()));
    kept.reset(true);
    expect(kept.data.levels).toEqual({});
    expect(kept.data.owned).toEqual([]);
    expect(kept.data.settings.fov).toBe(96);
    expect(kept.data.bindings.dash).toEqual(['KeyF']);

    const wiped = new SaveSystem(stored(played()));
    wiped.reset(false);
    expect(wiped.data).toEqual(defaultSave());
  });
});

describe('a new build never resets progress', () => {
  test('a save from a later build: what this build knows is kept, what it does not is ignored', () => {
    const later = copy(played()) as any;
    later.version = 7;
    later.somethingNew = { a: 1 };
    later.campaign.aNewList = ['x'];
    later.campaign.levels['c1-01'].aNewField = 5;
    later.wallet.gems = 3;
    later.loadout.edge.aNewSlot = 'thing';
    later.owned.push('item-from-a-later-build');
    const s = upgradeSave(later);
    const good = played();
    expect(s.campaign).toEqual(good.campaign);
    expect(s.wallet).toEqual(good.wallet);
    expect(s.loadout).toEqual(good.loadout);
    expect(s.levels).toEqual(good.levels);
    expect(s.owned).toEqual([...good.owned, 'item-from-a-later-build']);
  });

  test('an item this build no longer has stays owned, and whatever wore it goes back to plain', () => {
    const raw = copy(played()) as any;
    raw.owned.push('finish-edge-retired');
    raw.loadout.edge.finish = 'finish-edge-retired';
    const s = upgradeSave(raw);
    expect(s.owned).toContain('finish-edge-retired');
    expect(s.loadout.edge.finish).toBeNull();
    expect(s.loadout.edge.tier).toBe(2);
    expect(s.wallet).toEqual(played().wallet);
  });

  test('loading and saving again and again changes nothing', () => {
    const storage = stored(played());
    const first = copy(new SaveSystem(storage).data);
    for (let i = 0; i < 5; i++) {
      const sys = new SaveSystem(storage);
      expect(copy(sys.data)).toEqual(first);
      sys.flush();
    }
    expect(JSON.parse(storage.main()!)).toEqual(first);
  });

  test('progress made across the whole campaign survives storage', () => {
    const storage = new MemoryStorage();
    const sys = new SaveSystem(storage);
    for (const l of CAMPAIGN_LEVELS)
      completeLevel(sys.data, l, result(l.id, { secretsFound: ['s1', 's2'] }), { built: all });
    sys.flush();
    const back = new SaveSystem(storage);
    expect(back.data).toEqual(sys.data);
    expect(Object.values(back.data.campaign.levels).every((r) => r.done && r.shard)).toBe(true);
    expect(back.data.campaign.weapons).toHaveLength(7);
    expect(back.data.campaign.chaptersDone).toEqual([1, 2, 3, 4, 5, 6]);
    // the full campaign save stays small enough for local storage many times over
    expect(storage.main()!.length).toBeLessThan(40000);
    expect(encodeSaveCode(sys.data).length).toBeLessThan(60000);
  });

  test('a rebuilt campaign level loses its best time and nothing else', () => {
    const save = played();
    const before = copy(save.campaign.levels);
    const credits = save.wallet.credits;
    expect(applyCampaignLayouts(save, { 'c1-02': 2, 'c1-03': 1, 'c3-01': 4 })).toEqual(['c1-02']);
    expect(save.campaign.levels['c1-02']).toEqual({ ...before['c1-02'], bestTime: null, layout: 2 });
    expect(save.campaign.levels['c1-03']).toEqual(before['c1-03']);
    expect(save.campaign.levels['c3-01']).toBeUndefined();
    expect(save.wallet.credits).toBe(credits);
    // once: a time set on the new layout survives the next start-up
    save.campaign.levels['c1-02'].bestTime = 301;
    const again = upgradeSave(copy(save));
    expect(applyCampaignLayouts(again, { 'c1-02': 2 })).toEqual([]);
    expect(again.campaign.levels['c1-02'].bestTime).toBe(301);
  });
});

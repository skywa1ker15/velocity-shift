/**
 * Save migration: fixture saves of versions 1, 2 and 3, as the builds of their day wrote them,
 * loaded by this build. Every record in them must survive, and the campaign blocks must arrive
 * at their defaults. The fixtures are kept as text, exactly as they sat in localStorage.
 */
import { describe, expect, test } from 'vitest';
import { WEAPON_IDS } from '../../src/campaign/contract';
import { defaultCampaignBlocks } from '../../src/campaign/saveBlocks';
import { defaultBindings } from '../../src/input/bindings';
import {
  CAMPAIGN_SAVE_VERSION,
  SAVE_KEYS,
  SAVE_VERSION,
  SaveSystem,
  bestsMergedOnLoad,
  defaultSave,
  loadSave,
  sanitizeSave,
  upgradeSave,
  type StorageLike,
} from '../../src/save/SaveSystem';
import { defaultSettings } from '../../src/settings/settings';

/**
 * Version 1: before the HUD theme and the wall-chain total existed. No `hud` in equipped, no
 * `longestWallChain` in totals, level records of six fields.
 */
const V1 = `{
  "version": 1,
  "settings": { "preset": "high", "fov": 98, "sensitivity": 1.4, "invertY": true, "volMusic": 0.25, "reduceMotion": true, "showFps": true },
  "bindings": { "jump": ["Space"], "dash": ["KeyF", "Mouse1"], "slide": ["KeyC"] },
  "levels": {
    "training": { "best": 48.75, "splits": [0, 11.2, 30.9], "medal": 1, "collectibles": ["t1", "t2", "t3"], "objectives": ["tr-clean"], "completions": 4 },
    "awakening": { "best": 61.2, "splits": [0, 9.5, 27.1, 44], "medal": 2, "collectibles": ["a1"], "objectives": [], "completions": 3 },
    "verticality": { "best": null, "splits": [], "medal": 0, "collectibles": ["v2"], "objectives": [], "completions": 0 }
  },
  "achievements": { "first-steps": 1714000000000, "awakened": 1714000300000 },
  "equipped": { "suit": "aurora", "trail": "echo", "lines": "ember" },
  "totals": { "runs": 21, "deaths": 57, "distance": 15230.5, "dashes": 204, "wallTime": 96.4, "slideDistance": 810, "playTime": 3120.25, "topSpeed": 27.4 },
  "seenPrompts": ["move", "jump", "wallrun"]
}`;

/**
 * Version 2, late: records carry a layout version and the old Evolve best (a second best time,
 * from when the game had two modes). Version 3 folded that into `best`.
 */
const V2 = `{
  "version": 2,
  "settings": { "preset": "medium", "fov": 110, "gameMode": "pure", "multiverse": "home", "hudScale": 1.2, "captions": true },
  "bindings": { "jump": ["Space"], "dash": ["ShiftRight"], "attack": ["Mouse0"] },
  "levels": {
    "training": { "best": 44.1, "splits": [0, 10, 28], "medal": 2, "collectibles": ["t1", "t2", "t3"], "objectives": ["tr-clean"], "completions": 9, "layout": 1, "evolveBest": null },
    "awakening": { "best": 50, "splits": [0, 25], "medal": 2, "collectibles": ["a1", "a2"], "objectives": ["aw-hidden"], "completions": 12, "layout": 2, "evolveBest": 30.5 },
    "verticality": { "best": 40, "splits": [0, 20], "medal": 3, "collectibles": [], "objectives": ["ve-nodeath"], "completions": 5, "layout": 2, "evolveBest": 45 },
    "momentum": { "best": null, "splits": [], "medal": 0, "collectibles": ["m1"], "objectives": [], "completions": 1, "layout": 3, "evolveBest": 70.25 },
    "breakpoint": { "best": 71.8, "splits": [0, 31, 55], "medal": 1, "collectibles": ["b1", "b2", "b3"], "objectives": [], "completions": 2, "layout": 1, "evolveBest": null }
  },
  "achievements": { "first-steps": 1720000000000, "awakened": 1720000100000, "ascended": 1720000200000, "collector": 1720000300000, "wall-crawler": 1720000400000 },
  "equipped": { "suit": "ion", "trail": "nova", "lines": "spectral", "hud": "mono" },
  "totals": { "runs": 88, "deaths": 240, "distance": 91250, "dashes": 1310, "wallTime": 702.5, "slideDistance": 5120, "playTime": 15400, "topSpeed": 31.2, "longestWallChain": 5 },
  "seenPrompts": ["move", "jump", "wallrun", "sword", "evolve"]
}`;

/** Version 3: the save the game writes today, before the campaign. One mode, ratings, sword forms. */
const V3 = `{
  "version": 3,
  "settings": { "preset": "ultra", "resolutionScale": 0.8, "fov": 100, "sensitivity": 0.8, "motionIntensity": 0.6, "armSway": 0.5, "ghost": false, "crosshair": "ring", "unlockAll": false, "multiverse": "classic", "shiftIntensity": 0.4, "volMaster": 0.5 },
  "bindings": { "forward": ["KeyW"], "back": ["KeyS"], "left": ["KeyA"], "right": ["KeyD"], "jump": ["Space"], "sprint": ["ShiftLeft"], "slide": ["KeyC"], "dash": ["KeyQ"], "attack": ["Mouse0"], "sword": ["KeyE"], "surge": ["KeyR"], "restart": ["KeyT"], "pause": ["Escape"] },
  "levels": {
    "training": { "best": 41.9, "splits": [0, 9.1, 26.4], "medal": 3, "collectibles": ["t1", "t2", "t3"], "objectives": ["tr-clean"], "completions": 14, "layout": 1, "bestScore": 812, "bestCombo": 6 },
    "awakening": { "best": 38.6, "splits": [0, 8, 19.5, 30], "medal": 4, "collectibles": ["a1", "a2", "a3"], "objectives": ["aw-hidden", "aw-nodeath"], "completions": 31, "layout": 2, "bestScore": 944, "bestCombo": 11 },
    "verticality": { "best": 52.25, "splits": [0, 21, 40], "medal": 3, "collectibles": ["v1", "v3"], "objectives": ["ve-nodeath"], "completions": 9, "layout": 2, "bestScore": 780, "bestCombo": 4 },
    "momentum": { "best": 47.3, "splits": [0, 12, 33], "medal": 2, "collectibles": ["m1", "m2", "m3"], "objectives": [], "completions": 6, "layout": 3, "bestScore": 655, "bestCombo": 7 },
    "breakpoint": { "best": 66.5, "splits": [0, 30, 52], "medal": 2, "collectibles": ["b1"], "objectives": ["bp-vaults"], "completions": 4, "layout": 1, "bestScore": 601, "bestCombo": 3 },
    "inkfalls": { "best": 73.1, "splits": [0, 40], "medal": 1, "collectibles": [], "objectives": [], "completions": 2, "layout": 1, "bestScore": 420, "bestCombo": 2 },
    "faceted": { "best": 39.2, "splits": [0, 18], "medal": 3, "collectibles": ["f1", "f2"], "objectives": ["fa-fast"], "completions": 5, "layout": 1, "bestScore": 905, "bestCombo": 9 },
    "blockfall": { "best": null, "splits": [], "medal": 0, "collectibles": ["k1"], "objectives": [], "completions": 0, "layout": 1, "bestScore": 0, "bestCombo": 0 },
    "core": { "best": 88.8, "splits": [0, 44], "medal": 3, "collectibles": ["c1", "c2", "c3"], "objectives": ["co-gold"], "completions": 3, "layout": 1, "bestScore": 870, "bestCombo": 8 },
    "shiftpoint": { "best": 95.4, "splits": [0, 47, 80], "medal": 1, "collectibles": ["s2"], "objectives": [], "completions": 1, "layout": 1, "bestScore": 512, "bestCombo": 5 }
  },
  "achievements": { "first-steps": 1730000000000, "awakened": 1730000100000, "ascended": 1730000200000, "unstoppable": 1730000300000, "gold-rush": 1730000400000, "srank": 1730000500000, "chainblade": 1730000600000, "deathless": 1730000700000, "speed-demon": 1730000800000 },
  "equipped": { "suit": "aurora", "trail": "nova", "lines": "spectral", "hud": "neon", "blade": "celestial" },
  "totals": { "runs": 312, "deaths": 801, "distance": 402118.75, "dashes": 5120, "wallTime": 3105.5, "slideDistance": 22010, "playTime": 61234.5, "topSpeed": 34.9, "longestWallChain": 7 },
  "seenPrompts": ["move", "jump", "wallrun", "sword", "evolve", "surge"]
}`;

/** The fields every level record has had since version 1. */
const CORE_FIELDS = ['best', 'splits', 'medal', 'collectibles', 'objectives', 'completions'] as const;

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

/** Assert that the four campaign blocks are exactly a new player's. */
function expectFreshCampaign(save: ReturnType<typeof upgradeSave>) {
  const fresh = defaultCampaignBlocks();
  expect(save.campaign).toEqual(fresh.campaign);
  expect(save.wallet).toEqual({ credits: 0, earnedTotal: 0, spentTotal: 0 });
  expect(save.owned).toEqual([]);
  expect(save.loadout).toEqual(fresh.loadout);
  expect(save.campaign.weapons).toEqual(['edge']);
  expect(save.campaign.difficulty).toBe('standard');
  for (const w of WEAPON_IDS) expect(save.loadout[w].tier).toBe(1);
}

describe('save versions', () => {
  test('the game stores version 4; the version-3 loader keeps its stamp', () => {
    expect(CAMPAIGN_SAVE_VERSION).toBe(4);
    expect(SAVE_VERSION).toBe(3);
    expect(defaultSave().version).toBe(4);
    expect(upgradeSave({}).version).toBe(4);
    expect(upgradeSave(JSON.parse(V1)).version).toBe(4);
    expect(sanitizeSave(JSON.parse(V1)).version).toBe(3);
    // the stamp is the only difference between the two
    const { version: _a, ...viaSanitize } = sanitizeSave(JSON.parse(V3));
    const { version: _b, ...viaUpgrade } = upgradeSave(JSON.parse(V3));
    expect(viaSanitize).toEqual(viaUpgrade);
  });

  test('a new save has the four campaign blocks and everything it had before', () => {
    const s = defaultSave();
    expect(Object.keys(s).sort()).toEqual(
      [
        'achievements',
        'bindings',
        'campaign',
        'equipped',
        'levels',
        'loadout',
        'owned',
        'seenPrompts',
        'settings',
        'totals',
        'version',
        'wallet',
      ].sort(),
    );
    expectFreshCampaign(s);
    expect(s.settings).toEqual(defaultSettings);
    expect(s.equipped).toEqual({ suit: 'ion', trail: 'pulse', lines: 'classic', hud: 'ion', blade: 'steel' });
  });
});

describe('a version 1 save', () => {
  const raw = JSON.parse(V1);
  const s = upgradeSave(raw);

  test('loads as version 4 with every record it had', () => {
    expect(s.version).toBe(4);
    expect(Object.keys(s.levels).sort()).toEqual(['awakening', 'training', 'verticality']);
    for (const id of Object.keys(raw.levels))
      for (const f of CORE_FIELDS) expect(s.levels[id][f], `${id}.${f}`).toEqual(raw.levels[id][f]);
    expect(s.levels.training).toEqual({
      best: 48.75,
      splits: [0, 11.2, 30.9],
      medal: 1,
      collectibles: ['t1', 't2', 't3'],
      objectives: ['tr-clean'],
      completions: 4,
      layout: 1,
      bestScore: 0,
      bestCombo: 0,
    });
    expect(s.achievements).toEqual(raw.achievements);
    expect(s.seenPrompts).toEqual(raw.seenPrompts);
  });

  test('keeps its settings, bindings, cosmetics and totals, and gains the fields added since', () => {
    expect(s.settings).toMatchObject({
      preset: 'high',
      fov: 98,
      sensitivity: 1.4,
      invertY: true,
      volMusic: 0.25,
      reduceMotion: true,
      showFps: true,
    });
    expect(s.settings.motionIntensity).toBe(defaultSettings.motionIntensity);
    expect(s.bindings.dash).toEqual(['KeyF', 'Mouse1']);
    expect(s.bindings.forward).toEqual(defaultBindings.forward);
    expect(s.equipped).toEqual({ suit: 'aurora', trail: 'echo', lines: 'ember', hud: 'ion', blade: 'steel' });
    expect(s.totals).toEqual({ ...raw.totals, longestWallChain: 0 });
  });

  test('arrives with the campaign blocks at their defaults', () => expectFreshCampaign(s));
});

describe('a version 2 save', () => {
  const raw = JSON.parse(V2);
  const s = upgradeSave(raw);

  test('loads as version 4 with every record it had', () => {
    expect(s.version).toBe(4);
    expect(Object.keys(s.levels).sort()).toEqual(Object.keys(raw.levels).sort());
    for (const id of Object.keys(raw.levels)) {
      for (const f of ['medal', 'collectibles', 'objectives', 'completions', 'layout'] as const)
        expect(s.levels[id][f], `${id}.${f}`).toEqual(raw.levels[id][f]);
      expect('evolveBest' in s.levels[id]).toBe(false);
    }
    expect(s.achievements).toEqual(raw.achievements);
    expect(s.totals).toEqual(raw.totals);
    expect(s.seenPrompts).toEqual(raw.seenPrompts);
    expect(s.equipped).toEqual({
      suit: 'ion',
      trail: 'nova',
      lines: 'spectral',
      hud: 'mono',
      blade: 'steel',
    });
  });

  test('best times follow the version 3 rule: the faster of the two old bests is kept', () => {
    // faster Evolve best: it becomes the best, and the old best's splits go
    expect(s.levels.awakening).toMatchObject({ best: 30.5, splits: [], medal: 2 });
    // slower Evolve best: dropped
    expect(s.levels.verticality).toMatchObject({ best: 40, splits: [0, 20] });
    // an Evolve best where there was no best at all
    expect(s.levels.momentum).toMatchObject({ best: 70.25, splits: [], completions: 1 });
    // no Evolve best: untouched
    expect(s.levels.training).toMatchObject({ best: 44.1, splits: [0, 10, 28] });
    expect(s.levels.breakpoint).toMatchObject({ best: 71.8, splits: [0, 31, 55] });
    expect(bestsMergedOnLoad(raw).sort()).toEqual(['awakening', 'momentum']);
  });

  test('keeps its settings, and the removed game mode stays removed', () => {
    expect(s.settings).toMatchObject({
      preset: 'medium',
      fov: 110,
      multiverse: 'home',
      hudScale: 1.2,
      captions: true,
    });
    expect('gameMode' in s.settings).toBe(false);
    expect(s.bindings.dash).toEqual(['ShiftRight']);
  });

  test('arrives with the campaign blocks at their defaults', () => expectFreshCampaign(s));
});

describe('a version 3 save', () => {
  const raw = JSON.parse(V3);
  const s = upgradeSave(raw);

  test('loads as version 4 with every block exactly as it was', () => {
    expect(s.version).toBe(4);
    expect(s.levels).toEqual(raw.levels);
    expect(s.achievements).toEqual(raw.achievements);
    expect(s.equipped).toEqual(raw.equipped);
    expect(s.totals).toEqual(raw.totals);
    expect(s.seenPrompts).toEqual(raw.seenPrompts);
    // every binding the player had is kept; actions added since (the campaign's weapon keys)
    // arrive with their defaults
    expect(s.bindings).toEqual({ ...defaultBindings, ...raw.bindings });
    expect(s.settings).toEqual({ ...defaultSettings, ...raw.settings });
    expect(bestsMergedOnLoad(raw)).toEqual([]);
  });

  test('arrives with the campaign blocks at their defaults', () => expectFreshCampaign(s));

  test('the upgrade is stable: loading the result again changes nothing', () => {
    const again = upgradeSave(JSON.parse(JSON.stringify(s)));
    expect(again).toEqual(s);
    expect(upgradeSave(JSON.parse(JSON.stringify(again)))).toEqual(s);
  });
});

describe('each fixture through the save system itself', () => {
  for (const [name, text] of [
    ['version 1', V1],
    ['version 2', V2],
    ['version 3', V3],
  ] as const) {
    test(`${name}: read from storage, kept as the backup, and written back as version 4`, () => {
      const storage = new MemoryStorage();
      storage.setItem(SAVE_KEYS.main, text);
      const report = loadSave(storage);
      expect(report).toMatchObject({ source: 'main', available: true, campaignRestored: false });
      expect(report.data).toEqual(upgradeSave(JSON.parse(text)));
      // the save as it was before this build touched it is the backup
      expect(storage.getItem(SAVE_KEYS.backup)).toBe(text);
      expect(storage.getItem(SAVE_KEYS.corrupt)).toBeNull();

      const sys = new SaveSystem(storage);
      expect(sys.loadedFrom).toBe('main');
      expect(sys.data.version).toBe(4);
      sys.flush();
      const stored = JSON.parse(storage.getItem(SAVE_KEYS.main)!);
      expect(stored.version).toBe(4);
      expect(stored.levels).toEqual(sys.data.levels);
      expect(Object.keys(stored)).toEqual(expect.arrayContaining(['campaign', 'wallet', 'owned', 'loadout']));
      // and the next start-up reads the same save back
      expect(new SaveSystem(storage).data).toEqual(sys.data);
    });
  }

  test('a version 2 load still reports the courses whose ghost is stale', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEYS.main, V2);
    expect(new SaveSystem(storage).mergedBests.sort()).toEqual(['awakening', 'momentum']);
  });
});

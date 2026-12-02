import { describe, expect, test } from 'vitest';
import {
  CHAPTER_WEAPON,
  WEAPON_IDS,
  levelId,
  type ChapterId,
  type LevelKind,
} from '../../src/campaign/contract';
import {
  CAMPAIGN_LEVELS,
  CHAPTERS,
  LEVELS_PER_CHAPTER,
  campaignLevel,
  chapterLevels,
  chapterMeta,
  defaultPar,
  levelAfter,
  rankKindOf,
  sourceLevelsOf,
} from '../../src/campaign/levels';
import { WEAPONS, WEAPON_LIST, weaponMeta } from '../../src/campaign/weapons';

const count = (kinds: LevelKind[]) => CAMPAIGN_LEVELS.filter((l) => kinds.includes(l.kind)).length;
const oneSentence = (s: string) => /^[A-Z"'].*[.?!]$/.test(s) && s.length <= 130;

describe('campaign metadata', () => {
  test('six chapters, thirty levels, five per chapter', () => {
    expect(CHAPTERS).toHaveLength(6);
    expect(CAMPAIGN_LEVELS).toHaveLength(30);
    expect(LEVELS_PER_CHAPTER).toBe(5);
    for (const ch of CHAPTERS) {
      expect(chapterLevels(ch.id)).toHaveLength(5);
      expect(ch.levels).toEqual(chapterLevels(ch.id).map((l) => l.id));
      expect(chapterMeta(ch.id)).toBe(ch);
    }
  });

  test('ids are c1-01 … c6-05 in order, and ids and names are unique', () => {
    const expected: string[] = [];
    for (let c = 1; c <= 6; c++) for (let i = 1; i <= 5; i++) expected.push(levelId(c as ChapterId, i));
    expect(CAMPAIGN_LEVELS.map((l) => l.id)).toEqual(expected);
    expect(expected[0]).toBe('c1-01');
    expect(expected[29]).toBe('c6-05');
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.id)).size).toBe(30);
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.name)).size).toBe(30);
    for (const l of CAMPAIGN_LEVELS) {
      expect(l.id).toBe(levelId(l.chapter, l.index));
      expect(campaignLevel(l.id)).toBe(l);
    }
    expect(campaignLevel('c7-01')).toBeUndefined();
    expect(campaignLevel('awakening')).toBeUndefined();
  });

  test('chapters carry the names, places and weapons of the design', () => {
    expect(CHAPTERS.map((c) => c.name)).toEqual([
      'Dead Air',
      'Undertow',
      'The Foundry of Hours',
      'Glass Wilds',
      'The Still',
      'First Line',
    ]);
    expect(CHAPTERS.map((c) => c.place)).toEqual([
      'Halcyon',
      'Maren',
      'Emberlock',
      'Vireo',
      'The Gallery',
      'The Tear',
    ]);
    expect(CHAPTERS.map((c) => c.weapon)).toEqual([
      'fangs',
      'caster',
      'breaker',
      'lash',
      'gauntlets',
      'line',
    ]);
    for (const c of CHAPTERS) {
      expect(c.weapon).toBe(CHAPTER_WEAPON[c.id]);
      expect(c.tagline.length).toBeGreaterThan(8);
      expect(c.description.length).toBeGreaterThan(40);
      expect(c.placeTitle).toContain(c.place);
    }
    expect(new Set(CHAPTERS.map((c) => c.tagline)).size).toBe(6);
  });

  test('each run is two of the original levels back to back, the fifth ending on the boss', () => {
    expect(sourceLevelsOf('c1-01')).toEqual(['c1-01', 'c1-02']);
    expect(sourceLevelsOf('c3-05')).toEqual(['c3-09', 'c3-10']);
    expect(campaignLevel('c1-01')).toMatchObject({ name: 'Last Delivery', difficulty: 2, minutes: [15, 19] });
    expect(campaignLevel('c6-05')).toMatchObject({ name: 'The Curator', kind: 'boss', rankKind: 'boss', difficulty: 10 });
    for (const l of CAMPAIGN_LEVELS) expect(l.kind === 'boss', l.id).toBe(l.index === 5);
    expect(count(['boss'])).toBe(6);
  });

  test('rank kind follows kind by the table in document 05', () => {
    expect(rankKindOf('traversal')).toBe('traversal');
    expect(rankKindOf('chase')).toBe('traversal');
    expect(rankKindOf('combat')).toBe('combat');
    expect(rankKindOf('survival')).toBe('combat');
    expect(rankKindOf('exploration')).toBe('exploration');
    expect(rankKindOf('puzzle')).toBe('exploration');
    expect(rankKindOf('mixed')).toBe('mixed');
    expect(rankKindOf('boss')).toBe('boss');
    for (const l of CAMPAIGN_LEVELS) expect(l.rankKind).toBe(rankKindOf(l.kind));
  });

  test('every level has a one-sentence description, an objective line, times, difficulty and a shard hint', () => {
    for (const l of CAMPAIGN_LEVELS) {
      expect(oneSentence(l.description), `${l.id} description`).toBe(true);
      expect(oneSentence(l.objective), `${l.id} objective`).toBe(true);
      expect(l.kindLabel.length, l.id).toBeGreaterThan(3);
      expect(l.minutes[0], l.id).toBeGreaterThanOrEqual(12);
      expect(l.minutes[1], l.id).toBeLessThanOrEqual(30);
      expect(l.minutes[1], l.id).toBeGreaterThan(l.minutes[0]);
      expect(Number.isInteger(l.difficulty) && l.difficulty >= 1 && l.difficulty <= 10, l.id).toBe(true);
      expect(l.shardHint.length, l.id).toBeGreaterThan(10);
      expect(l.shardHint.length, l.id).toBeLessThanOrEqual(80);
      expect(defaultPar(l)).toBe(Math.round(l.minutes[0] * 42));
    }
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.description)).size).toBe(30);
  });

  test('estimated time adds up to about nine and a half hours, as document 03 totals it', () => {
    const mid = (c?: number) =>
      CAMPAIGN_LEVELS.filter((l) => !c || l.chapter === c).reduce(
        (n, l) => n + (l.minutes[0] + l.minutes[1]) / 2,
        0,
      );
    expect(mid()).toBeGreaterThan(9.5 * 60 * 0.95);
    expect(mid()).toBeLessThan(9.5 * 60 * 1.05);
    // 1 h 30 for chapter 1, 1 h 35 for chapters 2 to 5, 1 h 45 for chapter 6
    [90, 95, 95, 95, 95, 105].forEach((minutes, i) =>
      expect(Math.abs(mid(i + 1) - minutes)).toBeLessThanOrEqual(6),
    );
  });

  test('difficulty climbs: no chapter starts harder than the one after it', () => {
    const avg = (c: number) => chapterLevels(c as ChapterId).reduce((n, l) => n + l.difficulty, 0) / 5;
    for (let c = 1; c < 6; c++) expect(avg(c + 1)).toBeGreaterThan(avg(c));
    expect(campaignLevel('c1-01')!.difficulty).toBe(2);
    expect(Math.max(...CAMPAIGN_LEVELS.map((l) => l.difficulty))).toBe(10);
  });

  test('two optional objectives a level, with stable ids that are unique across the campaign', () => {
    const ids = CAMPAIGN_LEVELS.flatMap((l) => l.optional.map((o) => o.id));
    expect(ids).toHaveLength(60);
    expect(new Set(ids).size).toBe(60);
    for (const l of CAMPAIGN_LEVELS) {
      expect(l.optional).toHaveLength(2);
      for (const o of l.optional) {
        // the ids the zones were written with: the run's own, or one of its two source levels'
        const owners = [l.id, ...sourceLevelsOf(l.id)];
        expect(owners.some((id) => o.id.startsWith(`${id}-`)), o.id).toBe(true);
        expect(/^c[1-6]-\d\d-[a-z0-9-]+$/.test(o.id), o.id).toBe(true);
        expect(o.label.length, o.id).toBeGreaterThan(5);
        expect(o.label.endsWith('.'), o.id).toBe(false);
      }
      expect(l.optional[0].label).not.toBe(l.optional[1].label);
    }
    // ids are part of the save: these must never change
    expect(campaignLevel('c1-01')!.optional.map((o) => o.id)).toEqual(['c1-01-postboxes', 'c1-02-untouched']);
    expect(campaignLevel('c6-05')!.optional.map((o) => o.id)).toEqual(['c6-05-clean', 'c6-05-fast']);
  });

  test('two secrets a run (a boss run has its run-up zones to hide them in)', () => {
    for (const l of CAMPAIGN_LEVELS) expect(l.secrets, l.id).toBe(2);
    expect(CAMPAIGN_LEVELS.reduce((n, l) => n + l.secrets, 0)).toBe(60);
  });

  test('levelAfter walks the campaign in order and stops at the end', () => {
    expect(levelAfter('c1-01')!.id).toBe('c1-02');
    expect(levelAfter('c1-05')!.id).toBe('c2-01');
    expect(levelAfter('c6-05')).toBeNull();
    expect(levelAfter('nope')).toBeNull();
    let id = 'c1-01';
    let steps = 0;
    for (let next = levelAfter(id); next; next = levelAfter(id)) {
      id = next.id;
      steps++;
    }
    expect(steps).toBe(29);
    expect(id).toBe('c6-05');
  });
});

describe('weapon metadata', () => {
  test('seven weapons: the sword and one per chapter', () => {
    expect(WEAPON_LIST).toHaveLength(7);
    expect(WEAPON_LIST.map((w) => w.id)).toEqual([...WEAPON_IDS]);
    expect(WEAPON_LIST.map((w) => w.name)).toEqual([
      'Shift Edge',
      'Twin Fangs',
      'Arc Caster',
      'Breaker',
      'Tether Lash',
      'Rift Gauntlets',
      'The First Line',
    ]);
    expect(WEAPONS.edge.chapter).toBeNull();
    for (const ch of CHAPTERS) expect(weaponMeta(ch.weapon).chapter).toBe(ch.id);
  });

  test('each has a style, a one-line description, strengths and weaknesses', () => {
    for (const w of WEAPON_LIST) {
      expect(WEAPONS[w.id]).toBe(w);
      expect(w.style.length, w.id).toBeGreaterThan(8);
      expect(w.form.length, w.id).toBeGreaterThan(3);
      expect(oneSentence(w.description), w.id).toBe(true);
      expect(w.strengths.length, w.id).toBeGreaterThan(0);
      expect(w.weaknesses.length, w.id).toBeGreaterThan(0);
      if (w.id !== 'edge') expect(w.special?.name.length, w.id).toBeGreaterThan(2);
    }
    expect(WEAPONS.edge.special).toBeNull();
    expect(WEAPONS.breaker.strengths).toEqual(['Armour', 'Shields', 'Structures']);
    expect(WEAPONS.caster.weaknesses).toEqual(['Heavies', 'Close quarters']);
    expect(WEAPON_LIST.map((w) => w.special?.name ?? null)).toEqual([
      null,
      'Crossfall',
      'Arc',
      'Slam',
      'Tether',
      'Rift',
      'Weave',
    ]);
  });
});

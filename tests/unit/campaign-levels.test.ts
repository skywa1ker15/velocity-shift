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
} from '../../src/campaign/levels';
import { WEAPONS, WEAPON_LIST, weaponMeta } from '../../src/campaign/weapons';

const count = (kinds: LevelKind[]) => CAMPAIGN_LEVELS.filter((l) => kinds.includes(l.kind)).length;
const oneSentence = (s: string) => /^[A-Z"'].*[.?!]$/.test(s) && s.length <= 130;

describe('campaign metadata', () => {
  test('six chapters, sixty levels, ten per chapter', () => {
    expect(CHAPTERS).toHaveLength(6);
    expect(CAMPAIGN_LEVELS).toHaveLength(60);
    expect(LEVELS_PER_CHAPTER).toBe(10);
    for (const ch of CHAPTERS) {
      expect(chapterLevels(ch.id)).toHaveLength(10);
      expect(ch.levels).toEqual(chapterLevels(ch.id).map((l) => l.id));
      expect(chapterMeta(ch.id)).toBe(ch);
    }
  });

  test('ids are c1-01 … c6-10 in order, and ids and names are unique', () => {
    const expected: string[] = [];
    for (let c = 1; c <= 6; c++) for (let i = 1; i <= 10; i++) expected.push(levelId(c as ChapterId, i));
    expect(CAMPAIGN_LEVELS.map((l) => l.id)).toEqual(expected);
    expect(expected[0]).toBe('c1-01');
    expect(expected[59]).toBe('c6-10');
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.id)).size).toBe(60);
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.name)).size).toBe(60);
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

  test('the first and last levels, and one from the middle, match document 03', () => {
    expect(campaignLevel('c1-01')).toMatchObject({
      name: 'Last Delivery',
      kind: 'traversal',
      rankKind: 'traversal',
      minutes: [7, 9],
      difficulty: 1,
      objective: 'Deliver the parcel to the Relay office.',
    });
    expect(campaignLevel('c3-06')).toMatchObject({
      name: 'Clockface',
      kind: 'puzzle',
      rankKind: 'exploration',
      minutes: [11, 14],
      difficulty: 6,
    });
    expect(campaignLevel('c6-10')).toMatchObject({
      name: 'The Curator',
      kind: 'boss',
      kindLabel: 'Final boss',
      rankKind: 'boss',
      minutes: [12, 15],
      difficulty: 10,
    });
    expect(campaignLevel('c1-07')!.kindLabel).toBe('Chase and duel');
  });

  test("the mix of kinds is the one document 03 states, and every chapter's tenth level is its boss", () => {
    expect(count(['traversal'])).toBe(17);
    expect(count(['exploration', 'puzzle'])).toBe(13);
    expect(count(['combat'])).toBe(8);
    expect(count(['chase'])).toBe(7);
    expect(count(['survival'])).toBe(5);
    expect(count(['mixed'])).toBe(4);
    expect(count(['boss'])).toBe(6);
    for (const l of CAMPAIGN_LEVELS) expect(l.kind === 'boss').toBe(l.index === 10);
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
      expect(l.minutes[0], l.id).toBeGreaterThanOrEqual(6);
      expect(l.minutes[1], l.id).toBeLessThanOrEqual(15);
      expect(l.minutes[1], l.id).toBeGreaterThan(l.minutes[0]);
      expect(Number.isInteger(l.difficulty) && l.difficulty >= 1 && l.difficulty <= 10, l.id).toBe(true);
      expect(l.shardHint.length, l.id).toBeGreaterThan(10);
      expect(l.shardHint.length, l.id).toBeLessThanOrEqual(70);
      expect(defaultPar(l)).toBe(Math.round(l.minutes[0] * 42));
    }
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.shardHint)).size).toBe(60);
    expect(new Set(CAMPAIGN_LEVELS.map((l) => l.description)).size).toBe(60);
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
    const avg = (c: number) => chapterLevels(c as ChapterId).reduce((n, l) => n + l.difficulty, 0) / 10;
    for (let c = 1; c < 6; c++) expect(avg(c + 1)).toBeGreaterThan(avg(c));
    expect(campaignLevel('c1-01')!.difficulty).toBe(1);
    expect(Math.max(...CAMPAIGN_LEVELS.map((l) => l.difficulty))).toBe(10);
  });

  test('two optional objectives a level, with stable ids that are unique across the campaign', () => {
    const ids = CAMPAIGN_LEVELS.flatMap((l) => l.optional.map((o) => o.id));
    expect(ids).toHaveLength(120);
    expect(new Set(ids).size).toBe(120);
    for (const l of CAMPAIGN_LEVELS) {
      expect(l.optional).toHaveLength(2);
      for (const o of l.optional) {
        expect(o.id.startsWith(`${l.id}-`), o.id).toBe(true);
        expect(/^c[1-6]-\d\d-[a-z0-9-]+$/.test(o.id), o.id).toBe(true);
        expect(o.label.length, o.id).toBeGreaterThan(5);
        expect(o.label.endsWith('.'), o.id).toBe(false);
      }
      expect(l.optional[0].label).not.toBe(l.optional[1].label);
    }
    // ids are part of the save: these must never change
    expect(campaignLevel('c1-01')!.optional.map((o) => o.id)).toEqual(['c1-01-postboxes', 'c1-01-garden']);
    expect(campaignLevel('c6-10')!.optional.map((o) => o.id)).toEqual(['c6-10-no-deaths', 'c6-10-arsenal']);
  });

  test('two secrets a level, none in a boss arena', () => {
    for (const l of CAMPAIGN_LEVELS) expect(l.secrets, l.id).toBe(l.kind === 'boss' ? 0 : 2);
    expect(CAMPAIGN_LEVELS.reduce((n, l) => n + l.secrets, 0)).toBe(108);
  });

  test('levelAfter walks the campaign in order and stops at the end', () => {
    expect(levelAfter('c1-01')!.id).toBe('c1-02');
    expect(levelAfter('c1-10')!.id).toBe('c2-01');
    expect(levelAfter('c6-10')).toBeNull();
    expect(levelAfter('nope')).toBeNull();
    let id = 'c1-01';
    let steps = 0;
    for (let next = levelAfter(id); next; next = levelAfter(id)) {
      id = next.id;
      steps++;
    }
    expect(steps).toBe(59);
    expect(id).toBe('c6-10');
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

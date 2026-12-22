/** Run missions: what is handed out and when, what counts, ranks, and the save. */
import { describe, expect, test } from 'vitest';
import { cosmetics, bankRun, checkAchievements, isUnseen } from '../../src/progression/Progression';
import {
  bankMissions,
  canDo,
  canSwap,
  countForRank,
  missionRows,
  MISSIONS,
  MissionWatch,
  newMissions,
  OPEN,
  rankOf,
  RANK_AT,
  refill,
  repairMissions,
  swap,
  tallyRun,
  type MissionCtx,
  type MissionSave,
  type RunTally,
} from '../../src/progression/missions';
import { decodeSaveCode, defaultSave, encodeSaveCode, sanitizeSave } from '../../src/save/SaveSystem';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { OUTFITS, SKINS } from '../../src/character/looks';
import { TRAILS } from '../../src/fx/trails';
import { DANGER } from '../../src/core/danger';

const nothing = (o: Partial<RunTally> = {}): RunTally => ({
  kind: 'run',
  sector: 1,
  distance: 0,
  clean: 1,
  risky: 0,
  riskyDone: 0,
  twists: 0,
  setPieces: 0,
  style: 0,
  mult: 1,
  moves: {},
  ...o,
});
const NEW: MissionCtx = { bestSector: 0, ghost: false };
const VETERAN: MissionCtx = { bestSector: 20, ghost: true };
/** A run that does everything there is to do. */
const everything = (kind: RunTally['kind']) =>
  nothing({
    kind,
    sector: 20,
    distance: 30_000,
    clean: 20,
    risky: 20,
    riskyDone: 20,
    twists: 20,
    setPieces: 20,
    style: 1e6,
    mult: 5,
    moves: Object.fromEntries(
      'surge roll near chain gap grind swing bounce under cut cut-air cut-wall smash'
        .split(' ')
        .map((k) => [k, 500]),
    ),
  });
const start = (ctx = NEW, open: string[] = []): MissionSave => {
  const s = { ...newMissions(), open };
  refill(s, ctx);
  return s;
};

describe('the list', () => {
  test('has at least 30, each with its own id, and says which add up over runs', () => {
    expect(MISSIONS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(MISSIONS.map((d) => d.id)).size).toBe(MISSIONS.length);
    expect(MISSIONS.filter((d) => d.needs === 'setPiece').length).toBeGreaterThanOrEqual(2);
    for (const d of MISSIONS) {
      expect(/in total$/.test(d.text), d.id).toBe(!!d.total);
      expect(d.text.length, d.id).toBeLessThanOrEqual(40);
      // none is done before the runner has moved, and each can be done
      expect(d.read(nothing()), d.id).toBeLessThan(d.target);
      expect(
        Math.max(...(['run', 'daily', 'race'] as const).map((k) => d.read(everything(k)))),
      ).toBeGreaterThanOrEqual(d.target);
    }
  });
});

describe('handing them out', () => {
  test('a new player gets the first three, of three kinds, all within reach', () => {
    const s = start();
    expect(s.open).toEqual(['surge-1', 'sector-2', 'under-10']);
  });

  test('a mission waits for its sector, for a run to race, and for set pieces to be there', () => {
    const def = (id: string) => MISSIONS.find((d) => d.id === id)!;
    const s = newMissions();
    expect(canDo(def('swing-8'), s, { bestSector: 2, ghost: false })).toBe(false);
    expect(canDo(def('swing-8'), s, { bestSector: 3, ghost: false })).toBe(true);
    expect(canDo(def('ghost-1k'), s, { bestSector: 9, ghost: false })).toBe(false);
    for (const d of MISSIONS.filter((x) => x.needs === 'setPiece')) {
      expect(canDo(d, s, VETERAN)).toBe(false);
      expect(canDo(d, { ...s, setPieces: 1 }, VETERAN)).toBe(true);
    }
  });

  test('played to the end, no mission is ever offered out of reach, and there are always three', () => {
    const s = start();
    const seen = new Set<string>();
    for (let run = 0; run < 80; run++) {
      const ctx = { bestSector: Math.min(12, run / 3), ghost: run > 2 };
      refill(s, ctx);
      expect(s.open).toHaveLength(OPEN);
      expect(new Set(s.open).size).toBe(OPEN);
      for (const id of s.open) {
        seen.add(id);
        expect(MISSIONS.find((d) => d.id === id)!.needs, id).not.toBe('setPiece');
      }
      bankMissions(s, { ...everything((['run', 'daily', 'race'] as const)[run % 3]), setPieces: 0 }, ctx);
    }
    // every one that can be done came up, and then they came round again
    expect(seen.size).toBe(MISSIONS.filter((d) => d.needs !== 'setPiece').length);
    expect(s.finished).toBeGreaterThan(seen.size);
  });

  test('a finished one is replaced in its place; the others stay', () => {
    const s = start();
    const r = bankMissions(s, nothing({ sector: 2, distance: 900 }), { bestSector: 2, ghost: false });
    expect(r.rows.map((x) => x.done)).toEqual([false, true, false]);
    expect(s.open[0]).toBe('surge-1');
    expect(s.open[2]).toBe('under-10');
    expect(s.open).not.toContain('sector-2');
    expect(s.done).toEqual(['sector-2']);
  });
});

describe('swapping', () => {
  test('one a day; it keeps its progress and comes back once the rest are done', () => {
    const s = start();
    s.progress['under-10'] = 4;
    expect(swap(s, 'under-10', 20260101, NEW)).toBe(true);
    expect(s.open).toHaveLength(OPEN);
    expect(s.open).not.toContain('under-10');
    expect(s.progress['under-10']).toBe(4);
    expect(canSwap(s, 20260101)).toBe(false);
    expect(swap(s, s.open[0], 20260101, NEW)).toBe(false);
    expect(swap(s, 'not-open', 20260102, NEW)).toBe(false);
    expect(swap(s, s.open[0], 20260102, NEW)).toBe(true);
    let back = false;
    for (let i = 0; i < 60 && !back; i++) {
      bankMissions(s, everything('daily'), { bestSector: 3, ghost: false });
      back = s.open.includes('under-10');
    }
    expect(back).toBe(true);
    expect(missionRows(s, null).find((r) => r.id === 'under-10')!.now).toBe(4);
  });
});

describe('progress', () => {
  test('"in total" adds up over runs, "in one run" starts again', () => {
    const s = start(NEW, ['under-10', 'surge-2', 'style-1k']);
    const run = nothing({ style: 600, moves: { under: 4, surge: 1 } });
    bankMissions(s, run, NEW);
    expect(missionRows(s, null).map((r) => r.now)).toEqual([4, 0, 0]);
    expect(missionRows(s, run).map((r) => r.now)).toEqual([8, 1, 600]);
    const r = bankMissions(s, nothing({ moves: { under: 7 } }), NEW);
    expect(r.rows[0]).toMatchObject({ now: 10, done: true });
    expect(s.progress).toEqual({});
  });

  test('the HUD hears of each step of a small mission, halves of a long one, and the end first', () => {
    const s = start(NEW, ['under-10', 'surge-2', 'sector-3']);
    const w = new MissionWatch(s, nothing());
    expect(w.update(nothing({ moves: { under: 1 } }))).toBeNull();
    expect(w.update(nothing({ moves: { under: 5 } }))).toMatchObject({ id: 'under-10', now: 5, done: false });
    expect(w.update(nothing({ moves: { under: 5 } }))).toBeNull();
    // the sector is on the HUD already
    expect(w.update(nothing({ sector: 2, moves: { under: 5 } }))).toBeNull();
    expect(w.update(nothing({ sector: 2, moves: { under: 10, surge: 1 } }))).toMatchObject({
      id: 'under-10',
      done: true,
    });
    expect(w.update(nothing({ sector: 2, moves: { under: 10, surge: 1 } }))).toBeNull();
  });

  test('a real run is read as it stands, and a new one has done nothing', () => {
    const run = new EndlessRun(7);
    expect(tallyRun(run)).toEqual(nothing());
    run.score.award('surge', 'Outran it', 100);
    run.doors.push('risky');
    expect(tallyRun(run)).toMatchObject({ risky: 1, moves: { surge: 1 } });
    expect(tallyRun(run).style).toBeGreaterThan(0);
  });
});

describe('ranks and what they unlock', () => {
  test('ranks rise at the counts listed, then every five', () => {
    RANK_AT.forEach((n, i) => {
      expect(rankOf(n - 1)).toBe(i);
      expect(rankOf(n)).toBe(i + 1);
      expect(countForRank(i + 1)).toBe(n);
    });
    const top = RANK_AT[RANK_AT.length - 1];
    expect(rankOf(top + 5)).toBe(RANK_AT.length + 1);
  });

  test('every rank brings one thing, and every such thing has its look', () => {
    const items = cosmetics.filter((c) => c.rank);
    expect(items.map((c) => c.rank!).sort((a, b) => a - b)).toEqual(RANK_AT.map((_, i) => i + 1));
    for (const c of items) {
      expect(c.unlocked(defaultSave())).toBe(false);
      if (c.category === 'suit') expect(OUTFITS[c.outfit!]).toBeDefined();
      else if (c.category === 'blade') expect(SKINS[c.skin!]).toBeDefined();
      else expect(TRAILS[c.style!]).toBeDefined();
    }
  });

  test('a rank unlocks its item, once, and marks it as new', () => {
    const save = defaultSave();
    save.missions = start();
    const ctx = { bestSector: 2, ghost: false };
    const r = bankRun(save, nothing({ sector: 2 }), ctx);
    expect(r).toMatchObject({ rank: 1, rankUp: true, finished: 1 });
    expect(r.unlocks.map((c) => c.id)).toEqual(['checker']);
    expect(isUnseen(save, r.unlocks[0])).toBe(true);
    expect(bankRun(save, nothing(), ctx).unlocks).toEqual([]);
    expect(save.missions.unseen).toEqual(['suit:checker']);
  });

  test('looks earned by achievements are marked as new too', () => {
    const save = defaultSave();
    save.levels.awakening = { ...save.levels.awakening, completions: 1 };
    const got = checkAchievements(save, null, null, null).map((a) => a.id);
    const now = cosmetics.filter((c) => c.unlocked(save) && !c.unlocked(defaultSave()));
    expect(save.missions.unseen, got.join()).toEqual(now.map((c) => `${c.category}:${c.id}`));
    expect(now.length).toBeGreaterThan(0);
  });

  test('nothing to wear is painted near the danger red', () => {
    const hsv = (h: number) => {
      const [r, g, b] = [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((x) => x / 255);
      const max = Math.max(r, g, b),
        d = max - Math.min(r, g, b);
      const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return { hue: hue * 60, sat: max ? d / max : 0, val: max };
    };
    const colours = [
      ...cosmetics.filter((c) => c.rank).map((c) => c.color),
      ...[...Object.values(OUTFITS), ...Object.values(SKINS)]
        .flatMap((o) => Object.values(o).flat())
        .filter((n) => n > 255),
    ];
    for (const c of colours) {
      const { hue, sat, val } = hsv(c);
      const d = Math.abs(hue - hsv(DANGER).hue);
      expect(Math.min(d, 360 - d) < 24 && sat > 0.5 && val > 0.4, c.toString(16)).toBe(false);
    }
  });
});

describe('the save', () => {
  test('a save from before missions loads with none done and keeps what was worn', () => {
    const old = JSON.parse(JSON.stringify(defaultSave()));
    delete old.missions;
    old.equipped.suit = 'aurora';
    const s = sanitizeSave(old);
    expect(s.missions).toEqual(newMissions());
    expect(s.equipped.suit).toBe('aurora');
  });

  test('each damaged field falls back alone', () => {
    const s = repairMissions({
      open: ['surge-2', 'gone', 7, 'surge-2', 'under-10', 'risky-1', 'style-1k'],
      progress: { 'under-10': 3.7, 'surge-2': 1, 'run-3k': 'x', 'grind-5': 99, gone: 4 },
      done: 'no',
      later: ['bounce-6', null],
      finished: -4,
      swapDay: Infinity,
      setPieces: 2,
      unseen: ['suit:checker', {}],
    });
    expect(s).toEqual({
      open: ['surge-2', 'under-10', 'risky-1'],
      progress: { 'under-10': 3, 'grind-5': 4 },
      done: [],
      later: ['bounce-6'],
      finished: 0,
      swapDay: 0,
      setPieces: 2,
      unseen: ['suit:checker'],
    });
    for (const bad of [null, 3, 'x', []]) expect(repairMissions(bad)).toEqual(newMissions());
  });

  test('progress codes carry the missions', () => {
    const save = defaultSave();
    save.missions = start();
    save.missions.finished = 7;
    save.missions.progress['under-10'] = 6;
    save.missions.unseen = ['blade:jade'];
    const back = decodeSaveCode(encodeSaveCode(save));
    expect(back.ok && back.data.missions).toEqual(save.missions);
  });
});

/**
 * The endless run's parts that need no simulation: what Evolve carries between sectors, the
 * wrong-way detector, and the record kept in the save.
 */
import { describe, expect, test } from 'vitest';
import { dailySeed, dayKey } from '../../src/endless/EndlessRun';
import { packRun, recordingSeconds, unpackRun } from '../../src/replay/Ghost';
import { EVO_CARRY_CAP, temperCarry } from '../../src/endless/EndlessRun';
import { WARN_AFTER, WrongWay } from '../../src/endless/WrongWay';
import { achievements, checkAchievements, recordEndless } from '../../src/progression/Progression';
import { defaultSave } from '../../src/save/SaveSystem';

describe('Evolve between sectors', () => {
  test('what crosses into the next sector is capped, trimmed from the furthest-raised abilities first', () => {
    const c = {
      levels: { a: 4, b: 4, c: 3, d: 2, e: 1 } as never,
      synergies: [],
      flux: 3,
      power: {},
      aegis: true,
      stats: { byKind: {} } as never,
      peakStreak: 9,
      void: false,
      voidUsed: true,
    };
    const t = temperCarry(c);
    const lv = Object.values(t.levels as Record<string, number>);
    expect(lv.reduce((n, v) => n + v, 0)).toBe(EVO_CARRY_CAP);
    // breadth kept: every ability still has a level
    expect(lv.every((v) => v >= 1)).toBe(true);
    expect(t.flux).toBe(3);
    expect(t.aegis).toBe(true);
    // under the cap: untouched
    expect(temperCarry({ ...c, levels: { a: 2, b: 1 } as never }).levels).toEqual({ a: 2, b: 1 });
  });
});

describe('wrong-way detection', () => {
  // a straight route 100 m long down -Z
  const route: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, -50],
    [0, 0, -100],
  ];
  const run = (
    ww: WrongWay,
    from: number,
    to: number,
    speed: number,
    seconds: number,
    suppressed = false,
  ) => {
    let shown = false;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i <= steps; i++) {
      const z = from + ((to - from) * i) / steps;
      const vz = Math.sign(to - from) * speed;
      shown = ww.update(1 / 60, { x: 0, y: 0, z, vx: 0, vz, suppressed });
    }
    return shown;
  };

  test('running back past where you have been warns after a few seconds, and turning round clears it', () => {
    const ww = new WrongWay(route);
    expect(run(ww, 0, -60, 9, 6.6)).toBe(false);
    // back the way they came, fast
    expect(run(ww, -60, -50, 8, 1.2)).toBe(false);
    expect(run(ww, -50, -20, 8, WARN_AFTER + 1)).toBe(true);
    expect(run(ww, -20, -24, 8, 0.7)).toBe(false);
  });

  test('pose: any distance along the route is a point on it, and before the start is straight back', () => {
    const ww = new WrongWay(route);
    const at = { x: 0, y: 0, z: 0, yaw: 0 };
    expect(ww.pose(70, at)).toMatchObject({ x: 0, y: 0, z: -70 });
    expect(Math.abs(at.yaw)).toBeCloseTo(0);
    expect(ww.pose(-30, at).z).toBeCloseTo(30);
    expect(ww.pose(500, at).z).toBeCloseTo(-100);
  });

  test('a scripted moment suppresses it; so does wandering off the route', () => {
    const ww = new WrongWay(route);
    run(ww, 0, -60, 9, 6.6);
    expect(run(ww, -60, -20, 8, 5, true)).toBe(false);
    const off = new WrongWay(route);
    run(off, 0, -60, 9, 6.6);
    let shown = false;
    for (let i = 0; i < 300; i++)
      shown = off.update(1 / 60, { x: 30, y: 0, z: -60 + i * 0.13, vx: 0, vz: 8, suppressed: false });
    expect(shown).toBe(false);
  });

  test('a short look back, a jump or a small loop does not warn', () => {
    const ww = new WrongWay(route);
    run(ww, 0, -60, 9, 6.6);
    expect(run(ww, -60, -54, 8, 0.75)).toBe(false);
    expect(run(ww, -54, -70, 9, 2)).toBe(false);
  });

  test('a route that doubles back on itself is followed, not confused', () => {
    const there: [number, number, number][] = [
      [0, 0, 0],
      [0, 0, -40],
      [6, 0, -40],
      [6, 0, 0],
    ];
    const ww = new WrongWay(there);
    // the whole route, as authored: out, across, and back
    for (let i = 0; i <= 300; i++)
      ww.update(1 / 60, { x: 0, y: 0, z: -i * (40 / 300), vx: 0, vz: -8, suppressed: false });
    for (let i = 0; i <= 60; i++)
      ww.update(1 / 60, { x: i * 0.1, y: 0, z: -40, vx: 6, vz: 0, suppressed: false });
    let shown = false;
    for (let i = 0; i <= 300; i++)
      shown =
        ww.update(1 / 60, { x: 6, y: 0, z: -40 + i * (40 / 300), vx: 0, vz: 8, suppressed: false }) || shown;
    expect(shown).toBe(false);
    expect(ww.progress.along).toBeGreaterThan(70);
  });
});

describe('the endless record', () => {
  test('keeps the furthest distance and sector, counts runs, and says when a run is the best', () => {
    const save = defaultSave();
    const rec = (distance: number, sector: number) => recordEndless(save, { distance, sector }).record;
    expect(rec(0, 1)).toBe(false);
    expect(save.endless).toEqual(defaultSave().endless);
    expect(rec(1200, 2)).toBe(true);
    expect(rec(900, 1)).toBe(false);
    expect(rec(1200, 2)).toBe(false);
    expect(save.endless).toMatchObject({ best: 1200, bestSector: 2, runs: 3 });
  });

  test('the daily record starts again each day; the ghost kept is the best run with a route', () => {
    const save = defaultSave();
    const run = (distance: number, day: number, seed: number) =>
      recordEndless(save, { distance, sector: 1, day, seed });
    expect(run(500, 20261222, 7)).toEqual({
      record: true,
      dayRecord: true,
      keepBest: true,
      styleRecord: false,
    });
    expect(run(400, 20261222, 7)).toEqual({
      record: false,
      dayRecord: false,
      keepBest: false,
      styleRecord: false,
    });
    expect(run(300, 20261223, 8)).toEqual({
      record: false,
      dayRecord: true,
      keepBest: false,
      styleRecord: false,
    });
    expect(save.endless).toMatchObject({
      day: 20261223,
      dayBest: 300,
      dayRuns: 1,
      ghostSeed: 7,
      ghostBest: 500,
    });
    expect(run(900, 0, 9)).toEqual({ record: true, dayRecord: false, keepBest: true, styleRecord: false });
    expect(save.endless).toMatchObject({ dayBest: 300, ghostSeed: 9, ghostBest: 900 });
    // routes laid differently since: the stored ghost no longer counts, whatever its distance
    save.endless.ghostGen = 0;
    expect(run(100, 0, 3).keepBest).toBe(true);
    expect(save.endless).toMatchObject({ ghostSeed: 3, ghostBest: 100, best: 900 });
  });

  test('the day is the UTC one, and each day has its own route', () => {
    expect(dayKey(new Date('2026-12-31T23:59:59Z'))).toBe(20261231);
    expect(dayKey(new Date('2027-01-01T00:00:00Z'))).toBe(20270101);
    const seeds = Array.from({ length: 365 }, (_, i) =>
      dailySeed(dayKey(new Date(Date.UTC(2027, 0, 1 + i)))),
    );
    expect(new Set(seeds).size).toBe(365);
    expect(dailySeed(20261222)).toBe(dailySeed(20261222));
  });

  test('its achievements come from the record, each once', () => {
    const save = defaultSave();
    recordEndless(save, { distance: 5400, sector: 6 });
    const got = checkAchievements(save, null, null, null).map((a) => a.id);
    expect(got.filter((id) => id.startsWith('endless-'))).toEqual(['endless-1k', 'endless-5k']);
    expect(checkAchievements(save, null, null, null)).toEqual([]);
    expect(new Set(achievements.map((a) => a.id)).size).toBe(achievements.length);
  });
});

describe('a run recording', () => {
  test('packs its sectors into one array and back; anything else gives nothing', () => {
    const parts = [
      new Float32Array([1, 2, 3, 4]),
      new Float32Array(0),
      new Float32Array([5, 6, 7, 8, 9, 10, 11, 12]),
    ];
    const doors = ['safe', 'risky', 'safe'] as const;
    const packed = packRun(parts, doors);
    const back = unpackRun(packed)!;
    expect(back.parts.map((p) => [...p])).toEqual(parts.map((p) => [...p]));
    expect(back.doors).toEqual(doors);
    expect(unpackRun(null)).toBeNull();
    // cut short, too long, a door that is neither, a broken length, a position that is no number
    expect(unpackRun(packed.subarray(0, 9))).toBeNull();
    expect(unpackRun(new Float32Array([...packed, 0]))).toBeNull();
    for (const [i, v] of [
      [3, 2],
      [2, 3],
      [1, 0],
      [1, NaN],
      [packed.length - 1, NaN],
    ])
      expect(unpackRun(packed.map((x, k) => (k === i ? v : x)))).toBeNull();
    // a recording from before the doors: its number of parts first, then their lengths
    expect(unpackRun(new Float32Array([1, 4, 1, 2, 3, 4]))).toBeNull();
    expect(unpackRun(new Float32Array([0.5, 2, 3]))).toBeNull();
    expect(recordingSeconds(new Float32Array(30 * 4))).toBeCloseTo(1);
  });
});

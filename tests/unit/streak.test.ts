/** The daily streak: consecutive days, one missed day a week let through, and its repair in old saves. */
import { describe, expect, it } from 'vitest';
import { countDay, newStreak, repairStreak, streakOn, type Streak } from '../../src/online/streak';
import {
  clearProgress,
  decodeSaveCode,
  defaultSave,
  encodeSaveCode,
  sanitizeSave,
} from '../../src/save/SaveSystem';

/** Play on these days of December 2026 (32: 1 January) and count what each leaves. */
const day = (d: number) => (d > 31 ? 20270100 + d - 31 : 20261200 + d);
const play = (days: number[], s = newStreak()): [Streak, number[]] => [
  s,
  days.map((d) => (countDay(s, day(d)), s.days)),
];

describe('streak', () => {
  it('grows a day at a time, once a day, over the new year', () => {
    expect(play([29, 30, 30, 31, 32, 33])[1]).toEqual([1, 2, 2, 3, 4, 5]);
  });
  it('one missed day is let through, and not counted; two in a row start it again', () => {
    expect(play([1, 2, 4, 5])[1]).toEqual([1, 2, 3, 4]);
    expect(play([1, 2, 5])[1]).toEqual([1, 2, 1]);
  });
  it('one a week: a second within seven days ends it, a later one does not', () => {
    expect(play([1, 3, 4, 6])[1]).toEqual([1, 2, 3, 1]);
    expect(play([1, 3, 4, 5, 6, 7, 8, 10])[1]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('shows only while it can still be carried on', () => {
    const [s] = play([1, 2, 3]);
    expect([3, 4, 5, 6].map((d) => streakOn(s, day(d)))).toEqual([3, 3, 3, 0]);
    const [t] = play([1, 3]);
    expect([3, 4, 5].map((d) => streakOn(t, day(d)))).toEqual([2, 2, 0]);
    expect(streakOn(newStreak(), day(1))).toBe(0);
  });
  it('yesterday’s run finished after midnight changes nothing; a clock once far ahead does not stick', () => {
    const [s] = play([4, 5]);
    expect(countDay(s, day(4))).toBe(false);
    expect(s).toMatchObject({ days: 2, last: day(5) });
    const far: Streak = { days: 9, last: 20990101, missed: 0 };
    expect(countDay(far, day(5))).toBe(true);
    expect(far).toMatchObject({ days: 1, last: day(5) });
  });
});

describe('in the save', () => {
  it('an older save has none; a good one is kept, through a code too', () => {
    expect(sanitizeSave({ version: 6, levels: {} }).streak).toEqual(newStreak());
    const s = defaultSave();
    s.streak = { days: 5, last: 20261222, missed: 20261219 };
    const back = decodeSaveCode(encodeSaveCode(s));
    expect(back.ok && back.data.streak).toEqual(s.streak);
    expect(clearProgress(s).streak).toEqual(newStreak());
  });
  it.each([
    null,
    'x',
    [],
    { days: -1, last: 20261222 },
    { days: 3 },
    { days: 3, last: 20261399 },
    { days: 3.5, last: 20261222 },
    { days: 1e9, last: 20261222 },
    { days: NaN, last: 20261222 },
  ])('damaged (%j) it starts again', (raw) => expect(repairStreak(raw)).toEqual(newStreak()));
  it('a damaged missed day costs only that', () =>
    expect(repairStreak({ days: 3, last: 20261222, missed: 'x' })).toEqual({
      days: 3,
      last: 20261222,
      missed: 0,
    }));
  it('the statistics setting is on unless switched off, and survives', () => {
    expect(defaultSave().settings.playStats).toBe(true);
    expect(sanitizeSave({ version: 6, settings: { playStats: false } }).settings.playStats).toBe(false);
    expect(sanitizeSave({ version: 6, settings: { playStats: 'no' } }).settings.playStats).toBe(true);
  });
});

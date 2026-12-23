/**
 * The daily streak: days in a row (UTC) with a finished daily run. One missed day a week is let
 * through; it does not add to the count and nothing is said about it beyond the plain number. More
 * than that, and the next daily run starts a new streak at one.
 */
export interface Streak {
  days: number;
  /** The last day a daily run was finished (yyyymmdd), 0 for never. */
  last: number;
  /** The last missed day that was let through (yyyymmdd), 0 for none. */
  missed: number;
}
export const newStreak = (): Streak => ({ days: 0, last: 0, missed: 0 });

/** Days since 1970 of a yyyymmdd day, or NaN if there is no such day. */
export function dayNumber(day: number): number {
  const y = Math.floor(day / 10000),
    m = Math.floor(day / 100) % 100,
    d = day % 100;
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  return y >= 2000 && back.getUTCMonth() === m - 1 && back.getUTCDate() === d ? t / 86_400_000 : NaN;
}
const keyOf = (n: number) => {
  const d = new Date(n * 86_400_000);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
};

/** Can the streak still go on from `s.last` with a run on `day`? 'pass': by letting a day through. */
function goesOn(s: Streak, day: number): 'next' | 'pass' | null {
  const n = dayNumber(day),
    gap = n - dayNumber(s.last);
  if (!s.days) return null;
  if (gap === 1) return 'next';
  return gap === 2 && !(s.missed && n - 1 - dayNumber(s.missed) < 7) ? 'pass' : null;
}

/** A daily run of `day` was finished. Returns whether it added a day. */
export function countDay(s: Streak, day: number): boolean {
  const ahead = dayNumber(s.last) - dayNumber(day);
  // today is counted already, or this is yesterday's run finished after midnight. (Much further
  // ahead, the clock was wrong then: start afresh from the day it is now.)
  if (s.days && ahead >= 0 && ahead <= 2) return false;
  const on = goesOn(s, day);
  if (on === 'pass') s.missed = keyOf(dayNumber(day) - 1);
  s.days = on ? s.days + 1 : 1;
  s.last = day;
  return true;
}

/** The streak as it stands on `day`: 0 once it can no longer be carried on. */
export const streakOn = (s: Streak, day: number): number =>
  s.days && (dayNumber(s.last) >= dayNumber(day) || goesOn(s, day)) ? s.days : 0;

export const streakText = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

/** From a save of any age: a field that makes no sense takes the whole streak with it, no more. */
export function repairStreak(raw: unknown): Streak {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Streak, unknown>>;
  const { days, last, missed } = r;
  if (!Number.isInteger(days) || !Number.isInteger(last)) return newStreak();
  if ((days as number) < 1 || (days as number) > 36_500 || !(dayNumber(last as number) > 0))
    return newStreak();
  const ok = Number.isInteger(missed) && dayNumber(missed as number) < dayNumber(last as number);
  return { days: days as number, last: last as number, missed: ok ? (missed as number) : 0 };
}

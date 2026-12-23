/** Challenge links: what goes in comes out, and nothing a stranger writes gets past the reader. */
import { describe, expect, it } from 'vitest';
import type { Risk } from '../../src/endless/kinds';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { ROUTE_GEN } from '../../src/endless/sector';
import {
  challengeLine,
  challengeLink,
  challengeOutcome,
  decodeChallenge,
  encodeChallenge,
  LIMITS,
  readLink,
  retryFirst,
  SITE,
  tidy,
  type Challenge,
} from '../../src/share/challenge';

const run: Challenge = {
  gen: ROUTE_GEN,
  seed: 1804289383,
  doors: ['safe', 'risky', 'safe'],
  distance: 2240,
  style: 5130,
};
const many = (n: number): Risk[] => Array.from({ length: n }, (_, i) => (i % 3 === 1 ? 'risky' : 'safe'));
/** A code with its bytes changed and its checksum put right: what someone forging one would send. */
function forge(change: (b: number[]) => number[]): string {
  const raw = atob(encodeChallenge(run).replace(/-/g, '+').replace(/_/g, '/'));
  const out = change(Array.from(raw, (c) => c.charCodeAt(0)).slice(0, -2));
  let h = 0x811c9dc5;
  for (const b of out) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  h = (h ^ (h >>> 16)) & 0xffff;
  return btoa(String.fromCharCode(...out, h >> 8, h & 255))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

describe('challenge links', () => {
  it('carries a run there and back, in a short address on the live site', () => {
    for (const c of [
      run,
      { ...run, seed: 0, doors: ['safe'] as Risk[], distance: 1, style: 0 },
      { ...run, seed: LIMITS.seed, doors: many(9), distance: 9 * LIMITS.perSector, style: LIMITS.style },
      { ...run, doors: many(LIMITS.doors) },
    ])
      expect(decodeChallenge(encodeChallenge(c))).toEqual({ state: 'ok', challenge: c });
    const link = challengeLink(run);
    expect(link.startsWith(SITE + '/?c=')).toBe(true);
    expect(link.length).toBeLessThan(62);
    expect(readLink(link.slice(link.indexOf('?')))).toEqual({ state: 'ok', challenge: run });
    expect(encodeChallenge({ ...run, doors: many(LIMITS.doors) }).length).toBeLessThan(LIMITS.code);
  });

  it('an ordinary address holds no challenge', () => {
    for (const s of ['', '?', '?dev', '?x=1']) expect(readLink(s)).toBeNull();
  });

  it('refuses a code that was cut, mistyped or is no code at all', () => {
    const code = encodeChallenge(run);
    for (let i = 0; i < code.length; i++) {
      expect(decodeChallenge(code.slice(0, i)).state, `cut at ${i}`).toBe('bad');
      for (const x of ['A', 'z', '_']) {
        const typo = code.slice(0, i) + x + code.slice(i + 1);
        const read = decodeChallenge(typo);
        // (the last character holds spare bits: a change there can be no change)
        if (read.state === 'ok') expect(read.challenge).toEqual(run);
        else expect(read.state).toBe('bad');
      }
    }
    for (const s of [
      '',
      '%',
      '<script>alert(1)</script>',
      'javascript:alert(1)',
      '../..',
      'A'.repeat(5000),
      'é',
    ])
      expect(decodeChallenge(s).state, s.slice(0, 20)).toBe('bad');
    expect(readLink('?c=')?.state).toBe('bad');
  });

  it('a forged code with a good checksum still only yields numbers in range', () => {
    const put = (b: number[], n: number) => {
      for (; n > 127; n = Math.floor(n / 128)) b.push((n % 128) | 128);
      b.push(n);
      return b;
    };
    const made = (seed: number, doors: number, distance: number, style: number, bits = [255]) =>
      decodeChallenge(
        forge(() => put(put([...put(put(put([1], ROUTE_GEN), seed), doors), ...bits], distance), style)),
      );
    // far more than anyone could run in one sector, and a risky first door
    expect(made(5, 1, 30_000_000_000, 30_000_000_000)).toEqual({
      state: 'ok',
      challenge: {
        gen: ROUTE_GEN,
        seed: 5,
        doors: ['safe'],
        distance: LIMITS.perSector,
        style: LIMITS.style,
      },
    });
    expect(made(5, 1, 0, 0)).toMatchObject({ challenge: { distance: 1 } });
    expect(made(LIMITS.seed + 1, 1, 10, 0).state).toBe('bad');
    expect(made(5, 0, 10, 0, []).state).toBe('bad');
    expect(made(5, LIMITS.doors + 1, 10, 0, Array(51).fill(0)).state).toBe('bad');
    expect(made(5, 300, 10, 0).state).toBe('bad'); // (doors promised, not there)
    expect(decodeChallenge(forge((b) => [...b, 0])).state).toBe('bad'); // (something after the end)
    expect(decodeChallenge(forge((b) => [...b.slice(0, 2), 255, 255, 255, 255, 255, 255, 255])).state).toBe(
      'bad',
    );
  });

  it('says when a link is for another route generation or a later format', () => {
    expect(decodeChallenge(encodeChallenge({ ...run, gen: ROUTE_GEN - 1 }))).toEqual({ state: 'old' });
    expect(decodeChallenge(encodeChallenge({ ...run, gen: ROUTE_GEN + 1 }))).toEqual({ state: 'new' });
    expect(decodeChallenge(forge((b) => [2, ...b.slice(1)]))).toEqual({ state: 'new' });
  });

  it('never writes what it would not read', () => {
    const odd = { gen: ROUTE_GEN, seed: -4.5, doors: [] as Risk[], distance: NaN, style: Infinity };
    expect(decodeChallenge(encodeChallenge(odd))).toEqual({ state: 'ok', challenge: tidy(odd) });
  });

  it('a real run fits the limits, and its link starts the same route', () => {
    const a = new EndlessRun(run.seed),
      read = decodeChallenge(encodeChallenge({ ...run, doors: a.doors, distance: 400 }));
    if (read.state !== 'ok') throw new Error(read.state);
    const b = new EndlessRun(read.challenge.seed, 'challenge');
    expect(b.sector.data).toEqual(a.sector.data);
    expect(b.snapshot().kind).toBe('challenge');
    expect(a.gateAt).toBeLessThan(LIMITS.perSector);
    expect(a.before).toBe(0);
  });
});

it('tells the challenge and its outcome in plain figures', () => {
  expect(challengeLine({ ...run, distance: 1240 })).toBe('Someone ran 1,240 m on this route. Beat it.');
  expect(challengeOutcome(2300, run)).toEqual({ beaten: true, text: 'You beat it: 60 m past their 2,240 m' });
  expect(challengeOutcome(2240, run)).toEqual({ beaten: false, text: 'Level with their 2,240 m' });
  expect(challengeOutcome(2000, run)).toEqual({ beaten: false, text: '240 m short of their 2,240 m' });
});

it('offers the same route first after a short run that something on the route ended', () => {
  expect(retryFirst({ sector: 1, causes: ['fade', 'void'] })).toBe(true);
  expect(retryFirst({ sector: 2, causes: ['lethal'] })).toBe(true);
  expect(retryFirst({ sector: 1, causes: ['fade'] })).toBe(false);
  expect(retryFirst({ sector: 3, causes: ['void'] })).toBe(false);
  expect(retryFirst({ sector: 1, causes: [] })).toBe(false);
});

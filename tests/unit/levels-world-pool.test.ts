/** Controlled randomness: the weighted pool that remembers what it picked. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import { rhythm, VarietyPool } from '../../src/levels/world/pool';

const items = ['a', 'b', 'c', 'd', 'e'].map((value, i) => ({ value, weight: 5 - i }));

describe('VarietyPool', () => {
  it('never picks the same thing twice running', () => {
    const p = new VarietyPool(items, makeRng(3));
    let last = '';
    for (let i = 0; i < 500; i++) {
      const v = p.pick()!;
      expect(v).not.toBe(last);
      last = v;
    }
  });

  it('is deterministic for a seed and differs between seeds', () => {
    const run = (seed: number) => {
      const p = new VarietyPool(items, makeRng(seed));
      return Array.from({ length: 40 }, () => p.pick()).join('');
    };
    expect(run(7)).toBe(run(7));
    expect(run(7)).not.toBe(run(8));
  });

  it('still follows the weights, but flattens them against repetition', () => {
    const p = new VarietyPool(items, makeRng(11));
    const n: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const v = p.pick()!;
      n[v] = (n[v] ?? 0) + 1;
    }
    // heavier items come up more often...
    expect(n.a).toBeGreaterThan(n.c);
    expect(n.c).toBeGreaterThan(n.e);
    // ...but the lightest still has its turn (a plain weighted pick would give it ~6.7 %)
    expect(n.e / 4000).toBeGreaterThan(0.06);
    // and the heaviest cannot dominate (a plain pick: 33 %; no direct repeats caps it near 50 %)
    expect(n.a / 4000).toBeLessThan(0.36);
  });

  it('penalises repeated pairs, so sequences vary', () => {
    const p = new VarietyPool(
      ['x', 'y', 'z'].map((value) => ({ value, weight: 1 })),
      makeRng(5),
    );
    const seq = Array.from({ length: 300 }, () => p.pick()!);
    const pairs: Record<string, number> = {};
    for (let i = 1; i < seq.length; i++) pairs[seq[i - 1] + seq[i]] = (pairs[seq[i - 1] + seq[i]] ?? 0) + 1;
    // all six ordered pairs occur and none crowds out the others
    expect(Object.keys(pairs).length).toBe(6);
    const counts = Object.values(pairs);
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(2.2);
  });

  it('respects a minimum gap and a filter, and falls back when everything is cooling down', () => {
    const p = new VarietyPool(
      [
        { value: 'rare', weight: 100, minGap: 3 },
        { value: 'x', weight: 1 },
        { value: 'y', weight: 1 },
      ],
      makeRng(2),
    );
    const seq = Array.from({ length: 60 }, () => p.pick()!);
    for (let i = 0; i < seq.length; i++)
      if (seq[i] === 'rare') expect(seq.slice(i + 1, i + 4)).not.toContain('rare');
    expect(p.pick((v) => v !== 'rare')).not.toBe('rare');
    const only = new VarietyPool([{ value: 'solo', weight: 1 }], makeRng(1));
    expect(only.pick()).toBe('solo');
    expect(only.pick()).toBe('solo');
  });

  it('rhythm is smooth, seeded and stays in 0..1', () => {
    const r = rhythm(42, 200);
    let prev = r(0);
    for (let d = 1; d < 3000; d += 1) {
      const v = r(d);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(v - prev)).toBeLessThan(0.03);
      prev = v;
    }
    expect(rhythm(42, 200)(777)).toBe(r(777));
  });
});

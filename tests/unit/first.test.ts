/** What the title does on its own, before the game behind it has loaded. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { looksNew } from '../../src/save/firstVisit';
import { defaultSave } from '../../src/save/SaveSystem';
import type { Wish } from '../../src/app/first';

const wish = (o: Partial<Wish> = {}): Wish => ({ menu: false, by: 'touch', ...o });

describe('a press on the title', () => {
  let first: typeof import('../../src/app/first');
  let ui: typeof import('../../src/app/store').ui;
  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { getElementById: () => null });
    vi.stubGlobal('location', { search: '' });
    first = await import('../../src/app/first');
    ({ ui } = await import('../../src/app/store'));
  });

  it('is kept until the game is ready, then done once', () => {
    const go = vi.fn();
    first.ask(wish());
    expect(ui.getState().wish).toEqual(wish());
    first.ready(go);
    expect(go.mock.calls).toEqual([[wish()]]);
    expect(ui.getState()).toMatchObject({ booted: true, wish: null });
  });
  it('the last one counts: a change of mind to the menu', () => {
    const go = vi.fn();
    first.ask(wish());
    first.ask(wish({ menu: true }));
    first.ready(go);
    expect(go.mock.calls).toEqual([[wish({ menu: true })]]);
  });
  it('acts at once when the game is ready, and nothing starts unasked', () => {
    const go = vi.fn();
    first.ready(go);
    expect(go).not.toHaveBeenCalled();
    first.ask(wish({ by: 'mouse' }));
    expect(go).toHaveBeenCalledOnce();
  });
  it('leads to a run only on a first visit, without ?menu', () => {
    expect(first.wantsRun(wish(), true, '')).toBe(true);
    expect(first.wantsRun(wish(), false, '')).toBe(false);
    expect(first.wantsRun(wish(), true, '?menu')).toBe(false);
    expect(first.wantsRun(wish({ menu: true }), true, '')).toBe(false);
  });
  it('a download is tried again, and a lasting failure is passed on', async () => {
    const shaky = vi.fn().mockRejectedValueOnce(new Error('lost')).mockResolvedValue('here');
    expect(await first.retry(shaky, [0, 0])).toBe('here');
    expect(shaky).toHaveBeenCalledTimes(2);
    const dead = vi.fn().mockRejectedValue(new Error('gone'));
    await expect(first.retry(dead, [0, 0])).rejects.toThrow('gone');
    expect(dead).toHaveBeenCalledTimes(3);
  });
});

it('tells a first visit from the stored save alone', () => {
  const save = defaultSave();
  expect(looksNew(null)).toBe(true);
  expect(looksNew(JSON.stringify(save))).toBe(true);
  expect(looksNew(JSON.stringify({ ...save, totals: { ...save.totals, runs: 1 } }))).toBe(false);
  expect(looksNew(JSON.stringify({ levels: { training: {} } }))).toBe(false); // (an old version's)
  expect(looksNew('{broken')).toBe(false);
});

it('the first download holds neither the game, nor three.js, nor the physics', () => {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    for (const [, from] of text.matchAll(/^(?:import|export) (?!type\b)[^;]*?from '([^']+)';/gm)) {
      if (!from.startsWith('.')) packages.add(from);
      else {
        const at = resolve(dirname(file), from);
        const ext = ['.ts', '.tsx'].find((e) => {
          try {
            return !!readFileSync(at + e);
          } catch {
            return false;
          }
        });
        visit(at + ext);
      }
    }
  };
  visit(resolve(__dirname, '../../src/app/main.tsx'));
  expect([...packages].sort()).toEqual(['react', 'react-dom/client', 'zustand']);
  expect(seen.size).toBeLessThan(12);
});

/** The effect sprite sheet's layout: every sprite has its own cells inside the 8 x 4 grid. */
import { describe, expect, test } from 'vitest';
import { Sprite } from '../../src/fx/Fx';

const FRAMES: Record<keyof typeof Sprite, number> = {
  puff: 4,
  star: 4,
  ring: 2,
  streak: 1,
  scuff: 1,
  tick: 1,
  glint: 1,
  chevron: 1,
  dot: 1,
  burst: 4,
  flame: 3,
  crescent: 1,
  ember: 1,
  shock: 1,
  hex: 1,
  spikes: 1,
  krak: 1,
  shnk: 1,
  wham: 1,
  vwoom: 1,
};

describe('effect sprites', () => {
  test('no two sprites share a cell and all fit the sheet', () => {
    const used = new Map<number, string>();
    for (const [name, first] of Object.entries(Sprite)) {
      for (let f = 0; f < FRAMES[name as keyof typeof Sprite]; f++) {
        const cell = first + f;
        expect(cell).toBeLessThan(32);
        expect(used.get(cell), `cell ${cell}`).toBeUndefined();
        used.set(cell, name);
      }
    }
  });

  test('the cel effects exist: an explosion on fours, a flame on threes', () => {
    expect(FRAMES.burst).toBe(4);
    expect(FRAMES.flame).toBe(3);
    expect(Sprite.burst).toBeGreaterThan(Sprite.dot);
  });
});

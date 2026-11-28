/** The effect sprite sheet's layout: every sprite has its own cells inside the 8 x 8 grid. */
import { describe, expect, test } from 'vitest';
import { SHEET_COLS, SHEET_ROWS, Sprite, SPRITE_FRAMES } from '../../src/fx/Fx';

const names = Object.keys(Sprite) as (keyof typeof Sprite)[];

describe('effect sprites', () => {
  test('no two sprites share a cell and all fit the sheet', () => {
    const used = new Map<number, string>();
    for (const name of names) {
      for (let f = 0; f < SPRITE_FRAMES[name]; f++) {
        const cell = Sprite[name] + f;
        expect(cell).toBeLessThan(SHEET_COLS * SHEET_ROWS);
        expect(used.get(cell), `cell ${cell}`).toBeUndefined();
        used.set(cell, name);
      }
    }
    // the sheet is full: 8 x 8, every cell drawn
    expect(SHEET_COLS * SHEET_ROWS).toBe(64);
    expect(used.size).toBe(64);
  });

  test('the movement set keeps its cells (rows 0..3), the combat set fills rows 4..7', () => {
    expect(Sprite.puff).toBe(0);
    expect(Sprite.burst).toBe(16);
    expect(Sprite.flame).toBe(20);
    expect(Sprite.shock).toBe(25);
    expect(Sprite.vwoom).toBe(31);
    for (const name of ['bolt', 'shard', 'tear', 'ray', 'halo', 'cutmark', 'dustwall', 'gring'] as const)
      expect(Sprite[name], name).toBeGreaterThanOrEqual(32);
  });

  test('the cel effects exist: an explosion on fours, a flame on threes', () => {
    expect(SPRITE_FRAMES.burst).toBe(4);
    expect(SPRITE_FRAMES.flame).toBe(3);
    expect(Sprite.burst).toBeGreaterThan(Sprite.dot);
  });

  test('every sword form has sprites of its own', () => {
    // lightning arcs are redrawn frame to frame; a rift and a frost crystal change as they age
    expect(SPRITE_FRAMES.bolt).toBe(3);
    expect(SPRITE_FRAMES.tear).toBe(2);
    expect(SPRITE_FRAMES.frost).toBe(2);
    expect(SPRITE_FRAMES.halo).toBe(2);
    expect(SPRITE_FRAMES.settle).toBe(3);
  });
});

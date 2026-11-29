import { describe, expect, it } from 'vitest';
import { applyPalette, createEnemyMaterial, GLOW2, lit2 } from '../../src/character/enemies/enemyMaterial';

describe('the second enemy light', () => {
  it('lit2 marks a part for the second light and keeps it out of the ink', () => {
    const o = lit2(1.5);
    expect(o.glow).toBeCloseTo(GLOW2 + 1.5, 6);
    expect(o.noInk).toBe(true);
  });

  it('a palette sets the second light, and falls back to the first when it has none', () => {
    const m = createEnemyMaterial();
    applyPalette(m, {
      plate: 0x111111,
      trim: 0x222222,
      dark: 0x333333,
      light: 0xff6a1f,
      light2: 0x4fb8ff,
      stone: 0x888888,
    });
    expect(m.userData.light2.value.getHex()).toBe(0x4fb8ff);
    applyPalette(m, { plate: 0x111111, trim: 0x222222, dark: 0x333333, light: 0xff6a1f, stone: 0x888888 });
    expect(m.userData.light2.value.getHex()).toBe(0xff6a1f);
    m.dispose();
  });
});

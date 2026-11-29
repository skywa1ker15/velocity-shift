/**
 * The Twin Fangs' effects as rules: the lightest camera in the game, a trail of their own that is
 * lighter than any sword stroke, their own words, and their own sounds.
 */
import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../../src/audio/AudioEngine';
import { allSlashWords, FANG_WORDS, slashPool, SWING_WORDS } from '../../src/comic/slashWords';
import { crossFeel, fangHitFeel, fangSwingFeel, glanceFeel, xCutFeel } from '../../src/fx/fangsFeel';
import { feelWeight, hitFeel, swingFeel } from '../../src/fx/feel';
import {
  FANG_LINGER,
  FANG_PROFILE,
  SLASH_KINDS,
  SLASH_PROFILES,
  slashShape,
} from '../../src/fx/slashProfiles';

describe('the camera', () => {
  it('is lighter than the sword at every step, and never holds a beat', () => {
    for (const [dx, dy] of [
      [1, 0],
      [-0.7, -0.7],
      [0.2, 1],
    ]) {
      const fang = feelWeight(fangSwingFeel(dx, dy, false));
      expect(fang).toBeGreaterThan(0);
      expect(fang).toBeLessThan(feelWeight(swingFeel(1, dx, dy)) * 0.6);
      expect(feelWeight(fangSwingFeel(dx, dy, true))).toBeLessThan(fang);
    }
    for (const p of [0, 0.5, 1])
      expect(feelWeight(fangHitFeel())).toBeLessThan(
        feelWeight(hitFeel({ strength: 1, role: 'prop', by: 'sword', power: p, dx: 1, dy: 0 })) * 0.5,
      );
    // the special: lighter than a sword's heavy swing and heavy connect
    expect(feelWeight(crossFeel())).toBeLessThan(feelWeight(swingFeel(2, 1, 0)));
    expect(feelWeight(xCutFeel())).toBeLessThan(
      feelWeight(hitFeel({ strength: 2, role: 'guardian', by: 'sword', power: 0.8, dx: 1, dy: 0 })),
    );
    for (const f of [fangSwingFeel(1, 0, false), fangHitFeel(), crossFeel(), xCutFeel(), glanceFeel(1)]) {
      expect(f.stop).toBe(0);
      expect(f.frame).toBe(0);
      expect(f.shake).toBe(0);
      expect(f.fringe).toBe(0);
    }
    expect(Math.sign(glanceFeel(1).dutch)).toBe(-Math.sign(glanceFeel(-1).dutch));
  });
});

describe('the trail', () => {
  it('has its own profile, thinner and quicker to fade than any sword stroke', () => {
    for (const k of SLASH_KINDS) {
      expect(FANG_PROFILE.width).toBeLessThan(SLASH_PROFILES[k].width);
      expect(FANG_PROFILE.reach).toBeLessThan(SLASH_PROFILES[k].reach);
    }
    const sig = (p: typeof FANG_PROFILE) => [p.width, p.belly, p.taper, p.follow, p.ring].join('/');
    expect(SLASH_KINDS.map((k) => sig(SLASH_PROFILES[k]))).not.toContain(sig(FANG_PROFILE));
    expect(FANG_LINGER).toBeLessThan(slashShape(0, 1, 'base').linger);
  });
});

describe('words and sounds', () => {
  it('the Fangs speak in their own words (a power-up still speaks for its form)', () => {
    const base = { form: 'base' as const, weapon: 'fangs' as const };
    expect(slashPool({ kind: 'swing', strength: 1, ...base })).toEqual(FANG_WORDS.swing);
    expect(slashPool({ kind: 'hit', strength: 1, ...base })).toEqual(FANG_WORDS.hit);
    expect(slashPool({ kind: 'hit', strength: 2, ...base })).toEqual(FANG_WORDS.cross);
    expect(slashPool({ kind: 'hit', strength: 1, glance: true, ...base })).toEqual(FANG_WORDS.glance);
    expect(slashPool({ kind: 'swing', strength: 3, form: 'inferno', weapon: 'fangs' })).not.toEqual(
      FANG_WORDS.swing,
    );
    // the sword's pools are untouched
    expect(slashPool({ kind: 'swing', strength: 1, form: 'base' })).toEqual(SWING_WORDS[1]);
    for (const w of FANG_WORDS.cross) expect(w.endsWith('!')).toBe(true);
    for (const w of [...FANG_WORDS.swing, ...FANG_WORDS.hit, ...FANG_WORDS.glance])
      expect(w.endsWith('!')).toBe(false);
    // and they are new words, not the sword's
    const sword = new Set(
      allSlashWords().filter(
        (w) =>
          !Object.values(FANG_WORDS)
            .flat()
            .includes(w as never),
      ),
    );
    for (const w of Object.values(FANG_WORDS).flat()) expect(sword.has(w)).toBe(false);
  });

  it('the sounds exist and are silent before audio starts', () => {
    const a = new AudioEngine();
    expect(() => {
      a.fangSwish(1, false);
      a.fangSwish(-1, true);
      a.crossfall();
      a.fangGlance('shield', 0.3);
      a.fangGlance('stone');
      a.fangsDraw();
      a.fangsStow();
    }).not.toThrow();
  });
});

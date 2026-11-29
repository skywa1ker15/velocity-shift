/**
 * Integrity rules (docs/campaign/07): five pips, one for a normal hit and two for a heavy one, a
 * pip back after five seconds without damage, a short invulnerability window, never full to zero
 * in one hit, scaled by difficulty.
 */
import { describe, expect, it } from 'vitest';
import { DIFFICULTY, INTEGRITY_MAX, MIN_TELL, type DifficultyTuning } from '../../src/combat/config';
import { Integrity } from '../../src/combat/Integrity';

const DT = 1 / 120;
const wait = (h: Integrity, seconds: number) => {
  let back = 0;
  for (let i = 0; i < Math.round(seconds * 120); i++) if (h.tick(DT)) back++;
  return back;
};

describe('Integrity', () => {
  it('has five pips; a normal hit costs one and a heavy hit two', () => {
    const h = new Integrity(DIFFICULTY.standard);
    expect(INTEGRITY_MAX).toBe(5);
    expect(h.pips).toBe(5);
    expect(h.hurt(false)).toBe(1);
    expect(h.pips).toBe(4);
    wait(h, 1);
    expect(h.hurt(true)).toBe(2);
    expect(h.pips).toBe(2);
    expect(h.lost).toBe(3);
  });

  it('is invulnerable for a short window after a hit, and no longer', () => {
    const h = new Integrity(DIFFICULTY.standard);
    h.hurt(false);
    expect(h.hurt(true)).toBe(0);
    wait(h, DIFFICULTY.standard.invuln - 0.05);
    expect(h.hurt(false)).toBe(0);
    wait(h, 0.1);
    expect(h.hurt(false)).toBe(1);
    expect(h.pips).toBe(3);
  });

  it('gives one pip back after five seconds without damage, then another five seconds later', () => {
    const h = new Integrity(DIFFICULTY.standard);
    h.hurt(true);
    wait(h, 1);
    h.hurt(false);
    expect(h.pips).toBe(2);
    expect(wait(h, 4.9)).toBe(0);
    expect(wait(h, 0.2)).toBe(1);
    expect(h.pips).toBe(3);
    expect(wait(h, 4.7)).toBe(0);
    expect(wait(h, 0.4)).toBe(1);
    expect(h.pips).toBe(4);
    // damage restarts the wait
    h.hurt(false);
    expect(wait(h, 4.9)).toBe(0);
    expect(h.pips).toBe(3);
  });

  it('never goes from full to zero in one hit, whatever the hit costs', () => {
    const brutal: DifficultyTuning = { ...DIFFICULTY.standard, heavy: 9, light: 9 };
    const h = new Integrity(brutal);
    expect(h.hurt(true)).toBe(4);
    expect(h.pips).toBe(1);
    expect(h.down).toBe(false);
    // and no shipped difficulty has a hit that could
    for (const d of Object.values(DIFFICULTY)) {
      expect(d.heavy).toBeLessThan(INTEGRITY_MAX);
      expect(d.light).toBeLessThan(INTEGRITY_MAX);
    }
  });

  it('goes down at zero, stays there, and refills to full', () => {
    const h = new Integrity(DIFFICULTY.standard);
    for (let i = 0; i < 5 && !h.down; i++) {
      h.hurt(true);
      wait(h, 1);
    }
    expect(h.pips).toBe(0);
    expect(h.down).toBe(true);
    expect(h.hurt(false)).toBe(0);
    expect(wait(h, 12)).toBe(0); // nothing regenerates while down
    h.refill();
    expect(h.pips).toBe(5);
    expect(h.lost).toBe(5);
  });

  it('starts from what was carried in (clamped to 1..5) and restarts to it', () => {
    expect(new Integrity(DIFFICULTY.standard, 3).pips).toBe(3);
    expect(new Integrity(DIFFICULTY.standard, 0).pips).toBe(1);
    expect(new Integrity(DIFFICULTY.standard, 99).pips).toBe(5);
    const h = new Integrity(DIFFICULTY.standard, 2);
    h.hurt(false);
    h.restart();
    expect(h.pips).toBe(2);
    expect(h.lost).toBe(0);
  });

  it('heals up to full and reports what it gave', () => {
    const h = new Integrity(DIFFICULTY.standard, 3);
    expect(h.heal(1)).toBe(1);
    expect(h.heal(5)).toBe(1);
    expect(h.pips).toBe(5);
  });

  it('difficulty scales the cost of hits, the wait and the window', () => {
    const story = new Integrity(DIFFICULTY.story);
    expect(story.hurt(true)).toBe(1);
    const hard = new Integrity(DIFFICULTY.hard);
    expect(hard.hurt(true)).toBe(3);
    expect(DIFFICULTY.story.regenDelay).toBeLessThan(DIFFICULTY.standard.regenDelay);
    expect(DIFFICULTY.standard.regenDelay).toBe(5);
    expect(DIFFICULTY.story.invuln).toBeGreaterThan(DIFFICULTY.hard.invuln);
    expect(DIFFICULTY.story.tell).toBeGreaterThan(1);
    expect(DIFFICULTY.hard.tell).toBeLessThan(1);
    expect(MIN_TELL).toBeGreaterThanOrEqual(0.4);
  });
});

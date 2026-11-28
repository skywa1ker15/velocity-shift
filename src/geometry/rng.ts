/**
 * Seeded randomness for geometry. Never unseeded randomness: the same level must always build the same
 * world, on every machine, so screenshots, ghosts and tests stay stable.
 */
import { makeRng } from '../core/math';

export class Rng {
  private next: () => number;
  constructor(seed: number) {
    this.next = makeRng(seed >>> 0);
  }
  /** 0 ≤ x < 1 */
  f() {
    return this.next();
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  chance(p: number) {
    return this.next() < p;
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length) % xs.length];
  }
  sign() {
    return this.next() < 0.5 ? -1 : 1;
  }
}

/** Stable hash of numbers (positions, sizes) into a seed: same input, same seed, everywhere. */
export function seedOf(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) {
    // quantise to centimetres so float noise in authoring never changes the result
    const q = Math.round(x * 100) | 0;
    h = Math.imul(h ^ (q & 0xffff), 16777619);
    h = Math.imul(h ^ (q >>> 16), 16777619);
  }
  return h >>> 0;
}

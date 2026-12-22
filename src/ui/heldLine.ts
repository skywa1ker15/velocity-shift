/** How long a line stays up before another may take its place, and in all when nothing does (ms). */
export const HOLD = { least: 700, all: 1900 } as const;

/**
 * One line of the HUD that may be offered many things at once. Each one shown can be read before
 * the next takes its place; of those that arrive meanwhile only the one worth most is kept, so the
 * line never flickers and never falls behind.
 */
export class HeldLine<T extends { points: number }> {
  shown: T | null = null;
  on = false;
  private since = 0;
  private waiting: T | null = null;
  private seen: T | null;

  /** `seen`: what was there before the line was (it is not news). */
  constructor(seen: T | null = null) {
    this.seen = seen;
  }

  offer(x: T | null) {
    if (!x || x === this.seen) return;
    this.seen = x;
    if (!this.waiting || x.points >= this.waiting.points) this.waiting = x;
  }

  /** Bring the line up to `now`. Returns the ms until it next changes by itself, or null. */
  step(now: number): number | null {
    const age = now - this.since;
    if (this.waiting && (!this.on || age >= HOLD.least)) {
      this.shown = this.waiting;
      this.waiting = null;
      this.on = true;
      this.since = now;
      return HOLD.all;
    }
    if (!this.on) return null;
    if (this.waiting) return HOLD.least - age;
    if (age < HOLD.all) return HOLD.all - age;
    this.on = false; // (the words stay while the line fades out)
    return null;
  }
}

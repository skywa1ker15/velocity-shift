/**
 * Integrity: the runner's health in campaign zones (docs/campaign/07).
 *
 * Five pips. A normal hit costs one and a heavy hit two (difficulty may change the cost); one pip
 * returns after five seconds without damage; a short invulnerability window follows every hit; and
 * no single hit can take the runner from full to zero.
 */
import { INTEGRITY_MAX, type DifficultyTuning } from './config';

export class Integrity {
  readonly max = INTEGRITY_MAX;
  pips = INTEGRITY_MAX;
  /** Seconds of invulnerability left. */
  invuln = 0;
  /** Seconds since the last hit (drives the pip that returns). */
  sinceHit = 0;
  /** Pips lost since the zone started. */
  lost = 0;

  constructor(
    private tune: DifficultyTuning,
    private carried = INTEGRITY_MAX,
  ) {
    this.restart();
  }

  /** A fresh zone: what was carried in (full by default). */
  restart() {
    this.pips = Math.max(1, Math.min(this.max, Math.round(this.carried)));
    this.invuln = 0;
    this.sinceHit = 0;
    this.lost = 0;
  }

  /** Back to full (after going down). */
  refill() {
    this.pips = this.max;
    this.invuln = 0;
    this.sinceHit = 0;
  }

  get down() {
    return this.pips <= 0;
  }

  /** Take a hit. Returns the pips lost: 0 while invulnerable or already down. */
  hurt(heavy: boolean): number {
    if (this.invuln > 0 || this.pips <= 0) return 0;
    let n = heavy ? this.tune.heavy : this.tune.light;
    // fairness: nothing takes the runner from full to zero in one hit
    if (this.pips >= this.max && n >= this.max) n = this.max - 1;
    if (n > this.pips) n = this.pips;
    this.pips -= n;
    this.lost += n;
    this.sinceHit = 0;
    this.invuln = this.tune.invuln;
    return n;
  }

  /** Give pips back (pickups, scripts). Returns how many were added. */
  heal(n: number): number {
    const before = this.pips;
    this.pips = Math.min(this.max, this.pips + Math.max(0, Math.round(n)));
    return this.pips - before;
  }

  /** Advance one tick. Returns true when a pip came back. */
  tick(dt: number): boolean {
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.pips <= 0 || this.pips >= this.max) return false;
    this.sinceHit += dt;
    if (this.sinceHit < this.tune.regenDelay) return false;
    this.sinceHit = 0;
    this.pips++;
    return true;
  }
}

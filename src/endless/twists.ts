/**
 * Sector twists: one rule that changes a whole sector, from sector 3 on.
 *
 *  - lowGravity: jumps carry further (LevelMeta.gravity; the sections that would break are left out
 *    or laid for it, see SectionKind.not and `lay` in sector.ts).
 *  - night: the light goes, the path stays lit (render/night.ts and TwistView.ts; nothing simulated).
 *  - crumble: the floor behind the runner falls away (LevelBuilder.crumble, CollapseDef.trail).
 *    It punishes a stop, so it waits until sector 5: the first twist met is a gentle one.
 */
import { makeRng } from '../core/math';
import type { TwistId } from './kinds';

/** The first sector that can have one. It always does, so every runner who gets there meets one. */
export const TWIST_FROM = 3;
/** The first sector the floor can crumble in. */
export const CRUMBLE_FROM = 5;
const CHANCE = 2 / 3;
const ALL: readonly TwistId[] = ['lowGravity', 'night', 'crumble'];

/** What the player reads: the label in the HUD, and the line under it when the sector starts. */
export const TWISTS: Record<TwistId, { label: string; sub: string }> = {
  lowGravity: { label: 'Low gravity', sub: 'Float far, jump again in mid-air' },
  night: { label: 'Night', sub: 'Follow the lit path' },
  crumble: { label: 'Crumbling floor', sub: 'Keep moving' },
};

/** Gravity in a low-gravity sector, as a share of the usual. */
export const LOW_GRAVITY = 0.6;

/**
 * Sector `n`'s twist. It is worked out from sector 3 up each time, so "never the same one twice
 * running" (plain sectors between do not count) still depends on the seed and the number alone.
 */
export function twistOf(seed: number, n: number): TwistId | null {
  let last: TwistId | null = null,
    now: TwistId | null = null;
  for (let k = TWIST_FROM; k <= n; k++) {
    const r = makeRng((Math.imul(seed ^ (k * 0x85ebca6b), 0x9e3779b1) >>> 0) % 0x7fffffff);
    r(); // (neighbouring seeds start alike)
    if (k > TWIST_FROM && r() >= CHANCE) {
      now = null;
      continue;
    }
    const pool = ALL.filter((t) => t !== last && (t !== 'crumble' || k >= CRUMBLE_FROM));
    last = now = pool[Math.floor(r() * pool.length)];
  }
  return now;
}

/**
 * Controlled randomness: weighted picks that remember what they picked.
 *
 * A plain weighted pick happily returns the same thing three times running, or the same pair of
 * things over and over. `VarietyPool` keeps a short history and scales each candidate's weight:
 *  - the item picked last is never picked again straight away (unless it is the only choice);
 *  - items used recently are penalised, the more recently the harder;
 *  - a pair (previous → candidate) that has already happened is penalised, so sequences vary;
 *  - an item can ask for a minimum gap (in picks) before it may return.
 *
 * Pure and deterministic: the randomness comes from the seeded rng passed in.
 */

export type Rng = () => number;

export interface PoolEntry<T> {
  value: T;
  weight: number;
  /** Picks that must pass before this item may come back (default 0). */
  minGap?: number;
}

export interface PoolOptions {
  /** How many recent picks are remembered (default 4). */
  memory?: number;
  /** Weight factor for an item used k picks ago: penalty^(memory - k + 1) style decay (default 0.35). */
  recentPenalty?: number;
  /** Weight factor for a pair (previous → candidate) that already happened (default 0.4). */
  pairPenalty?: number;
}

export class VarietyPool<T> {
  readonly history: T[] = [];
  private pairs = new Map<string, number>();
  private memory: number;
  private recentPenalty: number;
  private pairPenalty: number;

  constructor(
    private entries: readonly PoolEntry<T>[],
    private rng: Rng,
    opts: PoolOptions = {},
  ) {
    this.memory = opts.memory ?? 4;
    this.recentPenalty = opts.recentPenalty ?? 0.35;
    this.pairPenalty = opts.pairPenalty ?? 0.4;
  }

  /** The weight a candidate would have now (exposed for tests). */
  weightOf(e: PoolEntry<T>, scale?: (v: T) => number): number {
    let w = Math.max(0, e.weight * (scale ? scale(e.value) : 1));
    if (w === 0) return 0;
    const h = this.history;
    const last = h.length ? h[h.length - 1] : undefined;
    if (last !== undefined && last === e.value) return 0;
    const lastAt = h.lastIndexOf(e.value);
    if (lastAt >= 0) {
      const ago = h.length - lastAt; // 1 = just now
      if (e.minGap && ago <= e.minGap) return 0;
      if (ago <= this.memory) w *= Math.pow(this.recentPenalty, (this.memory - ago + 1) / this.memory);
    }
    if (last !== undefined) {
      const seen = this.pairs.get(key(last, e.value)) ?? 0;
      if (seen) w *= Math.pow(this.pairPenalty, seen);
    }
    return w;
  }

  /**
   * Pick one (optionally among those passing `filter`, with weights multiplied by `scale`).
   * Returns undefined when nothing fits.
   */
  pick(filter?: (v: T) => boolean, scale?: (v: T) => number): T | undefined {
    const cands = filter ? this.entries.filter((e) => filter(e.value)) : this.entries;
    if (!cands.length) return undefined;
    let ws = cands.map((e) => this.weightOf(e, scale));
    let total = ws.reduce((a, b) => a + b, 0);
    if (total <= 0) {
      // everything is on cooldown: fall back to the plain weights, still avoiding a direct repeat
      const last = this.history[this.history.length - 1];
      ws = cands.map((e) =>
        cands.length > 1 && e.value === last ? 0 : Math.max(0, e.weight * (scale ? scale(e.value) : 1)),
      );
      total = ws.reduce((a, b) => a + b, 0);
      if (total <= 0) return undefined;
    }
    let r = this.rng() * total;
    let idx = cands.length - 1;
    for (let i = 0; i < cands.length; i++) {
      r -= ws[i];
      if (r < 0) {
        idx = i;
        break;
      }
    }
    const v = cands[idx].value;
    this.note(v);
    return v;
  }

  /** Record a pick made elsewhere (keeps the history honest). */
  note(v: T) {
    const last = this.history[this.history.length - 1];
    if (last !== undefined) {
      const k = key(last, v);
      this.pairs.set(k, (this.pairs.get(k) ?? 0) + 1);
    }
    this.history.push(v);
  }
}

const key = (a: unknown, b: unknown) => `${String(a)}>${String(b)}`;

/** A smooth seeded 1-D value noise in 0..1 (for density rhythms along the line). */
export function rhythm(seed: number, period: number): (d: number) => number {
  const r = (i: number) => {
    let h = (Math.imul(i, 374761393) + Math.imul(seed, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (d: number) => {
    const x = d / period,
      i = Math.floor(x),
      f = x - i;
    const s = f * f * (3 - 2 * f);
    return r(i) * (1 - s) + r(i + 1) * s;
  };
}

/** Uniform float in [a, b). */
export const range = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
/** One element of a list. */
export const choose = <T>(rng: Rng, list: readonly T[]): T =>
  list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

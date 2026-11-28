/**
 * Destruction behaviours: how a group of props comes apart once one of it breaks.
 *
 * `DestructionCascade` is the tick-side half. It listens to breaks, and when the broken piece
 * belongs to a prop group (props.ts) it schedules the rest of the group by the group's behaviour:
 *
 *   collapse  everything stacked above the broken piece follows it down, bottom to top
 *   topple    the row goes over piece after piece, starting at the one hit and running the way the
 *             player is travelling (like dominoes, at about running pace)
 *   shatter   the break races outward along the row from the piece hit, both ways
 *   scatter   the whole pile goes almost at once
 *   swing     the hit sign's neighbours swing loose and drop a beat later, then theirs
 *   split     nothing else: a clean single cut
 *   burst     the rest of the shrine bursts together a moment later
 *   explode   a charge (an explosive barrel) and what stands round it: when the charge goes, the
 *             rest of its group and everything else in reach (`blast`) goes with it, nearest
 *             first; if a neighbour is broken first, the charge cooks off after a short fuse.
 *             A charge in another charge's reach is set off in turn, so they chain.
 *
 * It is deterministic: it runs on the simulation's tick count, reads only simulation state, and
 * breaks pieces through the simulation's own `cutObject`, so stats, points and events stay in one
 * place. Breaks it causes are reported as smashes (by 'body').
 *
 * `BREAK_PROFILES` is the render-side half: per behaviour, how the pieces should move (spread,
 * spin, a bend before the break, stagger). BreakableView owns the debris motion; these are the
 * parameters the integration hands it (see docs/parallel-development/changes/world-variety.md).
 */
import type { Behaviour, PropGroup } from './props';

/** Ticks per second of the simulation. */
const HZ = 120;

export interface CascadeStep {
  index: number;
  /** Tick at which it breaks. */
  at: number;
  group: number;
}

export interface CascadeDone {
  group: PropGroup;
  /** Pieces that broke in the whole group (the first one included). */
  count: number;
  behaviour: Behaviour;
}

/** Delay rules per behaviour (ticks): `first` before the first follower, then `step` per rank. */
export const CASCADE_TIMING: Record<Behaviour, { first: number; step: number } | null> = {
  collapse: { first: 10, step: 9 },
  topple: { first: 14, step: 20 },
  shatter: { first: 3, step: 4 },
  scatter: { first: 3, step: 2 },
  swing: { first: 22, step: 22 },
  split: null,
  burst: { first: 8, step: 0 },
  explode: { first: 18, step: 2 },
};

/** Ticks a charge takes to cook off when something beside it is broken first. */
export const FUSE_TICKS = 42;

export class DestructionCascade {
  /** Group index of each breakable (-1: not in a group). */
  private groupOf: Int32Array;
  private pending: CascadeStep[] = [];
  private started = new Set<number>();
  private broke = new Map<number, number>();
  private lastTick = -1;
  /** Charges that have gone off, and what each blast reached (breakable → the charge that did it). */
  private blown = new Set<number>();
  private blastBy = new Map<number, number>();

  constructor(
    readonly groups: readonly PropGroup[],
    breakables: number,
  ) {
    this.groupOf = new Int32Array(breakables).fill(-1);
    groups.forEach((g, gi) => {
      for (const m of g.members) if (m >= 0 && m < breakables) this.groupOf[m] = gi;
    });
  }

  /** Group and index of breakable `index` (null: not in a group). */
  groupAt(index: number): { index: number; group: PropGroup } | null {
    const gi = this.groupOf[index] ?? -1;
    return gi < 0 ? null : { index: gi, group: this.groups[gi] };
  }

  /** Pieces still waiting to break. */
  get waiting() {
    return this.pending.length;
  }

  /**
   * A breakable broke at `tick` (by anything, the cascade included). `heading` is the player's
   * travel direction on the ground (xz), which decides which way a row topples.
   */
  onBreak(index: number, tick: number, heading: [number, number]) {
    if (tick < this.lastTick) this.reset(); // the attempt restarted
    this.lastTick = tick;
    const gi = this.groupOf[index] ?? -1;
    if (gi < 0) return;
    this.broke.set(gi, (this.broke.get(gi) ?? 0) + 1);
    const g = this.groups[gi];
    if (g.behaviour === 'explode') {
      this.explode(gi, index, tick);
      return;
    }
    if (this.started.has(gi)) return;
    this.started.add(gi);
    const t = CASCADE_TIMING[g.behaviour];
    if (!t) return;
    const hit = g.members.indexOf(index);
    const n = g.members.length;
    const plan = (rank: number, member: number) =>
      this.pending.push({ index: g.members[member], at: tick + t.first + t.step * (rank - 1), group: gi });
    switch (g.behaviour) {
      case 'collapse':
        // members are listed bottom to top
        for (let k = hit + 1; k < n; k++) plan(k - hit, k);
        break;
      case 'topple': {
        // the row runs along g.dir; it falls the way the runner is going
        const fwd = heading[0] * g.dir[0] + heading[1] * g.dir[1] >= 0 ? 1 : -1;
        for (let k = hit + fwd, r = 1; k >= 0 && k < n; k += fwd, r++) plan(r, k);
        break;
      }
      case 'shatter':
      case 'swing':
        for (let k = 0; k < n; k++) if (k !== hit) plan(Math.abs(k - hit), k);
        break;
      case 'scatter':
        for (let k = 0, r = 1; k < n; k++) if (k !== hit) plan(r++, k);
        break;
      case 'burst':
        for (let k = 0; k < n; k++) if (k !== hit) plan(1, k);
        break;
    }
    this.pending.sort((a, b) => a.at - b.at || a.index - b.index);
  }

  /** An explosive group: the charge is its first member. */
  private explode(gi: number, index: number, tick: number) {
    const g = this.groups[gi];
    const charge = g.members[0];
    if (index !== charge) {
      // a neighbour went first: the charge cooks off
      if (!this.started.has(gi)) {
        this.started.add(gi);
        this.pending.push({ index: charge, at: tick + FUSE_TICKS, group: gi });
        this.pending.sort((a, b) => a.at - b.at || a.index - b.index);
      }
      return;
    }
    if (this.blown.has(gi)) return;
    this.blown.add(gi);
    this.started.add(gi);
    // the fuse (if one was burning) is spent
    this.pending = this.pending.filter((p) => p.index !== charge);
    const t = CASCADE_TIMING.explode!;
    let rank = 0;
    for (const m of [...g.members.slice(1), ...(g.blast ?? [])]) {
      if (m < 0 || m >= this.groupOf.length) continue;
      this.pending.push({ index: m, at: tick + t.first + t.step * rank++, group: gi });
      this.blastBy.set(m, charge);
    }
    this.pending.sort((a, b) => a.at - b.at || a.index - b.index);
  }

  /** Breakables scheduled to break (they show cracks until they do). */
  waitingIndices(): number[] {
    return this.pending.map((p) => p.index);
  }

  /** The charge whose blast is breaking / broke breakable `index` (-1: not a blast). */
  blastSource(index: number): number {
    return this.blastBy.get(index) ?? -1;
  }

  /**
   * Advance to `tick`: break every piece now due (through `breakOne`, which must ignore pieces
   * already broken), and report groups that just finished coming apart.
   */
  tick(tick: number, isBroken: (i: number) => boolean, breakOne: (i: number) => void): CascadeDone[] {
    if (tick < this.lastTick) this.reset(); // the attempt restarted
    this.lastTick = tick;
    const done: CascadeDone[] = [];
    while (this.pending.length && this.pending[0].at <= tick) {
      const s = this.pending.shift()!;
      if (!isBroken(s.index)) breakOne(s.index);
      if (!this.pending.some((p) => p.group === s.group)) {
        const g = this.groups[s.group];
        done.push({ group: g, count: this.broke.get(s.group) ?? 1, behaviour: g.behaviour });
      }
    }
    return done;
  }

  /** Forget everything scheduled (a restart: every piece stands again). */
  reset() {
    this.pending.length = 0;
    this.started.clear();
    this.broke.clear();
    this.blown.clear();
    this.blastBy.clear();
  }

  /** The group a breakable belongs to (for presentation: what kind of break this is). */
  groupFor(index: number): PropGroup | null {
    const gi = this.groupOf[index] ?? -1;
    return gi < 0 ? null : this.groups[gi];
  }
}

/** How pieces of each behaviour should move when they come apart (consumed by the debris view). */
export interface BreakProfile {
  /** Pieces to break into when smashed (the cut itself still splits along the blade). */
  fragments: number;
  /** Outward speed (m/s) and upward kick. */
  spread: number;
  lift: number;
  /** Spin (rad/s). */
  spin: number;
  /** Gravity scale for the pieces (1 = normal, < 1 drifts). */
  gravity: number;
  /** Seconds the whole piece bends or tilts about its base before it lets go (0 = at once). */
  bend: number;
  /** Fraction of the piece's height the bend pivots at. */
  hinge: number;
  /** Fall the way the player travels (topple, collapse). */
  directional: boolean;
}

export const BREAK_PROFILES: Record<Behaviour, BreakProfile> = {
  collapse: {
    fragments: 4,
    spread: 1.2,
    lift: 0.5,
    spin: 2,
    gravity: 1.2,
    bend: 0,
    hinge: 0,
    directional: true,
  },
  topple: {
    fragments: 3,
    spread: 0.6,
    lift: 0.2,
    spin: 1.2,
    gravity: 1,
    bend: 0.35,
    hinge: 0.05,
    directional: true,
  },
  shatter: {
    fragments: 10,
    spread: 3.5,
    lift: 1.2,
    spin: 7,
    gravity: 1,
    bend: 0,
    hinge: 0,
    directional: false,
  },
  scatter: {
    fragments: 5,
    spread: 4.5,
    lift: 2.5,
    spin: 5,
    gravity: 1,
    bend: 0,
    hinge: 0,
    directional: true,
  },
  swing: {
    fragments: 3,
    spread: 0.8,
    lift: 0,
    spin: 2.5,
    gravity: 1,
    bend: 0.25,
    hinge: 1,
    directional: true,
  },
  split: { fragments: 2, spread: 1.5, lift: 0.6, spin: 3, gravity: 1, bend: 0, hinge: 0, directional: false },
  burst: {
    fragments: 8,
    spread: 2.5,
    lift: 1.8,
    spin: 4,
    gravity: 0.4,
    bend: 0,
    hinge: 0,
    directional: false,
  },
  explode: {
    fragments: 6,
    spread: 6.5,
    lift: 3.4,
    spin: 6,
    gravity: 1,
    bend: 0,
    hinge: 0,
    directional: false,
  },
};

/** Seconds a group's full cascade takes, for a hit on member `hit` (for tests and tuning). */
export function cascadeSeconds(g: PropGroup, hit = 0): number {
  const t = CASCADE_TIMING[g.behaviour];
  if (!t) return 0;
  const n = g.members.length;
  if (g.behaviour === 'explode') {
    // hit on the charge: the group and its reach; hit on a neighbour: the fuse first
    const reach = n - 1 + (g.blast?.length ?? 0);
    const boom = reach > 0 ? (t.first + t.step * (reach - 1)) / HZ : 0;
    return hit === 0 ? boom : FUSE_TICKS / HZ + boom;
  }
  const ranks =
    g.behaviour === 'collapse' || g.behaviour === 'topple'
      ? n - 1 - hit
      : g.behaviour === 'burst'
        ? Math.min(1, n - 1)
        : Math.max(hit, n - 1 - hit);
  return ranks <= 0 ? 0 : (t.first + t.step * (ranks - 1)) / HZ;
}

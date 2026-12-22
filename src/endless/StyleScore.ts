/**
 * The style score of an endless run: points for moving well, kept beside the distance.
 *
 * What pays is a move the course made worth doing, never the button on its own: a slide pays for
 * the beam it went under, a jump for the gap it crossed, a wall run only as part of a chain. So a
 * jump or a slide on flat ground earns nothing. Each kind of move also goes stale: doing it again
 * pays less each time, until other moves or a while without it freshen it.
 *
 * The multiplier climbs with varied moves, waits a few seconds, then slips away a little at a time.
 * A fall sends it back to one; the points stay.
 *
 * How this differs from Evolve's gauges: Flow and the Kinetic Chain count raw actions and pickups,
 * and what they give is power (pace, Flux). They reset with the attempt and are never a record.
 * Style only watches: it reads events and changes nothing about how the runner moves, so a run is
 * the same run with or without it. Neither reads the other.
 *
 * Headless and deterministic: it counts simulation ticks and never looks at a clock.
 */
import { SIM_DT } from '../core/loop';
import { clamp, quatRotateInv, v3, type V3 } from '../core/math';
import { bodyCentre, type Entity } from '../entities/Entities';
import { CUT_POINTS, type Simulation } from '../gameplay/Simulation';
import { movementConfig as cfg } from '../movement/movementConfig';
import { MoveState, type RayHit } from '../movement/types';
import type { Risk, StyleMoment } from './kinds';

export const STYLE = {
  maxMult: 5,
  /** A risky sector pays this much more. */
  risky: 1.5,
  /** What a move is worth each time it is repeated, as a share of the time before. */
  stale: 0.6,
  /** Repeats that count at most, and how fast they are forgotten: per other move, and per second. */
  staleMax: 7,
  freshenMove: 0.5,
  freshenSec: 1 / 15,
  /** How far one move raises the multiplier: a change of move, or one of the last two again. */
  rise: 0.5,
  riseAgain: 0.2,
  /** Seconds it holds after a move, then how much of it goes per second. */
  hold: 6,
  fall: 0.12,
  /** A near miss: within this many metres of being killed, at this pace or faster (m/s). */
  near: 0.75,
  nearPace: 6,
  /** The least open air (m) that counts as a long gap. */
  gap: 6,
} as const;

/** Where the run is, asked for as each move pays. */
export interface StylePlace {
  sector: number;
  distance: number;
  risk: Risk;
}

/** One box that kills: an entity, or one part of a turning one. */
interface Lethal {
  e: Entity;
  /** Half its size, and its centre in the entity's own frame. */
  h: V3;
  at: V3;
  /** The body's half extents where the kill counts (the entity's own test shrinks the body). */
  bx: number;
  by: number;
  /** Nearest approach so far (m) while the runner is beside it; Infinity when not. */
  min: number;
  /** Paid, or touched (a shield took it): nothing more from it in this attempt. */
  done: boolean;
}

/** Metres straight down that must be empty to count as a gap. */
const GAP_DEPTH = 12;
/** Ticks between two looks down while airborne. */
const GAP_EVERY = 4;
const half = (s: readonly number[]) => v3(s[0] / 2, s[1] / 2, s[2] / 2);

const _c = v3();
const _d = v3();

export class StyleScore {
  points = 0;
  best: StyleMoment | null = null;
  /** The move that paid last (a new object each time, so a reader can tell two apart). */
  last: StyleMoment | null = null;
  /** How often each kind of move has been made, worn out or not, and the highest multiplier (missions). */
  readonly counts: Record<string, number> = {};
  topMult = 1;
  private heat = 0;
  /** Seconds since a move last paid. */
  private idle = 0;
  private stale = new Map<string, number>();
  private recent: string[] = [];

  private sim: Simulation | null = null;
  private off: (() => void)[] = [];
  private lethals: Lethal[] = [];
  private chain = 0;
  /** The collider being slid under (-1: none), and those that have paid in this attempt. */
  private under = -1;
  private slid = new Set<number>();
  /** Where the runner left the ground, the open air crossed since, and ticks to the next look. */
  /** In the air off a rail, a pad or a bar. */
  private thrown = false;
  private leap: { x: number; z: number } | null = null;
  private open = 0;
  private look = 0;
  private readonly ray: RayHit = { dist: 0, nx: 0, ny: 0, nz: 0, id: -1, wallrun: false };

  constructor(private readonly place: () => StylePlace) {}

  /** The multiplier now, in halves: a figure that moves a tenth at a time is only noise. */
  get mult() {
    return 1 + Math.floor(this.heat * 2 + 1e-6) / 2;
  }

  /**
   * A move paid off. `kind` is what goes stale (moves that feel the same share one), `label` is what
   * the player reads, `base` its worth fresh, at ×1, in a safe sector (30 small … 200 the best).
   */
  award(kind: string, label: string, base: number) {
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
    const { sector, distance, risk } = this.place();
    const worn = this.stale.get(kind) ?? 0;
    const fresh = Math.pow(STYLE.stale, worn);
    // (read before the move lifts it: the first move of a run always pays ×1)
    const pay = base * fresh * this.mult * (risk === 'risky' ? STYLE.risky : 1);
    const points = Math.round(pay / 10) * 10;
    for (const [k, n] of this.stale) if (k !== kind) this.stale.set(k, Math.max(0, n - STYLE.freshenMove));
    this.stale.set(kind, Math.min(STYLE.staleMax, worn + 1));
    // worn out: it pays nothing, says nothing and does not keep the multiplier up
    if (points <= 0) return;
    const again = this.recent.includes(kind);
    this.heat = Math.min(
      STYLE.maxMult - 1,
      this.heat + (again ? STYLE.riseAgain : STYLE.rise) * Math.min(1, fresh),
    );
    this.topMult = Math.max(this.topMult, this.mult);
    this.idle = 0;
    this.recent.push(kind);
    if (this.recent.length > 2) this.recent.shift();
    this.points += points;
    this.last = { label, points, sector, distance: Math.floor(distance) };
    if (!this.best || points > this.best.points) this.best = this.last;
  }

  /** A sector's simulation is ready. Points, multiplier and staleness carry over from the last. */
  enter(sim: Simulation) {
    this.leave();
    this.sim = sim;
    this.lethals = sim.entities.flatMap((e) => lethalBoxes(e));
    this.clearAttempt();
    const mv = sim.player.events;
    this.off.push(
      sim.events.on('death', () => this.fall()),
      mv.on('roll', ({ speed }) => this.award('roll', 'Roll', clamp(speed * 5, 70, 140))),
      mv.on('wallRunStart', () => {
        this.chain++;
        this.leap = null; // the hop to the wall is over: only the leap off it can be a long gap
      }),
      // back on their feet, on the floor or up on a ledge: the chain is whole
      mv.on('land', () => this.touchDown()),
      mv.on('vault', () => this.touchDown()),
      sim.events.on('break', ({ index, by, hit }) => {
        const kind = sim.data.breakables[index].kind;
        const worth = CUT_POINTS[kind] ?? 40;
        // (cuts the runner's abilities make by themselves have no `hit`, and are not theirs to score)
        if (by === 'sword' && hit) {
          const st = sim.player.state;
          const [k, label] =
            st === MoveState.WallRun
              ? ['cut-wall', 'Wall slash']
              : !sim.player.grounded
                ? ['cut-air', 'Air slash']
                : ['cut', 'Clean slash'];
          this.award(k, label, (30 + worth / 2) * (k === 'cut' ? 1 : 1.3));
        } else if (by === 'body' && worth > 15) this.award('smash', 'Smash', 30);
      }),
      // rides pay as themselves: the flight a pad or a bar gives is not a long gap as well
      sim.events.on('signal', ({ kind, entity }) => {
        if (kind === 'grind') this.award('grind', 'Rail grind', 90);
        else if (kind === 'swingOff') this.award('swing', 'Bar swing', 80);
        else if (kind === 'jumppad' && 'to' in entity.def && entity.def.to)
          this.award('bounce', 'Bounce', 50);
        else return;
        this.thrown = true;
      }),
    );
  }

  leave() {
    for (const f of this.off) f();
    this.off.length = 0;
    this.sim = null;
  }

  /** A surge ran its course and never caught the runner. */
  outran() {
    this.award('surge', 'Outran the Fade', 200);
  }

  /** After each simulation tick the runner is alive for. */
  tick() {
    const sim = this.sim;
    if (!sim) return;
    this.idle += SIM_DT;
    if (this.idle > STYLE.hold) this.heat = Math.max(0, this.heat - STYLE.fall * SIM_DT);
    for (const [k, n] of this.stale) if (n > 0) this.stale.set(k, Math.max(0, n - STYLE.freshenSec * SIM_DT));
    this.watchLethals(sim);
    // (where gravity is turned the way down is not the world's: no beams or gaps to read there)
    if (sim.player.framed) {
      this.under = -1;
      this.leap = null;
      return;
    }
    this.watchSlide(sim);
    this.watchGap(sim);
  }

  /** The points stay; everything in hand is lost. */
  private fall() {
    this.heat = 0;
    this.recent.length = 0;
    this.clearAttempt();
  }

  private clearAttempt() {
    this.chain = 0;
    this.under = -1;
    this.slid.clear();
    this.leap = null;
    this.thrown = false;
    for (const l of this.lethals) {
      l.min = Infinity;
      l.done = false;
    }
  }

  private touchDown() {
    const n = this.chain;
    this.chain = 0;
    if (n >= 2) this.award('chain', `Wall chain ×${n}`, 60 * Math.min(n, 6));
    const from = this.leap,
      p = this.sim!.player.pos;
    this.leap = null;
    const thrown = this.thrown;
    this.thrown = false;
    if (!from || thrown || n >= 2 || this.sim!.player.framed) return; // (a chain over a drop is one move, and has paid)
    // out over the edge and back again is no gap: it has to lead somewhere
    const m = Math.min(this.open, Math.hypot(p.x - from.x, p.z - from.z));
    if (m >= STYLE.gap) this.award('gap', 'Long gap', Math.min(200, m * 12));
  }

  private watchLethals(sim: Simulation) {
    const pl = sim.player;
    for (const l of this.lethals) {
      if (l.done) continue;
      // a gate at rest (dark) kills nobody, and neither does one this attempt goes without
      const live = l.e.present && (l.e.warn > 0 || l.e.def.type === 'rotator');
      const gap = live ? this.gapTo(sim, l) : Infinity;
      if (gap <= 0) l.done = true;
      else if (gap < STYLE.near) {
        if (pl.speed >= STYLE.nearPace) l.min = Math.min(l.min, gap);
      } else if (l.min < Infinity && gap > STYLE.near + 0.4) {
        l.done = true;
        this.award('near', 'Near miss', 80 + 60 * (1 - l.min / STYLE.near));
      }
    }
  }

  /** Metres between the runner and being killed by it. */
  private gapTo(sim: Simulation, l: Lethal) {
    const c = bodyCentre(sim.player, _c);
    _d.x = c.x - l.e.p.x;
    _d.y = c.y - l.e.p.y;
    _d.z = c.z - l.e.p.z;
    quatRotateInv(l.e.q, _d, _d);
    return Math.hypot(
      Math.max(0, Math.abs(_d.x - l.at.x) - l.h.x - l.bx),
      Math.max(0, Math.abs(_d.y - l.at.y) - l.h.y - sim.player.height * l.by),
      Math.max(0, Math.abs(_d.z - l.at.z) - l.h.z - l.bx),
    );
  }

  /** Sliding under something too low to run under pays once out the other side. */
  private watchSlide(sim: Simulation) {
    const pl = sim.player;
    // (a slide that runs out under the beam still counts: the runner is crouched, not standing)
    const down = pl.state === MoveState.Slide || (this.under >= 0 && pl.height < cfg.standHeight);
    const r = this.ray;
    const low =
      down &&
      sim.physics.raycast(pl.pos.x, pl.pos.y + 0.5, pl.pos.z, 0, 1, 0, cfg.standHeight - 0.5, r) &&
      !this.slid.has(r.id)
        ? r.id
        : -1;
    if (this.under >= 0 && low !== this.under) {
      this.slid.add(this.under);
      this.award('under', 'Slide under', 60);
    }
    this.under = low;
  }

  /** How much of a leap is over nothing at all. */
  private watchGap(sim: Simulation) {
    const pl = sim.player;
    if (pl.grounded || pl.state === MoveState.WallRun || pl.state === MoveState.Vault) {
      this.leap = null;
      return;
    }
    if (!this.leap) {
      this.leap = { x: pl.pos.x, z: pl.pos.z };
      this.open = 0;
      this.look = 0;
    }
    if (--this.look > 0) return;
    this.look = GAP_EVERY;
    if (!sim.physics.raycast(pl.pos.x, pl.pos.y + 0.5, pl.pos.z, 0, -1, 0, GAP_DEPTH, this.ray))
      this.open += Math.hypot(pl.vel.x, pl.vel.z) * SIM_DT * GAP_EVERY;
  }
}

/** The boxes of `e` that kill, with the same allowance its own test gives the body. */
function lethalBoxes(e: Entity): Lethal[] {
  const d = e.def;
  const box = (h: V3, at: V3, grow: number): Lethal => ({
    e,
    h,
    at,
    bx: cfg.radius * grow,
    by: grow / 2,
    min: Infinity,
    done: false,
  });
  if (d.type === 'hazard') return [box(half(d.s), v3(), 0.55)];
  if (d.type === 'mover' && d.lethal) return [box(half(d.s), v3(), 0.5)];
  if (d.type === 'rotator')
    return d.parts.filter((p) => p.lethal).map((p) => box(half(p.s), v3(p.p[0], p.p[1], p.p[2]), 0.6));
  return [];
}

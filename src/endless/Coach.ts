/**
 * Teaches the moves as they come up. It reads the route ahead, not a clock: just before the first
 * place that needs a move, one short line with its key, gone once the move is made.
 *
 *  - A lesson is given once. Falling at that place without having made the move brings it back once
 *    more. After that, only falling twice at the same kind of place does.
 *  - A move the player has already made by themselves is never explained.
 *  - A lesson is gone once it is out of date (the surge outrun, nothing left to cut), and none shows
 *    while the doors are being chosen but the one about them.
 *  - The sword waits until there is something to cut and running, jumping and sliding are learned.
 *
 * It also says what would have helped after a fall (causes.ts has the words). Display only: nothing
 * here touches the simulation. Headless, so the tests drive it with the autopilot.
 */
import type { Owner } from '../app/stage';
import type { Simulation } from '../gameplay/Simulation';
import { breakableCentre } from '../gameplay/breakables';
import type { LevelData } from '../levels/types';
import { MoveState } from '../movement/types';
import { fallTip } from './causes';
import type { EndlessRun, EndlessSnapshot } from './EndlessRun';

export type Move = 'jump' | 'double' | 'slide' | 'wall' | 'dash' | 'gate' | 'fade' | 'doors' | 'sword';

/** The line for each lesson and the action whose key goes before it ('': none). */
export const LESSONS: Record<Move, { action: string; text: string }> = {
  jump: { action: 'jump', text: 'Jump' },
  double: { action: 'jump', text: 'Jump, then again in mid-air' },
  slide: { action: 'slide', text: 'Hold to slide under' },
  wall: { action: 'jump', text: 'Jump at the wall to run on it, then jump off' },
  dash: { action: 'dash', text: 'Dash for a burst of speed' },
  gate: { action: '', text: 'Wait for the laser to drop' },
  fade: { action: 'sprint', text: 'Sprint away from the Fade' },
  doors: { action: '', text: 'Pick a door. Risky is harder, but wins back a life' },
  sword: { action: 'attack', text: 'Cut what is in your way' },
};
const MOVES = Object.keys(LESSONS) as Move[];

/** A place on the route that needs a move: where to make it, and where it is over (m along). */
export interface Place {
  move: Move;
  at: number;
  end: number;
}

/** The places of a sector, in order, read off the reference line's own actions. */
export function placesOf(data: Pick<LevelData, 'bot' | 'checkpoints'>): Place[] {
  const pts = data.bot;
  // (measured the way WrongWay measures the route, so the metres agree)
  const at: number[] = [];
  let from = data.checkpoints[0].p,
    s = 0;
  for (const { p } of pts) {
    s += Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]);
    at.push(s);
    from = p;
  }
  const acts = pts.map((p) => p.act?.split('+') ?? []);
  const out: Place[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = acts[i],
      next = at[i + 1] ?? at[i] + 10;
    const add = (move: Move, end = next) => out.push({ move, at: at[i], end });
    // (a chain of walls is one place: everything up to where the last kick lands)
    let kick = -1;
    if (a.includes('j')) for (let k = i + 1; k <= i + 3; k++) if (acts[k]?.includes('wj')) kick = k;
    if (kick > 0) {
      while (acts[kick + 1]?.includes('wj') || acts[kick + 2]?.includes('wj')) kick++;
      add('wall', at[kick + 1] ?? at[kick] + 10);
      i = kick;
    } else if (a.includes('jj')) add('double');
    else if (a.includes('d')) add('dash');
    else if (a.includes('j')) add('jump');
    else if (a.includes('g')) add('gate');
    if (a.includes('s')) {
      const up = acts.findIndex((x, k) => k > i && x.includes('u'));
      add('slide', up > 0 ? at[up] : next);
    }
  }
  return out;
}

/** What the runner did since they last stood on something. */
export interface Air {
  jump: boolean;
  double: boolean;
  dash: boolean;
  wall: boolean;
}

/** Seconds a lesson with no place of its own stays up. */
const STAY = 5;
/** … and the least it does, once what it is about has gone by. */
const LEAST = 1.5;
/** Quiet after a fall, while it says what would have helped (s). */
const AFTER_FALL = 1.4;
/** A fall belongs to a place that is over at most this far behind where the runner last stood (m). */
const FALL_BACK = 8;

export class Coach {
  /** The lesson showing now. */
  now: Move | null = null;
  /** What would have helped in the last fall. */
  tip: string | undefined;
  /** The kind of place it was at. */
  at: Move | null = null;
  private readonly known: Set<Move>;
  /** Made at least once since this was built. */
  private readonly made = new Set<Move>();
  private readonly shown = new Set<Move>();
  /** Due once more, after falls. */
  private readonly again = new Set<Move>();
  private readonly retried = new Set<Move>();
  private readonly falls = new Map<Move, number>();
  private places: Place[] = [];
  private next = 0;
  /** How long the lesson has been up (s), and where the place it is for ends (m along). */
  private up = 0;
  private until = 0;
  private rest = 0;
  private along = 0;
  /** Where along the route the runner last had something under them (a long fall drifts on past it). */
  private stood = 0;
  private air: Air = { jump: false, double: false, dash: false, wall: false };
  private sim: Simulation | null = null;
  private run: EndlessRun | null = null;
  private off: (() => void)[] = [];

  /** `known`: lessons already given; `learnt` hears of each new one (to keep it in the save). */
  constructor(
    known: Iterable<string>,
    private readonly learnt: (m: Move) => void = () => {},
  ) {
    const k = new Set(known);
    this.known = new Set(MOVES.filter((m) => k.has(m)));
  }

  enter(sim: Simulation, run: EndlessRun) {
    this.leave();
    this.sim = sim;
    this.run = run;
    this.places = placesOf(sim.data);
    this.next = 0;
    this.along = this.stood = 0;
    this.stand();
    const pe = sim.player.events;
    const did = (key: keyof Air | null, ...moves: Move[]) => {
      if (key) this.air[key] = true;
      for (const m of moves) this.done(m);
    };
    this.off.push(
      pe.on('jump', () => did('jump', 'jump')),
      pe.on('doubleJump', () => did('double', 'double')),
      pe.on('dash', () => did('dash', 'dash')),
      pe.on('slideStart', () => did(null, 'slide')),
      pe.on('wallRunStart', () => (this.air.wall = true)),
      pe.on('wallJump', () => did('jump', 'wall')),
      pe.on('sprintStart', () => did(null, 'fade')),
      pe.on('land', () => this.stand()),
      sim.events.on('sword', () => this.done('sword')),
      sim.events.on('death', (e) => this.fell(e.reason)),
    );
  }
  leave() {
    for (const f of this.off) f();
    this.off.length = 0;
    this.sim = this.run = null;
    this.now = null;
  }

  private stand() {
    this.air = { jump: false, double: false, dash: false, wall: false };
  }
  private done(m: Move) {
    this.made.add(m);
    this.learn(m);
    this.again.delete(m);
    if (this.now === m) this.now = null;
  }
  private learn(m: Move) {
    if (this.known.has(m)) return;
    this.known.add(m);
    this.learnt(m);
  }
  private due(m: Move) {
    return !this.known.has(m) || this.again.has(m);
  }
  private show(m: Move) {
    this.now = m;
    this.up = 0;
    this.shown.add(m);
    this.learn(m);
    this.again.delete(m);
  }

  private fell(reason: string) {
    const from = reason === 'void' ? this.stood : this.along;
    const p = this.places.filter((x) => x.at < from + 4 && x.end > from - FALL_BACK).pop();
    const at = reason === 'fade' ? 'fade' : (p?.move ?? null);
    this.at = at;
    this.tip = fallTip(reason, at, this.air);
    this.now = null;
    this.rest = AFTER_FALL;
    this.stand();
    if (!at) return;
    const n = (this.falls.get(at) ?? 0) + 1;
    this.falls.set(at, n);
    // shown, and still not done: once more. Otherwise it takes a second fall
    const missed = this.shown.has(at) && !this.made.has(at) && !this.retried.has(at);
    if (!missed && n < 2) return;
    if (missed) this.retried.add(at);
    this.again.add(at);
    this.falls.set(at, 0);
  }

  /**
   * Once a frame while the run is on. Sets `now`. `busy`: who has the middle of the screen. A lesson
   * that would not be seen is not given, and its time does not run while something covers it.
   */
  update(dt: number, busy: Owner | null = null) {
    const { sim, run } = this;
    if (!sim || !run || sim.dead || run.over || !sim.stats.started) return;
    this.rest = Math.max(0, this.rest - dt);
    const clear = !busy || busy === 'lesson';
    if (clear || this.now === 'doors') this.up += dt;
    const along = (this.along = run.route.progress.along);
    const pl = sim.player;
    if (pl.grounded || pl.state === MoveState.WallRun) this.stood = along;
    // the first place still to come (back at a checkpoint, some of them are to come again)
    while (this.next > 0 && this.places[this.next - 1].end > along) this.next--;
    while (this.next < this.places.length && this.places[this.next].end <= along) this.next++;
    let p: Place | undefined = this.places[this.next];
    // (one whose moment is past, that needs no lesson, makes way for the one after it)
    if (p && along > p.at + 1 && this.now !== p.move && !this.due(p.move)) p = this.places[this.next + 1];

    const s = run.snapshot();
    if (this.now && this.over(this.now, sim, s)) this.now = null;
    // coming up to the doors there is only the choice (its lesson has its place beside their names)
    if (s.doors) {
      if (!this.now && this.rest <= 0 && this.due('doors')) this.show('doors');
      return;
    }
    // time to read it and still make the move
    const lead = Math.min(30, Math.max(10, pl.speed * 1.8));
    if (
      p &&
      along >= p.at - lead &&
      along < p.at + 1 &&
      this.due(p.move) &&
      this.rest <= 0 &&
      (clear || busy === 'title' || busy === 'praise') &&
      !(this.now && this.placed(this.now))
    ) {
      this.until = p.end;
      return this.show(p.move);
    }
    if (this.now || this.rest > 0 || !clear) return;
    // the rest are not for one place: they wait for an easy stretch of the route
    const free = p ? p.at - along : Infinity;
    if (this.due('fade') && s.surge !== 'calm' && !pl.sprinting && free > 6) return this.show('fade');
    if (free < 28 || !pl.grounded) return;
    if (!this.known.has('jump') || !this.known.has('slide')) return;
    if (this.due('sword') && this.cuttable(sim)) return this.show('sword');
    if (this.due('dash') && pl.speed > 8 && s.distance > 150) this.show('dash');
  }
  /** Is the lesson `m`, showing now, out of date? */
  private over(m: Move, sim: Simulation, s: EndlessSnapshot) {
    if (m === 'doors') return !s.doors || this.up > STAY;
    if (s.doors) return true;
    if (this.placed(m)) return this.along >= this.until;
    if (this.up > STAY) return true;
    if (m === 'fade') return s.surge === 'calm' || sim.player.sprinting;
    return m === 'sword' && this.up > LEAST && !this.cuttable(sim);
  }
  /** Lessons tied to a place on the route (the others end by themselves). */
  private placed(m: Move) {
    return m === 'jump' || m === 'double' || m === 'slide' || m === 'wall' || m === 'gate';
  }
  /** Something to cut is just ahead. */
  private cuttable(sim: Simulation) {
    const pl = sim.player,
      fx = -Math.sin(pl.yaw),
      fz = -Math.cos(pl.yaw);
    return sim.data.breakables.some((b, i) => {
      if (sim.broken[i] || !sim.breakPresent[i]) return false;
      const c = breakableCentre(b),
        dx = c.x - pl.pos.x,
        dz = c.z - pl.pos.z,
        d = Math.hypot(dx, dz);
      return d > 3 && d < 16 && Math.abs(c.y - pl.pos.y) < 3 && (dx * fx + dz * fz) / d > 0.85;
    });
  }
}

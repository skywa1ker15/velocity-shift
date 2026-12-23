/**
 * One endless run: sector after sector until the runner is out of lives.
 *
 *  - Distance is the score: metres made good along the route (never metres run in circles).
 *  - A fall costs a life. Finishing a sector without one gives a life back, up to three.
 *  - A sector ends in two doors, safe and risky (doors.ts). The one the runner goes through decides
 *    how hard the next sector is. Finishing a risky sector gives a life back even after a fall.
 *  - The Fade follows along the route behind the runner, faster every sector. Being caught is a
 *    fall. It never drops far behind, and it comes on faster while the runner stands still (STALK),
 *    so stopping always matters; one who keeps moving is always the faster. After a fall it starts
 *    again from a fair distance, shorter as the run goes on.
 *  - The Fade surges at marks along each sector (more of them later): a warning, a lunge that closes
 *    most of the gap but never catches a moving runner by itself, then a hunt at nearly running
 *    pace. A laser gate or a drawbridge can make anyone wait, so there it holds off, but not for long.
 *    The marks come from the seed, so a route always surges in the same places.
 *  - A set piece has a surge of its own: the Fade closes in as it starts and hunts all the way
 *    through it, close behind but always slower than a sprint.
 *
 * Headless and deterministic: the game drives one in the browser, the tests drive one directly.
 */
import type { EvoCarry } from '../evolution/Evolution';
import type { Simulation } from '../gameplay/Simulation';
import { SIM_DT } from '../core/loop';
import { makeRng } from '../core/math';
import { WrongWay } from './WrongWay';
import { StyleScore } from './StyleScore';
import { buildSector, type Sector } from './sector';
import { doorAt, doorsAhead, type DoorsAhead } from './doors';
import type { Risk, StyleMoment, TwistId } from './kinds';
import { RunStory } from './RunStory';
import { fromPiece, SET_PIECES, toPiece, type SetPiece } from './setpieces';

export const MAX_LIVES = 3;
/** The Fade's distance behind the runner: at the start and at most. */
export const FADE = { start: 46, max: 46 } as const;
/** The most it is ever behind in sector `n` (m): it keeps closer company as the run goes on. */
export const fadeMax = (n: number) => Math.max(34, FADE.max - (n - 1) * 1.5);
/** Its distance after a fall in sector `n` (m): shorter as the run goes on. */
export const fadeRetry = (n: number) => Math.max(20, 42 - (n - 1) * 2);
/** The Fade's pace in sector `n` (m/s along the route). The runner sprints at about 11. */
export const fadePace = (n: number) =>
  Math.min(10, 7.2 + Math.min(6, n - 1) * 0.35 + Math.max(0, n - 7) * 0.1);
/**
 * It scents a runner who stops: slower than `under` m/s for `after` s, it comes on at `stalkPace`
 * until they run again. Hardly in the first sectors, nor where the course itself makes them wait, nor
 * in a set piece, where it is close already.
 */
export const STALK = { under: 4, after: 0.35 } as const;
export const stalkPace = (n: number) => Math.min(20, fadePace(n) + (n - 1) * 1.4);

/** Between surges, nearer than `under` m it comes on at only `by` of its pace: a tired runner who keeps moving gets away. */
export const EASE = { under: 20, by: 0.75 } as const;

/** A surge: seconds of warning, the lunge's pace (m/s) and its longest, and seconds of hunting. */
/** Sector 1's lessons: up to `until` metres it comes close, but waits for a runner still finding the keys. */
export const LEARN = { until: 150, gap: 14 } as const;
export const SURGE = { warn: 1.6, lunge: 34, lungeMax: 5, hunt: 7 } as const;
/** How near the lunge brings the Fade in sector `n` (m), and its pace while it hunts (m/s). */
export const surgeClose = (n: number) => Math.max(12, 28 - (n - 1) * 2);
export const huntPace = (n: number) => Math.min(10.2, 9 + (n - 1) * 0.12);
export const surgeCount = (n: number) => (n < 4 ? 1 : n < 6 ? 2 : 3);
/** At a laser gate or a drawbridge (`reach` m from its start) the Fade stops `gap` m short for up to `seconds`. */
export const GATE_HOLD = { reach: 48, gap: 14, seconds: 5 } as const;
/**
 * The surge of a set piece: it starts `lead` m before the runner leaves the ground, and the sector's
 * other surges keep `before` and `after` m away from it.
 */
export const PIECE_SURGE = {
  lead: { towerFall: 42, trainRoof: 26, longSlide: 24 },
  before: 130,
  after: 45,
} as const;
export type SurgePhase = 'calm' | 'warn' | 'lunge' | 'hunt';

/**
 * 'run': a new route each time. 'daily': the day's route, the same for everyone. 'race': the route of
 * the best recorded run, against its ghost. 'challenge': the route of a run in a link (share/challenge.ts).
 */
export type RunKind = 'run' | 'daily' | 'race' | 'challenge';

/** The day (UTC) as a number, yyyymmdd. */
export const dayKey = (d = new Date()) =>
  d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
/** The day's route. Spread out, so neighbouring days share nothing. */
export const dailySeed = (day: number) => (Math.imul(day ^ 0x5bd1e995, 2654435761) >>> 0) % 0x7fffffff;

/** How many ability levels Evolve carries into the next sector (trimmed from the highest). */
export const EVO_CARRY_CAP = 10;
export function temperCarry(c: EvoCarry, cap = EVO_CARRY_CAP): EvoCarry {
  const levels = { ...c.levels };
  const ids = Object.keys(levels) as (keyof typeof levels)[];
  let total = ids.reduce((n, id) => n + (levels[id] ?? 0), 0);
  while (total > cap) {
    const top = ids.reduce((a, b) => ((levels[b] ?? 0) >= (levels[a] ?? 0) ? b : a));
    levels[top] = (levels[top] ?? 0) - 1;
    total--;
  }
  return { ...c, levels };
}

export interface EndlessSnapshot {
  sector: number;
  distance: number;
  seconds: number;
  lives: number;
  /** Metres between the runner and the Fade. */
  gap: number;
  falls: number;
  kind: RunKind;
  surge: SurgePhase;
  risk: Risk;
  twist: TwistId | null;
  /** Style score, its multiplier now, and the moment that paid best. */
  style: number;
  mult: number;
  bestMoment: StyleMoment | null;
  /** The move that paid last (a new object each time). */
  lastMoment: StyleMoment | null;
  /** What cost each life, in order (death reasons). */
  causes: string[];
  /** Set pieces run through and left behind. */
  setPieces: number;
  /** The two doors, once they are near enough to choose between (null before that). */
  doors?: DoorsAhead | null;
}

export class EndlessRun {
  sector: Sector;
  lives = MAX_LIVES;
  falls = 0;
  causes: string[] = [];
  /** The door this sector was left by, fixed as the runner crosses the finish. */
  door: Risk = 'safe';
  /** The door taken into each sector so far (the first counts as safe). */
  doors: Risk[] = ['safe'];
  /** What happened where, for the end screen. */
  readonly story = new RunStory();
  /** Out of lives. */
  over = false;
  route: WrongWay;
  /** The style score: `score.award(kind, label, base)` pays for a move. */
  readonly score = new StyleScore(() => ({
    sector: this.sector.n,
    distance: this.banked + this.far,
    risk: this.sector.risk,
  }));
  private banked = 0;
  /** The furthest along this sector's route (a fall never takes it back). */
  private far = 0;
  private seconds = 0;
  private fell = false;
  private evo: EvoCarry | null = null;
  private speed = 0;
  /** Seconds the runner has been all but standing still. */
  private stalled = 0;
  private sim: Simulation | null = null;
  private off: (() => void)[] = [];
  /** Where the Fade is, in metres along this sector's route. */
  private fade = -FADE.start;
  private wasDead = false;
  private phase: SurgePhase = 'calm';
  private phaseT = 0;
  /** Where along the sector the Fade surges (m), in order, and the next of them. */
  marks: number[] = [];
  private mark = 0;
  /** The sector's laser gates and drawbridges: where each starts (m along) and the seconds of hold it has left. */
  private gates: { at: number; hold: number }[] = [];
  /** The sector's set piece: which mark is its surge, and where that is over (m along). */
  private piece: { is: SetPiece; mark: number; end: number; done: boolean } | null = null;
  private pieces = 0;

  constructor(
    readonly seed: number,
    readonly kind: RunKind = 'run',
    /** A daily run's day (dayKey). */
    readonly day = 0,
  ) {
    this.sector = buildSector(seed, 1);
    this.route = this.newRoute();
    this.setMarks();
  }

  private setMarks() {
    const n = this.sector.n,
      count = surgeCount(n);
    const r = makeRng((this.seed ^ Math.imul(n, 0x9e3779b1)) >>> 0);
    // one in each equal stretch of the sector's middle: never at its start or on its gate
    // (in the first sector, once its first moves are behind the runner)
    this.marks = Array.from(
      { length: count },
      (_, i) =>
        this.route.length * (n === 1 ? 0.42 + 0.12 * r() : 0.25 + (0.6 * (i + 0.15 + 0.6 * r())) / count),
    );
    this.piece = null;
    const is = this.sector.piece;
    if (is) {
      const from = this.route.alongOf(is.origin),
        end = this.route.alongOf(fromPiece(is, [is.endX, is.endY, is.end])),
        at = from - PIECE_SURGE.lead[is.id];
      // the surge nearest to it becomes its own; the others make room
      const near = this.marks.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
      this.marks = this.marks
        .map((m) =>
          m === near
            ? at
            : m < near
              ? Math.min(m, at - PIECE_SURGE.before)
              : Math.max(m, end + PIECE_SURGE.after),
        )
        .filter((m) => m === at || (m > this.route.length * 0.2 && m < this.route.length * 0.9));
      this.piece = { is, mark: this.marks.indexOf(at), end, done: false };
    }
    const gate = (at: number) => ({ at, hold: GATE_HOLD.seconds });
    this.gates = [
      ...(this.sector.data.encounters ?? [])
        .filter((e) => e.id.includes('lasergate'))
        .map((e) => gate(this.route.alongOf(e.p))),
      // (a drawbridge is waited for too: it stands 26 m into its section)
      ...this.sector.data.entities
        .filter((e) => e.type === 'structure' && !!e.id?.includes('-bridge-'))
        .map((e) => gate(this.route.alongOf((e as { p: [number, number, number] }).p) - 26)),
    ];
    this.mark = 0;
    this.phase = 'calm';
    this.phaseT = 0;
    this.story.enter(this.sector, this.route.alongOf(this.sector.data.finish.p));
  }

  /** Metres the Fade moves this tick, given how far behind it is. */
  private fadeStep(gap: number, along: number): number {
    const n = this.sector.n;
    this.phaseT += SIM_DT;
    const p = this.piece;
    const inPiece = !!p && !p.done && this.mark > p.mark;
    if (p && this.mark === p.mark && along >= this.marks[p.mark]) {
      // (whatever else it was doing)
      this.mark++;
      this.enterPhase('warn');
    } else if (p && this.mark === p.mark && this.phase === 'calm') {
      // waiting for the set piece
    } else if (this.phase === 'calm' && this.mark < this.marks.length && this.far >= this.marks[this.mark]) {
      this.mark++;
      this.enterPhase('warn');
    } else if (this.phase === 'warn' && this.phaseT >= SURGE.warn) this.enterPhase('lunge');
    else if (this.phase === 'lunge' && (gap <= surgeClose(n) || this.phaseT >= SURGE.lungeMax))
      this.enterPhase('hunt');
    else if (this.phase === 'hunt' && this.phaseT >= SURGE.hunt && !inPiece) {
      this.enterPhase('calm');
      this.score.outran();
      this.story.outran(along);
    }
    const gate = this.gates.find((x) => x.hold > 0 && along >= x.at && along < x.at + GATE_HOLD.reach);
    if (gate && gap < GATE_HOLD.gap) {
      gate.hold -= SIM_DT;
      return 0;
    }
    // (a set piece is run at any speed: there it keeps up with the runner, no nearer than a lunge gets)
    if (this.phase === 'lunge' || (inPiece && this.phase === 'hunt' && gap > surgeClose(n)))
      return Math.min(SURGE.lunge * SIM_DT, Math.max(0, gap - surgeClose(n)));
    if (n === 1 && this.phase === 'calm' && this.far < LEARN.until && gap <= LEARN.gap) return 0;
    const pace =
      this.phase === 'hunt'
        ? Math.max(huntPace(n), fadePace(n))
        : fadePace(n) * (gap < EASE.under ? EASE.by : 1);
    return (this.stalled > STALK.after && !gate && !inPiece ? Math.max(pace, stalkPace(n)) : pace) * SIM_DT;
  }
  private enterPhase(p: SurgePhase) {
    this.phase = p;
    this.phaseT = 0;
  }

  private newRoute() {
    const d = this.sector.data;
    return new WrongWay([d.checkpoints[0].p, ...d.bot.map((b) => b.p)]);
  }

  /** The sector's simulation is ready: hand it what the runner carries. */
  enter(sim: Simulation) {
    this.leave();
    this.sim = sim;
    this.door = 'safe';
    sim.director.answersUpgrades = false;
    if (this.evo) sim.evo?.restore(this.evo);
    if (this.sector.n > 1) {
      // straight on through the gate, at the pace the runner came in with
      sim.stats.started = true;
      sim.player.vel.z = this.speed;
    }
    this.off.push(
      sim.events.on('death', (e) => {
        this.falls++;
        this.causes.push(e.reason);
        this.story.fall(this.route.progress.along, e.reason);
        this.fell = true;
        this.lives--;
        if (this.lives <= 0) this.over = true;
      }),
      sim.events.on('finish', () => {
        this.door = doorAt(sim.data.doors, sim.player.pos);
      }),
    );
    // Aegis pulls a runner back from a fall: the Fade must stand back too, or the rescue costs the life
    const evo = sim.evo;
    if (evo)
      this.off.push(
        evo.events.on('aegis', (e) => {
          const { x, y, z } = sim.player.pos;
          if (e.kind !== 'void') return;
          this.fell = true; // (no life lost, but no clean sector either)
          this.regroup([x, y, z]);
        }),
      );
    this.score.enter(sim);
  }

  leave() {
    for (const f of this.off) f();
    this.off.length = 0;
    this.score.leave();
    this.sim = null;
  }

  /** Call straight after each simulation tick. */
  tick() {
    const sim = this.sim;
    if (!sim || this.over || sim.stats.finished) return;
    const pl = sim.player;
    if (sim.dead) {
      this.wasDead = true;
      return;
    }
    this.route.update(SIM_DT, {
      x: pl.pos.x,
      y: pl.pos.y,
      z: pl.pos.z,
      vx: pl.vel.x,
      vz: pl.vel.z,
      suppressed: false,
    });
    const along = this.route.progress.along;
    if (along > this.far) this.far = along;
    this.story.reach(along);
    if (this.wasDead) {
      // back on their feet: the route needs a sample to find them before the Fade counts again
      this.wasDead = false;
      this.regroup();
      return;
    }
    if (!sim.stats.started) return;
    this.score.tick();
    this.stalled = Math.hypot(pl.vel.x, pl.vel.y, pl.vel.z) < STALK.under ? this.stalled + SIM_DT : 0;
    // (from its surge on: before it, another stretch of the course may lie beside it)
    if (this.piece && !this.piece.done && this.mark > this.piece.mark) this.watchPiece(sim, this.piece);
    // (fell in it, or was caught by Aegis and put back before it: the Fade has been moved already)
    if (sim.dead || this.route.progress.along !== along) return;
    // (Surge and Reflex slow the world, and the Fade is part of it)
    const step = this.fadeStep(along - this.fade, along) * (sim.evo?.worldScale ?? 1);
    this.fade = Math.max(this.fade + step, along - fadeMax(this.sector.n));
    if (this.fade >= along) {
      sim.kill('fade');
      if (sim.dead) this.regroup();
      else {
        // (Aegis took it: no life lost, but no clean sector either)
        this.fell = true;
        this.regroup([pl.pos.x, pl.pos.y, pl.pos.z]);
      }
    }
  }

  /** Through the sector's set piece, or off it? */
  private watchPiece(sim: Simulation, p: NonNullable<EndlessRun['piece']>) {
    const at = toPiece(p.is, sim.player.pos),
      pit = p.is.pit;
    if (at.z >= p.is.end && at.y > p.is.endY - 1 && Math.abs(at.x) < 15) {
      p.done = true;
      this.pieces++;
      const { style, pays } = SET_PIECES[p.is.id];
      this.score.award('setpiece', style, pays);
    } else if (pit && at.z > 0 && at.z < p.is.end && at.y < pit.y) sim.kill(pit.cause);
  }

  /** The Fade falls back to a fair distance behind where the runner will stand. */
  private regroup(at = this.sim!.data.checkpoints[this.sim!.checkpoint].p) {
    const from = this.route.place(at);
    this.fade = Math.min(this.fade, from - fadeRetry(this.sector.n));
    this.stalled = 0;
    this.enterPhase('calm'); // a surge ends with the fall it caused
    // sent back before a set piece: its surge comes again with it
    const p = this.piece;
    if (p && !p.done && from < this.marks[p.mark]) this.mark = Math.min(this.mark, p.mark);
  }

  /** The gate is reached: bank the sector and build the next, behind the door taken. */
  next(risk: Risk = this.door) {
    const sim = this.sim;
    if (!sim) return;
    if (this.phase === 'hunt') {
      // through the gate with the Fade still hunting
      this.score.outran();
      this.story.outran(this.far);
    }
    this.banked += this.far;
    this.seconds += sim.runTime;
    this.speed = Math.min(16, Math.hypot(sim.player.vel.x, sim.player.vel.z));
    if (sim.evo) this.evo = temperCarry(sim.evo.carry());
    if (!this.fell || this.sector.risk === 'risky') this.lives = Math.min(MAX_LIVES, this.lives + 1);
    this.fell = false;
    const gap = Math.max(fadeRetry(this.sector.n), this.far - this.fade);
    this.leave();
    this.doors.push(risk);
    this.sector = buildSector(this.seed, this.sector.n + 1, risk);
    this.route = this.newRoute();
    this.setMarks();
    this.far = 0;
    this.fade = -Math.min(fadeMax(this.sector.n), gap);
  }

  /** Metres made good before this sector, and how far along it its gate is. */
  get before() {
    return this.banked;
  }
  get gateAt() {
    return this.route.alongOf(this.sector.data.finish.p);
  }

  /** Where the Fade stands on the route, and the way it is heading. */
  fadePose(out: { x: number; y: number; z: number; yaw: number }) {
    return this.route.pose(this.fade, out);
  }

  snapshot(): EndlessSnapshot {
    const { along } = this.route.progress;
    return {
      sector: this.sector.n,
      distance: Math.floor(this.banked + this.far),
      seconds: this.seconds + (this.sim?.runTime ?? 0),
      lives: Math.max(0, this.lives),
      gap: Math.max(0, along - this.fade),
      falls: this.falls,
      kind: this.kind,
      surge: this.phase,
      risk: this.sector.risk,
      twist: this.sector.twist,
      style: this.score.points,
      mult: this.score.mult,
      bestMoment: this.score.best,
      lastMoment: this.score.last,
      causes: this.causes,
      setPieces: this.pieces,
      doors:
        this.sim && !this.sim.stats.finished ? doorsAhead(this.sim.data.doors, this.sim.player.pos) : null,
    };
  }
}

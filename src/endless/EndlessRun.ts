/**
 * One endless run: sector after sector until the runner is out of lives.
 *
 *  - Distance is the score: metres made good along the route (never metres run in circles).
 *  - A fall costs a life. Finishing a sector without one gives a life back, up to three.
 *  - A sector ends in two doors, safe and risky (doors.ts). The one the runner goes through decides
 *    how hard the next sector is. Finishing a risky sector gives a life back even after a fall.
 *  - The Fade follows along the route behind the runner, faster every sector. Being caught is a
 *    fall. It never drops far behind, so stopping always matters, and after a fall it starts again
 *    from a fair distance.
 *  - The Fade surges at marks along each sector (more of them later): a warning, a lunge that closes
 *    most of the gap but never catches a moving runner by itself, then a hunt at nearly running
 *    pace. A laser gate can make anyone wait, so there it holds off, but not for long.
 *    The marks come from the seed, so a route always surges in the same places.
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

export const MAX_LIVES = 3;
/** The Fade's distance behind the runner: at the start, after a fall, and at most. */
export const FADE = { start: 70, retry: 45, max: 90 } as const;
/** The Fade's pace in sector `n` (m/s along the route). The runner sprints at about 11. */
export const fadePace = (n: number) =>
  Math.min(10, 4.5 + Math.min(9, n - 1) * 0.45 + Math.max(0, n - 10) * 0.12);

/** A surge: seconds of warning, the lunge's pace (m/s) and its longest, and seconds of hunting. */
export const SURGE = { warn: 1.6, lunge: 34, lungeMax: 5, hunt: 7 } as const;
/** How near the lunge brings the Fade in sector `n` (m), and its pace while it hunts (m/s). */
export const surgeClose = (n: number) => Math.max(15, 27 - (n - 1) * 1.2);
export const huntPace = (n: number) => Math.min(9.6, 7 + (n - 1) * 0.28);
export const surgeCount = (n: number) => (n < 3 ? 1 : n < 6 ? 2 : 3);
/** At a laser gate (`reach` m from its start) the Fade stops `gap` m short for up to `seconds`. */
export const GATE_HOLD = { reach: 48, gap: 14, seconds: 5 } as const;
export type SurgePhase = 'calm' | 'warn' | 'lunge' | 'hunt';

/**
 * 'run': a new route each time. 'daily': the day's route, the same for everyone. 'race': the route of
 * the best recorded run, against its ghost.
 */
export type RunKind = 'run' | 'daily' | 'race';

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
  /** The sector's laser gates: where each starts (m along) and the seconds of hold it has left. */
  private gates: { at: number; hold: number }[] = [];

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
    this.marks = Array.from(
      { length: count },
      (_, i) => this.route.length * (0.25 + (0.6 * (i + 0.15 + 0.6 * r())) / count),
    );
    this.gates = (this.sector.data.encounters ?? [])
      .filter((e) => e.id.includes('lasergate'))
      .map((e) => ({ at: this.route.alongOf(e.p), hold: GATE_HOLD.seconds }));
    this.mark = 0;
    this.phase = 'calm';
    this.phaseT = 0;
    this.story.enter(this.sector, this.route.alongOf(this.sector.data.finish.p));
  }

  /** Metres the Fade moves this tick, given how far behind it is. */
  private fadeStep(gap: number, along: number): number {
    const n = this.sector.n;
    this.phaseT += SIM_DT;
    if (this.phase === 'calm' && this.mark < this.marks.length && this.far >= this.marks[this.mark]) {
      this.mark++;
      this.enterPhase('warn');
    } else if (this.phase === 'warn' && this.phaseT >= SURGE.warn) this.enterPhase('lunge');
    else if (this.phase === 'lunge' && (gap <= surgeClose(n) || this.phaseT >= SURGE.lungeMax))
      this.enterPhase('hunt');
    else if (this.phase === 'hunt' && this.phaseT >= SURGE.hunt) {
      this.enterPhase('calm');
      this.score.outran();
      this.story.outran(along);
    }
    if (gap < GATE_HOLD.gap) {
      const g = this.gates.find((x) => x.hold > 0 && along >= x.at && along < x.at + GATE_HOLD.reach);
      if (g) {
        g.hold -= SIM_DT;
        return 0;
      }
    }
    if (this.phase === 'lunge') return Math.min(SURGE.lunge * SIM_DT, Math.max(0, gap - surgeClose(n)));
    return (this.phase === 'hunt' ? Math.max(huntPace(n), fadePace(n)) : fadePace(n)) * SIM_DT;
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
    this.fade = Math.max(this.fade + this.fadeStep(along - this.fade, along), along - FADE.max);
    if (this.fade >= along) {
      sim.kill('fade');
      this.regroup();
    }
  }

  /** The Fade falls back to a fair distance behind where the runner will stand. */
  private regroup() {
    const sim = this.sim!;
    const cp = sim.data.checkpoints[sim.checkpoint];
    this.fade = Math.min(this.fade, this.route.place(cp.p) - FADE.retry);
    this.enterPhase('calm'); // a surge ends with the fall it caused
  }

  /** The gate is reached: bank the sector and build the next, behind the door taken. */
  next(risk: Risk = this.door) {
    const sim = this.sim;
    if (!sim) return;
    if (this.phase === 'hunt') this.score.outran(); // through the gate with the Fade still hunting
    this.banked += this.far;
    this.seconds += sim.runTime;
    this.speed = Math.min(16, Math.hypot(sim.player.vel.x, sim.player.vel.z));
    if (sim.evo) this.evo = temperCarry(sim.evo.carry());
    if (!this.fell || this.sector.risk === 'risky') this.lives = Math.min(MAX_LIVES, this.lives + 1);
    this.fell = false;
    const gap = Math.max(FADE.retry, this.far - this.fade);
    this.leave();
    this.doors.push(risk);
    this.sector = buildSector(this.seed, this.sector.n + 1, risk);
    this.route = this.newRoute();
    this.setMarks();
    this.far = 0;
    this.fade = -Math.min(FADE.max, gap);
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
      doors:
        this.sim && !this.sim.stats.finished ? doorsAhead(this.sim.data.doors, this.sim.player.pos) : null,
    };
  }
}

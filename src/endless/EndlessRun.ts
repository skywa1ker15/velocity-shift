/**
 * One endless run: sector after sector until the runner is out of lives.
 *
 *  - Distance is the score: metres made good along the route (never metres run in circles).
 *  - A fall costs a life. Finishing a sector without one gives a life back, up to three.
 *  - The Fade follows along the route behind the runner, faster every sector. Being caught is a
 *    fall. It never drops far behind, so stopping always matters, and after a fall it starts again
 *    from a fair distance.
 *
 * Headless and deterministic: the game drives one in the browser, the tests drive one directly.
 */
import type { EvoCarry } from '../evolution/Evolution';
import type { Simulation } from '../gameplay/Simulation';
import { SIM_DT } from '../core/loop';
import { WrongWay } from './WrongWay';
import { buildSector, type Sector } from './sector';

export const MAX_LIVES = 3;
/** The Fade's distance behind the runner: at the start, after a fall, and at most. */
export const FADE = { start: 70, retry: 45, max: 90 } as const;
/** The Fade's pace in sector `n` (m/s along the route). The runner sprints at about 11. */
export const fadePace = (n: number) => Math.min(8.5, 4.5 + (n - 1) * 0.45);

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
}

export class EndlessRun {
  sector: Sector;
  lives = MAX_LIVES;
  falls = 0;
  /** Out of lives. */
  over = false;
  route: WrongWay;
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

  constructor(readonly seed: number) {
    this.sector = buildSector(seed, 1);
    this.route = this.newRoute();
  }

  private newRoute() {
    const d = this.sector.data;
    return new WrongWay([d.checkpoints[0].p, ...d.bot.map((b) => b.p)]);
  }

  /** The sector's simulation is ready: hand it what the runner carries. */
  enter(sim: Simulation) {
    this.leave();
    this.sim = sim;
    if (this.evo) sim.evo?.restore(this.evo);
    if (this.sector.n > 1) {
      // straight on through the gate, at the pace the runner came in with
      sim.stats.started = true;
      sim.player.vel.z = this.speed;
    }
    this.off.push(
      sim.events.on('death', () => {
        this.falls++;
        this.fell = true;
        this.lives--;
        if (this.lives <= 0) this.over = true;
      }),
    );
  }

  leave() {
    for (const f of this.off) f();
    this.off.length = 0;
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
    if (this.wasDead) {
      // back on their feet: the route needs a sample to find them before the Fade counts again
      this.wasDead = false;
      this.regroup();
      return;
    }
    if (!sim.stats.started) return;
    this.fade = Math.max(this.fade + fadePace(this.sector.n) * SIM_DT, along - FADE.max);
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
  }

  /** The gate is reached: bank the sector and build the next. */
  next() {
    const sim = this.sim;
    if (!sim) return;
    this.banked += this.far;
    this.seconds += sim.runTime;
    this.speed = Math.min(16, Math.hypot(sim.player.vel.x, sim.player.vel.z));
    if (sim.evo) this.evo = temperCarry(sim.evo.carry());
    if (!this.fell) this.lives = Math.min(MAX_LIVES, this.lives + 1);
    this.fell = false;
    const gap = Math.max(FADE.retry, this.far - this.fade);
    this.leave();
    this.sector = buildSector(this.seed, this.sector.n + 1);
    this.route = this.newRoute();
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
    };
  }
}

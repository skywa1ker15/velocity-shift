/**
 * Help with steering and looking for touch players: a gentle pull along the route ahead.
 *
 * It only ever changes the input (the strafe, the way the view points, how long a slide is held), as a
 * second pair of thumbs would. The simulation never knows, so its rules are the same for everyone. It
 * lets go where the way on is the player's to choose (the two doors, rails and bars), when they are far
 * from the line, and as soon as they steer or look the other way.
 */
import { angleDelta, clamp } from '../core/math';
import { DOORS_SEEN } from '../endless/doors';
import type { Simulation } from '../gameplay/Simulation';
import type { BotPoint } from '../levels/types';
import { MoveState, type InputFrame } from '../movement/types';

export const ASSIST = {
  /** Aim for the point of the line this many seconds of running ahead (m, at least and at most). */
  lead: 0.34,
  leadMin: 2.6,
  leadMax: 6,
  /** The view turns towards the line's direction over this many metres. */
  look: 13,
  /** How fast it turns: per radian off, and at most (rad/s). */
  turn: 3.2,
  turnMax: 1.7,
  /** Off the line by this much (m) the pull starts to fade, and by this much it is gone. */
  near: 6,
  far: 10,
  /** Seconds until it is back in full after the player has looked or steered away. */
  back: 0.7,
} as const;

/** How far behind and ahead of the last place on the line to look for the runner (m). */
const BEHIND = 8,
  AHEAD = 22;

/** The line of a course, measured. */
export class RouteLine {
  private readonly s: number[] = [0];
  /** Where slides start and end (m along). */
  readonly slides: [number, number][] = [];
  along = 0;
  /** How far the runner is from it (m, on the flat). */
  off = 0;

  constructor(private readonly pts: readonly BotPoint[]) {
    let from = -1;
    pts.forEach((q, i) => {
      if (i) this.s.push(this.s[i - 1] + dist(pts[i - 1].p, q.p));
      const act = q.act?.split('+') ?? [];
      if (act.includes('s')) from = this.s[i];
      else if (act.includes('u') && from >= 0) {
        this.slides.push([from, this.s[i]]);
        from = -1;
      }
    });
  }
  get usable() {
    return this.pts.length > 1;
  }

  /** Find the runner on it: near where they last were, or anywhere (`all`). */
  place(x: number, y: number, z: number, all = false) {
    const lo = all ? -Infinity : this.along - BEHIND,
      hi = all ? Infinity : this.along + AHEAD;
    let best = Infinity;
    for (let i = 0; i < this.pts.length - 1; i++) {
      if (this.s[i + 1] < lo || this.s[i] > hi) continue;
      const a = this.pts[i].p,
        b = this.pts[i + 1].p;
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2];
      const k = clamp(
        ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1e-9),
        0,
        1,
      );
      const ex = a[0] + dx * k - x,
        ey = (a[1] + dy * k - y) * 2,
        ez = a[2] + dz * k - z;
      const d = ex * ex + ey * ey + ez * ez;
      if (d >= best) continue;
      best = d;
      this.along = this.s[i] + (this.s[i + 1] - this.s[i]) * k;
      this.off = Math.hypot(ex, ez);
    }
    return Math.sqrt(best);
  }

  /** The point `s` metres along. */
  at(s: number, out: { x: number; y: number; z: number }) {
    let i = 0;
    while (i < this.pts.length - 2 && this.s[i + 1] < s) i++;
    const a = this.pts[i].p,
      b = this.pts[i + 1].p;
    const k = (s - this.s[i]) / (this.s[i + 1] - this.s[i] || 1e-9);
    out.x = a[0] + (b[0] - a[0]) * k;
    out.y = a[1] + (b[1] - a[1]) * k;
    out.z = a[2] + (b[2] - a[2]) * k;
    return out;
  }
}
const dist = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const _p = { x: 0, y: 0, z: 0 };

export class SteerAssist {
  private sim: Simulation | null = null;
  private line: RouteLine | null = null;
  private lost = true;
  /** On a rail or a bar, or in the air since. */
  private carried = false;
  /** 0 … 1: how far each help has come back since the player last overruled it. */
  private lookIn = 1;
  private steerIn = 1;

  /**
   * One tick. Adds to `inp` what helps, and returns how far to turn the view (radians). `looking`: a
   * thumb is on the view now.
   */
  step(inp: InputFrame, sim: Simulation, strength: number, looking: boolean, dt: number): number {
    if (sim !== this.sim) {
      this.sim = sim;
      this.line = new RouteLine([{ p: sim.meta.spawn.p }, ...sim.data.bot]);
      this.lost = true;
      this.carried = false;
    }
    const line = this.line!,
      pl = sim.player;
    if (sim.dead || sim.stats.finished) {
      this.lost = true;
      return 0;
    }
    if (!line.usable || strength <= 0) return 0;
    const near = line.place(pl.pos.x, pl.pos.y, pl.pos.z, this.lost);
    this.lost = near > 25; // (a long way off: look for them everywhere next time)

    // a slide already begun lasts until it is out from under whatever it is for
    if (pl.state === MoveState.Slide && !inp.jumpPressed)
      for (const [a, b] of line.slides) if (line.along > a - 6 && line.along < b) inp.slideHeld = true;

    if (pl.state === MoveState.Rail || pl.state === MoveState.Swing) this.carried = true;
    else if (pl.grounded || pl.state === MoveState.WallRun) this.carried = false;
    const mine = inp.moveX;
    this.lookIn = looking ? 0 : Math.min(1, this.lookIn + dt / ASSIST.back);
    if (this.carried || this.atDoors(sim) || inp.moveZ <= 0) return 0;

    const grip = strength * clamp((ASSIST.far - line.off) / (ASSIST.far - ASSIST.near), 0, 1);
    if (grip <= 0) return 0;
    const sy = Math.sin(inp.yaw),
      cy = Math.cos(inp.yaw);

    // ----- steering: at the point of the line a moment ahead, leaning no further than a thumb could
    if (pl.state !== MoveState.WallRun) {
      const to = this.toward(line, clamp(pl.speed * ASSIST.lead, ASSIST.leadMin, ASSIST.leadMax));
      const right = to.x * cy - to.z * sy,
        ahead = -(to.x * sy + to.z * cy);
      const want = Math.abs(right) < 0.03 ? 0 : clamp(right / Math.max(0.35 * Math.abs(right), ahead), -1, 1);
      const against = mine * want < 0 ? clamp(Math.abs(mine) * 3, 0, 1) : 0;
      this.steerIn = against
        ? Math.min(this.steerIn, 1 - against)
        : Math.min(1, this.steerIn + dt / ASSIST.back);
      const help = want * grip * this.steerIn;
      // with the player it only makes up what is missing; it never adds to a lean that is enough
      inp.moveX =
        mine * help >= 0 ? (Math.abs(mine) > Math.abs(help) ? mine : help) : clamp(mine + help, -1, 1);
    }

    // ----- looking: the way the line runs from here, unhurried
    const to = this.toward(line, ASSIST.look);
    const off = angleDelta(inp.yaw, Math.atan2(-to.x, -to.z));
    if (Math.abs(off) < 0.02) return 0;
    // (a turn to the left is positive, a lean to the left negative)
    const against = mine * off > 0 ? 1 - Math.min(1, Math.abs(mine) * 1.5) : 1;
    const k = grip * this.lookIn * against;
    return clamp(off * ASSIST.turn, -ASSIST.turnMax, ASSIST.turnMax) * k * dt;
  }

  /** From the runner to the line's point `ahead` metres on, in the runner's own frame. */
  private toward(line: RouteLine, ahead: number) {
    const pl = this.sim!.player;
    line.at(line.along + ahead, _p);
    _p.x -= pl.pos.x;
    _p.y -= pl.pos.y;
    _p.z -= pl.pos.z;
    return pl.toLocal(_p, _p);
  }

  /** Close enough to the two doors to choose between them. */
  private atDoors(sim: Simulation) {
    const d = sim.data.doors;
    if (!d) return false;
    const p = sim.player.pos;
    return (d.p[0] - p.x) * d.f[0] + (d.p[2] - p.z) * d.f[1] < DOORS_SEEN && Math.abs(p.y - d.p[1]) < 12
      ? Math.hypot(d.p[0] - p.x, d.p[2] - p.z) < DOORS_SEEN + 10
      : false;
  }
}

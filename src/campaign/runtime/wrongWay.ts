/**
 * Wrong-way detection (progression). Uses the zone's authored route (`LevelData.bot`, the line the
 * reference run follows from the start to the exit, the same one par times are measured on) as the
 * level's progression, not the camera.
 *
 * Each sample (ten a second) it places the runner on the route: the nearest point on the route
 * near where they were last placed (so a route that doubles back on itself, or passes under
 * itself, is never confused), measured with height counting double (floors stacked in a tower stay
 * apart). From that it knows how far along the level they are, the furthest they have been, and
 * which way the route runs where they are.
 *
 * It warns only when ALL of these hold for WARN_AFTER seconds together:
 *   - the runner is moving with purpose (over 3.5 m/s across the ground),
 *   - their travel points back along the route (more than ~120° from its direction),
 *   - they are already well behind the furthest point they reached (8 m), and getting further,
 *   - they are near the route (an off-route detour, a secret, a side room is exploration, not a
 *     wrong turn),
 *   - nothing says otherwise: no fight is on, the level is not shifting zones or paused, and the
 *     level is not of a kind built around free exploration (exploration, puzzle, boss, survival).
 * It clears once they have turned back toward the route's direction for half a second, or are
 * back within 4 m of their furthest point. Once cleared it does not come back for COOLDOWN
 * seconds unless the conditions build up again from zero. Deterministic, no allocation per sample.
 */
type Vec3Tuple = readonly [number, number, number] | [number, number, number];

export const WARN_AFTER = 2.6;
export const COOLDOWN = 4;
const SAMPLE = 0.1;
const MOVING = 3.5;
const BEHIND = 8;
const NEAR_ROUTE = 12;
const BACK_DOT = -0.5;
const CLEAR_DOT = 0.3;
const CLEAR_AFTER = 0.5;
/** How far either side of the last placement the nearest point is searched for (m of route). */
const WINDOW_BACK = 40,
  WINDOW_FWD = 60;

export interface WrongWayInput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Something legitimately takes the runner off the line (a fight, a shift, a scripted moment). */
  suppressed: boolean;
}

export class WrongWay {
  private readonly px: Float64Array;
  private readonly py: Float64Array;
  private readonly pz: Float64Array;
  /** Route length at each point. */
  private readonly s: Float64Array;
  private readonly n: number;
  private t = 0;
  private along = 0;
  private best = 0;
  private wrongT = 0;
  private rightT = 0;
  private cool = 0;
  private lastAlong = 0;
  /** Is the warning showing? */
  active = false;
  /** Heading (radians, world yaw: atan2(-dx, -dz) as the camera's) of the route ahead, for the arrow. */
  heading = 0;

  constructor(route: readonly Vec3Tuple[], finish?: Vec3Tuple) {
    const pts = finish ? [...route, finish] : [...route];
    this.n = pts.length;
    this.px = new Float64Array(this.n);
    this.py = new Float64Array(this.n);
    this.pz = new Float64Array(this.n);
    this.s = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      this.px[i] = pts[i][0];
      this.py[i] = pts[i][1];
      this.pz[i] = pts[i][2];
      if (i > 0)
        this.s[i] =
          this.s[i - 1] +
          Math.hypot(this.px[i] - this.px[i - 1], this.py[i] - this.py[i - 1], this.pz[i] - this.pz[i - 1]);
    }
  }

  get usable() {
    return this.n >= 2 && this.s[this.n - 1] > 20;
  }
  /** How far along the route the runner is, and the furthest reached (tests). */
  get progress() {
    return { along: this.along, best: this.best };
  }

  /** Back to the start (a restart, a respawn at the zone's start). */
  reset() {
    this.t = this.along = this.best = this.wrongT = this.rightT = this.cool = this.lastAlong = 0;
    this.active = false;
  }

  /** Call every frame; it samples on its own clock. Returns whether the warning shows. */
  update(dt: number, p: WrongWayInput): boolean {
    if (!this.usable) return (this.active = false);
    this.cool = Math.max(0, this.cool - dt);
    this.t += dt;
    if (this.t < SAMPLE) return this.active;
    const step = this.t;
    this.t = 0;

    // ----- place the runner on the route, near where they were last placed
    let bestD = Infinity,
      seg = 0,
      segK = 0;
    for (let i = 0; i < this.n - 1; i++) {
      if (this.s[i + 1] < this.along - WINDOW_BACK || this.s[i] > this.along + WINDOW_FWD) continue;
      const ax = this.px[i],
        ay = this.py[i],
        az = this.pz[i];
      const dx = this.px[i + 1] - ax,
        dy = this.py[i + 1] - ay,
        dz = this.pz[i + 1] - az;
      const ll = dx * dx + dy * dy + dz * dz || 1e-9;
      let k = ((p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / ll;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      const ex = ax + dx * k - p.x,
        ey = (ay + dy * k - p.y) * 2,
        ez = az + dz * k - p.z;
      const d = ex * ex + ey * ey + ez * ez;
      if (d < bestD) {
        bestD = d;
        seg = i;
        segK = k;
      }
    }
    // far from everything near the last placement (a respawn at an earlier checkpoint, a long
    // fall): place them on the whole route instead
    if (bestD > 15 * 15) {
      for (let i = 0; i < this.n - 1; i++) {
        const ax = this.px[i],
          ay = this.py[i],
          az = this.pz[i];
        const dx = this.px[i + 1] - ax,
          dy = this.py[i + 1] - ay,
          dz = this.pz[i + 1] - az;
        const ll = dx * dx + dy * dy + dz * dz || 1e-9;
        let k = ((p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / ll;
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        const ex = ax + dx * k - p.x,
          ey = (ay + dy * k - p.y) * 2,
          ez = az + dz * k - p.z;
        const d = ex * ex + ey * ey + ez * ez;
        if (d < bestD) {
          bestD = d;
          seg = i;
          segK = k;
        }
      }
      // a jump back along the route that the runner did not run (a respawn): the line is theirs again
      const at = this.s[seg] + (this.s[seg + 1] - this.s[seg]) * segK;
      if (at < this.along - WINDOW_BACK) this.best = at;
    }
    const dist = Math.sqrt(bestD);
    this.lastAlong = this.along;
    this.along = this.s[seg] + (this.s[seg + 1] - this.s[seg]) * segK;
    if (this.along > this.best) this.best = this.along;
    const tx = this.px[seg + 1] - this.px[seg],
      tz = this.pz[seg + 1] - this.pz[seg];
    const tl = Math.hypot(tx, tz);
    this.heading = Math.atan2(-tx, -tz);

    // ----- the conditions
    const sp = Math.hypot(p.vx, p.vz);
    const dot = tl > 0.01 && sp > 0.01 ? (p.vx * tx + p.vz * tz) / (sp * tl) : 0;
    const losing = this.along < this.lastAlong - 0.05;
    const wrong =
      !p.suppressed &&
      sp > MOVING &&
      tl > 0.01 &&
      dot < BACK_DOT &&
      dist < NEAR_ROUTE &&
      this.best - this.along > BEHIND &&
      losing;
    if (wrong) {
      this.wrongT += step;
      this.rightT = 0;
    } else {
      // it builds up only while it keeps happening: a moment of doubt is not a wrong turn
      this.wrongT = Math.max(0, this.wrongT - step * 2);
      if (dot > CLEAR_DOT || p.suppressed || this.best - this.along < 4) this.rightT += step;
    }
    if (!this.active && this.wrongT >= WARN_AFTER && this.cool <= 0) this.active = true;
    if (this.active && (this.rightT >= CLEAR_AFTER || p.suppressed)) {
      this.active = false;
      this.wrongT = 0;
      this.cool = COOLDOWN;
    }
    return this.active;
  }
}

/** Level kinds whose zones are built to be roamed freely: no wrong-way warning in them. */
export const FREE_ROAM_KINDS = new Set(['exploration', 'puzzle', 'boss', 'survival']);

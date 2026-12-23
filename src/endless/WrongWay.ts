/**
 * Where the runner is on an authored route, and whether they are going the wrong way along it.
 *
 * The route is the line the reference run follows (`LevelData.bot`). Each sample (ten a second)
 * places the runner on it: the nearest point near where they were last placed (so a route that
 * passes under itself is never confused), measured with height counting double. From that it knows
 * how far along they are, the furthest they have been, and which way the route runs there.
 *
 * It warns only when all of these hold for WARN_AFTER seconds together: the runner is moving with
 * purpose (over 3.5 m/s), back along the route (more than ~120° from its direction), near it, and
 * already 8 m behind the furthest point they reached and getting further. It clears once they have
 * turned back for half a second, or are within 4 m of their furthest point, and then stays quiet
 * for COOLDOWN seconds. Deterministic, no allocation per sample.
 */
type Vec3Tuple = readonly [number, number, number] | [number, number, number];

/** (the Fade is some 40 m behind: later than this and it is there before the warning) */
export const WARN_AFTER = 1.2;
export const COOLDOWN = 4;
const SAMPLE = 0.1;
const MOVING = 3.5;
const BEHIND = 5;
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
  /** Something legitimately takes the runner off the line (a shift, a fall, the finish). */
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
  get length() {
    return this.s[this.n - 1];
  }
  /** How far along the route the runner is, and the furthest reached (tests). */
  get progress() {
    return { along: this.along, best: this.best };
  }

  /** How far along the whole route its point nearest to `p` is (changes nothing). */
  alongOf(p: Vec3Tuple): number {
    const { seg, k } = this.nearest(p[0], p[1], p[2], -Infinity, Infinity);
    return this.at(seg, k);
  }

  /** Put the runner at the point of the whole route nearest to `p` (a respawn). Returns how far along that is. */
  place(p: Vec3Tuple): number {
    const { seg, k } = this.nearest(p[0], p[1], p[2], -Infinity, Infinity);
    this.along = this.lastAlong = this.best = this.at(seg, k);
    this.t = this.wrongT = this.rightT = 0;
    this.active = false;
    return this.along;
  }

  private at(seg: number, k: number) {
    return this.s[seg] + (this.s[seg + 1] - this.s[seg]) * k;
  }

  /** The route's point `s` metres along (before its start: straight back from it), and its heading. */
  pose(s: number, out: { x: number; y: number; z: number; yaw: number }) {
    let i = 0;
    while (i < this.n - 2 && this.s[i + 1] < s) i++;
    const len = this.s[i + 1] - this.s[i] || 1e-6;
    const k = Math.min(1, (s - this.s[i]) / len);
    const dx = this.px[i + 1] - this.px[i],
      dz = this.pz[i + 1] - this.pz[i];
    out.x = this.px[i] + dx * k;
    out.y = this.py[i] + (this.py[i + 1] - this.py[i]) * Math.max(0, k);
    out.z = this.pz[i] + dz * k;
    out.yaw = Math.atan2(-dx, -dz);
    return out;
  }

  private readonly near = { d: Infinity, seg: 0, k: 0 };
  /** The nearest point of the route between `from` and `to` metres along it. */
  private nearest(x: number, y: number, z: number, from: number, to: number) {
    const out = this.near;
    out.d = Infinity;
    for (let i = 0; i < this.n - 1; i++) {
      if (this.s[i + 1] < from || this.s[i] > to) continue;
      const ax = this.px[i],
        ay = this.py[i],
        az = this.pz[i];
      const dx = this.px[i + 1] - ax,
        dy = this.py[i + 1] - ay,
        dz = this.pz[i + 1] - az;
      const ll = dx * dx + dy * dy + dz * dz || 1e-9;
      let k = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / ll;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      const ex = ax + dx * k - x,
        ey = (ay + dy * k - y) * 2,
        ez = az + dz * k - z;
      const d = ex * ex + ey * ey + ez * ez;
      if (d < out.d) {
        out.d = d;
        out.seg = i;
        out.k = k;
      }
    }
    return out;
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
    let near = this.nearest(p.x, p.y, p.z, this.along - WINDOW_BACK, this.along + WINDOW_FWD);
    // far from everything near the last placement (a long fall, a shortcut): use the whole route
    if (near.d > 15 * 15) {
      near = this.nearest(p.x, p.y, p.z, -Infinity, Infinity);
      const at = this.at(near.seg, near.k);
      if (at < this.along - WINDOW_BACK) this.best = at;
    }
    const seg = near.seg;
    const dist = Math.sqrt(near.d);
    this.lastAlong = this.along;
    this.along = this.at(seg, near.k);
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

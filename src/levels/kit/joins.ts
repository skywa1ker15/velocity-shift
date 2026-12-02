/**
 * Joins: the short pieces between a zone's bigger ones, so a course section can run into an arena,
 * a room or a shaft and out again. All of them build at the cursor and move it on.
 */
import type { MatId } from '../types';
import { steps } from './parts';
import { nextBend } from './route';
import type { Zone } from './zone';

/** A plain stretch of floor: `len` long, `w` wide. With `cp`, a checkpoint near its start. */
export function lane(zn: Zone, len: number, w = 10, o: { cp?: boolean; mat?: MatId } = {}) {
  // the run winds, in its chapter's own way (overhaul phase 4: kit/route.ts): now and then a
  // sweeping turn or an S-bend before a checkpoint lane, and a climb or a drop
  if (o.cp && zn.turny) {
    const bend = nextBend(zn.route, zn.turnN++, zn.y - zn.ground);
    if (bend.turn) {
      zn.b.plat(zn.x, zn.y, zn.z + 3, Math.max(w, 12), 6);
      // (a checkpoint before a long sweeping turn too, so retries stay short: overhaul phase 4)
      if (bend.radius > 26 && !zn.route.style?.fixed) zn.checkpoint(zn.z + 2);
      zn.pt(0, 0, zn.z + 4);
      zn.z += 6;
      if (bend.sBend) zn.course.sBend(bend.turn, bend.radius, 12);
      else zn.course.turn(bend.turn, bend.radius);
    }
    if (bend.rise) flight(zn, bend.rise, Math.max(8, Math.min(w, 12)));
  }
  const z0 = zn.z;
  zn.b.plat(zn.x, zn.y, z0 + len / 2, w, len, { mat: o.mat ?? 'base' });
  if (o.cp) zn.checkpoint(z0 + Math.min(3, len / 2));
  zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
}

/** Move the lane sideways by `dx` over a square of floor (a dog-leg), keeping the heading. */
export function shift(zn: Zone, dx: number, len = 10, w = 10) {
  const z0 = zn.z;
  const lo = Math.min(0, dx) - w / 2,
    hi = Math.max(0, dx) + w / 2;
  zn.b.plat(zn.x + (lo + hi) / 2, zn.y, z0 + len / 2, hi - lo, len);
  zn.pt(0, 0, z0 + 1.5, undefined, 1.4);
  zn.x += dx;
  zn.pt(0, 0, z0 + len - 1.5, undefined, 1.4);
  zn.z = z0 + len;
}

/** A flight of steps up (rise > 0) or down, with a landing at each end. */
export function flight(zn: Zone, rise: number, w = 8, landing = 4) {
  const n = Math.max(1, Math.round(Math.abs(rise) / 0.3));
  const each = rise / n;
  const z0 = zn.z;
  zn.b.plat(zn.x, zn.y, z0 + landing / 2, w, landing);
  zn.z = z0 + landing;
  steps(zn, n, each, w, 0.7);
  const z1 = zn.z;
  zn.b.plat(zn.x, zn.y, z1 + landing / 2, w, landing);
  zn.pt(0, 0, z1 + landing - 1, undefined, 1.4);
  zn.z = z1 + landing;
}

/**
 * A gap in the floor to jump: the near floor ends, `gap` metres of nothing, then `len` of floor.
 * (For a row of them use the section library's gaps().)
 */
export function hop(zn: Zone, gap = 3.5, len = 8, w = 10) {
  const z0 = zn.z;
  zn.pt(0, 0, z0 - 1.4, 'j', 0.6);
  zn.b.plat(zn.x, zn.y, z0 + gap + len / 2, w, len);
  zn.pt(0, 0, z0 + gap + len - 1);
  zn.z = z0 + gap + len;
}

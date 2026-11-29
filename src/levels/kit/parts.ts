/**
 * Shared construction parts for the level kit: walls with openings, doors of every kind, steps.
 * Everything is authored in a zone's unrolled space (see zone.ts) with axis-aligned boxes that
 * meet at butt joints, so no two colliders share a face.
 */
import type { MatId } from '../types';
import type { Zone } from './zone';

/** An opening in a wall: centre along the wall, width, height (from the wall's foot). */
export interface Opening {
  c: number;
  w: number;
  h: number;
}

export interface WallOpts {
  mat?: MatId;
  wallrun?: boolean;
  /** Give each opening a lintel up to the wall's top (default true). */
  lintel?: boolean;
}

/**
 * A wall running along X at depth `z` (its centre), from x0 to x1, `t` thick, rising `h` from
 * `y0`, with openings cut through it (each given by its centre x).
 */
export function wallX(
  zn: Zone,
  x0: number,
  x1: number,
  z: number,
  y0: number,
  h: number,
  t: number,
  openings: Opening[] = [],
  o: WallOpts = {},
) {
  run(openings, x0, x1, h, o.lintel !== false, (a, b, lo, hi) => {
    const s = zn.b.solid({
      p: [(a + b) / 2, y0 + (lo + hi) / 2, z],
      s: [b - a, hi - lo, t],
      mat: o.mat ?? 'base',
      wallrun: o.wallrun ?? false,
    });
    // a lintel is carried by the piers either side of it
    if (lo > 0) zn.noSupport.add(s);
  });
}

/** The same along Z at `x` (its centre), from z0 to z1 (openings by their centre z). */
export function wallZ(
  zn: Zone,
  x: number,
  z0: number,
  z1: number,
  y0: number,
  h: number,
  t: number,
  openings: Opening[] = [],
  o: WallOpts = {},
) {
  run(openings, z0, z1, h, o.lintel !== false, (a, b, lo, hi) => {
    const s = zn.b.solid({
      p: [x, y0 + (lo + hi) / 2, (a + b) / 2],
      s: [t, hi - lo, b - a],
      mat: o.mat ?? 'base',
      wallrun: o.wallrun ?? false,
    });
    if (lo > 0) zn.noSupport.add(s);
  });
}

/** Split [u0, u1] × [0, h] round the openings: full-height piers between them, lintels over them. */
function run(
  openings: Opening[],
  u0: number,
  u1: number,
  h: number,
  lintel: boolean,
  emit: (a: number, b: number, lo: number, hi: number) => void,
) {
  const ops = openings
    .map((o) => ({ a: Math.max(u0, o.c - o.w / 2), b: Math.min(u1, o.c + o.w / 2), h: o.h }))
    .filter((o) => o.b - o.a > 0.01)
    .sort((p, q) => p.a - q.a);
  let u = u0;
  for (const o of ops) {
    if (o.a - u > 0.01) emit(u, o.a, 0, h);
    if (lintel && h - o.h > 0.05) emit(o.a, o.b, o.h, h);
    u = Math.max(u, o.b);
  }
  if (u1 - u > 0.01) emit(u, u1, 0, h);
}

/** The cracked wall's own opening: the breakable 'wall' is 4 m wide and 3.2 m tall. */
export const CRACK = { w: 4, h: 3.2 };

/**
 * A cracked wall filling a 4 x 3.2 m opening: weathered brick only the blade opens, backed by an
 * unseen blocker that drops away when it breaks. `axis`: the wall's plane is across Z ('z': you
 * pass through it heading ±Z) or across X ('x'). `toward`: +1 or -1, the direction of travel
 * through it along that axis (the brick sits on the near face). Returns the event it fires.
 */
export function crackedWall(zn: Zone, x: number, y: number, z: number, axis: 'x' | 'z', toward: 1 | -1) {
  const b = zn.b;
  // (not an 'open-' event: those are the Trials' glass bypasses, which announce themselves as such)
  const open = 'crack-' + zn.uid('wall');
  if (axis === 'z') {
    b.breakable('wall', x, y, z - toward * 0.12, { ground: y, yaw: toward > 0 ? 0 : Math.PI, fires: open });
    b.entity({
      type: 'mover',
      on: open,
      visible: false,
      s: [CRACK.w, CRACK.h, 0.3],
      path: [
        [x, y + CRACK.h / 2, z + toward * 0.12],
        [x, y - 6, z + toward * 0.12],
      ],
      speed: 40,
      mode: 'once',
    });
  } else {
    // (yaw +PI/2 faces -X: the same convention as the section library's side rooms)
    b.breakable('wall', x - toward * 0.12, y, z, {
      ground: y,
      yaw: (toward * Math.PI) / 2,
      fires: open,
    });
    b.entity({
      type: 'mover',
      on: open,
      visible: false,
      s: [0.3, CRACK.h, CRACK.w],
      path: [
        [x + toward * 0.12, y + CRACK.h / 2, z],
        [x + toward * 0.12, y - 6, z],
      ],
      speed: 40,
      mode: 'once',
    });
  }
  return open;
}

/**
 * A gate in an opening: a barred leaf that stands shut until the level event `event` fires, then
 * rises out of the way. `axis` as for crackedWall.
 */
export function gate(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  axis: 'x' | 'z',
  event: string,
) {
  zn.b.entity({
    type: 'mover',
    on: event,
    s: axis === 'z' ? [w, h, 0.35] : [0.35, h, w],
    path: [
      [x, y + h / 2, z],
      [x, y + h / 2 + h + 0.3, z],
    ],
    speed: 5,
    mode: 'once',
    mat: 'dark',
  });
}

/**
 * Steps up (or down) along +Z from the cursor: `n` treads of `rise` each (at most the step height
 * the runner takes in stride), `run` deep and `w` wide, built as solid blocks down to the lower
 * floor. Moves the cursor to the top (or bottom) and returns the z it ends at.
 */
export function steps(zn: Zone, n: number, rise: number, w: number, run = 0.9, mat: MatId = 'base') {
  const b = zn.b,
    y0 = zn.y,
    z0 = zn.z;
  const lo = Math.min(y0, y0 + rise * n) - 0.5;
  for (let i = 0; i < n; i++) {
    // each tread is a block from under the lower floor up to its own top
    const top = y0 + rise * (i + 1);
    b.solid({ p: [zn.x, (top + lo) / 2, z0 + i * run + run / 2], s: [w, top - lo, run], mat });
  }
  zn.y = y0 + rise * n;
  zn.z = z0 + n * run;
  return zn.z;
}

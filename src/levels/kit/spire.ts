/**
 * The relay spire (Chapter 1, 1-6; usable for any tower climb): the route runs round the outside of
 * a square tower, face after face, on ledges and scaffolding fixed to it, climbing as it goes.
 *
 * A face is a frame: `o` the face's start corner (x, z), `u` the direction along it, `n` the outward
 * normal (both axis-aligned). Everything is placed by (a, out, y): `a` metres along the face, `out`
 * metres out from it, at height y. Pieces carry their own bot waypoints (absolute, via `zn.at`).
 *
 *  - `spireCore`: the tower itself, a solid from the ground to its crown (everything fixed to it is
 *    carried by it), with its windows, string courses and the relay's cable runs;
 *  - `ledge`: a stone ledge (or timber scaffold deck) along a face;
 *  - `climbSteps`: giant steps up a face (scaffold blocks two metres apart);
 *  - `lift`: a service lift running up a face between two ledges;
 *  - `gust`: a timed gust sweeping out across a ledge from the face (shoves the runner off it);
 *  - `dropScaffold`: scaffold planks over a gap that drop away a moment after they are stood on;
 *  - `dishArm`: a relay dish on a rotating arm, carrying the runner across a gap (or round);
 *  - `junction`: an array junction box on the face: cut its breaker to reset it (fires an event).
 *
 * Deterministic: no randomness.
 */
import type { Vec3Tuple } from '../../core/math';
import type { MatId } from '../types';
import { tileRoof, wallLantern } from './halcyon';
import type { Zone } from './zone';

export interface Face {
  o: [number, number];
  u: [number, number];
  n: [number, number];
}

/** The four faces of a square tower of half-width S centred on (cx, cz), walked anticlockwise from above. */
export function faces(S: number, cx = 0, cz = 0): Face[] {
  return [
    { o: [cx - S, cz - S], u: [1, 0], n: [0, -1] },
    { o: [cx + S, cz - S], u: [0, 1], n: [1, 0] },
    { o: [cx + S, cz + S], u: [-1, 0], n: [0, 1] },
    { o: [cx - S, cz + S], u: [0, -1], n: [-1, 0] },
  ];
}

/** A point by (a along, out from the face, y). */
export const at = (f: Face, a: number, out: number, y: number): Vec3Tuple => [
  f.o[0] + f.u[0] * a + f.n[0] * out,
  y,
  f.o[1] + f.u[1] * a + f.n[1] * out,
];

/** An axis-aligned box from a0..a1 along the face, out0..out1 out from it, y0..y1. */
export function faceBox(f: Face, a0: number, a1: number, out0: number, out1: number, y0: number, y1: number) {
  const p0 = at(f, a0, out0, y0),
    p1 = at(f, a1, out1, y1);
  return {
    p: [(p0[0] + p1[0]) / 2, (y0 + y1) / 2, (p0[2] + p1[2]) / 2] as Vec3Tuple,
    s: [Math.abs(p1[0] - p0[0]), y1 - y0, Math.abs(p1[2] - p0[2])] as Vec3Tuple,
  };
}

/** A waypoint by face coordinates. */
export function wp(zn: Zone, f: Face, a: number, out: number, y: number, act?: string, r?: number) {
  const p = at(f, a, out, y);
  zn.at(p[0], p[1], p[2], act, r);
}

/** A checkpoint on a face at (a, out, y), facing along it. */
export function cpAt(zn: Zone, f: Face, a: number, out: number, y: number, w = 3) {
  const p = at(f, a, out, y);
  const along = f.u[0] !== 0;
  zn.b.checkpoint(p[0], y, p[2], Math.atan2(-f.u[0], -f.u[1]), along ? [3, 5, w] : [w, 5, 3]);
}

/** The tower: a solid core from the ground to `top`, with windows, courses, cable runs and lamps. */
export function spireCore(
  zn: Zone,
  S: number,
  top: number,
  o: { cx?: number; cz?: number; from?: number } = {},
) {
  const b = zn.b,
    g = zn.ground;
  const cx = o.cx ?? 0,
    cz = o.cz ?? 0;
  b.solid({ p: [cx, (g + top) / 2, cz], s: [2 * S, top - g, 2 * S], mat: 'base' });
  // string courses every eight metres, slit windows between them, the relay's cable runs
  const from = o.from ?? g;
  for (let y = Math.ceil(from / 8) * 8; y < top; y += 8) {
    b.decor('box', [cx, y, cz], [2 * S + 0.5, 0.4, 2 * S + 0.5], 'dark');
    for (const f of faces(S, cx, cz))
      for (let a = 3; a < 2 * S; a += 5) {
        const p = at(f, a, 0.04, y + 4);
        const along = f.u[0] !== 0;
        b.decor('box', p, along ? [0.9, 2.6, 0.1] : [0.1, 2.6, 0.9], (a + y) % 3 ? 'dark' : 'glass');
      }
  }
  for (const f of faces(S, cx, cz)) {
    const p = at(f, 2 * S - 1.2, 0.12, (from + top) / 2);
    b.decor('box', p, [0.22, top - from, 0.22], 'dark');
  }
}

/** A ledge along a face from a0 to a1, `w` deep, its top at y; a rail on its outer edge. */
export function ledge(
  zn: Zone,
  f: Face,
  a0: number,
  a1: number,
  y: number,
  w = 3,
  o: { mat?: MatId; rail?: boolean; h?: number; parapet?: boolean } = {},
) {
  const b = zn.b;
  const bx = faceBox(f, a0, a1, 0, w, y - (o.h ?? 0.6), y);
  const s = b.solid({ ...bx, mat: o.mat ?? 'alt' });
  zn.noSupport.add(s);
  if (o.parapet) {
    // a balustrade along the outer edge, and behind its rail an unseen guard too high to vault: a
    // fight on a ledge is not decided by a dodge into the void
    // (in short lengths: each is a still mover, and the world's spawners keep clear of movers)
    const n = Math.max(1, Math.ceil((a1 - a0 - 0.1) / 4));
    for (let i = 0; i < n; i++) {
      const u0 = a0 + 0.05 + ((a1 - a0 - 0.1) * i) / n,
        u1 = a0 + 0.05 + ((a1 - a0 - 0.1) * (i + 1)) / n;
      const pp = faceBox(f, u0, u1, w - 0.3, w - 0.02, y, y + 2.6);
      b.entity({ type: 'mover', s: pp.s, path: [pp.p], speed: 1, visible: false });
    }
    const top = faceBox(f, a0, a1, w - 0.32, w, y + 1.0, y + 1.2);
    b.decor('box', top.p, top.s, 'base');
    for (let a = a0 + 0.5; a < a1 - 0.2; a += 0.9) {
      const post = faceBox(f, a - 0.1, a + 0.1, w - 0.26, w - 0.06, y, y + 1);
      b.decor('pillar', post.p, post.s, 'base');
    }
    return s;
  }
  // corbels under it, a rail along its outer edge (posts, a top bar)
  for (let a = a0 + 1; a < a1 - 0.5; a += 3) {
    const c = faceBox(f, a - 0.3, a + 0.3, 0, w * 0.7, y - (o.h ?? 0.6) - 1.1, y - (o.h ?? 0.6));
    b.decor('box', c.p, c.s, 'dark');
  }
  if (o.rail !== false) {
    const r = faceBox(f, a0, a1, w - 0.12, w - 0.04, y + 0.95, y + 1.05);
    b.decor('box', r.p, r.s, 'dark');
    for (let a = a0 + 0.2; a <= a1; a += 2.5) {
      const p = faceBox(f, a - 0.05, a + 0.05, w - 0.13, w - 0.03, y, y + 1);
      b.decor('box', p.p, p.s, 'dark');
    }
  }
  return s;
}

/**
 * Giant steps up a face from (a0, y): `n` blocks each two metres higher, `depth` along the face,
 * `w` out; a run-up of `runup` metres at y first (already laid as ledge by the caller). Waypoints
 * included. Returns the a where the top step ends.
 */
export function climbSteps(
  zn: Zone,
  f: Face,
  a0: number,
  y: number,
  n: number,
  o: { w?: number; depth?: number; last?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 3,
    d = o.depth ?? 5.5;
  let a = a0;
  for (let k = 0; k < n; k++) {
    const top = y + (k + 1) * 2;
    const dd = k === n - 1 ? (o.last ?? d) : d;
    const bx = faceBox(f, a, a + dd, 0, w, y - 0.6, top);
    zn.noSupport.add(b.solid({ ...bx, mat: k % 2 ? 'base' : 'dark' }));
    const lip = faceBox(f, a - 0.02, a + 0.06, 0.4, w - 0.4, top - 0.06, top);
    b.decor('box', lip.p, lip.s, 'accent', { glow: 0.7 });
    wp(zn, f, a - 2.7, w / 2, y + k * 2, 'j', 0.6);
    wp(zn, f, a + 2.2, w / 2, top, undefined, 1.1);
    a += dd;
  }
  return a;
}

/**
 * A service lift on a face at `a`, from y0 up to y1: a platform `w` out from the face riding rails,
 * with a pause at each end. Waypoints: wait for it at the bottom, ride, step off at the top onto
 * the ledge at a + `off` (the side the route goes on). Returns the lift's id.
 */
export function lift(
  zn: Zone,
  f: Face,
  a: number,
  y0: number,
  y1: number,
  o: { w?: number; size?: number; speed?: number; off?: number; phase?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 3,
    s = o.size ?? 5;
  const c0 = at(f, a, w / 2, y0 - 0.3),
    c1 = at(f, a, w / 2, y1 - 0.3);
  const id = zn.uid('lift');
  const along = f.u[0] !== 0;
  b.entity({
    type: 'mover',
    id,
    s: along ? [s, 0.6, w - 0.2] : [w - 0.2, 0.6, s],
    path: [c0, c1],
    speed: o.speed ?? 4,
    pause: 2,
    phase: o.phase,
    mat: 'dark',
  });
  // a stop at the far side of the bay at the bottom (a runner who comes in fast stays aboard)
  const dir = Math.sign(o.off ?? 3);
  const stop = faceBox(f, a + dir * (s / 2 + 0.1), a + dir * (s / 2 + 0.7), 0, w, y0 - 0.6, y0 + 1.8);
  zn.noSupport.add(b.solid({ ...stop, mat: 'dark' }));
  // the rails up the face, the winding gear at the top, its lamp
  for (const e of [-1, 1]) {
    const r = faceBox(
      f,
      a + e * (s / 2 + 0.15) - 0.1,
      a + e * (s / 2 + 0.15) + 0.1,
      0,
      0.3,
      y0 - 0.5,
      y1 + 3,
    );
    b.decor('box', r.p, r.s, 'dark');
  }
  const gear = faceBox(f, a - s / 2 - 0.4, a + s / 2 + 0.4, 0, 1.2, y1 + 3, y1 + 3.6);
  b.decor('box', gear.p, gear.s, 'dark');
  const lamp = at(f, a, 1.3, y1 + 2.6);
  b.decor('box', lamp, [0.3, 0.4, 0.3], 'accent', { glow: 0.9 });
  // the bot: into the bay and wait for the platform, ride, step off at the top
  const off = o.off ?? 3;
  wp(zn, f, a - Math.sign(off) * (s / 2 + 5), w / 2, y0, undefined, 1.2);
  wp(zn, f, a - Math.sign(off) * (s / 2 + 2.8), w / 2, y0, 'w', 0.8);
  wp(zn, f, a, w / 2, y0, 'w', 1.2);
  wp(zn, f, a, w / 2, y1, undefined, 1.4);
  wp(zn, f, a + off, w / 2, y1, undefined, 1.2);
  return id;
}

/**
 * A gust sweeping out across a ledge at `a` from the face (height y, ledge `w` deep): it rests
 * `rest` seconds (its streamers stirring for the last 0.75 s of it), then shoves whoever it catches
 * off the edge. A wind vane on the face shows where it comes from.
 */
export function gust(
  zn: Zone,
  f: Face,
  a: number,
  y: number,
  w: number,
  o: { rest?: number; phase?: number; width?: number } = {},
) {
  const b = zn.b;
  const width = o.width ?? 4;
  const along = f.u[0] !== 0;
  const p0 = at(f, a, 0.4, y + 1.3),
    p1 = at(f, a, w + 2.5, y + 1.3);
  b.entity({
    type: 'mover',
    id: zn.uid('gust'),
    s: along ? [width, 2.4, 0.3] : [0.3, 2.4, width],
    path: [p0, p1],
    speed: 9,
    rest: o.rest ?? 2.6,
    phase: o.phase,
    ghost: true,
    telegraph: true,
    mat: 'glass',
    surge: { push: 10 },
  });
  // the vent it blows from: a grille in the face, pennants either side
  const v = faceBox(f, a - width / 2, a + width / 2, 0, 0.12, y + 0.4, y + 2.6);
  b.decor('box', v.p, v.s, 'dark');
  for (const e of [-1, 1]) {
    const pole = at(f, a + e * (width / 2 + 0.4), 0.3, y + 1.6);
    b.decor('box', pole, [0.08, 3.2, 0.08], 'dark');
    const pen = at(f, a + e * (width / 2 + 0.4), 0.9, y + 2.9);
    b.decor('box', pen, along ? [0.06, 0.4, 1.1] : [1.1, 0.4, 0.06], 'accent', { glow: 0.3 });
  }
}

/** Scaffold planks across a gap from a0, `n` of them `len` long, that drop a moment after they are stood on. */
export function dropScaffold(
  zn: Zone,
  f: Face,
  a0: number,
  y: number,
  n: number,
  o: { w?: number; len?: number; delay?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 2.6,
    len = o.len ?? 3.2;
  for (let k = 0; k < n; k++) {
    const bx = faceBox(f, a0 + k * len + 0.06, a0 + (k + 1) * len - 0.06, 0.2, w, y - 0.25, y);
    b.entity({ type: 'collapse', p: bx.p, s: bx.s, delay: o.delay ?? 0.8, mat: 'alt' });
    // the scaffold poles and braces under each (decoration)
    const pole = faceBox(
      f,
      a0 + k * len + len / 2 - 0.06,
      a0 + k * len + len / 2 + 0.06,
      w - 0.2,
      w - 0.08,
      y - 3.2,
      y - 0.3,
    );
    b.decor('box', pole.p, pole.s, 'dark');
  }
  return a0 + n * len;
}

/**
 * A relay dish on a rotating arm: the pivot at `mast` (x, y, z: the deck's top height), a deck `r`
 * long turning at `speed` rad/s (from `phase`), `w` wide; behind the pivot, short of it, the dish
 * and its counterweight (so nothing but the deck sweeps the wide circle). Riders are carried.
 */
export function dishArm(
  zn: Zone,
  mast: Vec3Tuple,
  r: number,
  o: { speed?: number; phase?: number; w?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 2.4;
  const id = zn.uid('dish');
  const parts: { p: Vec3Tuple; s: Vec3Tuple; mat?: MatId }[] = [
    { p: [r / 2 + 0.6, -0.25, 0], s: [r, 0.5, w], mat: 'alt' },
    { p: [0, -0.35, 0], s: [1.6, 0.7, 1.6], mat: 'dark' },
    // behind the pivot: the dish standing up, its feed arm, the counterweight
    { p: [-1.8, 1.2, 0], s: [0.4, 3, 3.4], mat: 'base' },
    { p: [-2.05, 1.2, 0], s: [0.2, 2.1, 2.3], mat: 'glass' },
    { p: [-1, 2.2, 0], s: [1.6, 0.2, 0.2], mat: 'dark' },
    { p: [-1.2, -0.9, 0], s: [1.4, 1, 1.4], mat: 'dark' },
  ];
  b.entity({ type: 'rotator', id, p: mast, axis: [0, 1, 0], speed: o.speed ?? 0.45, phase: o.phase, parts });
  // the mast under the pivot, down past the deck's sweep
  b.decor('box', [mast[0], mast[1] - 4, mast[2]], [0.8, 6, 0.8], 'dark');
  b.decor('box', [mast[0], mast[1] - 7.2, mast[2]], [1.4, 0.5, 1.4], 'dark');
  return id;
}

/** A relay dish standing fixed on its own bracket (decoration): `face` the yaw it looks along. */
export function dish(zn: Zone, x: number, y: number, z: number, yaw: number, size = 4) {
  const b = zn.b;
  b.decor('box', [x, y - size * 0.6, z], [0.4, size * 1.2, 0.4], 'dark');
  b.decor('orb', [x, y, z], [size, size, size * 0.35], 'base', { r: [0, yaw, 0] });
  b.decor(
    'orb',
    [x - Math.sin(yaw) * 0.12, y, z - Math.cos(yaw) * 0.12],
    [size * 0.8, size * 0.8, size * 0.2],
    'glass',
    { r: [0, yaw, 0] },
  );
  b.decor(
    'box',
    [x - Math.sin(yaw) * size * 0.4, y, z - Math.cos(yaw) * size * 0.4],
    [0.16, 0.16, size * 0.8],
    'dark',
    { r: [0, yaw, 0] },
  );
}

/**
 * An array junction on the face at `a`, height y: a cabinet with its breaker (a breakable that
 * fires `event` when cut) and the cables feeding up to the array. Returns where to stand to cut it.
 */
export function junction(zn: Zone, f: Face, a: number, y: number, event: string) {
  const b = zn.b;
  const cab = faceBox(f, a - 1, a + 1, 0, 0.6, y, y + 2.4);
  b.decor('box', cab.p, cab.s, 'dark');
  const lamp = at(f, a, 0.65, y + 2.6);
  b.decor('box', lamp, [0.3, 0.3, 0.3], 'accent', { glow: 1 });
  const p = at(f, a, 0.75, y);
  const along = f.u[0] !== 0;
  b.breakable('seal', p[0], p[1], p[2], { id: event, fires: event, yaw: along ? 0 : Math.PI / 2 });
  for (const e of [-0.6, 0.6]) {
    const c = faceBox(f, a + e - 0.06, a + e + 0.06, 0.05, 0.17, y + 2.4, y + 10);
    b.decor('box', c.p, c.s, 'dark');
  }
  return at(f, a, 2.2, y);
}

/** A maintenance hut on a ledge: a timber box with a tiled roof, a lamp, a door; decoration. */
export function hut(zn: Zone, f: Face, a: number, y: number, w = 2.6) {
  const b = zn.b;
  const bx = faceBox(f, a - 1.6, a + 1.6, 0, w, y, y + 2.6);
  b.decor('box', bx.p, bx.s, 'alt');
  tileRoof(zn, bx.p[0], y + 2.6, bx.p[2], bx.s[0] + 0.3, bx.s[2] + 0.3, f.u[0] !== 0 ? 'x' : 'z');
  const d = at(f, a, w + 0.02, y + 1.1);
  b.decor('box', d, f.u[0] !== 0 ? [0.9, 2, 0.06] : [0.06, 2, 0.9], 'dark');
  const l = at(f, a + 1, w, y + 2.2);
  wallLantern(zn, l[0], l[1], l[2], 1);
}

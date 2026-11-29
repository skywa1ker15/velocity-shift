/**
 * ch1b: the Tower archive (1-9 The Long Stair): a hollow tower lined with a century of delivery
 * ledgers, and what moves in it.
 *
 *  - `towerWell`: a square well, walls with openings at any height (doors onto landings, slit
 *    windows), ledger shelving up its inner faces, gold shafts of light from the slits, the tower
 *    rising on above the part that is played.
 *  - `stairFlight` / `landing`: the spiral stair, flight by flight along the walls (a sloped run
 *    with treads and a balustrade on its open side), corner landings corbelled from the walls.
 *  - `slidingStack`: a ledger stack on rails: a rigid shelving block that slides out and back on a
 *    cycle. It is a platform to ride, and closing against another it crushes what is between.
 *  - `ledgerBlock`: a fixed stack (collider and shelving dressing).
 *  - `readingDesk`, `lectern`, `lamp`: the reading rooms' furniture.
 *  - `liftCar`: the lift car stuck in its shaft: a cab with a hatch in its roof and a door.
 *
 * Everything is authored in a zone's unrolled space at absolute positions. Deterministic: patterns
 * come from the arguments, never from a random source. Material roles in `halcyonArchive`:
 * base = dark sandstone, alt = ledger leather and timber, dark = shelving and iron, accent = lamp
 * gold, glass = the light shafts.
 */
import type { Vec3Tuple } from '../../core/math';
import type { MatId, StructureDef } from '../types';
import { beam, railing } from './machinery';
import type { Zone } from './zone';

export type Side = 's' | 'n' | 'l' | 'r';

/** An opening in a tower wall: centre along the wall (from the tower's centre), bottom, size. */
export interface Hole {
  side: Side;
  at: number;
  y: number;
  w: number;
  h: number;
  /** A slit window (lit, a shaft of light falls from it). */
  slit?: boolean;
}

export interface TowerOpts {
  /** Inner size of the well (square), the height of the played walls, their thickness. */
  W: number;
  H: number;
  t?: number;
  /** How much further the tower rises above the played walls, as dressing (default 30). */
  above?: number;
  /** A floor across the well's foot (default true). */
  floor?: boolean;
  holes?: Hole[];
  /** Shelving up to this height above the foot (default H). */
  shelves?: number;
  /** Where the light falls to (from the tower's centre; default the middle of the floor). */
  light?: [number, number, number];
}

export interface Tower {
  /** Centre of the well, height of its foot. */
  x: number;
  z: number;
  y: number;
  /** Half the inner size, the wall thickness. */
  h: number;
  t: number;
  H: number;
  /** A point from the tower's centre (x across, z along, up from its foot). */
  at(x: number, z: number, up?: number): Vec3Tuple;
}

/**
 * A wall along X (at depth z) or along Z (at x), from u0 to u1, rising H from y0, with rectangular
 * holes (u centre, bottom, width, height). Built as a grid of solid cells round the holes; cells
 * above the foot are carried by the ones below (no supports are put under them).
 */
export function holedWall(
  zn: Zone,
  axis: 'x' | 'z',
  c: number,
  u0: number,
  u1: number,
  y0: number,
  H: number,
  t: number,
  holes: { u: number; y: number; w: number; h: number }[],
  mat: MatId = 'base',
) {
  const us = [u0, u1],
    ys = [0, H];
  for (const h of holes) {
    us.push(Math.max(u0, Math.min(u1, h.u - h.w / 2)), Math.max(u0, Math.min(u1, h.u + h.w / 2)));
    ys.push(Math.max(0, Math.min(H, h.y)), Math.max(0, Math.min(H, h.y + h.h)));
  }
  const su = [...new Set(us.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const sy = [...new Set(ys.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const inHole = (u: number, y: number) =>
    holes.some((h) => u > h.u - h.w / 2 && u < h.u + h.w / 2 && y > h.y && y < h.y + h.h);
  for (let j = 0; j + 1 < sy.length; j++) {
    const ya = sy[j],
      yb = sy[j + 1];
    if (yb - ya < 0.01) continue;
    let run = -1;
    const flush = (end: number) => {
      if (run < 0) return;
      const a = su[run],
        b = su[end];
      if (b - a > 0.01) {
        const s = zn.b.solid({
          p: axis === 'x' ? [(a + b) / 2, y0 + (ya + yb) / 2, c] : [c, y0 + (ya + yb) / 2, (a + b) / 2],
          s: axis === 'x' ? [b - a, yb - ya, t] : [t, yb - ya, b - a],
          mat,
        });
        if (ya > 0) zn.noSupport.add(s);
      }
      run = -1;
    };
    for (let i = 0; i + 1 < su.length; i++) {
      const um = (su[i] + su[i + 1]) / 2,
        ym = (ya + yb) / 2;
      if (inHole(um, ym)) flush(i);
      else if (run < 0) run = i;
    }
    flush(su.length - 1);
  }
}

/** A hollow tower's well, built at the cursor: its south wall's outer face at the cursor's z. */
export function towerWell(zn: Zone, o: TowerOpts): Tower {
  const b = zn.b;
  const W = o.W,
    h = W / 2,
    t = o.t ?? 1.2,
    H = o.H;
  const x = zn.x,
    y = zn.y,
    z = zn.z + t + h;
  const at = (px: number, pz: number, up = 0): Vec3Tuple => [x + px, y + up, z + pz];
  if (o.floor !== false) b.plat(x, y, z, W + 2 * t, W + 2 * t, { h: 1, mat: 'base' });
  const holes = o.holes ?? [];
  const of = (s: Side) => holes.filter((q) => q.side === s).map((q) => ({ u: q.at, y: q.y, w: q.w, h: q.h }));
  const shift = (s: Side, u: number) => (s === 's' || s === 'n' ? x + u : z + u);
  const H2 = (s: Side) => of(s).map((q) => ({ ...q, u: shift(s, q.u) }));
  holedWall(zn, 'x', z - h - t / 2, x - h - t, x + h + t, y, H, t, H2('s'));
  holedWall(zn, 'x', z + h + t / 2, x - h - t, x + h + t, y, H, t, H2('n'));
  holedWall(zn, 'z', x - h - t / 2, z - h, z + h, y, H, t, H2('r'));
  holedWall(zn, 'z', x + h + t / 2, z - h, z + h, y, H, t, H2('l'));

  // the tower rising on: plain shaft with string courses, a few slits, its crown far above
  const above = o.above ?? 30;
  for (const [s, cx, cz, sx, sz] of [
    ['s', x, z - h - t / 2, W + 2 * t, t],
    ['n', x, z + h + t / 2, W + 2 * t, t],
    ['r', x - h - t / 2, z, t, W],
    ['l', x + h + t / 2, z, t, W],
  ] as const) {
    b.decor('box', [cx, y + H + above / 2, cz], [sx, above, sz], 'base');
    void s;
    for (let k = 1; k <= 3; k++)
      b.decor('box', [cx, y + H + (k * above) / 4, cz], [sx + 0.5, 0.35, sz + 0.5], 'dark');
  }
  b.decor('box', [x, y + H + above + 0.5, z], [W + 2 * t + 1.2, 1, W + 2 * t + 1.2], 'dark');
  // outside: buttresses up the corners
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor(
        'box',
        [x + sx * (h + t + 0.4), y + (H + above) / 2, z + sz * (h + t + 0.4)],
        [1.4, H + above, 1.4],
        'base',
      );

  // shelving up the inner faces, between the openings
  const top = Math.min(H, o.shelves ?? H);
  for (const s of ['s', 'n', 'l', 'r'] as Side[]) {
    const along = s === 's' || s === 'n';
    const sg = s === 'n' || s === 'l' ? 1 : -1;
    const face = (along ? z : x) + sg * (h - 0.25);
    const bays = Math.floor(W / 2.4);
    for (let k = 0; k < bays; k++) {
      const u = -h + (k + 0.5) * (W / bays);
      for (let tier = 0; tier * 2.6 + 2.4 <= top; tier++) {
        const yb = tier * 2.6;
        const blocked = holes.some(
          (q) => q.side === s && Math.abs(q.at - u) < q.w / 2 + 1.1 && yb + 2.6 > q.y && yb < q.y + q.h,
        );
        if (blocked) continue;
        shelfBay(
          zn,
          along ? 'x' : 'z',
          along ? x + u : face,
          along ? face : z + u,
          y + yb,
          W / bays - 0.15,
          sg,
          k * 3 + tier,
        );
      }
    }
  }
  // the slits and the light that falls from them
  const fall = o.light ?? [0, 0, 0];
  for (const q of holes) {
    if (!q.slit) continue;
    const along = q.side === 's' || q.side === 'n';
    const sg = q.side === 'n' || q.side === 'l' ? 1 : -1;
    const wx = along ? x + q.at : x + sg * (h + t / 2),
      wz = along ? z + sg * (h + t / 2) : z + q.at;
    const wy = y + q.y + q.h / 2;
    b.decor('box', [wx, wy, wz], along ? [q.w, q.h, 0.1] : [0.1, q.h, q.w], 'glass', { glow: 1 });
    const end: Vec3Tuple = [
      x + fall[0] + (along ? q.at * 0.3 : 0),
      y + fall[1] + 0.05,
      z + fall[2] + (along ? 0 : q.at * 0.3),
    ];
    beam(
      zn,
      [wx - (along ? 0 : sg * 0.6), wy, wz - (along ? sg * 0.6 : 0)],
      end,
      q.w * 0.9,
      0.06,
      'glass',
      0.22,
    );
    b.decor('box', [end[0], end[1], end[2]], [q.w * 1.6, 0.02, q.w * 1.6], 'glass', { glow: 0.35 });
  }
  zn.z = z + h + t;
  return { x, z, y, h, t, H, at };
}

/** One bay of ledger shelving against a wall: uprights, shelves, rows of ledger spines. */
function shelfBay(
  zn: Zone,
  axis: 'x' | 'z',
  x: number,
  z: number,
  y: number,
  w: number,
  out: number,
  k: number,
) {
  const b = zn.b;
  const D = 0.5;
  // (axis: the wall runs along x or z; `out` is the side of the wall the room is on, inverted)
  const P = (u: number, up: number, d: number): Vec3Tuple =>
    axis === 'x' ? [x + u, y + up, z - out * d] : [x - out * d, y + up, z + u];
  const S = (su: number, sy: number, sd: number): Vec3Tuple => (axis === 'x' ? [su, sy, sd] : [sd, sy, su]);
  for (const e of [-1, 1]) b.decor('box', P((e * w) / 2, 1.25, D / 2), S(0.08, 2.5, D), 'dark');
  const mats: MatId[] = ['alt', 'base', 'dark', 'alt', 'accent'];
  for (let r = 0; r < 4; r++) {
    const sy = 0.12 + r * 0.6;
    b.decor('box', P(0, sy, D / 2), S(w, 0.05, D), 'dark');
    // a row of spines in two or three runs of different heights and depths
    const runs = 2 + ((k + r) % 2);
    for (let q = 0; q < runs; q++) {
      const uw = (w - 0.1) / runs;
      const u = -w / 2 + 0.05 + uw * (q + 0.5);
      const hgt = 0.36 + ((k * 5 + r * 3 + q * 7) % 4) * 0.04;
      const m = mats[(k + r * 2 + q) % mats.length];
      b.decor(
        'box',
        P(u, sy + 0.03 + hgt / 2, D / 2 + 0.02 * ((q + r) % 2)),
        S(uw - 0.04, hgt, D - 0.12),
        m,
        m === 'accent' ? { glow: 0.05 } : {},
      );
    }
  }
  b.decor('box', P(0, 2.5, D / 2), S(w + 0.06, 0.08, D + 0.06), 'dark');
}

/**
 * A flight of the stair: a sloped run from `a` to `b` (points on its walking surface, along one
 * axis), `w` wide, treads every 0.62 m, a balustrade along its open side (`open`: +1 or -1 across
 * the flight). Returns the ramp.
 */
export function stairFlight(
  zn: Zone,
  a: Vec3Tuple,
  b2: Vec3Tuple,
  w: number,
  open: 1 | -1,
  mat: MatId = 'alt',
  /** The floor under its low end: where it comes down to within a body's height of it, it is built solid. */
  floor?: number,
) {
  const B = zn.b;
  B.ramp(a, b2, w, { h: 0.5, mat });
  const alongX = Math.abs(b2[0] - a[0]) > Math.abs(b2[2] - a[2]);
  const len = Math.hypot(b2[0] - a[0], b2[2] - a[2]);
  if (floor !== undefined) {
    // solid steps under its low end (nothing can get wedged beneath a flight that meets a floor)
    const lo = a[1] < b2[1] ? a : b2,
      hi = a[1] < b2[1] ? b2 : a;
    const rise = hi[1] - lo[1];
    const seg = 1.2;
    for (let d = seg; d < len; d += seg) {
      const top = lo[1] + (rise * (d - seg)) / len - 0.55;
      if (top - floor > 2.4) break;
      if (top - floor < 0.25) continue;
      const f = (d - seg / 2) / len;
      const cx = lo[0] + (hi[0] - lo[0]) * f,
        cz = lo[2] + (hi[2] - lo[2]) * f;
      B.solid({
        p: [cx, (floor + top) / 2, cz],
        s: alongX ? [seg, top - floor, w - 0.1] : [w - 0.1, top - floor, seg],
        mat: 'base',
      });
    }
  }
  const n = Math.max(2, Math.floor(len / 0.62));
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const p: Vec3Tuple = [
      a[0] + (b2[0] - a[0]) * f,
      a[1] + (b2[1] - a[1]) * f + 0.03,
      a[2] + (b2[2] - a[2]) * f,
    ];
    B.decor('box', p, alongX ? [0.06, 0.05, w - 0.2] : [w - 0.2, 0.05, 0.06], 'dark');
  }
  // the balustrade on the open side, and the string under it
  const ox = alongX ? 0 : open * (w / 2 - 0.08),
    oz = alongX ? open * (w / 2 - 0.08) : 0;
  beam(zn, [a[0] + ox, a[1] + 1.0, a[2] + oz], [b2[0] + ox, b2[1] + 1.0, b2[2] + oz], 0.1, 0.08, 'dark');
  beam(zn, [a[0] + ox, a[1] - 0.45, a[2] + oz], [b2[0] + ox, b2[1] - 0.45, b2[2] + oz], 0.16, 0.5, 'dark');
  const posts = Math.max(2, Math.round(len / 1.4));
  for (let i = 0; i <= posts; i++) {
    const f = i / posts;
    B.decor(
      'box',
      [a[0] + (b2[0] - a[0]) * f + ox, a[1] + (b2[1] - a[1]) * f + 0.5, a[2] + (b2[2] - a[2]) * f + oz],
      [0.07, 1, 0.07],
      'dark',
    );
  }
}

/** A landing: a slab corbelled from the walls at height `y` (top), with newel posts on its open corners. */
export function landing(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  newels: [number, number][] = [],
) {
  const s = zn.b.solid({ p: [x, y - 0.25, z], s: [w, 0.5, d], mat: 'alt' });
  zn.noSupport.add(s);
  zn.b.decor('box', [x, y - 0.65, z], [w - 0.3, 0.3, d - 0.3], 'dark');
  for (const [nx, nz] of newels) {
    zn.b.decor('box', [x + nx, y + 0.6, z + nz], [0.2, 1.2, 0.2], 'dark');
    zn.b.decor('orb', [x + nx, y + 1.3, z + nz], [0.26, 0.26, 0.26], 'alt');
  }
  return s;
}

export interface StackOpts {
  /** Where it stands at rest (centre of its foot), its size (x across, height, z along). */
  p: Vec3Tuple;
  s: Vec3Tuple;
  /** How far it slides (x, y, z), how long each slide takes, and how long it holds out / at rest. */
  slide: Vec3Tuple;
  move: number;
  hold: number;
  rest: number;
  /** Seconds before its cycle starts (phase between stacks). */
  delay?: number;
  /** Which faces show ledgers ('x': its faces across X; 'z': across Z). Default the long ones. */
  faces?: 'x' | 'z';
}

/**
 * A sliding ledger stack: shelving on rails, sliding out (`slide`) and back on a cycle. Its parts
 * are its frame, shelves and ledger rows (all solid: it is one rigid block to ride or to be crushed
 * by). Returns the entity's id and its cycle (seconds), for the line's timing.
 */
export function slidingStack(zn: Zone, o: StackOpts): { id: string; cycle: number; def: StructureDef } {
  const id = zn.uid('stack');
  const [w, hgt, d] = o.s;
  const faces = o.faces ?? (w > d ? 'z' : 'x');
  const parts: StructureDef['parts'] = [];
  // the carcass
  parts.push({ p: [0, hgt / 2, 0], s: [w - 0.2, hgt - 0.1, d - 0.2], mat: 'dark' });
  parts.push({ p: [0, hgt - 0.05, 0], s: [w, 0.1, d], mat: 'alt' });
  // ledger rows on its two show faces, proud of the carcass
  const rows = Math.max(2, Math.floor((hgt - 0.4) / 0.62));
  const mats: MatId[] = ['alt', 'base', 'alt', 'dark'];
  for (const e of [-1, 1])
    for (let r = 0; r < rows; r++) {
      const y = 0.4 + r * 0.62;
      const m = mats[r % mats.length];
      if (faces === 'z') parts.push({ p: [0, y, e * (d / 2 - 0.05)], s: [w - 0.4, 0.42, 0.1], mat: m });
      else parts.push({ p: [e * (w / 2 - 0.05), y, 0], s: [0.1, 0.42, d - 0.4], mat: m });
    }
  // the rails it runs on (dressing on the floor), or its guide posts when it rises
  const [sx, sy, sz] = o.slide;
  const b = zn.b;
  if (Math.abs(sx) > 0.01)
    for (const e of [-0.3, 0.3])
      b.decor(
        'box',
        [o.p[0] + sx / 2, o.p[1] + 0.02, o.p[2] + e * d],
        [Math.abs(sx) + w * 0.9, 0.04, 0.12],
        'dark',
      );
  else if (Math.abs(sz) > 0.01)
    for (const e of [-0.3, 0.3])
      b.decor(
        'box',
        [o.p[0] + e * w, o.p[1] + 0.02, o.p[2] + sz / 2],
        [0.12, 0.04, Math.abs(sz) + d * 0.9],
        'dark',
      );
  else if (Math.abs(sy) > 0.01)
    for (const e of [-1, 1])
      b.decor(
        'box',
        [o.p[0] + e * (w / 2 + 0.12), o.p[1] + (sy + hgt) / 2, o.p[2]],
        [0.16, sy + hgt, 0.3],
        'dark',
      );
  const steps: StructureDef['steps'] = [
    { t: o.move, move: o.slide, ease: 'smooth' },
    { t: o.hold },
    { t: o.move, move: [-o.slide[0], -o.slide[1], -o.slide[2]], ease: 'smooth' },
    { t: o.rest },
  ];
  const def: StructureDef = {
    type: 'structure',
    id,
    p: [o.p[0], o.p[1], o.p[2]],
    loop: true,
    steps,
    parts,
    ...(o.delay ? { delay: o.delay } : {}),
  };
  b.entity(def);
  return { id, cycle: o.move * 2 + o.hold + o.rest, def };
}

/** A fixed ledger stack: a solid block of shelving, ledgers on its long faces. */
export function ledgerBlock(zn: Zone, x: number, y: number, z: number, w: number, hgt: number, d: number) {
  const b = zn.b;
  const s = b.solid({ p: [x, y + hgt / 2, z], s: [w, hgt, d], mat: 'dark' });
  b.decor('box', [x, y + hgt + 0.05, z], [w + 0.1, 0.1, d + 0.1], 'alt');
  const rows = Math.floor((hgt - 0.3) / 0.62);
  const mats: MatId[] = ['alt', 'base', 'alt', 'dark', 'accent'];
  const alongX = w > d;
  for (const e of [-1, 1])
    for (let r = 0; r < rows; r++) {
      const ry = y + 0.4 + r * 0.62;
      const m = mats[(r + (e > 0 ? 1 : 0)) % mats.length];
      b.decor(
        'box',
        alongX ? [x, ry, z + e * (d / 2 + 0.02)] : [x + e * (w / 2 + 0.02), ry, z],
        alongX ? [w - 0.3, 0.42, 0.05] : [0.05, 0.42, d - 0.3],
        m,
        m === 'accent' ? { glow: 0.05 } : {},
      );
    }
  return s;
}

/** A reading desk: a slanted top on trestles, an open ledger, a lamp. */
export function readingDesk(zn: Zone, x: number, y: number, z: number, axis: 'x' | 'z', lit = true) {
  const b = zn.b;
  const S = (a: number, h: number, c: number): Vec3Tuple => (axis === 'x' ? [a, h, c] : [c, h, a]);
  b.decor('box', [x, y + 0.78, z], S(2, 0.08, 0.9), 'alt', { r: axis === 'x' ? [0.12, 0, 0] : [0, 0, 0.12] });
  for (const e of [-0.8, 0.8])
    b.decor('box', axis === 'x' ? [x + e, y + 0.38, z] : [x, y + 0.38, z + e], S(0.1, 0.76, 0.7), 'dark');
  b.decor('box', [x, y + 0.86, z], S(0.9, 0.05, 0.6), 'base');
  if (lit) lamp(zn, axis === 'x' ? x + 0.7 : x, y + 0.82, axis === 'x' ? z : z + 0.7);
}

/** A small reading lamp with a gold shade. */
export function lamp(zn: Zone, x: number, y: number, z: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.2, z], [0.05, 0.4, 0.05], 'dark');
  b.decor('box', [x, y + 0.46, z], [0.32, 0.18, 0.32], 'accent', { glow: 0.9 });
}

/** A lectern: where a seal-key is kept (the seal itself is the breakable the zone adds over it). */
export function lectern(zn: Zone, x: number, y: number, z: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.1, z], [0.9, 0.2, 0.9], 'base');
  b.decor('box', [x, y + 0.6, z], [0.3, 0.9, 0.3], 'dark');
  b.decor('box', [x, y + 1.1, z], [0.8, 0.08, 0.6], 'alt', { r: [0.3, 0, 0] });
  b.decor('ring', [x, y + 0.02, z], [1.8, 0.03, 1.8], 'accent', { glow: 0.6 });
}

/**
 * The lift car stuck in its shaft: a cab `w` square and `hgt` tall standing at `y`, its roof with a
 * roof fallen in (only its rim and the crosshead are left), a door in one side (`door`), the cables running up from it. Returns
 * the centre of its floor.
 */
export function liftCar(zn: Zone, x: number, y: number, z: number, w: number, hgt: number, door: Side) {
  const b = zn.b,
    t = 0.2,
    hw = w / 2;
  // floor and its iron frame (carried by the shaft's guide rails: it is stuck)
  zn.noSupport.add(b.solid({ p: [x, y - 0.2, z], s: [w, 0.4, w], mat: 'dark' }));
  const doorW = 1.8,
    doorH = 2.3;
  for (const s of ['s', 'n', 'l', 'r'] as Side[]) {
    const along = s === 's' || s === 'n';
    const sg = s === 'n' || s === 'l' ? 1 : -1;
    const c = (along ? z : x) + sg * (hw - t / 2);
    const holes = s === door ? [{ u: along ? x : z, y: 0, w: doorW, h: doorH }] : [];
    holedWall(
      zn,
      along ? 'x' : 'z',
      c,
      (along ? x : z) - hw + (along ? 0 : t),
      (along ? x : z) + hw - (along ? 0 : t),
      y,
      hgt,
      t,
      holes,
      'alt',
    );
  }
  // the roof, round a hatch
  const hatch = w - 0.8;
  const ry = y + hgt + 0.15;
  const r = (cx: number, cz: number, sx: number, sz: number) =>
    zn.noSupport.add(b.solid({ p: [cx, ry, cz], s: [sx, 0.3, sz], mat: 'dark' }));
  const side = (w - hatch) / 2;
  r(x, z - hatch / 2 - side / 2, w, side);
  r(x, z + hatch / 2 + side / 2, w, side);
  r(x - hatch / 2 - side / 2, z, side, hatch);
  r(x + hatch / 2 + side / 2, z, side, hatch);
  // the hatch's lid, flung open; the crosshead and cables up the shaft
  b.decor('box', [x + hatch / 2 + 0.1, ry + 0.6, z], [0.08, 1.2, hatch], 'dark', { r: [0, 0, -0.3] });
  b.decor('box', [x, ry + 0.6, z - hw + 0.3], [w - 0.4, 0.3, 0.3], 'dark');
  for (const e of [-0.3, 0.3]) b.decor('box', [x + e, ry + 10, z - hw + 0.3], [0.05, 20, 0.05], 'dark');
  // inside: a lamp, brass rails, a fallen ledger crate
  b.decor('box', [x, y + hgt - 0.25, z], [0.4, 0.12, 0.4], 'accent', { glow: 0.5 });
  railing(zn, x - hw + 0.4, z - hw + 0.4, x - hw + 0.4, z + hw - 0.4, y + 0.1, 0.9);
  return { x, y, z };
}

export interface LiftShaft {
  /** Tops of the ledges in climbing order. */
  ledges: { x: number; y: number; z: number }[];
  /** The top landing (the last ledge): its centre and height. */
  top: { x: number; y: number; z: number };
}

/**
 * The broken lift shaft as a climb: a square well of side `W` (inner) centred at (x, z) from `y0`,
 * with maintenance ledges spiralling up its walls two metres apart (`n` of them, 4k+1), the guide
 * rails and slack cables of a lift that is not coming. Walls are the zone's business (it cuts the
 * doors it needs); this builds the ledges, the dressing and the line up them, entering from the
 * near wall's foot (-Z) and arriving on the last ledge (along the +X wall, the full depth).
 */
export function liftClimb(
  zn: Zone,
  x: number,
  z: number,
  y0: number,
  W: number,
  n: number,
  lw = 2.4,
): LiftShaft {
  if (n % 4 !== 1) throw new Error('liftClimb: n must be 4k+1');
  const b = zn.b,
    hf = W / 2,
    m = hf - lw / 2,
    RISE = 2;
  const ledges: LiftShaft['ledges'] = [];
  zn.at(x - hf + 1.2, y0, z - m, undefined, 0.8);
  for (let k = 0; k < n; k++) {
    const y = y0 + (k + 1) * RISE;
    const q = k % 4;
    let rx: number, rz: number, rw: number, rd: number;
    if (q === 0) [rx, rz, rw, rd] = [m, -lw / 2, lw, W - lw];
    else if (q === 1) [rx, rz, rw, rd] = [lw / 2, m, W - lw, lw];
    else if (q === 2) [rx, rz, rw, rd] = [-m, lw / 2, lw, W - lw];
    else [rx, rz, rw, rd] = [-lw / 2, -m, W - lw, lw];
    if (k === n - 1) {
      rd = W;
      rz = 0;
    }
    zn.noSupport.add(b.solid({ p: [x + rx, y - 0.3, z + rz], s: [rw, 0.6, rd], mat: 'dark' }));
    b.decor('box', [x + rx, y + 0.012, z + rz], [rw - 0.4, 0.02, rd - 0.4], 'accent', { glow: 0.2 });
    ledges.push({ x: x + rx, y, z: z + rz });
    const from = y - RISE;
    if (q === 0) {
      zn.at(x + hf - lw - 2.7, from, z - m, 'j', 0.6);
      zn.at(x + m, y, z - m, undefined, 1.1);
    } else if (q === 1) {
      zn.at(x + m, from, z + hf - lw - 2.7, 'j', 0.6);
      zn.at(x + m, y, z + m, undefined, 1.1);
    } else if (q === 2) {
      zn.at(x - hf + lw + 2.7, from, z + m, 'j', 0.6);
      zn.at(x - m, y, z + m, undefined, 1.1);
    } else {
      zn.at(x - m, from, z - hf + lw + 2.7, 'j', 0.6);
      zn.at(x - m, y, z - m, undefined, 1.1);
    }
  }
  // the guide rails, the slack cables, a counterweight hung up halfway
  const yt = y0 + n * RISE;
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * (hf - 0.12), y0 + (yt + 4 - y0) / 2, z], [0.14, yt + 4 - y0, 0.3], 'dark');
  for (const e of [-0.25, 0.25])
    b.decor('box', [x + e, y0 + (yt + 6 - y0) / 2 + 1, z + hf - 0.4], [0.04, yt + 4 - y0, 0.04], 'dark');
  b.decor('box', [x, y0 + (yt - y0) * 0.55, z + hf - 0.4], [1.2, 1.6, 0.4], 'alt');
  const last = ledges[ledges.length - 1];
  return { ledges, top: { x: last.x, y: last.y, z: last.z } };
}

/**
 * Cisterns (Chapter 1, 1-4; usable for any underground zone): vaulted halls, light from grates,
 * counterweights on chains, water that rises and falls as a floor, grates that drop away, a key to
 * carry, and walls pierced by doors at any height.
 *
 *  - `vaultHall`: a cursor piece: a long vaulted hall on columns, its floor channelled with water,
 *    lit by shafts of daylight from grates and by lamps;
 *  - `lightShaft`: a slanting shaft of daylight from a grate in the vault, and its pool on the floor;
 *  - `counterweight`: a stone weight on a chain over its well; cutting the chain at its post fires a
 *    level event and the weight drops;
 *  - `risingWater`: a pool's water as a floor that moves between stage heights on level events (and a
 *    float riding on it);
 *  - `grates`: a run of iron grates over a drop that fall away a moment after they are stood on;
 *  - `carryKey`: an object to pick up and carry to a socket, which fires a level event;
 *  - `doorWall`: a wall along X or Z with doors at any heights (sills above the wall's foot).
 *
 * Underground everything has a ceiling: zones built with these keep the sky out with vaults over
 * every floor (decoration only). Deterministic: no randomness here.
 */
import type { Vec3Tuple } from '../../core/math';
import type { MatId } from '../types';
import { wallLantern } from './halcyon';
import type { Zone } from './zone';

const PI = Math.PI;

/**
 * A barrel vault over a w x d floor whose springing is at `y`: ribs every `bay` metres (stepped
 * arches) and the vault's skin over them, all decoration.
 */
export function vault(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  o: { bay?: number; along?: 'z' | 'x' } = {},
) {
  const b = zn.b;
  const along = o.along ?? 'z';
  const span = along === 'z' ? w : d,
    len = along === 'z' ? d : w;
  const rise = span * 0.32;
  // the skin: five slabs stepping up toward the crown
  for (let k = -2; k <= 2; k++) {
    const f = k / 2.5;
    const off = f * (span / 2);
    const yy = y + rise * Math.cos((f * PI) / 2);
    const tilt = -Math.atan2(rise * Math.sin((f * PI) / 2) * (PI / 2), span / 2) * 0.55;
    const s: Vec3Tuple = along === 'z' ? [span / 5 + 0.4, 0.5, len] : [len, 0.5, span / 5 + 0.4];
    const p: Vec3Tuple = along === 'z' ? [x + off, yy, z] : [x, yy, z + off];
    b.decor('box', p, s, 'base', { r: along === 'z' ? [0, 0, tilt] : [-tilt, 0, 0] });
  }
  // ribs
  const n = Math.max(1, Math.round(len / (o.bay ?? 4)));
  for (let i = 0; i <= n; i++) {
    const u = -len / 2 + (i * len) / n;
    for (let k = -2; k <= 2; k++) {
      const f = k / 2.5;
      const off = f * (span / 2);
      const yy = y + rise * Math.cos((f * PI) / 2) - 0.35;
      const p: Vec3Tuple = along === 'z' ? [x + off, yy, z + u] : [x + u, yy, z + off];
      const s: Vec3Tuple = along === 'z' ? [span / 5 + 0.3, 0.5, 0.5] : [0.5, 0.5, span / 5 + 0.3];
      b.decor('box', p, s, 'dark');
    }
  }
}

/** A slanting shaft of daylight from a grate in the vault at height `top`, down to the floor at `y`. */
export function lightShaft(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  top: number,
  o: { w?: number; lean?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 1.8,
    lean = o.lean ?? 0.18;
  const h = top - y;
  // the grate, bright behind its bars
  b.decor('box', [x, top + 0.1, z], [w + 0.4, 0.12, w + 0.4], 'accent', { glow: 1 });
  for (let k = -1; k <= 1; k++) b.decor('box', [x + k * (w / 3), top, z], [0.1, 0.18, w + 0.5], 'dark');
  // the light: thin bright veils leaning with the sun, fading toward the floor in three bands
  for (let band = 0; band < 3; band++) {
    const hh = h / 3,
      yy = top - hh * (band + 0.5);
    const dx = (top - yy) * lean;
    for (const e of [-1, 1])
      b.decor('box', [x + dx + e * (w / 2), yy, z], [0.03, hh, w], 'accent', {
        glow: 0.5 - band * 0.14,
        r: [0, 0, lean],
      });
    b.decor('box', [x + dx, yy, z], [w * 0.5, hh, 0.03], 'accent', {
      glow: 0.32 - band * 0.09,
      r: [0, 0, lean],
    });
  }
  // the pool of light on the floor, and motes of dust caught in it
  b.decor('box', [x + h * lean, y + 0.03, z], [w * 1.3, 0.03, w * 1.3], 'accent', { glow: 0.35 });
  for (let k = 0; k < 4; k++)
    b.decor(
      'orb',
      [x + h * (0.3 + k * 0.15) * lean, y + h * (0.3 + k * 0.15), z + (k % 2 ? 0.3 : -0.3)],
      [0.08, 0.08, 0.08],
      'accent',
      {
        glow: 0.9,
        bob: 0.3,
      },
    );
}

export interface HallOpts {
  /** Inner width (default 14) and height to the vault's springing (default 5). */
  w?: number;
  h?: number;
  /** Columns: rows of them at these offsets across the hall (solid, so they are cover and obstacles). */
  columns?: number[];
  /** Column spacing along the hall (default 6). */
  bay?: number;
  /** Light shafts at these distances from the start. */
  light?: number[];
  /** A checkpoint near the start (default true). */
  cp?: boolean;
  /** Water channels in the floor at these offsets across (decoration). */
  channels?: number[];
  wallMat?: MatId;
  /** Lamps on the walls (default true). */
  lamps?: boolean;
}

/**
 * A vaulted hall `len` long on the cursor's floor: side walls, columns in rows (solid), a vault
 * over it all, water channels and light. The line runs down the middle (keep columns off x = 0).
 * Returns the hall's floor and columns as a fight's floor and obstacles.
 */
export function vaultHall(zn: Zone, len: number, o: HallOpts = {}) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 14,
    h = o.h ?? 5,
    bay = o.bay ?? 6;
  const t = 1;
  b.plat(x, y, z0 + len / 2, w + 2 * t, len, { mat: 'base' });
  if (o.cp !== false) zn.checkpoint(z0 + 3, 0, y, [Math.min(10, w), 5, 3]);
  for (const e of [-1, 1])
    b.solid({
      p: [x + e * (w / 2 + t / 2), y + (h + 2) / 2, z0 + len / 2],
      s: [t, h + 2, len],
      mat: o.wallMat ?? 'base',
    });
  vault(zn, x, y + h, z0 + len / 2, w + 2 * t, len, { bay });
  const obstacles: { p: Vec3Tuple; s: Vec3Tuple }[] = [];
  for (const cx of o.columns ?? []) {
    for (let z = z0 + bay / 2 + 1; z < z0 + len - 1; z += bay) {
      b.solid({ p: [x + cx, y + h / 2, z], s: [0.9, h, 0.9], mat: 'base' });
      b.decor('box', [x + cx, y + 0.2, z], [1.4, 0.4, 1.4], 'dark');
      b.decor('box', [x + cx, y + h - 0.3, z], [1.5, 0.6, 1.5], 'dark');
      obstacles.push({ p: [x + cx, y + h / 2, z], s: [0.9, h, 0.9] });
    }
  }
  for (const cx of o.channels ?? []) {
    b.decor('box', [x + cx, y + 0.02, z0 + len / 2], [0.9, 0.05, len - 1], 'glass', { glow: 0.12 });
    b.decor('box', [x + cx, y + 0.01, z0 + len / 2], [1.3, 0.04, len - 0.8], 'dark');
  }
  for (const lz of o.light ?? []) lightShaft(zn, x + ((lz * 7) % 3) - 1, y, z0 + lz, y + h + w * 0.3);
  if (o.lamps !== false)
    for (let z = z0 + 5, k = 0; z < z0 + len - 2; z += 11, k++) {
      const e = k % 2 ? 1 : -1;
      wallLantern(zn, x + e * (w / 2), y + 3.1, z, -e as 1 | -1);
    }
  zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
  const floor = {
    id: zn.uid('hall'),
    y,
    poly: [
      [x - w / 2 + 0.4, z0 + 0.4],
      [x + w / 2 - 0.4, z0 + 0.4],
      [x + w / 2 - 0.4, z0 + len - 0.4],
      [x - w / 2 + 0.4, z0 + len - 0.4],
    ] as [number, number][],
  };
  return { floor, obstacles, x, y, z0, z1: z0 + len, w };
}

/**
 * A counterweight: a stone weight `size` on a chain over its well, the chain run over a pulley to a
 * post at (px, py, pz) where it is tied off; cutting it there fires `event` and the weight drops
 * `drop` metres into its well.
 */
export function counterweight(
  zn: Zone,
  o: { weight: Vec3Tuple; drop: number; post: Vec3Tuple; event: string; size?: number; chain?: Vec3Tuple },
) {
  const b = zn.b;
  const s = o.size ?? 2.2;
  const [wx, wy, wz] = o.weight;
  b.entity({
    type: 'mover',
    on: o.event,
    ghost: true,
    s: [s, s * 1.2, s],
    path: [
      [wx, wy, wz],
      [wx, wy - o.drop, wz],
    ],
    speed: 16,
    mode: 'once',
    mat: 'dark',
  });
  // the chain from the weight up to its pulley, the pulley, and the chain on to the post
  const top = Math.max(wy + s * 0.6 + 3, o.post[1] + 3.6);
  b.decor('box', [wx, (wy + s * 0.6 + top) / 2, wz], [0.12, top - wy - s * 0.6, 0.12], 'dark');
  b.decor('ring', [wx, top, wz], [1.1, 1.1, 0.25], 'dark', {
    r: [0, Math.atan2(o.post[0] - wx, o.post[2] - wz) + PI / 2, 0],
  });
  const [px, py, pz] = o.post;
  const dx = px - wx,
    dz = pz - wz,
    dy = py + 3.2 - top;
  const L = Math.hypot(dx, dy, dz);
  b.decor('box', [(wx + px) / 2, (top + py + 3.2) / 2, (wz + pz) / 2], [0.1, 0.1, L], 'dark', {
    r: [-Math.asin(dy / L), Math.atan2(dx, dz), 0],
  });
  // the post with its gold band, and the chain hanging down from its arm, to be cut
  const [cx, cy, cz] = o.chain ?? [px, py + 1.6, pz];
  b.decor('box', [px, py + 1.9, pz], [0.4, 3.8, 0.4], 'dark');
  b.decor('box', [px, py + 3.4, pz], [0.5, 0.18, 0.5], 'accent', { glow: 0.8 });
  if (o.chain)
    b.decor(
      'box',
      [(px + cx) / 2, py + 3.6, (pz + cz) / 2],
      [Math.abs(px - cx) + 0.2, 0.16, Math.abs(pz - cz) + 0.2],
      'dark',
    );
  b.breakable('chain', cx, cy, cz, { fires: o.event });
}

/**
 * A pool's water as a moving floor: a slab `w` x `d` whose top is at `levels[i]` at stage i,
 * moving at `speed` between them on the given stage events; and a float riding on it.
 */
export function risingWater(
  zn: Zone,
  o: {
    x: number;
    z: number;
    w: number;
    d: number;
    levels: number[];
    stages: { on: string; at?: number; add?: number }[];
    speed?: number;
    float?: { w: number; d: number; dx?: number; dz?: number };
  },
) {
  const b = zn.b;
  const th = 2.2;
  const path = o.levels.map((y): Vec3Tuple => [o.x, y - th / 2, o.z]);
  b.entity({
    type: 'mover',
    id: zn.uid('water'),
    s: [o.w, th, o.d],
    path,
    speed: o.speed ?? 2.5,
    mat: 'glass',
    stages: o.stages,
  });
  if (o.float) {
    const f = o.float;
    b.entity({
      type: 'mover',
      id: zn.uid('float'),
      s: [f.w, 0.5, f.d],
      path: o.levels.map((y): Vec3Tuple => [o.x + (f.dx ?? 0), y + 0.25, o.z + (f.dz ?? 0)]),
      speed: o.speed ?? 2.5,
      mat: 'alt',
      stages: o.stages,
    });
  }
}

/**
 * A run of iron grates over a drop along +Z from the cursor: `n` grates `len` long that fall away
 * a moment after they are stood on (they come back once the runner is clear), floor either side.
 */
export function grates(
  zn: Zone,
  n: number,
  o: { w?: number; len?: number; delay?: number; drop?: number } = {},
) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 6,
    len = o.len ?? 4;
  b.plat(x, y, z0 + 4, w + 2, 8);
  zn.checkpoint(z0 + 3, 0, y, [w, 5, 3]);
  const zs = z0 + 8;
  for (let i = 0; i < n; i++) {
    b.entity({
      type: 'collapse',
      p: [x, y - 0.15, zs + i * len + len / 2],
      s: [w - 0.2, 0.3, len - 0.15],
      delay: o.delay ?? 0.85,
      mat: 'dark',
    });
  }
  // the drop under them: a dark cistern of water far below
  const pit = y - (o.drop ?? 7);
  b.decor('box', [x, pit, zs + (n * len) / 2], [w + 2, 0.1, n * len], 'glass', { glow: 0.06 });
  for (const e of [-1, 1])
    b.solid({
      p: [x + e * (w / 2 + 0.5), (pit + y) / 2 - 0.5, zs + (n * len) / 2],
      s: [1, y - pit - 1, n * len],
      mat: 'base',
    });
  const ze = zs + n * len;
  b.plat(x, y, ze + 5, w + 2, 10);
  zn.pt(0, 0, z0 + 6, undefined, 1.4);
  zn.pt(0, 0, ze + 8);
  zn.z = ze + 10;
}

/** A key (a valve wheel) on its plinth at `at`, to carry to `socket`; setting it fires `event`. */
export function carryKey(zn: Zone, at: Vec3Tuple, socket: Vec3Tuple, event: string) {
  const b = zn.b;
  b.entity({
    type: 'mover',
    id: zn.uid('key'),
    s: [0.9, 0.9, 0.2],
    path: [[at[0], at[1] + 1.3, at[2]]],
    speed: 1,
    ghost: true,
    mat: 'accent',
    carry: { socket, fires: event, r: 2 },
  });
  // its plinth, and the socket waiting for it (a bracket with a gold collar)
  b.decor('box', [at[0], at[1] + 0.45, at[2]], [0.9, 0.9, 0.9], 'base');
  b.decor('box', [at[0], at[1] + 0.94, at[2]], [1.1, 0.08, 1.1], 'accent', { glow: 0.5 });
  b.decor('box', [socket[0], socket[1] - 0.6, socket[2]], [0.3, 0.9, 0.3], 'dark');
  b.decor('ring', [socket[0], socket[1], socket[2]], [1.1, 1.1, 0.12], 'accent', { glow: 0.6 });
}

/**
 * Underground, what `fn` builds gets a vault over every floor it lays (at `h` metres over it,
 * default 5.5), side walls where a floor has none, and (with `water`) dark water that many metres
 * below, so a section-library piece reads as a cistern and never shows the sky.
 */
export function undercroft(zn: Zone, fn: () => void, o: { h?: number; water?: number; w?: number } = {}) {
  const b = zn.b;
  const from = b.data.solids.length,
    z0 = zn.z,
    y0 = zn.y;
  fn();
  const added = b.data.solids.slice(from);
  let lo = Infinity,
    hi = -Infinity,
    x0 = Infinity,
    x1 = -Infinity,
    top = -Infinity;
  for (const s of added) {
    if (s.q || s.r) continue;
    lo = Math.min(lo, s.p[2] - s.s[2] / 2);
    hi = Math.max(hi, s.p[2] + s.s[2] / 2);
    x0 = Math.min(x0, s.p[0] - s.s[0] / 2);
    x1 = Math.max(x1, s.p[0] + s.s[0] / 2);
    top = Math.max(top, s.p[1] + s.s[1] / 2);
  }
  if (!Number.isFinite(lo)) return;
  lo = Math.min(lo, z0);
  hi = Math.max(hi, zn.z);
  const cx = (x0 + x1) / 2,
    w = Math.max(o.w ?? 14, x1 - x0 + 2);
  const yTop = Math.max(top, y0, zn.y) + (o.h ?? 5.5);
  vault(zn, cx, yTop, (lo + hi) / 2, w, hi - lo, { bay: 4.5 });
  // the cistern's walls either side (decoration: the pieces keep their own colliders)
  for (const e of [-1, 1])
    b.decor('box', [cx + e * (w / 2 + 0.4), yTop - 6, (lo + hi) / 2], [0.8, 14, hi - lo], 'base');
  if (o.water)
    b.decor('box', [cx, Math.min(y0, zn.y) - o.water, (lo + hi) / 2], [w, 0.1, hi - lo], 'glass', {
      glow: 0.05,
    });
}

export interface WallDoor {
  /** Centre along the wall, width, sill height above the wall's foot, height. */
  c: number;
  w: number;
  sill: number;
  h: number;
}

/**
 * A wall along X (`axis` 'x': at depth `at`, from u0 to u1 in x) or along Z (at x = `at`, from u0 to
 * u1 in z), from y0 to y1, `t` thick, with doors at any sill heights (doors must not overlap along
 * the wall). Built as full-height piers between the doors and, at each door, the block under its
 * sill and the block over its head.
 */
export function doorWall(
  zn: Zone,
  axis: 'x' | 'z',
  at: number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  t: number,
  doors: WallDoor[],
  mat: MatId = 'base',
) {
  const b = zn.b;
  const box = (ua: number, ub: number, ya: number, yb: number) => {
    if (ub - ua < 0.01 || yb - ya < 0.01) return;
    const s = b.solid({
      p: axis === 'x' ? [(ua + ub) / 2, (ya + yb) / 2, at] : [at, (ya + yb) / 2, (ua + ub) / 2],
      s: axis === 'x' ? [ub - ua, yb - ya, t] : [t, yb - ya, ub - ua],
      mat,
    });
    if (ya > y0 + 0.01) zn.noSupport.add(s);
  };
  const ds = [...doors].sort((p, q) => p.c - q.c);
  let u = u0;
  for (const d of ds) {
    const a = d.c - d.w / 2,
      c = d.c + d.w / 2;
    box(u, a, y0, y1);
    box(a, c, y0, y0 + d.sill);
    box(a, c, y0 + d.sill + d.h, y1);
    u = c;
  }
  box(u, u1, y0, y1);
}

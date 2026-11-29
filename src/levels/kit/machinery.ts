/**
 * ch1b: the vocabulary of Halcyon's working underside (1-8 Lockdown): pipe runs with flanges and
 * valves, gauges, cable trays, caged lamps, railings, pump engines, turbine housings and the
 * junction core. All decoration (no collision) in a zone's unrolled space, merged into the zone's
 * static meshes. Material roles in the `halcyonLockdown` preset: base = weathered stone,
 * alt = brass and copper, dark = iron, accent = amber lamp light, glass = the core's teal glow.
 *
 * Nothing here is random: variety comes from the arguments.
 */
import type { MatId } from '../types';
import type { Zone } from './zone';

/** A straight pipe between two points along one axis, `r` thick, with a flange every `every` metres. */
export function pipe(
  zn: Zone,
  a: [number, number, number],
  b: [number, number, number],
  r = 0.22,
  mat: MatId = 'alt',
  every = 2.4,
) {
  const B = zn.b;
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.05) return;
  const ax =
    Math.abs(dx) > Math.abs(dz) ? (Math.abs(dx) > Math.abs(dy) ? 0 : 1) : Math.abs(dz) > Math.abs(dy) ? 2 : 1;
  const c: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const s: [number, number, number] = [r * 2, r * 2, r * 2];
  s[ax] = len;
  // round in section: a pillar along y, turned onto x or z
  const rot: [number, number, number] =
    ax === 0 ? [0, 0, Math.PI / 2] : ax === 2 ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  const ps: [number, number, number] = ax === 0 ? [s[1], s[0], s[2]] : ax === 2 ? [s[0], s[2], s[1]] : s;
  B.decor('pillar', c, ps, mat, { r: rot });
  const n = Math.floor(len / every);
  for (let i = 1; i <= n; i++) {
    const k = i / (n + 1);
    const p: [number, number, number] = [a[0] + dx * k, a[1] + dy * k, a[2] + dz * k];
    const fs: [number, number, number] = [r * 2.7, r * 2.7, r * 2.7];
    fs[ax] = 0.14;
    B.decor('box', p, fs, 'dark');
  }
}

/** A hand wheel on a stem (a valve), facing along `axis`. */
export function valveWheel(zn: Zone, x: number, y: number, z: number, axis: 'x' | 'z', r = 0.35) {
  const B = zn.b;
  B.decor('ring', [x, y, z], [r * 2, 0.08, r * 2], 'accent', {
    glow: 0.3,
    r: axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2],
  });
  B.decor('box', axis === 'z' ? [x, y, z] : [x, y, z], [0.1, r * 1.8, 0.1], 'dark');
}

/** A round gauge on a wall: a brass rim, a pale face, a needle. `face`: which way it looks (+1/-1 along `axis`). */
export function gauge(zn: Zone, x: number, y: number, z: number, axis: 'x' | 'z', face: 1 | -1, k = 0) {
  const B = zn.b;
  const off = (v: number): [number, number, number] =>
    axis === 'x' ? [x + face * v, y, z] : [x, y, z + face * v];
  B.decor('pillar', off(0.05), [0.5, 0.1, 0.5], 'alt', {
    r: axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
  });
  B.decor('pillar', off(0.1), [0.4, 0.04, 0.4], 'glass', {
    glow: 0.3,
    r: axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
  });
  const ang = -0.9 + (k % 5) * 0.45;
  B.decor('box', off(0.13), axis === 'x' ? [0.02, 0.18, 0.03] : [0.03, 0.18, 0.02], 'dark', {
    r: axis === 'x' ? [ang, 0, 0] : [0, 0, ang],
  });
}

/** A caged lamp on a short bracket (amber light). */
export function cageLamp(zn: Zone, x: number, y: number, z: number) {
  const B = zn.b;
  B.decor('box', [x, y, z], [0.32, 0.42, 0.32], 'accent', { glow: 1 });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) B.decor('box', [x + sx * 0.19, y, z + sz * 0.19], [0.04, 0.5, 0.04], 'dark');
  B.decor('box', [x, y + 0.27, z], [0.46, 0.08, 0.46], 'dark');
}

/** A railing along a straight edge: posts every 1.6 m, a top rail and a mid rail, `h` high. */
export function railing(zn: Zone, x0: number, z0: number, x1: number, z1: number, y: number, h = 1.05) {
  const B = zn.b;
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.2) return;
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  B.decor('box', [cx, y + h, cz], [0.07, 0.07, len], 'dark', { r: [0, yaw, 0] });
  B.decor('box', [cx, y + h * 0.5, cz], [0.04, 0.04, len], 'dark', { r: [0, yaw, 0] });
  B.decor('box', [cx, y + 0.06, cz], [0.05, 0.12, len], 'alt', { r: [0, yaw, 0] });
  const n = Math.max(1, Math.round(len / 1.6));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    B.decor('box', [x0 + (x1 - x0) * k, y + h / 2, z0 + (z1 - z0) * k], [0.08, h, 0.08], 'dark');
  }
}

/** A cable tray: a channel with bundled cables in it, along X or Z at height y. */
export function cableTray(zn: Zone, axis: 'x' | 'z', u0: number, u1: number, v: number, y: number) {
  const B = zn.b;
  const len = Math.abs(u1 - u0),
    c = (u0 + u1) / 2;
  const P = (along: number, across: number, up: number): [number, number, number] =>
    axis === 'x' ? [along, up, across] : [across, up, along];
  const S = (along: number, across: number, up: number): [number, number, number] =>
    axis === 'x' ? [along, up, across] : [across, up, along];
  B.decor('box', P(c, v, y), S(len, 0.6, 0.05), 'dark');
  for (const e of [-1, 1]) B.decor('box', P(c, v + e * 0.28, y + 0.1), S(len, 0.04, 0.2), 'dark');
  B.decor('box', P(c, v - 0.1, y + 0.1), S(len, 0.14, 0.14), 'alt');
  B.decor('box', P(c, v + 0.1, y + 0.08), S(len, 0.12, 0.1), 'base');
  for (let u = Math.min(u0, u1) + 1.2; u < Math.max(u0, u1); u += 3)
    B.decor('box', P(u, v, y + 0.6), S(0.06, 0.06, 1.1), 'dark');
}

/**
 * A pump engine: a cast-iron body on a stone plinth, a flywheel, a brass dome, pipes out of it.
 * Its footprint is w x d (x across, z along); `top` is how tall the body is.
 */
export function pumpEngine(zn: Zone, x: number, y: number, z: number, w: number, d: number, top = 2.2) {
  const B = zn.b;
  B.decor('box', [x, y + 0.2, z], [w + 0.4, 0.4, d + 0.4], 'base');
  B.decor('box', [x, y + 0.4 + (top - 0.4) / 2, z], [w, top - 0.4, d], 'dark');
  B.decor('box', [x, y + top + 0.05, z], [w + 0.2, 0.1, d + 0.2], 'alt');
  B.decor('orb', [x, y + top + 0.3, z], [Math.min(w, d) * 0.7, 0.8, Math.min(w, d) * 0.7], 'alt');
  B.decor('ring', [x + w / 2 + 0.2, y + top * 0.6, z], [top * 0.9, 0.2, top * 0.9], 'dark', {
    r: [0, 0, Math.PI / 2],
  });
  B.decor('box', [x + w / 2 + 0.2, y + top * 0.6, z], [0.2, 0.4, 0.4], 'accent', { glow: 0.2 });
  for (let i = 0; i < 3; i++)
    B.decor('box', [x - w / 2 - 0.02, y + 0.9 + i * 0.4, z], [0.06, 0.12, d * 0.8], 'alt');
  gauge(zn, x, y + top - 0.6, z - d / 2 - 0.02, 'z', -1, Math.round(x + z));
}

/** A turbine housing against a wall: a drum on its side in an iron cradle, with a lit sight glass. */
export function turbine(zn: Zone, x: number, y: number, z: number, len: number, r: number, axis: 'x' | 'z') {
  const B = zn.b;
  B.decor('pillar', [x, y + r + 0.3, z], [r * 2, len, r * 2], 'dark', {
    r: axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
  });
  for (const e of [-0.4, 0, 0.4]) {
    const off = e * len;
    B.decor(
      'ring',
      axis === 'x' ? [x + off, y + r + 0.3, z] : [x, y + r + 0.3, z + off],
      [r * 2.15, 0.18, r * 2.15],
      'alt',
      { r: axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0] },
    );
  }
  B.decor(
    'box',
    [x, y + 0.15, z],
    axis === 'x' ? [len * 0.8, 0.3, r * 2.2] : [r * 2.2, 0.3, len * 0.8],
    'base',
  );
  B.decor('box', [x, y + r * 2 + 0.35, z], [0.5, 0.3, 0.5], 'glass', { glow: 0.6 });
}

/**
 * A straight member between two points, any slope: a box `w` x `h` in section. (Its long axis is
 * the box's local X: pitched about Z first, then turned about Y, as the renderer's XYZ order does.)
 */
export function beam(
  zn: Zone,
  a: [number, number, number],
  b: [number, number, number],
  w: number,
  h: number,
  mat: MatId = 'dark',
  glow?: number,
) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2];
  const flat = Math.hypot(dx, dz);
  const len = Math.hypot(flat, dy);
  if (len < 0.05) return;
  zn.b.decor('box', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [len, h, w], mat, {
    r: [0, Math.atan2(-dz, dx), Math.atan2(dy, flat)],
    ...(glow !== undefined ? { glow } : {}),
  });
}

/**
 * Emberlock (Chapter 3) kit pieces: the foundry's furniture and its working parts.
 *
 *  belt        a conveyor run along +Z: with you it pushes (boost pads under the rollers); against
 *              you it holds your speed down (a slow pocket over it)
 *  rail        a grind rail along +Z: a narrow brass rail on posts, its top strip a boost that
 *              keeps a runner on it at speed, sparks at the posts (Emberlock's rails are ridden by
 *              running them: the boost does the grinding)
 *  vent        a heat vent: an updraft (a launch straight up) over a grille, a column of shimmer
 *  press       a stamping press: a telegraphed crusher that rests up and stamps down on a cycle
 *  furnace, stack, girder, ingots: dressing
 *  slag        black glass flats with molten cracks between them (the cracks are lethal)
 *
 * Every piece that moves runs on the level clock (deterministic). The bot's waypoints are added
 * by the pieces that sit on the line (belt, rail, press).
 */
import type { Vec3Tuple } from '../../core/math';
import type { MatId } from '../types';
import type { Zone } from './zone';

/** A conveyor along +Z from the cursor, `len` long and `w` wide. */
export function belt(zn: Zone, len: number, o: { w?: number; against?: boolean; y?: number } = {}) {
  const b = zn.b;
  const w = o.w ?? 6;
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  b.plat(x, y, z0 + len / 2, w, len, { mat: 'dark' });
  // the rollers' seams across it and the side frames
  for (let z = z0 + 1; z < z0 + len; z += 1.6)
    b.decor('box', [x, y + 0.02, z], [w - 0.3, 0.03, 0.18], 'base');
  for (const sx of [-1, 1]) {
    b.decor('box', [x + sx * (w / 2 + 0.15), y + 0.25, z0 + len / 2], [0.3, 0.5, len], 'alt');
    // chevrons on the frame show which way it runs
    for (let z = z0 + 3; z < z0 + len - 2; z += 6)
      b.decor(
        'box',
        [x + sx * (w / 2 + 0.16), y + 0.52, z],
        [0.06, 0.08, 1.2],
        o.against ? 'hazard' : 'accent',
        {
          glow: 0.7,
          r: [0, o.against ? Math.PI : 0, 0],
        },
      );
  }
  if (o.against) {
    // a belt running back at you: speed held down while you are on it
    b.entity({ type: 'gravity', p: [x, y + 1.2, z0 + len / 2], s: [w, 2.4, len], scale: 1, slow: 7 });
  } else {
    for (let z = z0 + 4; z < z0 + len - 2; z += 9)
      b.entity({ type: 'boost', p: [x, y + 0.6, z], s: [w - 0.4, 1.2, 2], dir: [0, 0, 1], add: 3, min: 12 });
  }
  zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
}

/**
 * A grind rail along +Z from the cursor over a drop: landings at both ends, the rail between them
 * on posts, `drop` metres lower at its far end. Its top is a boost strip.
 */
export function rail(zn: Zone, len: number, o: { drop?: number; w?: number } = {}) {
  const b = zn.b;
  const drop = o.drop ?? 0,
    w = o.w ?? 0.9;
  const x = zn.x,
    y0 = zn.y,
    z0 = zn.z;
  const y1 = y0 - drop;
  b.plat(x, y0, z0 + 2, 4, 4, { mat: 'dark' });
  const zb = z0 + 4,
    ze = zb + len;
  if (Math.abs(drop) < 0.05) b.plat(x, y0, (zb + ze) / 2, w, len, { mat: 'alt' });
  else b.ramp([x, y0, zb], [x, y1, ze], w, { mat: 'alt' });
  b.plat(x, y1, ze + 2, 4, 4, { mat: 'dark' });
  // the boost along it: a runner on the rail is carried at grinding speed
  for (let k = 0; k < Math.max(1, Math.floor(len / 10)); k++) {
    const t = (k + 0.3) / Math.max(1, Math.floor(len / 10));
    b.entity({
      type: 'boost',
      p: [x, y0 - drop * t + 0.6, zb + len * t],
      s: [w + 0.4, 1.2, 1.6],
      dir: [0, 0, 1],
      add: 2,
      min: 13,
    });
  }
  // posts, and a lit seam along the rail's side
  const n = Math.max(2, Math.floor(len / 6));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const zz = zb + len * t,
      yy = y0 - drop * t;
    b.decor('box', [x, yy - 1.6, zz], [0.25, 3, 0.25], 'dark');
    b.decor('orb', [x, yy + 0.08, zz], [0.18, 0.18, 0.18], 'accent', { glow: 0.9 });
  }
  b.decor('box', [x + w / 2 + 0.02, y0 - drop / 2 - 0.1, (zb + ze) / 2], [0.04, 0.06, len], 'accent', {
    glow: 0.6,
    r: [Math.atan2(drop, len), 0, 0],
  });
  zn.pt(0, 0, z0 + 2);
  zn.pt(0, -drop, ze + 2);
  zn.y = y1;
  zn.z = ze + 4;
}

/**
 * A heat vent at (x, y, z): an updraft that throws a runner high enough to land `rise` metres up
 * (with a metre to spare), carrying them `fwd` m/s on along +Z.
 */
export function vent(zn: Zone, x: number, y: number, z: number, rise = 4, w = 2.4, fwd = 3) {
  const b = zn.b;
  const up = Math.sqrt(2 * 28 * (rise + 1.2));
  b.entity({ type: 'jumppad', p: [x, y + 0.45, z], s: [w, 0.9, w], v: [0, up, fwd] });
  b.decor('box', [x, y + 0.03, z], [w + 0.4, 0.06, w + 0.4], 'dark');
  for (let k = -2; k <= 2; k++)
    b.decor('box', [x + k * (w / 5), y + 0.07, z], [0.08, 0.04, w], 'accent', { glow: 1 });
  // the shimmer column over it
  b.decor('box', [x, y + 3, z], [w * 0.7, 6, w * 0.7], 'glass', { glow: 0.08 });
}

/**
 * A stamping press over the line at (x, y, z): its head rests `rise` m up and stamps down every
 * cycle with a telegraph (it glows before it moves). `rest`: seconds up between stamps.
 */
export function press(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  o: { w?: number; d?: number; rise?: number; rest?: number; phase?: number } = {},
) {
  const b = zn.b;
  const w = o.w ?? 5,
    d = o.d ?? 3,
    rise = o.rise ?? 4.4;
  const hh = 1.2;
  b.entity({
    type: 'mover',
    lethal: true,
    telegraph: true,
    s: [w, hh, d],
    path: [
      [x, y + rise + hh / 2, z],
      [x, y + hh / 2, z],
    ],
    speed: 12,
    rest: o.rest ?? 1.8,
    pause: 0.4,
    phase: o.phase ?? 0,
  });
  // the frame and the ram
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * (w / 2 + 0.4), y + (rise + 2) / 2, z], [0.6, rise + 2, d + 0.6], 'dark');
  b.decor('box', [x, y + rise + 2.2, z], [w + 1.4, 0.8, d + 0.8], 'dark');
  b.decor('box', [x, y + 0.02, z], [w, 0.04, d], 'hazard', { glow: 0.3 });
}

/** A furnace: a squat brick body, an arched mouth lit from inside, a stack. */
export function furnace(zn: Zone, x: number, y: number, z: number, w = 6, h = 5, face: 1 | -1 = 1) {
  const b = zn.b;
  b.decor('box', [x, y + h / 2, z], [w, h, w], 'base');
  b.decor('box', [x + face * (w / 2 + 0.02), y + h * 0.3, z], [0.04, h * 0.4, w * 0.45], 'accent', {
    glow: 1.4,
  });
  b.decor('box', [x, y + h + 3, z], [w * 0.35, 6, w * 0.35], 'dark');
  b.decor('box', [x, y + h + 6.1, z], [w * 0.42, 0.4, w * 0.42], 'alt');
}

/** A chimney stack `h` high at (x, y, z), banded, its top glowing. */
export function stack(zn: Zone, x: number, y: number, z: number, h = 24, r = 1.6) {
  const b = zn.b;
  b.decor('pillar', [x, y + h / 2, z], [r * 2, h, r * 2], 'dark');
  for (let k = 1; k < 4; k++) b.decor('box', [x, y + (h * k) / 4, z], [r * 2.2, 0.3, r * 2.2], 'alt');
  b.decor('box', [x, y + h + 0.1, z], [r * 2.1, 0.2, r * 2.1], 'accent', { glow: 1.2 });
}

/** A riveted girder from a to b (decoration). */
export function girder(zn: Zone, a: Vec3Tuple, c: Vec3Tuple, mat: MatId = 'dark') {
  const dx = c[0] - a[0],
    dy = c[1] - a[1],
    dz = c[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const yaw = Math.atan2(dx, dz),
    pitch = -Math.atan2(dy, Math.hypot(dx, dz));
  zn.b.decor('box', [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], [0.4, 0.6, len], mat, {
    r: [pitch, yaw, 0],
  });
}

/** A stack of glowing ingots at (x, y, z) (cover-sized dressing). */
export function ingots(zn: Zone, x: number, y: number, z: number, n = 3) {
  for (let k = 0; k < n; k++)
    zn.b.decor(
      'box',
      [x + (k % 2) * 0.5, y + 0.2 + Math.floor(k / 2) * 0.4, z + (k % 3) * 0.3],
      [1.2, 0.36, 0.5],
      k % 2 ? 'accent' : 'alt',
      {
        glow: k % 2 ? 0.8 : 0,
      },
    );
}

/** A field of slag dressing either side of the line: black glass lumps and glowing cracks. */
export function slagField(zn: Zone, z0: number, z1: number, y: number, seed = 1) {
  const b = zn.b;
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let z = z0; z < z1; z += 5)
    for (const sx of [-1, 1]) {
      const x = zn.x + sx * (9 + rnd() * 14);
      b.decor('box', [x, y - 0.3, z + rnd() * 4], [3 + rnd() * 4, 0.6 + rnd() * 1.2, 3 + rnd() * 4], 'dark', {
        r: [0, rnd() * 3, 0],
      });
      if (rnd() > 0.5)
        b.decor('box', [x + 2, y - 0.55, z + 2], [0.3, 0.05, 4 + rnd() * 4], 'hazard', {
          glow: 1,
          r: [0, rnd() * 3, 0],
        });
    }
}

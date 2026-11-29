/**
 * Shaft: a vertical climb or descent.
 *
 * A square well with four walls, entered by a door at the foot of its near wall. Three ways up:
 *
 *  - `ledges`: giant steps spiralling round the inside, each two metres above the last (run at
 *    the next ledge and jump: the runner catches the lip and vaults up). After 4k+1 ledges the
 *    spiral arrives at the far wall, where the way out is;
 *  - `lift`: a platform that rides the well from the foot to the top and back;
 *  - `canyon` (canyon()): two facing walls with no floor, climbed by running one wall and kicking
 *    to the other. It gains height over distance, so it is a piece of its own.
 *
 * `descent` is the same well taken from the top: ledges to drop down, a door at the foot of the
 * far wall.
 *
 * Each emits the colliders, a checkpoint at the foot (and at the top of a long climb), and the
 * bot's line, and leaves the cursor at the way out.
 */
import type { MatId } from '../types';
import { wallX, wallZ } from './parts';
import type { Zone } from './zone';

export interface ShaftOpts {
  /** Inner width of the (square) well. Default 10. */
  w?: number;
  /** Ledge depth. Default 3. */
  ledge?: number;
  /** Number of ledges for a 'ledges' climb (4k+1: 5, 9, 13…), or the height in metres for a lift. */
  ledges?: number;
  height?: number;
  mode?: 'ledges' | 'lift';
  wallT?: number;
  wallMat?: MatId;
  ledgeMat?: MatId;
  /** Door size at the foot and the top. */
  doorW?: number;
  doorH?: number;
  /** Headroom of wall above the top landing. */
  crown?: number;
}

export interface Shaft {
  /** Centre of the well and the heights of its foot and its top landing. */
  x: number;
  z: number;
  y0: number;
  y1: number;
  w: number;
  /** Tops of the ledges, in climbing order: centre and height. */
  ledges: { x: number; y: number; z: number; side: 'r' | 'n' | 'l' | 's' }[];
}

const RISE = 2;

/** A vertical climb. The cursor ends outside the top door, on a landing at the new height. */
export function shaft(zn: Zone, o: ShaftOpts = {}): Shaft {
  const b = zn.b;
  const W = o.w ?? 10,
    lw = o.ledge ?? 3,
    t = o.wallT ?? 1;
  const mode = o.mode ?? 'ledges';
  const n = mode === 'ledges' ? (o.ledges ?? 5) : 0;
  if (mode === 'ledges' && n % 4 !== 1) throw new Error('shaft: ledges must be 4k+1 (5, 9, 13…)');
  const rise = mode === 'ledges' ? n * RISE : (o.height ?? 12);
  const y0 = zn.y,
    y1 = y0 + rise;
  const doorW = o.doorW ?? 4,
    doorH = o.doorH ?? 3.6;
  const crown = o.crown ?? 5;
  const H = rise + crown;
  const cx = zn.x,
    zs = zn.z,
    z0 = zs + t,
    z1 = z0 + W,
    cz = (z0 + z1) / 2;
  const hf = W / 2;
  const wm = o.wallMat ?? 'base',
    lm = o.ledgeMat ?? 'alt';
  zn.checkpoint(zs - 3);
  const liftSize = W - 1.2;
  if (mode === 'ledges') b.plat(cx, y0, cz, W + 2 * t, W + 2 * t, { mat: 'base' });
  else {
    // a lift rides in a pit: the floor is a ring round it, so nothing can stand under the platform
    const half = W / 2 + t,
      hole = liftSize / 2 + 0.05,
      rim = half - hole;
    b.plat(cx, y0, cz - hole - rim / 2, 2 * half, rim, { mat: 'base' });
    b.plat(cx, y0, cz + hole + rim / 2, 2 * half, rim, { mat: 'base' });
    for (const sx of [-1, 1]) b.plat(cx + sx * (hole + rim / 2), y0, cz, rim, 2 * hole, { mat: 'base' });
  }
  // where the top door is: a ledge climb arrives along the left wall (x = +hf - lw/2); a lift in the middle
  const exitX = mode === 'ledges' ? cx + hf - lw / 2 : cx;
  const exitW = mode === 'ledges' ? Math.min(doorW, lw) : doorW;
  wallX(zn, cx - hf - t, cx + hf + t, zs + t / 2, y0, H, t, [{ c: cx, w: doorW, h: doorH }], { mat: wm });
  // the far wall: its door opens at the top landing's height
  const farZ = z1 + t / 2;
  const lo = rise,
    hi = rise + doorH;
  // (built as three bands: below the door, either side of it, above it)
  b.solid({ p: [cx, y0 + lo / 2, farZ], s: [W + 2 * t, lo, t], mat: wm });
  const leftW = cx + hf + t - (exitX + exitW / 2),
    rightW = exitX - exitW / 2 - (cx - hf - t);
  if (leftW > 0.01)
    b.solid({ p: [exitX + exitW / 2 + leftW / 2, y0 + (lo + hi) / 2, farZ], s: [leftW, doorH, t], mat: wm });
  if (rightW > 0.01)
    b.solid({
      p: [exitX - exitW / 2 - rightW / 2, y0 + (lo + hi) / 2, farZ],
      s: [rightW, doorH, t],
      mat: wm,
    });
  if (H - hi > 0.05) b.solid({ p: [cx, y0 + (hi + H) / 2, farZ], s: [W + 2 * t, H - hi, t], mat: wm });
  wallZ(zn, cx - hf - t / 2, z0, z1, y0, H, t, [], { mat: wm });
  wallZ(zn, cx + hf + t / 2, z0, z1, y0, H, t, [], { mat: wm });
  // a coping round the top
  b.decor('box', [cx, y0 + H + 0.2, zs + t / 2], [W + 2 * t + 0.5, 0.4, t + 0.5], 'dark');
  b.decor('box', [cx, y0 + H + 0.2, farZ], [W + 2 * t + 0.5, 0.4, t + 0.5], 'dark');
  for (const sx of [-1, 1])
    b.decor('box', [cx + sx * (hf + t / 2), y0 + H + 0.2, cz], [t + 0.5, 0.4, W - 0.5], 'dark');

  const ledges: Shaft['ledges'] = [];
  zn.at(cx, y0, zs - 1);
  if (mode === 'ledges') {
    // the spiral. Ledge k (0-based) is on wall k mod 4: right (-X)… the first is reached from the
    // floor heading +X along the near wall, so it stands on the LEFT wall (x = +hf), then the far
    // wall, the right wall, the near wall, and round again.
    //   k%4 = 0: left wall  — runs +Z   (rect x [hf-lw, hf],  z [-hf, hf-lw])
    //   k%4 = 1: far wall   — runs -X   (rect x [-hf+lw, hf], z [hf-lw, hf])
    //   k%4 = 2: right wall — runs -Z   (rect x [-hf, -hf+lw], z [-hf+lw, hf])
    //   k%4 = 3: near wall  — runs +X   (rect x [-hf, hf-lw], z [-hf, -hf+lw])
    const m = hf - lw / 2; // centre line of the ledges
    // the run-up: in by the door, to the near-right corner, then along the near wall at the first ledge
    zn.at(cx - hf + 1.5, y0, cz - m, undefined, 0.8);
    for (let k = 0; k < n; k++) {
      const y = y0 + (k + 1) * RISE;
      const q = k % 4;
      let rx: number, rz: number, rw: number, rd: number;
      if (q === 0) [rx, rz, rw, rd] = [m, -lw / 2, lw, W - lw];
      else if (q === 1) [rx, rz, rw, rd] = [lw / 2, m, W - lw, lw];
      else if (q === 2) [rx, rz, rw, rd] = [-m, lw / 2, lw, W - lw];
      else [rx, rz, rw, rd] = [-lw / 2, -m, W - lw, lw];
      // the last ledge is the top landing: it reaches the far wall's door
      if (k === n - 1) {
        rd = W;
        rz = 0;
      }
      zn.noSupport.add(b.solid({ p: [cx + rx, y - 0.3, cz + rz], s: [rw, 0.6, rd], mat: lm }));
      b.decor('box', [cx + rx, y + 0.012, cz + rz], [rw - 0.5, 0.02, rd - 0.5], 'accent', { glow: 0.25 });
      ledges.push({ x: cx + rx, y, z: cz + rz, side: (['l', 'n', 'r', 's'] as const)[q] });
      // the bot: run along the ledge below toward this one's end face and jump 2.7 m short of it
      const from = y - RISE;
      if (q === 0) {
        // heading +X along the near wall (floor or a near-wall ledge) at z = -m; face at x = hf - lw
        zn.at(cx + hf - lw - 2.7, from, cz - m, 'j', 0.6);
        zn.at(cx + m, y, cz - m, undefined, 1.1);
      } else if (q === 1) {
        // heading +Z along the left wall at x = m; face at z = hf - lw
        zn.at(cx + m, from, cz + hf - lw - 2.7, 'j', 0.6);
        zn.at(cx + m, y, cz + m, undefined, 1.1);
      } else if (q === 2) {
        // heading -X along the far wall at z = m; face at x = -hf + lw
        zn.at(cx - hf + lw + 2.7, from, cz + m, 'j', 0.6);
        zn.at(cx - m, y, cz + m, undefined, 1.1);
      } else {
        // heading -Z along the right wall at x = -m; face at z = -hf + lw
        zn.at(cx - m, from, cz - hf + lw + 2.7, 'j', 0.6);
        zn.at(cx - m, y, cz - m, undefined, 1.1);
      }
    }
    // out along the top landing through the door
    zn.at(exitX, y1, z1 - 1.5, undefined, 1.2);
  } else {
    // the lift: a platform that fills the middle of the well, level with the floor at rest
    b.entity({
      type: 'mover',
      id: zn.uid('lift'),
      s: [liftSize, 0.6, liftSize],
      path: [
        [cx, y0 - 0.3, cz],
        [cx, y1 - 0.3, cz],
      ],
      speed: 4.5,
      pause: 1.8,
      mat: 'alt',
    });
    // a sill inside the top door to step off onto (corbelled from the far wall)
    zn.noSupport.add(b.solid({ p: [cx, y1 - 0.3, z1 - 0.3], s: [doorW, 0.6, 0.6], mat: lm }));
    // wait in the doorway for the platform, ride it, step off at the top
    zn.at(cx, y0, zs + t / 2, 'w', 0.8);
    zn.at(cx, y0, cz, 'w', 1.4);
    zn.at(cx, y1, cz + 0.4, undefined, 1.4);
    zn.at(cx, y1, z1 - 0.3, undefined, 1.2);
  }
  // the top landing outside the door
  const out = 8;
  zn.x = exitX;
  zn.y = y1;
  b.plat(exitX, y1, z1 + t + out / 2, Math.max(exitW + 2, 8), out, { mat: 'base' });
  zn.at(exitX, y1, z1 + t + 2);
  zn.z = z1 + t + out;
  zn.checkpoint(z1 + t + 3);
  return { x: cx, z: cz, y0, y1, w: W, ledges };
}

/**
 * A descent: the same well entered at the top. The runner steps off the entry landing and drops
 * from ledge to ledge round the walls (`ledges` of them, each `RISE` lower), leaving by a door at
 * the foot of the far wall. The cursor ends outside it at the new, lower height.
 */
export function descent(zn: Zone, o: ShaftOpts = {}) {
  const b = zn.b;
  const W = o.w ?? 10,
    lw = o.ledge ?? 3.4,
    t = o.wallT ?? 1;
  const n = o.ledges ?? 4;
  if (n % 2)
    throw new Error('descent: ledges must be even (the last one is on the near wall, clear of the way out)');
  const drop = (n + 1) * RISE;
  const yTop = zn.y,
    yFoot = yTop - drop;
  const doorW = o.doorW ?? 4,
    doorH = o.doorH ?? 3.6;
  const crown = o.crown ?? 4.5;
  const H = drop + crown;
  const cx = zn.x,
    zs = zn.z,
    z0 = zs + t,
    z1 = z0 + W,
    cz = (z0 + z1) / 2;
  const hf = W / 2;
  const wm = o.wallMat ?? 'base',
    lm = o.ledgeMat ?? 'alt';
  zn.checkpoint(zs - 3);
  b.plat(cx, yFoot, cz, W + 2 * t, W + 2 * t, { mat: 'base' });
  // near wall: solid below the entry door, the door at the top
  const nearZ = zs + t / 2;
  b.solid({ p: [cx, yFoot + drop / 2, nearZ], s: [W + 2 * t, drop, t], mat: wm });
  const side = (W + 2 * t - doorW) / 2;
  for (const sx of [-1, 1])
    b.solid({ p: [cx + sx * (doorW / 2 + side / 2), yTop + doorH / 2, nearZ], s: [side, doorH, t], mat: wm });
  if (crown - doorH > 0.05)
    b.solid({ p: [cx, yTop + (doorH + crown) / 2, nearZ], s: [W + 2 * t, crown - doorH, t], mat: wm });
  wallX(zn, cx - hf - t, cx + hf + t, z1 + t / 2, yFoot, H, t, [{ c: cx, w: doorW, h: doorH }], { mat: wm });
  wallZ(zn, cx - hf - t / 2, z0, z1, yFoot, H, t, [], { mat: wm });
  wallZ(zn, cx + hf + t / 2, z0, z1, yFoot, H, t, [], { mat: wm });
  b.decor('box', [cx, yFoot + H + 0.2, nearZ], [W + 2 * t + 0.5, 0.4, t + 0.5], 'dark');
  b.decor('box', [cx, yFoot + H + 0.2, z1 + t / 2], [W + 2 * t + 0.5, 0.4, t + 0.5], 'dark');
  for (const sx of [-1, 1])
    b.decor('box', [cx + sx * (hf + t / 2), yFoot + H + 0.2, cz], [t + 0.5, 0.4, W - 0.5], 'dark');
  // an entry sill, then ledges alternating far / near, each lower, so the drop is taken in steps
  zn.noSupport.add(b.solid({ p: [cx, yTop - 0.3, z0 + 0.9], s: [doorW, 0.6, 1.8], mat: lm }));
  zn.at(cx, yTop, zs - 1);
  zn.at(cx, yTop, z0 + 1.2, undefined, 0.9);
  for (let k = 0; k < n; k++) {
    const y = yTop - (k + 1) * RISE;
    const far = k % 2 === 0;
    const lz = far ? cz + hf - lw / 2 : cz - hf + lw / 2;
    zn.noSupport.add(b.solid({ p: [cx, y - 0.3, lz], s: [W, 0.6, lw], mat: lm }));
    b.decor('box', [cx, y + 0.012, lz], [W - 0.5, 0.02, lw - 0.5], 'accent', { glow: 0.25 });
    zn.at(cx, y, lz, undefined, 1.3);
  }
  // off the last ledge (on the near wall) to the floor, and out by the far door
  zn.at(cx, yFoot, cz + 0.5, undefined, 1.2);
  zn.at(cx, yFoot, z1 - 1, undefined, 1.2);
  zn.y = yFoot;
  const out = 8;
  b.plat(cx, yFoot, z1 + t + out / 2, Math.max(doorW + 2, 8), out, { mat: 'base' });
  zn.at(cx, yFoot, z1 + t + 2);
  zn.z = z1 + t + out;
  zn.checkpoint(z1 + t + 3);
  return { x: cx, z: cz, yTop, yFoot };
}

/**
 * A wall-kick canyon: two facing walls with no floor between them, climbed by running along one
 * and kicking across to the other. Each run and kick gains about two metres; `kicks` of them
 * carry the runner up to a ledge at the far end (the proven geometry of the Verticality course).
 */
export function canyon(zn: Zone, kicks = 4, mat: MatId = 'alt') {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const runUp = 8;
  const rise = kicks * 2 + 1;
  b.plat(x, y, z0 + runUp / 2, 10, runUp, { mat: 'base' });
  zn.checkpoint(z0 + 2);
  // the walls start over the end of the run-up floor and stand well above the top ledge
  const w0 = z0 + runUp - 4,
    w1 = z0 + runUp + 3.4 + 8.5 * kicks;
  b.wall(x - 2.1, y - 3, (w0 + w1) / 2, 0.8, rise + 11, w1 - w0, { mat });
  b.wall(x + 2.1, y - 3, (w0 + w1) / 2, 0.8, rise + 11, w1 - w0, { mat });
  zn.pt(-0.9, 0, z0 + runUp - 3);
  zn.pt(-0.9, 0, z0 + runUp - 0.6, 'j', 0.6);
  let z = z0 + runUp - 0.6 + 8;
  for (let k = 0; k < kicks; k++) {
    zn.pt(k % 2 ? 1.33 : -1.33, 2.2 + k * 2, z, 'wj', 0.5);
    z += 8.5;
  }
  const top = y + rise;
  // the ledge at the top, two metres beyond the walls' end
  b.plat(x, top, w1 + 2 + 9, 8, 18, { mat: 'base' });
  zn.y = top;
  zn.pt(0, 0, w1 + 8);
  zn.z = w1 + 20;
  return { top };
}

/**
 * Traversal pieces for campaign zones that the section library does not have in a plain form:
 * the same proven dimensions (see levels/sections.ts), without the Trials' lasers and neon.
 */
import type { MatId } from '../types';
import type { Zone } from './zone';

export interface HurdleOpts {
  w?: number;
  /** What each obstacle is, in order: 's' a low beam to slide under, 'j' a low wall to jump or vault. */
  pattern?: string;
  mat?: MatId;
  /** Called for each obstacle so the level can dress it: kind, z, and the floor height. */
  dress?: (kind: 's' | 'j', z: number, y: number) => void;
}

/**
 * A run of low beams to slide under and low walls to jump, 10.5 m apart, on one long floor.
 * A checkpoint stands on its first metres.
 */
export function hurdleRun(zn: Zone, o: HurdleOpts = {}) {
  const b = zn.b,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 9,
    pat = o.pattern ?? 'sjsj';
  const len = pat.length * 10.5 + 12;
  b.plat(zn.x, y, z0 + len / 2, w, len);
  zn.checkpoint(z0 + 3);
  for (let k = 0; k < pat.length; k++) {
    const z = z0 + 10 + k * 10.5;
    if (pat[k] === 's') {
      // a beam whose underside is 1.05 m up: slide under it
      b.solid({ p: [zn.x, y + 1.75, z], s: [w, 1.4, 1.6], mat: o.mat ?? 'dark' });
      b.strip([zn.x, y + 1.02, z - 0.82], [w - 1, 0.05, 0.05], 0.8);
      zn.pt(0, 0, z - 2.6, 's');
      zn.pt(0, 0, z + 4, 'u');
      o.dress?.('s', z, y);
    } else {
      // a low wall, 0.8 m: jump it (or run at it and vault)
      b.solid({ p: [zn.x, y + 0.4, z], s: [w - 0.6, 0.8, 0.6], mat: o.mat ?? 'base' });
      zn.pt(0, 0, z - 1.8, 'j', 0.6);
      o.dress?.('j', z, y);
    }
  }
  zn.pt(0, 0, z0 + len - 2);
  zn.z = z0 + len;
}

/**
 * A row of parked things to run along the top of: `n` blocks `h` high, `len` long, `gap` apart,
 * on a floor. The runner jumps at the first (catching its lip), runs the tops, hopping the gaps,
 * and drops off the last. Returns each block's centre z.
 */
export function roofRun(
  zn: Zone,
  n: number,
  o: { w?: number; h?: number; len?: number; gap?: number; floorW?: number; mat?: MatId } = {},
) {
  const b = zn.b,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 3,
    h = o.h ?? 2,
    len = o.len ?? 9,
    gap = o.gap ?? 2.2;
  const lead = 10,
    total = lead + n * len + (n - 1) * gap + 10;
  b.plat(zn.x, y, z0 + total / 2, o.floorW ?? 9, total);
  zn.checkpoint(z0 + 3);
  const centres: number[] = [];
  let z = z0 + lead;
  // run at the first block and jump 2.7 m short: the runner catches the lip and vaults up
  zn.pt(0, 0, z - 2.7, 'j', 0.6);
  for (let k = 0; k < n; k++) {
    b.solid({ p: [zn.x, y + h / 2, z + len / 2], s: [w, h, len], mat: o.mat ?? 'alt' });
    centres.push(z + len / 2);
    zn.pt(0, h, z + 1.5, undefined, 1.2);
    // (a hop along the roofs aims at the next roof, not at its own take-off: a runner coming in
    // off the line otherwise carries the sideways step into the air, 1-9's crown leads)
    if (k < n - 1) zn.pt(0, h, z + len - 0.9, 'j+line', 0.7);
    z += len + gap;
  }
  zn.pt(0, h, z - gap - 0.6, undefined, 1);
  zn.pt(0, 0, z0 + total - 2, undefined, 1.6);
  zn.z = z0 + total;
  return centres;
}

/**
 * Giant steps: `n` ledges each two metres above the last and `depth` deep. Run at each and jump:
 * the runner catches the lip and vaults up (the proven dimensions of the Verticality course).
 * Starts with a run-up floor; the cursor ends on the top step.
 */
export function giantSteps(zn: Zone, n: number, o: { w?: number; depth?: number; mat?: MatId } = {}) {
  const b = zn.b,
    y = zn.y,
    z0 = zn.z;
  const w = o.w ?? 10,
    depth = o.depth ?? 6;
  const runUp = 8;
  b.plat(zn.x, y, z0 + runUp / 2, w, runUp);
  zn.checkpoint(z0 + 2);
  let z = z0 + runUp;
  for (let k = 0; k < n; k++) {
    const top = y + (k + 1) * 2;
    const last = k === n - 1;
    const d = last ? depth + 4 : depth;
    // each step is a block from the floor below up to its top, so the flight is one solid stair
    b.solid({
      p: [zn.x, (top + y - 1) / 2, z + d / 2],
      s: [w, top - y + 1, d],
      mat: o.mat ?? (k % 2 ? 'alt' : 'base'),
    });
    b.strip([zn.x, top - 0.02, z - 0.03], [w - 1, 0.07, 0.07], 0.8);
    zn.pt(0, k * 2, z - 2.7, 'j', 0.6);
    zn.pt(0, (k + 1) * 2, z + (last ? d - 2 : 2.4), undefined, 1.1);
    z += d;
  }
  zn.y = y + n * 2;
  zn.z = z;
}

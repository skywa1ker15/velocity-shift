/**
 * Set pieces: one big moment in a sector. The first comes near the start of sector 2, in an easy
 * version, so that every runner meets one; then sectors 4 and 6 and every third from there have one,
 * about two thirds of the way through.
 *
 *  - towerFall: a tower on the far side of a chasm comes down across it, and is the only way over.
 *  - trainRoof: a drop onto the roofs of a moving train, along its cars, and off at the front.
 *  - longSlide: a long, steep, winding slide, thrown off its end over a chasm.
 *
 * Each is laid through a `Course` like any section and keeps its rules (levels/sections.ts): a
 * checkpoint on a clear run-up, only moves the runner always has, a long floor after it. `e` is how
 * hard it is, 0 (sector 6, safe door) to 1, and down to EASIEST for the first of a run: wider, with
 * shorter gaps.
 *
 * The train stands still in the simulation and the world is drawn rushing past it (SetPieceView). A
 * runner on a train sees just that, and everything that needs an exact place keeps one: roofs are
 * ordinary floors, a respawn needs no timetable, a ghost runs on the same cars, the Fade follows a
 * line that stays put, and nobody is let off at the far end 25 m/s too fast.
 */
import { makeRng, type Vec3Tuple } from '../core/math';
import { BendMap, type Bend } from '../levels/bend';
import type { Lay } from '../levels/rides';
import type { LevelData, StructureDef } from '../levels/types';
import type { SetPieceId, TwistId } from './kinds';
import { twistOf } from './twists';

type Rng = () => number;

/** The first sector with one, and the lowest `e` there is. */
export const SET_PIECE_FROM = 2;
export const EASIEST = -0.6;
/** Every second sector at first, then every third. */
export const hasSetPiece = (n: number) => n >= SET_PIECE_FROM && n % (n < 6 ? 2 : 3) === 0;
const ALL: readonly SetPieceId[] = ['towerFall', 'trainRoof', 'longSlide'];

/** What the player reads as it starts, and the style it pays once it is behind them. */
export const SET_PIECES: Record<SetPieceId, { label: string; sub: string; style: string; pays: number }> = {
  towerFall: { label: 'TOWER DOWN', sub: 'Run along it', style: 'Tower run', pays: 260 },
  trainRoof: { label: 'TRAIN ROOF', sub: 'Jump the gaps', style: 'Train run', pays: 260 },
  longSlide: { label: 'LONG SLIDE', sub: 'Slide and steer', style: 'Long slide', pays: 260 },
};

/**
 * Sector `n`'s set piece. Worked out from the first up each time, so "never the same one twice
 * running" depends on the seed and the number alone, whichever doors are taken. The long slide is
 * never paired with low gravity: a slide would leave the slope, and the steering with it.
 */
export function setPieceOf(seed: number, n: number): SetPieceId | null {
  if (!hasSetPiece(n)) return null;
  let last: SetPieceId | null = null;
  for (let k = SET_PIECE_FROM; k <= n; k++) {
    if (!hasSetPiece(k)) continue;
    const r = makeRng((Math.imul(seed ^ (k * 0xc2b2ae35), 0x85ebca6b) >>> 0) % 0x7fffffff);
    r(); // (neighbouring seeds start alike)
    const low = twistOf(seed, k) === 'lowGravity';
    const pool = ALL.filter((p) => p !== last && !(low && p === 'longSlide'));
    last = pool[Math.floor(r() * pool.length)];
  }
  return last;
}

/** A car of the train, in the set piece's own frame. */
export interface Car {
  z0: number;
  z1: number;
  w: number;
  /** The middle of the frame to slide under, if it carries one. */
  gantry?: number;
}

/**
 * Where a set piece is. It has a frame of its own: the origin at floor height on the edge the runner
 * leaves the ground from, +z the way they run, +x to their left.
 */
export interface SetPiece {
  id: SetPieceId;
  e: number;
  origin: Vec3Tuple;
  /** Heading of its +z (radians from the world's +Z toward +X). */
  yaw: number;
  /** Back on solid ground, this far along (m), at this height, this far to the side. */
  end: number;
  endY: number;
  endX: number;
  /** Below this height (its own frame) the runner is lost, and why. Nothing: the ordinary fall. */
  pit?: { y: number; cause: 'train' | 'tower' };
  /** Volumes nothing else may be placed in: middle and size, in its own frame. */
  space: { p: Vec3Tuple; s: Vec3Tuple }[];
  cars?: Car[];
  /** Height of the train's roof. */
  roof?: number;
}

/** Laid, before the course is bent: the set piece and the z of its origin. */
type Laid = Omit<SetPiece, 'origin' | 'yaw' | 'id' | 'e'>;
export interface Cursor {
  x: number;
  y: number;
  z: number;
}

/** Height of a frame's opening: the same as the arches of a hurdle section. */
const OPENING = 1.05;

/** A clear floor of `len` m up to the edge, with a checkpoint, and arrows on to the edge at `aim`. */
function runUp(l: Lay, len: number, w = 13): number {
  const { b, x, y } = l;
  const edge = l.z + len;
  // (no keel under its last part: the train comes in below it)
  b.plat(x, y, l.z + (len - 24) / 2, w, len - 24, { mat: l.base });
  b.plat(x, y, edge - 12, w, 24, { mat: l.base, dress: false });
  l.cp(l.z + 4);
  for (const s of [-1, 1]) b.strip([x + s * (w / 2 - 0.2), y + 0.02, edge - 12], [0.2, 0.04, 23], 1);
  b.strip([x, y + 0.03, edge - 0.4], [w - 1.2, 0.05, 0.3], 1);
  for (const dz of [5, 6.6, 8.2])
    for (const s of [-1, 1])
      b.decor('box', [x + s * 0.8, y + 0.04, edge - dz], [0.34, 0.05, 2.2], 'accent', {
        glow: 1,
        r: [0, -s * 0.7, 0],
      });
  l.pt(0, 0, l.z + 12);
  return edge;
}

/** The solid ground after a set piece, with a lit near edge. */
function ground(l: Lay, x: number, y: number, z: number, len: number, w: number, dress = true) {
  l.b.plat(x, y, z + len / 2, w, len, { mat: l.base, dress });
  l.b.strip([x, y + 0.03, z + 0.4], [w - 1.2, 0.05, 0.3], 1);
}

// ===== the falling tower =====================================================================

export const TOWER = {
  /** Metres before the edge at which it starts to go, and by which it is always down. */
  go: 44,
  down: 4,
  /** Its thickness, once it lies across: the drop from its upper side to its lower. */
  depth: 5,
} as const;

function layTower(l: Lay, r: Rng, e: number, twist: TwistId | null): [Laid, Cursor] {
  const { b, x, y } = l;
  const low = twist === 'lowGravity';
  const side = r() < 0.5 ? 1 : -1;
  const edge = runUp(l, 56);
  const chasm = 40 + 8 * e;
  const far = edge + chasm;
  const w = 7 - 1.8 * e;
  // it stands off the far side's near edge, beside the way on, and falls back toward the runner: its
  // foot is `off` m to the side, its top comes down on the edge in front of them
  const off = side * 8;
  const footZ = far - TOWER.depth / 2 - 0.4;
  const reach = Math.hypot(off, footZ - (edge - 1));
  const gx = -off / reach,
    gz = -(footZ - (edge - 1)) / reach;
  // storeys, from the foot up. The tower breaks as it lands: what is above a break slides on by `gap`
  const gap = 3 + 1.6 * e;
  const n = low || e < 0.6 ? 6 : 8;
  const breaks = low || e < 0.6 ? [3] : [3, 6];
  const storey = (reach - gap * breaks.length) / n;
  const id = `tower-${Math.round(edge)}`;
  b.trigger([x, y + 2, edge - TOWER.go], [15, 6, 3], id);
  // (its upper side ends up a hair above both floors)
  const foot: Vec3Tuple = [x + off, y + 0.08 - TOWER.depth / 2, footZ];
  const yaw = Math.atan2(gx, gz);
  /** Metres from the foot at which each storey lies, once down. */
  const at: number[] = [];
  for (let i = 0; i < n; i++) {
    const slid = gap * breaks.filter((k) => i >= k).length;
    at.push(i * storey + slid);
    const parts: StructureDef['parts'] = [
      { p: [0, (i + 0.5) * storey, 0], s: [w, storey, TOWER.depth], mat: 'alt' },
    ];
    const mid = (i + 0.5) * storey;
    const back = -TOWER.depth / 2;
    // the side that ends up on top: lit edges to run between, and window slots across
    for (const s of [-1, 1])
      parts.push({ p: [s * (w / 2 - 0.25), mid, back - 0.01], s: [0.2, storey - 0.5, 0.06], mat: 'accent' });
    // (windows lie flush in it, so it still reads as a tower underfoot)
    for (const s of [-1, 1])
      for (const k of [-0.22, 0.12])
        parts.push({
          p: [s * w * 0.21, mid + k * storey, back - 0.005],
          s: [w * 0.2, storey * 0.24, 0.05],
          mat: 'glass',
        });
    parts.push({ p: [0, (i + 1) * storey - 0.3, back - 0.008], s: [w - 0.8, 0.6, 0.05], mat: 'dark' });
    // the sides: a ledge round each storey, and tall lit windows that show how big it is
    for (const s of [-1, 1]) {
      parts.push({
        p: [s * (w / 2 + 0.2), (i + 1) * storey - 0.3, 0],
        s: [0.5, 0.6, TOWER.depth - 0.4],
        mat: 'dark',
      });
      for (const k of [-1, 1])
        parts.push({
          p: [s * (w / 2 + 0.02), mid - 0.2, k * 1.1],
          s: [0.08, storey * 0.45, 0.9],
          mat: 'glass',
        });
    }
    // the face the runner sees come down on them
    parts.push({
      p: [0, (i + 1) * storey - 0.3, TOWER.depth / 2 + 0.2],
      s: [w + 0.9, 0.6, 0.5],
      mat: 'dark',
    });
    for (const k of [-1, 0, 1])
      parts.push({
        p: [k * w * 0.3, mid - 0.2, TOWER.depth / 2 + 0.02],
        s: [w * 0.14, storey * 0.5, 0.08],
        mat: 'glass',
      });
    const move = slid ? ([gx * slid, 0, gz * slid] as Vec3Tuple) : undefined;
    b.entity({
      type: 'structure',
      id: `${id}-${i}`,
      on: id,
      p: [...foot],
      r: [0, yaw, 0],
      parts,
      warn: 0.8,
      steps: [{ t: 2.1, rot: [gz, 0, -gx, 90], move, ease: 'in' }],
      fall: 2.4,
      // down before anyone can reach the edge, however fast; then each storey goes behind the runner
      lead: {
        p: [x, y, edge],
        f: [0, 0, 1],
        from: 24,
        to: TOWER.down,
        gone: footZ - edge + gz * at[i] + 2.5,
      },
    });
  }
  // what it stood on: a pier out of the drop, just clear of its foot once it lies down
  b.decor('box', [foot[0], y - 34 - TOWER.depth, footZ], [w + 3, 60, TOWER.depth + 1.5], 'dark');
  b.decor('box', [foot[0], y - 4.6 - TOWER.depth / 2, footZ], [w + 1.2, 1.4, TOWER.depth], 'alt');

  const x1 = x + side * 5;
  ground(l, x1, y, far, 30, 17);
  // the line: along the middle of it, a jump at each break and off its foot
  const pt = (t: number, act?: string, rr?: number) => l.pt(off + gx * t, 0.08, footZ + gz * t, act, rr);
  l.pt(0, 0, edge - 14);
  pt(reach - 2.4);
  const j = low ? 'j+line' : 'j';
  for (const k of [...breaks].reverse()) {
    pt(at[k] + 1.3, j, 0.6);
    pt(at[k] - gap - storey * 0.8);
  }
  pt(1.2, j, 0.6);
  l.pt(side * 6.4, 0, far + 9, undefined, 2);
  l.pt(side * 5, 0, far + 27);
  return [
    {
      end: chasm + 2,
      endY: 0,
      endX: side * 7,
      pit: { y: -13, cause: 'tower' },
      space: [{ p: [off / 2, 14, chasm / 2 - 4], s: [34, 80, chasm + 8] }],
    },
    { x: x1, y, z: far + 30 },
  ];
}

// ===== the train =============================================================================

function layTrain(l: Lay, _r: Rng, e: number, twist: TwistId | null): [Laid, Cursor] {
  const { b, x, y } = l;
  const low = twist === 'lowGravity';
  const edge = runUp(l, 42);
  const DROP = 2.4;
  const roof = -DROP;
  const w = 6 - 1.4 * e;
  // (in low gravity a runner who steps off a car at full pace still catches the next: no wider here)
  const gap = low ? 3.4 + 0.6 * e : 3.4 + 1.5 * e;
  const len = low ? 30 : 22;
  const n = low || e < 0 ? 3 : e < 0.5 ? 4 : 5;
  const frames = low || e < 0.5 ? [1] : [1, 3];
  const cars: Car[] = [];
  let z = -2;
  for (let i = 0; i < n; i++) {
    // (the first reaches a little under the floor it is boarded from)
    // (one with a frame is longer: room to land from the fastest jump before it, and to stand after)
    const framed = frames.includes(i);
    const c: Car = { z0: z, z1: z + len + (i ? 0 : 3) + (framed && !low ? 6 : 0), w };
    if (framed) c.gantry = c.z0 + (low ? 22 : 19);
    cars.push(c);
    z = c.z1 + gap;
  }
  const far = z;
  const still = (p: Vec3Tuple, s: Vec3Tuple) =>
    b.entity({ type: 'mover', visible: false, s, path: [[x + p[0], y + p[1], edge + p[2]]], speed: 1 });
  l.pt(0, 0, edge - 1);
  const j = low ? 'j+line' : 'j';
  for (const c of cars) {
    still([0, roof - 1.6, (c.z0 + c.z1) / 2], [c.w, 3.2, c.z1 - c.z0]);
    if (c.gantry !== undefined) {
      still([0, roof + OPENING + 0.65, c.gantry], [c.w, 1.3, 1.6]);
      l.pt(0, roof, edge + c.gantry - 3, 's');
      l.pt(0, roof, edge + c.gantry + 3.2, 'u');
    } else l.pt(0, roof, edge + (c.z0 + c.z1) / 2, undefined, 2);
    l.pt(0, roof, edge + c.z1 - 1.4, j, 0.6);
  }
  ground(l, x, y + roof, edge + far, 28, 13, false);
  l.pt(0, roof, edge + far + 9, undefined, 2);
  l.pt(0, roof, edge + far + 26);
  return [
    {
      end: far + 1.5,
      endY: roof,
      endX: 0,
      pit: { y: roof - 3, cause: 'train' },
      cars,
      roof,
      space: [{ p: [0, 4, far / 2 - 6], s: [46, 44, far + 62] }],
    },
    { x, y: y + roof, z: edge + far + 28 },
  ];
}

// ===== the long slide ========================================================================

function laySlide(l: Lay, r: Rng, e: number): [Laid, Cursor] {
  const { b, x, y } = l;
  const edge = runUp(l, 34);
  const W = 11 - 1.4 * e;
  const PIECE = 4;
  const pieces = Math.round((92 + 28 * e) / PIECE);
  const L = pieces * PIECE;
  const side = r() < 0.5 ? 1 : -1;
  const smooth = (k: number) => {
    k = Math.min(1, Math.max(0, k));
    return k * k * (3 - 2 * k);
  };
  // steep to start with, then just steep enough to hold the pace a slide has by then
  const slope = (z: number) => (z < 4 ? 0.2 : z < 22 ? 0.37 : z < L - PIECE ? 0.25 : 0.06);
  const ys = [0];
  for (let i = 0; i < pieces; i++) ys.push(ys[i] - slope(i * PIECE + 1) * PIECE);
  const yAt = (z: number) => {
    const i = Math.min(pieces - 1, Math.max(0, Math.floor(z / PIECE)));
    return ys[i] + ((ys[i + 1] - ys[i]) * (z - i * PIECE)) / PIECE;
  };
  // it winds one way and back, and is straight again at both ends
  const mid = (z: number) =>
    side * (4.6 + e) * Math.sin((z / L) * Math.PI * 2) * smooth(z / 16) * smooth((L - z) / 16);
  const w0: Vec3Tuple = [x, y, edge];
  const at = (dx: number, dy: number, z: number): Vec3Tuple => [w0[0] + dx, w0[1] + dy, edge + z];
  for (let i = 0; i < pieces; i++) {
    const z0 = i * PIECE,
      z1 = z0 + PIECE,
      m = (mid(z0) + mid(z1)) / 2,
      lean = Math.abs(mid(z1) - mid(z0));
    // (every piece faces straight on, so the tops of neighbours are one flat slope: only the sides,
    // hidden under the banks, go in steps)
    b.ramp(at(m, ys[i], z0), at(m, ys[i + 1], z1), W + lean + 1, { h: 0.8, mat: i % 2 ? l.alt : l.base });
    for (const s of [-1, 1]) {
      const o = s * (W / 2 + 0.4),
        // (tall: at an upgraded runner's speed a low bank would be a ramp out)
        top = 2.6;
      b.ramp(at(mid(z0) + o, ys[i] + top, z0 - 0.1), at(mid(z1) + o, ys[i + 1] + top, z1 + 0.1), 0.8, {
        h: 3.6,
        mat: 'dark',
      });
      const yaw = Math.atan2(mid(z1) - mid(z0), PIECE),
        pitch = Math.atan2(ys[i] - ys[i + 1], PIECE);
      b.decor(
        'box',
        at(m + o, (ys[i] + ys[i + 1]) / 2 + top + 0.04, z0 + PIECE / 2),
        [0.22, 0.08, 4.1],
        'accent',
        {
          glow: 1,
          r: eulerYawPitch(yaw, pitch),
        },
      );
    }
    // hoops over it: they stream past, and show the next bend
    if (i % 3 === 1) {
      const m0 = mid(z0),
        h = 7.5;
      for (const s of [-1, 1])
        b.decor('box', at(m0 + s * (W / 2 + 1.3), ys[i] + h / 2 - 2, z0), [0.7, h + 4, 0.7], 'dark');
      b.decor('box', at(m0, ys[i] + h + 0.3, z0), [W + 3.6, 0.7, 0.9], l.alt);
      b.decor('box', at(m0, ys[i] + h - 0.1, z0), [W + 1.6, 0.08, 0.25], 'accent', { glow: 1 });
    }
  }
  l.pt(0, 0, edge - 2, 's');
  l.pt(0, yAt(8), edge + 8, undefined, 2);

  // ----- things to steer round: each leaves a way through at `way` (m from the middle)
  const SLOT = 4.8 - 0.4 * e;
  // (far enough apart for a slide's own steering, at an upgraded runner's 45 m/s)
  const step = 24 - 2 * e;
  let way = side;
  for (let z = 27; z < L - 13; z += step) {
    way = -Math.sign(way) * (1.1 + r() * 0.9);
    const m = mid(z),
      f = yAt(z);
    const k = r();
    const block = (a: number, c: number) => {
      if (c - a < 0.5) return;
      const cx = m + (a + c) / 2;
      b.solid({ p: at(cx, f + 1.2, z), s: [c - a, 4.4, 1.4], mat: l.alt });
      b.decor('box', at(cx, f + 3.46, z), [c - a + 0.3, 0.16, 1.7], 'accent', { glow: 1 });
      b.decor('box', at(cx, f + 1.9, z - 0.74), [Math.max(0.3, c - a - 0.8), 0.3, 0.08], 'accent', {
        glow: 1,
      });
    };
    const half = W / 2;
    if (k < 0.34) {
      // a pillar off the middle: room on its wide side for anyone, on the other for the bold
      const c = -Math.sign(way) * 1.1;
      block(c - 1.5, c + 1.5);
      way = Math.sign(way) * 2.4;
    } else {
      block(-half, way - SLOT / 2);
      // (a second one makes a gate of it)
      if (k > 0.8 - 0.3 * e) block(way + SLOT / 2, half);
    }
    b.decor('box', at(m + way, yAt(z - 5) + 0.05, z - 5), [0.3, 0.05, 5], 'accent', {
      glow: 1,
      r: [Math.atan(slope(z - 5)), 0, 0],
    });
    l.pt(m + way, yAt(z - 2.5), edge + z - 2.5, undefined, 2);
    l.pt(m + way, yAt(z + 4), edge + z + 4, undefined, 4.5); // (through it, wherever)
  }

  // ----- the throw off its end, always onto the same spot
  const lip = ys[pieces];
  const CHASM = 18 + 4 * e;
  const landY = lip - 8;
  b.plat(x, y + lip, edge + L + 2, W + 1, 4, { mat: l.base, dress: false });
  const to: Vec3Tuple = [x, y + landY, edge + L + 4 + CHASM + 5];
  b.entity({
    type: 'jumppad',
    p: [x, y + lip + 1.5, edge + L + 2.4],
    s: [W + 1, 3, 3],
    v: [0, 17, 0],
    to,
  });
  l.pt(0, yAt(L - 5), edge + L - 5, undefined, 9);
  l.pt(0, lip, edge + L + 1.5, undefined, 8);
  ground(l, x, y + landY, edge + L + 4 + CHASM, 44, 15);
  l.pt(0, landY, to[2] + 1, 'u', 3);
  l.pt(0, landY, to[2] + 36);
  return [
    {
      end: L + 4 + CHASM + 4,
      endY: landY,
      endX: 0,
      space: [{ p: [0, lip / 2, L / 2 + 8], s: [30, -lip + 26, L + 16] }],
    },
    { x, y: y + landY, z: edge + L + 4 + CHASM + 44 },
  ];
}

/** XYZ Euler angles of "pitch down by `p`, then turn by `a`". */
function eulerYawPitch(a: number, p: number): Vec3Tuple {
  // (the matrix is Ry(a)·Rx(p); read back in XYZ order)
  const sa = Math.sin(a),
    ca = Math.cos(a),
    sp = Math.sin(p),
    cp = Math.cos(p);
  return [Math.atan2(sp, ca * cp), Math.asin(sa * cp), Math.atan2(-sa * sp, ca)];
}

const LAY = { towerFall: layTower, trainRoof: layTrain, longSlide: laySlide };

/** Lay it at the cursor. The result is in the unrolled course: `place` it once that is bent. */
export function laySetPiece(l: Lay, id: SetPieceId, r: Rng, e: number, twist: TwistId | null) {
  const { x, y, z } = l;
  const [laid, next] = LAY[id](l, r, e, twist);
  const run = id === 'towerFall' ? 56 : id === 'trainRoof' ? 42 : 34;
  const piece: SetPiece = { id, e, origin: [x, y, z + run], yaw: 0, ...laid };
  return { piece, next };
}

/** Put it where the course's turns take it, and keep everything else out of its space. */
export function placeSetPiece(s: SetPiece, bends: Bend[], data: LevelData) {
  const f = new BendMap(bends).frame(s.origin[2]);
  s.origin = f.pt(s.origin);
  s.yaw = f.a;
  const odd = Math.abs(Math.sin(f.a)) > 0.5;
  data.space = s.space.map(({ p, s: v }) => ({
    p: fromPiece(s, p),
    s: odd ? [v[2], v[1], v[0]] : v,
  }));
}

/** A point of the set piece's own frame, in the world. */
export function fromPiece(s: SetPiece, [px, py, pz]: Vec3Tuple): Vec3Tuple {
  const c = Math.cos(s.yaw),
    k = Math.sin(s.yaw);
  return [s.origin[0] + px * c + pz * k, s.origin[1] + py, s.origin[2] - px * k + pz * c];
}
/** How far along it a point is, how far to the side, and how high. */
export function toPiece(s: SetPiece, p: { x: number; y: number; z: number }) {
  const dx = p.x - s.origin[0],
    dz = p.z - s.origin[2];
  const c = Math.cos(s.yaw),
    k = Math.sin(s.yaw);
  return { x: dx * c - dz * k, y: p.y - s.origin[1], z: dx * k + dz * c };
}

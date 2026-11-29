/**
 * Water and the aqueduct (Chapter 1, 1-3; usable anywhere a zone needs an open channel).
 *
 * The aqueduct's top is a deck carrying an open channel: a floor in shallow water between two
 * side walls the runner can run along. Every piece builds at the zone's cursor heading +Z and
 * moves it on, like the section library's:
 *
 *  - `channel`: a stretch of channel, with breaches in its walls, sluice surges that shove the
 *    runner sideways (out through a breach in the far wall), and stretches where the floor has
 *    fallen and the wall is the way across;
 *  - `cascade`: a water slide down to a lower stretch: slide the whole way, a current at the
 *    bottom carries the speed on, and (optionally) over a broken span at the end;
 *  - `crumbling`: a span coming apart: its stones drop shortly after you step on them, with
 *    masonry falling off its sides as you go;
 *  - `gantry`: the maintenance walkway slung along the aqueduct's side under the deck, the slower,
 *    safer lower route (its floors are given back so a fight can be held on them);
 *  - `pierSteps`: giant steps up a pier from the gantry back into the channel.
 *
 * Decks and walls are carried by the aqueduct's own piers and arches (`aqueductPiers`), not by the
 * ordinary supports pass: a zone marks them with `noSupport` and stands them on piers to the valley
 * floor. Deterministic: no randomness here at all.
 */
import type { FightDef } from '../../campaign/contract';
import type { MatId, SolidDef } from '../types';
import { arcadeFront, tileRoof } from './halcyon';
import { wallZ, type Opening } from './parts';
import type { Zone } from './zone';

/** The channel's sizes: inner width, wall thickness and height, deck thickness. */
export const AQ = { iw: 5.6, wt: 0.6, wh: 1.2, dh: 1.4 } as const;
/** The deck's full width. */
export const DECK_W = AQ.iw + 2 * AQ.wt;
/** The gantry's width, how far under the deck's top it hangs, and where its middle is from the lane. */
export const GANTRY = { w: 3.8, below: 6, off: DECK_W / 2 + 0.05 + 3.8 / 2 } as const;

const solidsFrom = (zn: Zone, n: number) => zn.b.data.solids.slice(n);

/** Mark solids as carried by the aqueduct (its piers), never by the supports pass. */
function carried(zn: Zone, ss: SolidDef[]) {
  for (const s of ss) zn.noSupport.add(s);
}

/** The water over a floor: a thin teal sheet just above it, darker along its edges. */
export function waterSheet(zn: Zone, x: number, y: number, z: number, w: number, d: number, tilt = 0) {
  zn.b.decor('box', [x, y + 0.07, z], [w - 0.5, 0.06, d], 'glass', { glow: 0.04, r: [tilt, 0, 0] });
  if (tilt) return;
  // the channel bed showing at the edges, weed along the walls
  for (const e of [-1, 1]) zn.b.decor('box', [x + e * (w / 2 - 0.13), y + 0.05, z], [0.26, 0.05, d], 'dark');
  // ripples: thin pale bands across it at fixed spacing (never animated: no flicker)
  for (let k = 1; k < Math.floor(d / 5); k++)
    zn.b.decor('box', [x + ((k % 3) - 1) * 0.7, y + 0.105, z - d / 2 + k * 5], [w * 0.35, 0.02, 0.1], 'base');
}

export interface Breach {
  /** Which wall: 1 the runner's left (+X), -1 the right. */
  side: 1 | -1;
  /** Centre, from the piece's start, and width. */
  at: number;
  w: number;
}

export interface SurgeDef {
  /** From the piece's start: where the surge crosses the channel, and which wall its sluice is in. */
  at: number;
  from: 1 | -1;
  /** Seconds it rests between bursts (default 2.6), and a head start. */
  rest?: number;
  phase?: number;
}

export interface ChannelOpts {
  breaches?: Breach[];
  surges?: SurgeDef[];
  /** A stretch with no floor (fallen into the valley): run the wall on `side` across it. */
  gone?: { at: number; len: number; side: 1 | -1 };
  /** A checkpoint near the start. */
  cp?: boolean;
  /** Trigger events fired by entering the water along this stretch (for "ride the channel"). */
  ride?: string[];
  /** The bot's line through it is written by the caller (default: straight along the middle). */
  line?: boolean;
  /** Furniture along the copings: tie beams and their lanterns, sluice wheels, jars (default true). */
  dress?: boolean;
  /**
   * Debris in the channel, from the piece's start: 's' a fallen beam to slide under, 'j' a fallen
   * coping stone to jump or vault. The default line takes them.
   */
  debris?: { at: number; kind: 's' | 'j' }[];
}

/** The walls' openings: breaches, and the breach in the far wall that every surge throws you out by. */
function openings(o: ChannelOpts, side: 1 | -1, z0: number): Opening[] {
  const out: Opening[] = [];
  for (const b of o.breaches ?? []) if (b.side === side) out.push({ c: z0 + b.at, w: b.w, h: AQ.wh + 1 });
  for (const s of o.surges ?? []) if (s.from === -side) out.push({ c: z0 + s.at, w: 4.6, h: AQ.wh + 1 });
  return out;
}

/**
 * A stretch of channel, `len` metres. Returns the surges' ids (entity indices are not stable) and
 * the deck's top height.
 */
export function channel(zn: Zone, len: number, o: ChannelOpts = {}) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const n0 = b.data.solids.length;
  // the deck, broken where the floor is gone
  const spans: [number, number][] = [];
  if (o.gone) {
    spans.push([z0, z0 + o.gone.at]);
    spans.push([z0 + o.gone.at + o.gone.len, z0 + len]);
  } else spans.push([z0, z0 + len]);
  for (const [a, c] of spans)
    if (c - a > 0.2) {
      b.plat(x, y, (a + c) / 2, DECK_W, c - a, { h: AQ.dh, mat: 'base' });
      waterSheet(zn, x, y, (a + c) / 2, AQ.iw, c - a);
    }
  // the side walls (wall-runnable), with their copings
  for (const side of [1, -1] as const) {
    const wx = x + side * (AQ.iw / 2 + AQ.wt / 2);
    wallZ(zn, wx, z0, z0 + len, y, AQ.wh, AQ.wt, openings(o, side, z0), { mat: 'base', lintel: false });
    b.decor('box', [wx, y + AQ.wh + 0.08, z0 + len / 2], [AQ.wt + 0.24, 0.16, len], 'dark');
  }
  if (o.gone) {
    // where the floor has gone, the wall on the running side still stands to its old height
    const sd = o.gone.side,
      wx = x + sd * (AQ.iw / 2 + AQ.wt / 2);
    const a = z0 + o.gone.at - 6,
      c = z0 + o.gone.at + o.gone.len + 3;
    const rh = 5 - AQ.wh;
    b.solid({ p: [wx, y + AQ.wh + rh / 2, (a + c) / 2], s: [AQ.wt, rh, c - a], mat: 'alt', wallrun: true });
    b.decor('box', [wx, y + 5.1, (a + c) / 2], [AQ.wt + 0.3, 0.2, c - a + 0.3], 'dark');
    for (let zz = a + 2.5; zz < c - 1.5; zz += 4)
      b.decor('box', [wx - sd * 0.33, y + 2.9, zz], [0.06, 2.2, 1.4], 'dark');
  }
  // debris across the channel (resting on the bed, short of the walls)
  for (const d of o.debris ?? []) {
    const zz = z0 + d.at;
    if (d.kind === 's') {
      b.solid({ p: [x, y + 1.05 + 0.35, zz], s: [AQ.iw - 0.1, 0.7, 0.7], mat: 'dark' });
      for (const e of [-1, 1])
        b.solid({ p: [x + e * (AQ.iw / 2 - 0.35), y + 0.525, zz], s: [0.6, 1.05, 0.6], mat: 'base' });
      b.strip([x, y + 1.02, zz - 0.37], [AQ.iw - 1.4, 0.05, 0.05], 0.7);
    } else {
      b.solid({ p: [x, y + 0.4, zz], s: [AQ.iw - 0.3, 0.8, 0.9], mat: 'base' });
      b.decor('box', [x + 0.6, y + 0.9, zz + 0.2], [1.6, 0.2, 0.9], 'dark', { r: [0, 0.2, 0.1] });
    }
  }
  carried(zn, solidsFrom(zn, n0));
  if (o.cp) zn.checkpoint(z0 + 3, 0, y, [AQ.iw, 5, 3]);
  if (o.dress !== false) copings(zn, x, y, z0, len, o);
  // surges: a sluice in one wall, a burst across, the breach opposite
  for (const s of o.surges ?? []) surge(zn, x, y, z0 + s.at, s.from, s.rest ?? 2.6, s.phase ?? 0);
  // the water's "ride" markers
  (o.ride ?? []).forEach((ev, i, all) => {
    const zz = z0 + ((i + 0.5) / all.length) * len;
    if (o.gone && zz > z0 + o.gone.at - 2 && zz < z0 + o.gone.at + o.gone.len + 2) return;
    b.trigger([x, y + 1, zz], [AQ.iw, 2.2, 3], ev);
  });
  if (o.line !== false) {
    if (o.gone) {
      // run the wall across where the floor has gone, kick back off it onto the far floor
      const g0 = z0 + o.gone.at,
        sd = o.gone.side;
      const wf = AQ.iw / 2;
      zn.pt(sd * (wf - 1.1), 0, g0 - 5, undefined, 1.2);
      zn.pt(sd * (wf - 0.9), 0, g0 - 1.1, 'j', 0.8);
      zn.pt(sd * (wf - 0.45), 1, g0 + 3);
      zn.pt(sd * (wf - 0.45), 1, g0 + o.gone.len - 4, 'wj');
      zn.pt(0, 0, g0 + o.gone.len + 4, undefined, 1.6);
    }
    for (const d of [...(o.debris ?? [])].sort((p, q) => p.at - q.at)) {
      if (d.kind === 's') {
        zn.pt(0, 0, z0 + d.at - 2.6, 's');
        zn.pt(0, 0, z0 + d.at + 3, 'u');
      } else zn.pt(0, 0, z0 + d.at - 1.8, 'j', 0.6);
    }
    zn.pt(0, 0, z0 + len - 1);
  }
  zn.z = z0 + len;
  return { top: y };
}

/** What stands along a channel's copings, every few metres, kept clear of its openings. */
function copings(zn: Zone, x: number, y: number, z0: number, len: number, o: ChannelOpts) {
  const b = zn.b;
  const busy = (z: number) =>
    (o.breaches ?? []).some((q) => Math.abs(z0 + q.at - z) < q.w / 2 + 1.5) ||
    (o.surges ?? []).some((q) => Math.abs(z0 + q.at - z) < 4) ||
    (!!o.gone && z > z0 + o.gone.at - 7 && z < z0 + o.gone.at + o.gone.len + 4);
  const top = y + AQ.wh + 0.16;
  for (let z = z0 + 5, k = Math.round(z0 / 7); z < z0 + len - 3; z += 7, k++) {
    if (busy(z)) continue;
    const side = k % 2 ? 1 : -1;
    const wx = x + side * (AQ.iw / 2 + AQ.wt / 2);
    switch (((k % 5) + 5) % 5) {
      case 0: {
        // a tie beam across the channel on two posts, a lantern hung from it
        for (const e of [-1, 1])
          b.decor('box', [x + e * (AQ.iw / 2 + AQ.wt / 2), top + 1.6, z], [0.26, 3.2, 0.26], 'dark');
        b.decor('box', [x, top + 3.3, z], [DECK_W + 0.4, 0.3, 0.32], 'dark');
        b.decor('box', [x, top + 2.75, z], [0.04, 0.8, 0.04], 'dark');
        b.decor('box', [x, top + 2.2, z], [0.34, 0.42, 0.34], 'accent', { glow: 0.85 });
        break;
      }
      case 1:
        // a sluice wheel on its post
        b.decor('box', [wx, top + 0.45, z], [0.2, 0.9, 0.2], 'dark');
        b.decor('ring', [wx - side * 0.16, top + 0.95, z], [0.9, 0.9, 0.12], 'dark', {
          r: [0, Math.PI / 2, 0],
        });
        break;
      case 2:
        // jars left on the coping: they break
        b.breakable('urn', wx, top, z, { scale: 0.75 });
        b.breakable('urn', wx, top, z + 0.8, { scale: 0.6 });
        break;
      case 3:
        // flower boxes hung on the wall's outer face
        b.decor('box', [wx + side * 0.45, y + 0.7, z], [0.36, 0.4, 1.8], 'alt');
        for (const e of [-0.5, 0.5])
          b.decor('orb', [wx + side * 0.45, y + 1.05, z + e], [0.6, 0.45, 0.7], 'glass');
        break;
      default:
        // a lamp post on the coping
        b.decor('box', [wx, top + 1.2, z], [0.16, 2.4, 0.16], 'dark');
        b.decor('box', [wx - side * 0.45, top + 2.4, z], [1, 0.08, 0.08], 'dark');
        b.decor('box', [wx - side * 0.85, top + 2.05, z], [0.3, 0.45, 0.3], 'accent', { glow: 0.85 });
    }
  }
}

/**
 * A covered stretch: what `fn` builds gets an arcade along both copings and a tiled roof over the
 * channel (the aqueduct runs through a distribution house).
 */
export function covered(zn: Zone, fn: () => void) {
  const z0 = zn.z;
  fn();
  const z1 = zn.z,
    x = zn.x,
    top = zn.y + AQ.wh + 0.16;
  for (const e of [-1, 1])
    arcadeFront(zn, x + e * (AQ.iw / 2 + AQ.wt / 2), z0 + 0.5, z1 - 0.5, top, 3.6, 3.6);
  tileRoof(zn, x, top + 3.8, (z0 + z1) / 2, DECK_W + 1.2, z1 - z0, 'z');
  zn.b.decor('box', [x, top + 3.7, (z0 + z1) / 2], [DECK_W + 1.2, 0.2, z1 - z0], 'dark');
}

/**
 * A sluice in the wall on side `from` at depth `z`: a gate recess on the wall's inner face and the
 * burst of water it lets go every few seconds, across the channel and out through the far wall.
 */
export function surge(zn: Zone, x: number, y: number, z: number, from: 1 | -1, rest: number, phase = 0) {
  const b = zn.b;
  const face = x + from * (AQ.iw / 2);
  // the sluice: a dark mouth, its timber gate drawn up, iron bands and a gold warning lamp
  b.decor('box', [face - from * 0.04, y + 0.55, z], [0.1, 1.1, 2.6], 'dark');
  b.decor('box', [face - from * 0.1, y + AQ.wh + 0.45, z], [0.12, 0.9, 2.9], 'alt');
  for (const e of [-1, 1])
    b.decor('box', [face - from * 0.12, y + 1.1, z + e * 1.4], [0.16, 2.2, 0.2], 'dark');
  b.decor('box', [face - from * 0.2, y + AQ.wh + 1.05, z], [0.25, 0.25, 0.25], 'accent', { glow: 0.9 });
  b.entity({
    type: 'mover',
    id: zn.uid('surge'),
    s: [0.8, 1, 3.8],
    path: [
      // at rest it bulges from the sluice's mouth; then it bursts across and out through the breach
      [face + from * 0.12, y + 0.5, z],
      [x - from * (AQ.iw / 2 + AQ.wt + 1.4), y + 0.5, z],
    ],
    speed: 7.5,
    rest,
    phase,
    ghost: true,
    telegraph: true,
    mat: 'glass',
    surge: { push: 9 },
  });
}

export interface CascadeOpts {
  /** A broken span after the run-out: the gap, and how much lower the far side is. */
  leap?: { gap: number; drop: number; len?: number };
  /** Length of the run-out at the bottom (default 10). */
  runout?: number;
}

/**
 * A water slide: a short level stretch, the slide down (`drop` over `len`), then the run-out with
 * the current that carries the speed on, and optionally the leap over a broken span.
 */
export function cascade(zn: Zone, drop: number, len: number, o: CascadeOpts = {}) {
  const b = zn.b,
    x = zn.x,
    y0 = zn.y,
    z0 = zn.z;
  channel(zn, 8, { cp: true, line: false });
  const zs = zn.z,
    y1 = y0 - drop;
  const n0 = b.data.solids.length;
  // the slide's bed and walls: slabs tilted down the slope (their sides stay vertical)
  b.ramp([x, y0, zs], [x, y1, zs + len], DECK_W, { h: AQ.dh, mat: 'base' });
  for (const side of [1, -1] as const) {
    const wx = x + side * (AQ.iw / 2 + AQ.wt / 2);
    b.ramp([wx, y0 + AQ.wh, zs], [wx, y1 + AQ.wh, zs + len], AQ.wt, { h: AQ.wh + 0.3, mat: 'base' });
  }
  carried(zn, solidsFrom(zn, n0));
  const tilt = Math.atan2(drop, len),
    slope = Math.hypot(drop, len);
  zn.b.decor('box', [x, (y0 + y1) / 2 + 0.07, zs + len / 2], [AQ.iw, 0.06, slope], 'glass', {
    glow: 0.3,
    r: [tilt, 0, 0],
  });
  // white water down the middle of the slide
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4;
    zn.b.decor(
      'box',
      [x + (k % 2 ? 1 : -1) * 0.9, y0 - drop * t + 0.13, zs + len * t],
      [1.4, 0.03, 2.2],
      'glass',
      {
        glow: 0.6,
        r: [tilt, 0, 0],
      },
    );
  }
  zn.z = zs + len;
  zn.y = y1;
  // the run-out, and the current along it that keeps the slide's speed
  const ro = o.runout ?? 10;
  const zr = zn.z;
  channel(zn, ro, { line: false });
  for (const at of [2, ro - 2.2])
    b.entity({
      type: 'boost',
      p: [x, y1 + 0.6, zr + at],
      s: [AQ.iw - 0.6, 1.2, 2.4],
      dir: [0, 0, 1],
      add: 2,
      min: 15,
    });
  zn.pt(0, 0, z0 + 6, 's');
  zn.pt(0, 0, zr + ro - 3, 'u');
  if (o.leap) {
    // the span beyond is down: jump at the lip, land lower on the far side
    zn.pt(0, 0, zr + ro - 1.2, 'j', 0.8);
    zn.z = zr + ro + o.leap.gap;
    zn.y = y1 - o.leap.drop;
    const lz = zn.z;
    channel(zn, o.leap.len ?? 14, { line: false });
    zn.pt(0, 0, lz + 6, undefined, 1.6);
    zn.pt(0, 0, zn.z - 1);
  } else zn.pt(0, 0, zr + ro - 1);
}

/**
 * A span coming apart: `n` slabs that drop `delay` seconds after they are stood on (no walls: the
 * parapets went first), solid deck either side, and masonry dropping off its edges as the runner
 * crosses. Returns the event that starts the masonry falling.
 */
export function crumbling(zn: Zone, n: number, o: { delay?: number; tile?: number } = {}) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const tile = o.tile ?? 6;
  channel(zn, 8, { cp: true, line: false });
  const zs = zn.z;
  const ev = 'ev-' + zn.uid('crumble');
  b.trigger([x, y + 1.5, zs - 1], [DECK_W, 4, 2], ev);
  for (let i = 0; i < n; i++) {
    const zc = zs + i * tile + tile / 2;
    b.entity({
      type: 'collapse',
      p: [x + (i % 2 ? 0.12 : -0.12), y - 0.5, zc],
      s: [DECK_W - 0.8, 1, tile - 0.25],
      delay: o.delay ?? 0.95,
      mat: i % 2 ? 'alt' : 'base',
    });
    // stumps of the fallen parapet, and the slab's broken edges
    for (const side of [1, -1] as const)
      if ((i + (side > 0 ? 0 : 1)) % 2 === 0)
        b.decor('box', [x + side * (DECK_W / 2 - 0.3), y - 0.6, zc + side * 0.8], [0.6, 0.5, 1.6], 'base');
    // masonry dropping off the side as you pass: a block of coping that lurches, then falls
    if (i % 2 === 0) masonry(zn, x + (i % 4 ? 1 : -1) * (DECK_W / 2 + 0.9), y - 0.2, zc, ev, 0.15 + i * 0.32);
  }
  const ze = zs + n * tile;
  zn.z = ze;
  channel(zn, 10, { line: false });
  zn.pt(0, 0, z0 + 6, undefined, 1.4);
  zn.pt(0, 0, ze + 8);
  return ev;
}

/**
 * Weirs: the channel climbs in `n` steps two metres high (the water spills over each lip). Run at
 * each lip and jump: the runner catches it and climbs, as on the giant steps.
 */
export function weirs(zn: Zone, n: number, o: { len?: number } = {}) {
  const b = zn.b,
    x = zn.x,
    y0 = zn.y;
  const len = o.len ?? 12;
  channel(zn, 8, { line: false });
  for (let k = 0; k < n; k++) {
    const zf = zn.z;
    zn.pt(0, 0, zf - 2.7, 'j', 0.6);
    zn.y = y0 + (k + 1) * 2;
    const n0 = b.data.solids.length;
    // the raised bed: its front is the lip to climb
    b.plat(x, zn.y, zf + len / 2, DECK_W, len, { h: AQ.dh + 2, mat: k % 2 ? 'alt' : 'base' });
    carried(zn, solidsFrom(zn, n0));
    // the spill over the lip
    b.decor('box', [x, zn.y - 1, zf - 0.06], [AQ.iw - 0.4, 2, 0.08], 'glass', { glow: 0.12 });
    b.strip([x, zn.y - 0.02, zf - 0.03], [AQ.iw - 0.6, 0.07, 0.07], 0.6);
    zn.pt(0, 0, zf + 2.4, undefined, 1.1);
    // the bed's walls and water (built on the plat just laid)
    const keepZ = zn.z;
    zn.z = zf;
    channelWalls(zn, len);
    zn.z = keepZ + 0;
    zn.z = zf + len;
  }
  zn.pt(0, 0, zn.z - 1);
}

/** Only the walls, water and furniture of a channel stretch over a floor built separately. */
function channelWalls(zn: Zone, len: number) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  const n0 = b.data.solids.length;
  waterSheet(zn, x, y, z0 + len / 2, AQ.iw, len);
  for (const side of [1, -1] as const) {
    const wx = x + side * (AQ.iw / 2 + AQ.wt / 2);
    wallZ(zn, wx, z0, z0 + len, y, AQ.wh, AQ.wt, [], { mat: 'base', lintel: false });
    b.decor('box', [wx, y + AQ.wh + 0.08, z0 + len / 2], [AQ.wt + 0.24, 0.16, len], 'dark');
  }
  carried(zn, solidsFrom(zn, n0));
  copings(zn, x, y, z0, len, {});
}

/** A block of masonry on the aqueduct's edge that lurches when `ev` fires and drops away. */
export function masonry(zn: Zone, x: number, y: number, z: number, ev: string, delay = 0) {
  zn.b.entity({
    type: 'structure',
    on: ev,
    p: [x, y, z],
    warn: 0.8,
    delay,
    steps: [{ t: 0.45, rot: [0, 0, 1, x > zn.x ? -18 : 18], move: [0, -0.4, 0], ease: 'in' }],
    fall: 2.2,
    parts: [
      { p: [0, 0.55, 0], s: [1.2, 1.1, 1.8], mat: 'base' },
      { p: [0, 1.25, 0.2], s: [1.4, 0.3, 1.2], mat: 'dark' },
    ],
  });
}

export interface GantryOpts {
  /** Which side of the aqueduct (1 left, -1 right). */
  side: 1 | -1;
  /** From and to (unrolled z), and the deck's top height above it (the gantry is GANTRY.below under it). */
  z0: number;
  z1: number;
  deckTop: number;
  /** Extra width on the outer side (a work platform), default 0. */
  wide?: number;
  mat?: MatId;
}

/**
 * The maintenance walkway along the aqueduct's side, under the deck: timber decking, a rail on its
 * outer edge, posts up to the deck's side carrying it. Returns its floor (for a fight) and height.
 */
export function gantry(zn: Zone, o: GantryOpts) {
  const b = zn.b;
  const w = GANTRY.w + (o.wide ?? 0);
  const inner = zn.x + o.side * (DECK_W / 2 + 0.05);
  const cx = inner + o.side * (w / 2);
  const y = o.deckTop - GANTRY.below;
  const len = o.z1 - o.z0,
    cz = (o.z0 + o.z1) / 2;
  const s = b.solid({ p: [cx, y - 0.2, cz], s: [w, 0.4, len], mat: o.mat ?? 'alt' });
  zn.noSupport.add(s);
  // planks, the outer rail, and the posts up to the deck's side (they carry it)
  for (let k = 0; k < Math.floor(len / 1.6); k++)
    b.decor('box', [cx, y + 0.02, o.z0 + 0.8 + k * 1.6], [w - 0.2, 0.04, 0.12], 'dark');
  const outer = inner + o.side * w;
  // an unseen guard behind the outer rail, too high to vault: a fight up here is not lost to a dodge
  guard(zn, outer - o.side * 0.1, y, o.z0, o.z1);
  b.decor('box', [outer - o.side * 0.1, y + 1.05, cz], [0.1, 0.1, len], 'dark');
  b.decor('box', [outer - o.side * 0.1, y + 0.55, cz], [0.06, 0.06, len], 'dark');
  for (let k = 0; k <= Math.floor(len / 4); k++) {
    const zz = Math.min(o.z1 - 0.2, o.z0 + 0.2 + k * 4);
    b.decor('box', [outer - o.side * 0.1, y + 0.55, zz], [0.12, 1.1, 0.12], 'dark');
    // a hanger post at the inner edge, up along the deck's side, and its strut
    if (k % 2 === 0) {
      b.decor(
        'box',
        [inner + o.side * 0.1, (y + o.deckTop - 0.3) / 2, zz],
        [0.22, o.deckTop - 0.3 - y, 0.22],
        'dark',
      );
      b.decor('box', [inner + o.side * (w * 0.45), y - 0.9, zz], [w * 0.9, 0.16, 0.16], 'dark', {
        r: [0, 0, o.side * 0.35],
      });
    }
  }
  const floor: FightDef['floors'][number] = {
    id: zn.uid('gantry'),
    y,
    poly: [
      [cx - w / 2 + 0.3, o.z0 + 0.3],
      [cx + w / 2 - 0.3, o.z0 + 0.3],
      [cx + w / 2 - 0.3, o.z1 - 0.3],
      [cx - w / 2 + 0.3, o.z1 - 0.3],
    ],
  };
  return { y, x: cx, w, floor };
}

/**
 * An unseen guard 2.6 m high along x from z0 to z1 at floor height y, in short lengths (each is a
 * still mover, and the world's spawners keep a mover's surroundings clear).
 */
export function guard(zn: Zone, x: number, y: number, z0: number, z1: number) {
  const n = Math.max(1, Math.ceil((z1 - z0) / 4));
  for (let i = 0; i < n; i++) {
    const a = z0 + ((z1 - z0) * i) / n,
      c = z0 + ((z1 - z0) * (i + 1)) / n;
    zn.b.entity({
      type: 'mover',
      s: [0.2, 2.6, c - a],
      path: [[x, y + 1.3, (a + c) / 2]],
      speed: 1,
      visible: false,
    });
  }
}

/**
 * Giant steps up the side of a pier from the gantry to the deck's top: three blocks two metres
 * apart in height, along +Z at the gantry's line, the top one level with the deck. Returns where
 * the top step ends.
 */
export function pierSteps(zn: Zone, side: 1 | -1, z: number, deckTop: number, depth = 5) {
  const b = zn.b;
  const gx = zn.x + side * GANTRY.off;
  const y = deckTop - GANTRY.below;
  for (let k = 0; k < 3; k++) {
    const top = y + (k + 1) * 2;
    const d = k === 2 ? depth + 2 : depth;
    const s = b.solid({
      p: [gx, (top + y - 0.4) / 2, z + k * depth + d / 2],
      s: [GANTRY.w - 0.2, top - y + 0.4, d],
      mat: k % 2 ? 'alt' : 'base',
    });
    zn.noSupport.add(s);
    b.strip([gx, top - 0.02, z + k * depth - 0.03], [GANTRY.w - 1, 0.07, 0.07], 0.8);
  }
  return z + 3 * depth + 2;
}

/**
 * The aqueduct's structure under its decks: for every deck floor built by `fn` (and every slide),
 * piers down to the valley floor in stages, arches between them, a lower tier of arches, and a
 * string course. Call it round the pieces that make the aqueduct; gantries and pier steps are
 * carried by what they touch.
 */
export function aqueductPiers(zn: Zone, fn: () => void, o: { bay?: number } = {}) {
  const b = zn.b;
  const from = b.data.solids.length;
  fn();
  const bay = o.bay ?? 18;
  for (const s of b.data.solids.slice(from)) {
    if (s.wallrun) continue;
    const ramp = !!s.q;
    const [w, h, d] = s.s;
    if (!ramp && (h > 4.2 || w < DECK_W - 0.1 || d < 4)) continue;
    if (ramp && w < DECK_W - 0.1) continue;
    zn.noSupport.add(s);
    pierUnder(zn, s, bay);
  }
}

/** Piers and arches under one deck slab (or slide). */
function pierUnder(zn: Zone, s: SolidDef, bay: number) {
  const b = zn.b,
    g = zn.ground;
  const [x, yc, zc] = s.p;
  let d = s.s[2],
    under = yc - s.s[1] / 2;
  if (s.q) {
    // a slide: one pier under its middle, up to the slab's underside there
    const pitch = 2 * Math.asin(Math.min(1, Math.abs(s.q[0])));
    d = 4;
    under = yc - (s.s[1] / 2) * Math.cos(pitch);
  }
  const z0 = zc - d / 2;
  const n = Math.max(1, Math.round(d / bay));
  const at: number[] = [];
  if (d < 8) at.push(zc);
  else for (let i = 0; i < n; i++) at.push(z0 + ((i + 0.5) / n) * d);
  const pw = DECK_W - 0.8;
  for (const pz of at) {
    const total = under - g;
    if (total < 1) continue;
    const stages = Math.max(1, Math.ceil(total / 20));
    for (let k = 0; k < stages; k++)
      b.decor(
        'box',
        [x, g + (total * (k + 0.5)) / stages, pz],
        [pw - k * 0.25, total / stages, 3.2 - k * 0.15],
        'base',
      );
    // the cutwater at its foot and the pier's head under the deck
    b.decor('box', [x, g + 1.5, pz], [pw + 1.2, 3, 4.6], 'dark');
    b.decor('box', [x, under - 0.3, pz], [pw + 0.4, 0.6, 4.2], 'dark');
    // the arches' springing either side, at the deck and at the lower tier
    for (const e of [-1, 1])
      for (const yy of [under - 0.9, g + total * 0.48])
        b.decor('box', [x, yy, pz + e * 2.3], [pw - 0.3, 1.4, 1.4], 'base');
  }
  if (s.q) return;
  // every other pier carries a turret up past the deck: a landmark rhythm along the line
  for (const pz of at) {
    const k = Math.round(pz / bay);
    if (k % 2) continue;
    // (always on the left: the gantries hang on the right)
    const side = 1;
    const tx = x + side * (DECK_W / 2 + 1.5),
      tTop = yc + s.s[1] / 2 + 4.8;
    b.decor('box', [tx, (g + tTop) / 2, pz], [2.6, tTop - g, 3.2], 'base');
    b.decor('box', [tx, tTop - 0.2, pz], [3, 0.4, 3.6], 'dark');
    tileRoof(zn, tx, tTop, pz, 3, 3.6, 'x');
    b.decor('box', [tx - side * 1.35, tTop - 1.6, pz], [0.1, 1.2, 0.9], 'dark');
    b.decor('box', [tx - side * 1.45, tTop - 2.3, pz], [0.3, 0.4, 0.3], 'accent', { glow: 0.8 });
  }
  // the spandrel band along the deck's sides and the lower tier's string course
  b.decor('box', [x, under - 0.5, zc], [DECK_W - 0.4, 1, Math.max(0.5, d - 0.2)], 'base');
  if (under - g > 20)
    b.decor('box', [x, g + (under - g) * 0.48 + 0.9, zc], [pw - 0.6, 0.5, Math.max(0.5, d - 0.2)], 'dark');
}

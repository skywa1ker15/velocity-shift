/**
 * Tower generator: a parametric building that fills a bounding envelope (w × h × d, base centred
 * on the local origin) without ever leaving it.
 *
 * Design rules (the VELOCITY: SHIFT tower language):
 *  - every tower is 2-4 stacked tiers that set back and shift off-centre, so no two silhouettes
 *    match and the skyline steps;
 *  - tiers are layered, never a plain box: recessed glazing behind floor plates (bands), vertical
 *    fins, corner piers, or an exposed braced frame;
 *  - tiers meet at a recessed mechanical floor with a light strip: a dark shadow line plus a glint;
 *  - some towers carry a cantilevered block on diagonal struts;
 *  - every roof is designed: a machine deck, a stepped crown, a slanted blade, a needle or a halo.
 * Detail scale grows with the building, so offsets never z-fight at distance.
 */
import * as THREE from 'three';
import { Kit } from './kit';
import type { ArchPaint } from './paint';
import { Rng } from './rng';

export type TowerStyle = 'bands' | 'fins' | 'frame' | 'stack' | 'spire';
export type RoofStyle = 'deck' | 'crown' | 'blade' | 'needle' | 'halo';
export const TOWER_STYLES: readonly TowerStyle[] = ['bands', 'fins', 'frame', 'stack', 'spire'];

export interface TowerSpec {
  w: number;
  h: number;
  d: number;
  seed: number;
  style?: TowerStyle;
  roof?: RoofStyle;
  /** Local height below which only the silhouette is built (deep in the fog). */
  detailFrom?: number;
}

export interface TowerInfo {
  style: TowerStyle;
  roof: RoofStyle;
  tiers: number;
  /** Footprint of the top tier (local), for bridges and roof props. */
  top: { x0: number; x1: number; z0: number; z1: number; y: number };
}

interface Tier {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Pick a style that suits the envelope's proportions. */
export function styleFor(w: number, h: number, d: number, rng: Rng): TowerStyle {
  const slender = h / Math.max(1, Math.min(w, d));
  if (slender > 9) return rng.pick(['spire', 'fins', 'fins', 'frame'] as const);
  if (slender < 3) return rng.pick(['stack', 'bands', 'frame'] as const);
  return rng.pick(TOWER_STYLES);
}

export function buildTower(kit: Kit, spec: TowerSpec, paint: ArchPaint): TowerInfo {
  const rng = new Rng(spec.seed);
  const { w, h, d } = spec;
  const style = spec.style ?? styleFor(w, h, d, rng);
  const minWD = Math.min(w, d);
  // detail unit: every offset and member scales with the building
  const U = clamp(minWD / 10, 0.6, 3.2);
  const fl = clamp(3.6 * U, 3, 9); // storey height
  const detailFrom = spec.detailFrom ?? -Infinity;

  const roof: RoofStyle =
    spec.roof ??
    (style === 'spire'
      ? rng.pick(['needle', 'needle', 'crown'] as const)
      : rng.pick(['deck', 'crown', 'blade', 'halo', 'deck'] as const));
  const crownH = clamp(Math.min(h * 0.14, Math.max(w, d) * (roof === 'needle' ? 2.2 : 0.8)), 2, h * 0.3);
  const shaftH = h - crownH;

  // ----- tiers: stacked setbacks that drift off-centre ---------------------------------------
  const nT = clamp(style === 'spire' ? rng.int(3, 4) : rng.int(2, 4), 2, h > 6 * fl ? 4 : 2);
  const weights: number[] = [];
  for (let i = 0; i < nT; i++) weights.push((nT - i) * rng.range(0.8, 1.3) + 0.6);
  const wsum = weights.reduce((a, b) => a + b, 0);
  const tiers: Tier[] = [];
  let y = 0;
  let cur = { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
  const joint = Math.min(fl * 0.8, shaftH * 0.04);
  for (let i = 0; i < nT; i++) {
    const th = (weights[i] / wsum) * shaftH - (i < nT - 1 ? joint : 0);
    if (i > 0) {
      const pw = cur.x1 - cur.x0,
        pd = cur.z1 - cur.z0;
      let nw = pw * rng.range(0.7, 0.9),
        nd = pd * rng.range(0.7, 0.9);
      if (style === 'stack' && rng.chance(0.5)) {
        // stacked boxes: this tier pushes out past the one below along one axis
        if (rng.chance(0.5)) nw = Math.min(w, pw * rng.range(1.05, 1.3));
        else nd = Math.min(d, pd * rng.range(1.05, 1.3));
      }
      nw = Math.max(nw, U * 2.5);
      nd = Math.max(nd, U * 2.5);
      // drift towards a side, staying inside the envelope
      const cx = (cur.x0 + cur.x1) / 2 + rng.range(-1, 1) * Math.abs(pw - nw) * 0.5;
      const cz = (cur.z0 + cur.z1) / 2 + rng.range(-1, 1) * Math.abs(pd - nd) * 0.5;
      const x0 = clamp(cx - nw / 2, -w / 2, w / 2 - nw),
        z0 = clamp(cz - nd / 2, -d / 2, d / 2 - nd);
      cur = { x0, x1: x0 + nw, z0, z1: z0 + nd };
      y += joint;
    }
    tiers.push({ ...cur, y0: y, y1: y + th });
    y += th;
  }

  // ----- tier bodies --------------------------------------------------------------------------
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    kit.begin(`tier${i}`);
    if (style === 'spire') spireTier(kit, t, U, fl, paint, rng, detailFrom);
    else boxTier(kit, t, style, U, fl, paint, rng, detailFrom);
    // the joint above: recessed mechanical floor with a light strip
    if (i < tiers.length - 1) {
      const n = tiers[i + 1];
      const jx0 = Math.max(t.x0, n.x0),
        jx1 = Math.min(t.x1, n.x1),
        jz0 = Math.max(t.z0, n.z0),
        jz1 = Math.min(t.z1, n.z1);
      const ins = Math.min(U * 0.9, (jx1 - jx0) * 0.12, (jz1 - jz0) * 0.12);
      if (jx1 - jx0 > ins * 3 && jz1 - jz0 > ins * 3) {
        kit.use('mass').boxMinMax(jx0 + ins, t.y1, jz0 + ins, jx1 - ins, n.y0, jz1 - ins, paint.deep);
        if (n.y0 > detailFrom) {
          const li = ins * 0.55; // strip stands proud of the recess, still behind both tiers
          const my = (t.y1 + n.y0) / 2,
            lh = Math.max(0.12, (n.y0 - t.y1) * 0.18);
          kit
            .use('detail')
            .boxMinMax(jx0 + li, my - lh / 2, jz0 + li, jx1 - li, my + lh / 2, jz1 - li, paint.light);
        }
      }
    }
    kit.end();
  }

  // ----- cantilever on struts -----------------------------------------------------------------
  if ((style === 'bands' || style === 'stack' || style === 'fins') && tiers.length >= 2 && rng.chance(0.55)) {
    const t = tiers[rng.int(1, tiers.length - 1)];
    const ch = Math.min(fl * rng.int(2, 4), (t.y1 - t.y0) * 0.5);
    const cy0 = t.y0 + (t.y1 - t.y0) * rng.range(0.3, 0.6);
    // the face with the most room to the envelope edge
    const room = [w / 2 - t.x1, t.x0 + w / 2, d / 2 - t.z1, t.z0 + d / 2];
    let side = 0;
    for (let k = 1; k < 4; k++) if (room[k] > room[side]) side = k;
    const out = Math.min(room[side], Math.max(w, d) * 0.3);
    if (out > U * 1.5) {
      kit.begin('cantilever');
      const span = side < 2 ? t.z1 - t.z0 : t.x1 - t.x0;
      const sw = span * rng.range(0.45, 0.75);
      const sc = side < 2 ? (t.z0 + t.z1) / 2 : (t.x0 + t.x1) / 2;
      const a = sc - sw / 2,
        b = sc + sw / 2;
      const inset = U * 0.6; // reaches back into the tier
      let box: [number, number, number, number];
      if (side === 0) box = [t.x1 - inset, a, t.x1 + out, b];
      else if (side === 1) box = [t.x0 - out, a, t.x0 + inset, b];
      else if (side === 2) box = [a, t.z1 - inset, b, t.z1 + out];
      else box = [a, t.z0 - out, b, t.z0 + inset];
      const [bx0, bz0, bx1, bz1] = box;
      kit.use('mass').boxMinMax(bx0, cy0, bz0, bx1, cy0 + ch, bz1, paint.body);
      // a glazed slot through the cantilever, standing proud of its two flanks (never its nose)
      const g = U * 0.35;
      const ey0 = cy0 + ch * 0.35,
        ey1 = cy0 + ch * 0.62;
      if (side < 2) kit.boxMinMax(bx0 + g, ey0, bz0 - g * 0.6, bx1 - g, ey1, bz1 + g * 0.6, paint.glass);
      else kit.boxMinMax(bx0 - g * 0.6, ey0, bz0 + g, bx1 + g * 0.6, ey1, bz1 - g, paint.glass);
      // struts from the underside's outer edge back down into the face
      if (cy0 > detailFrom) {
        kit.use('detail');
        const nx = side === 0 ? 1 : side === 1 ? -1 : 0,
          nz = side === 2 ? 1 : side === 3 ? -1 : 0;
        const fx = side === 0 ? t.x1 : side === 1 ? t.x0 : 0,
          fz = side === 2 ? t.z1 : side === 3 ? t.z0 : 0;
        for (const k of [0.2, 0.8]) {
          const along = a + (b - a) * k;
          const reach = out - U * 0.6; // the strut's section must stay inside the envelope too
          const tip = { x: nx ? fx + nx * reach : along, y: cy0, z: nz ? fz + nz * reach : along };
          const foot = {
            x: nx ? fx - nx * U * 0.3 : along,
            y: Math.max(t.y0, cy0 - out * 1.4),
            z: nz ? fz - nz * U * 0.3 : along,
          };
          kit.beam(foot, tip, U * 0.45, U * 0.45, paint.trim);
        }
      }
      kit.end();
    }
  }

  // ----- roof ---------------------------------------------------------------------------------
  const top = tiers[tiers.length - 1];
  kit.begin('roof');
  buildRoof(kit, roof, top, h, U, paint, rng);
  kit.end();
  kit.use('mass');
  return {
    style,
    roof,
    tiers: tiers.length,
    top: { x0: top.x0, x1: top.x1, z0: top.z0, z1: top.z1, y: top.y1 },
  };
}

function boxTier(
  kit: Kit,
  t: Tier,
  style: TowerStyle,
  U: number,
  fl: number,
  p: ArchPaint,
  rng: Rng,
  detailFrom: number,
) {
  const tw = t.x1 - t.x0,
    td = t.z1 - t.z0,
    th = t.y1 - t.y0;
  const c = clamp(Math.min(tw, td) * 0.06, 0.3, 1.5 * U); // facade depth
  if (style === 'bands' || style === 'stack') {
    // glazing core behind floor plates, corner piers holding it
    let k = 1;
    while (th / (fl * k) > 16) k++;
    const step = fl * k;
    const n = Math.max(1, Math.floor(th / step));
    const pt = Math.min(step * 0.42, fl * 0.38);
    // the core and piers end inside the first and last plates, never flush with their faces
    const iy0 = t.y0 + pt * 0.5,
      iy1 = t.y1 - pt * 0.5;
    kit.use('mass').boxMinMax(t.x0 + c, iy0, t.z0 + c, t.x1 - c, iy1, t.z1 - c, p.glass);
    for (let i = 0; i <= n; i++) {
      const py = t.y0 + (i / n) * (th - pt);
      // every third plate is deeper: a rhythm, not a ruler
      const deep = i % 3 === 0 ? 0 : c * 0.35;
      kit.boxMinMax(
        t.x0 + deep,
        py,
        t.z0 + deep,
        t.x1 - deep,
        py + pt,
        t.z1 - deep,
        i % 3 === 0 ? p.body : p.trim,
      );
    }
    // piers sit a little behind the plates' faces: the plates read as continuous bands
    const pier = c * 1.7,
      e = c * 0.15;
    for (const [px, pz] of [
      [t.x0 + e, t.z0 + e],
      [t.x1 - pier - e, t.z0 + e],
      [t.x0 + e, t.z1 - pier - e],
      [t.x1 - pier - e, t.z1 - pier - e],
    ])
      kit.boxMinMax(px, t.y0 + pt * 0.3, pz, px + pier, t.y1 - pt * 0.3, pz + pier, p.body);
    // mullions between the plates on the long faces
    if (t.y1 > detailFrom && style === 'bands') {
      kit.use('detail');
      const m = c * 0.5;
      const long = tw >= td;
      const L = long ? tw : td;
      const nm = clamp(Math.floor(L / (U * 2.2)), 2, 10);
      for (let i = 1; i < nm; i++) {
        const a = (long ? t.x0 : t.z0) + (i / nm) * L;
        for (const s of [0, 1]) {
          const f = long ? (s ? t.z1 - c : t.z0 + c) : s ? t.x1 - c : t.x0 + c;
          const o = s ? m : -m;
          // mullions run between the plates' inner faces: their ends are buried in the plates
          if (long)
            kit.boxMinMax(
              a - U * 0.12,
              iy0,
              Math.min(f, f + o),
              a + U * 0.12,
              iy1,
              Math.max(f, f + o),
              p.trim,
            );
          else
            kit.boxMinMax(
              Math.min(f, f + o),
              iy0,
              a - U * 0.12,
              Math.max(f, f + o),
              iy1,
              a + U * 0.12,
              p.trim,
            );
        }
      }
    }
  } else if (style === 'fins') {
    // a solid core with tall glazed slots, cut by vertical fins and capped by ring beams
    const rb = Math.min(fl * 0.6, th * 0.08);
    kit.use('mass').boxMinMax(t.x0 + c, t.y0 + rb / 2, t.z0 + c, t.x1 - c, t.y1 - rb / 2, t.z1 - c, p.body);
    kit.boxMinMax(t.x0, t.y0, t.z0, t.x1, t.y0 + rb, t.z1, p.trim);
    kit.boxMinMax(t.x0, t.y1 - rb, t.z0, t.x1, t.y1, t.z1, p.trim);
    const fin = U * 0.32;
    for (const long of [true, false]) {
      const L = long ? tw : td;
      const nf = clamp(Math.floor(L / (U * 1.6)), 2, 12);
      const tall = rng.chance(0.5) ? 1 : 0;
      // the short faces skip their end fins: the long faces' end fins already turn the corner
      for (let i = long ? 0 : 1; i <= (long ? nf : nf - 1); i++) {
        const a = (long ? t.x0 : t.z0) + c + (i / nf) * (L - 2 * c);
        const lo = Math.max(t.y0 + rb, i % 2 && tall ? t.y0 + th * 0.18 : t.y0 + rb);
        const fy0 = lo,
          fy1 = t.y1 - rb;
        if (fy1 <= detailFrom) continue;
        kit.use(i % 2 ? 'detail' : 'mass');
        for (const s of [0, 1]) {
          if (long) {
            const z0 = s ? t.z1 - c : t.z0,
              z1 = s ? t.z1 : t.z0 + c;
            kit.boxMinMax(a - fin / 2, fy0, z0, a + fin / 2, fy1, z1, p.trim);
          } else {
            const x0 = s ? t.x1 - c : t.x0,
              x1 = s ? t.x1 : t.x0 + c;
            kit.boxMinMax(x0, fy0, a - fin / 2, x1, fy1, a + fin / 2, p.trim);
          }
        }
      }
      // glazed slots between the fins, recessed into the core
      if (t.y1 > detailFrom) {
        kit.use('detail');
        const g = c * 0.3;
        if (long) {
          // the slot's back runs into the core, so none of its faces lies in the fins' planes
          kit.boxMinMax(
            t.x0 + c * 1.5,
            t.y0 + rb * 1.5,
            t.z0 + c - g,
            t.x1 - c * 1.5,
            t.y1 - rb * 1.5,
            t.z0 + c + g,
            p.glass,
          );
          kit.boxMinMax(
            t.x0 + c * 1.5,
            t.y0 + rb * 1.5,
            t.z1 - c - g,
            t.x1 - c * 1.5,
            t.y1 - rb * 1.5,
            t.z1 - c + g,
            p.glass,
          );
        }
      }
    }
  } else {
    // frame: an exposed braced exoskeleton around a recessed body
    const c2 = c * 1.6;
    kit.use('mass').boxMinMax(t.x0 + c2, t.y0, t.z0 + c2, t.x1 - c2, t.y1, t.z1 - c2, p.body);
    const col = c * 1.1;
    for (const [px, pz] of [
      [t.x0, t.z0],
      [t.x1 - col, t.z0],
      [t.x0, t.z1 - col],
      [t.x1 - col, t.z1 - col],
    ])
      kit.boxMinMax(px, t.y0, pz, px + col, t.y1, pz + col, p.trim);
    let k = 3;
    while (th / (fl * k) > 9) k++;
    const n = Math.max(1, Math.round(th / (fl * k)));
    const bh = Math.min(fl * 0.4, th / n / 4);
    const levels: number[] = [];
    for (let i = 0; i <= n; i++) levels.push(t.y0 + (i / n) * (th - bh));
    for (const ly of levels) {
      // ring beam: four members on the frame line (not a solid plate), so the body shows through
      kit.boxMinMax(t.x0 + col, ly, t.z0, t.x1 - col, ly + bh, t.z0 + col, p.trim);
      kit.boxMinMax(t.x0 + col, ly, t.z1 - col, t.x1 - col, ly + bh, t.z1, p.trim);
      kit.boxMinMax(t.x0, ly, t.z0 + col, t.x0 + col, ly + bh, t.z1 - col, p.trim);
      kit.boxMinMax(t.x1 - col, ly, t.z0 + col, t.x1, ly + bh, t.z1 - col, p.trim);
    }
    // X braces on every face between ring beams
    kit.use('detail');
    const bt = col * 0.55;
    for (let i = 0; i < levels.length - 1; i++) {
      const ya = levels[i] + bh,
        yb = levels[i + 1];
      if (yb <= detailFrom) continue;
      const mid = col / 2;
      // faces at z0 / z1 (run along x) and x0 / x1 (run along z)
      // the two members of each X sit a little apart in depth, so they cross without sharing a plane
      const o = bt * 0.25;
      for (const z of [t.z0 + mid, t.z1 - mid]) {
        kit.beam({ x: t.x0 + col, y: ya, z: z - o }, { x: t.x1 - col, y: yb, z: z - o }, bt, bt, p.deep);
        kit.beam({ x: t.x1 - col, y: ya, z: z + o }, { x: t.x0 + col, y: yb, z: z + o }, bt, bt, p.deep);
      }
      for (const x of [t.x0 + mid, t.x1 - mid]) {
        kit.beam({ x: x - o, y: ya, z: t.z0 + col }, { x: x - o, y: yb, z: t.z1 - col }, bt, bt, p.deep);
        kit.beam({ x: x + o, y: ya, z: t.z1 - col }, { x: x + o, y: yb, z: t.z0 + col }, bt, bt, p.deep);
      }
    }
  }
  kit.use('mass');
}

function spireTier(kit: Kit, t: Tier, U: number, fl: number, p: ArchPaint, rng: Rng, detailFrom: number) {
  const cx = (t.x0 + t.x1) / 2,
    cz = (t.z0 + t.z1) / 2;
  const r = Math.min(t.x1 - t.x0, t.z1 - t.z0) / 2;
  const n = rng.pick([6, 8, 8, 12]);
  const th = t.y1 - t.y0;
  // the prism's corners touch the footprint; its flats sit inside, so the fluting stays in bounds
  kit.use('mass').prism(cx, t.y0, cz, n * 2, r, r * 0.9, th, p.body, { flute: 0.14, phase: Math.PI / n });
  // collars: rings standing proud of the flutes, the strongest horizontal accents
  const nc = clamp(Math.round(th / (fl * 6)), 1, 4);
  for (let i = 0; i <= nc; i++) {
    // collars stop short of the shaft's ends, so no collar face is flush with a cap
    const cy = t.y0 + fl * 0.1 + (i / nc) * (th - fl * 0.7);
    const rr = r * (1 - 0.1 * (i / nc)) * 0.99;
    if (cy + fl * 0.5 <= detailFrom) continue;
    kit.use(i === nc ? 'mass' : 'detail').prism(cx, cy, cz, n, rr, rr, fl * 0.5, i === nc ? p.trim : p.deep, {
      phase: Math.PI / n,
    });
  }
  if (t.y1 > detailFrom) {
    // a lit seam running up between two flutes
    kit.use('detail');
    const a = Math.PI / n;
    const sr = r * 0.94;
    kit.box(
      cx + Math.cos(a) * sr,
      t.y0 + th / 2,
      cz - Math.sin(a) * sr,
      U * 0.22,
      th * 0.9,
      U * 0.22,
      p.light,
    );
  }
  kit.use('mass');
}

function buildRoof(kit: Kit, roof: RoofStyle, t: Tier, h: number, U: number, p: ArchPaint, rng: Rng) {
  const tw = t.x1 - t.x0,
    td = t.z1 - t.z0;
  const cx = (t.x0 + t.x1) / 2,
    cz = (t.z0 + t.z1) / 2;
  const y0 = t.y1;
  const H = h - y0; // all of it stays under the envelope's top
  if (H <= 0.5) return;
  kit.use('mass');
  if (roof === 'needle') {
    const r = Math.min(tw, td) / 2;
    kit.prism(cx, y0, cz, 8, r * 0.85, r * 0.55, H * 0.18, p.trim, { phase: Math.PI / 8 });
    kit.prism(cx, y0 + H * 0.18, cz, 8, r * 0.45, r * 0.3, H * 0.22, p.body, {
      phase: Math.PI / 8,
      flute: 0.2,
    });
    kit.prism(cx, y0 + H * 0.4, cz, 4, r * 0.24, 0, H * 0.6 - 0.3, p.trim, { phase: Math.PI / 4 });
    kit.use('detail').box(cx, h - 0.3 - U * 0.3, cz, U * 0.3, U * 0.6, U * 0.3, p.light);
  } else if (roof === 'crown') {
    // stepped crown with a ring of blades, lit in the gaps
    const ch = Math.min(H * 0.5, Math.max(tw, td) * 0.35);
    const lb = Math.min(U * 0.5, H * 0.2);
    kit.frustum(cx, y0, cz, tw * 0.92, td * 0.92, tw * 0.62, td * 0.62, ch, p.trim, 0, 0, { bottom: false });
    kit.box(cx, y0 + ch + lb / 2, cz, tw * 0.5, lb, td * 0.5, p.light);
    const nb = 8;
    kit.use('detail');
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2;
      const rx = (tw / 2) * 0.82,
        rz = (td / 2) * 0.82;
      const bx = cx + Math.cos(a) * rx,
        bz = cz + Math.sin(a) * rz;
      const bh = Math.min(H - 0.2, ch + H * 0.45 * (i % 2 ? 0.6 : 1));
      kit.post(bx, y0, bz, U * 0.5, bh, U * 0.5, p.body);
    }
  } else if (roof === 'blade') {
    // a slanted blade roof: one sharp diagonal across the skyline, with a mast at its peak
    const bh = Math.min(H * 0.85, Math.max(tw, td) * 0.55);
    const along = tw >= td;
    if (along) kit.wedge(t.x0, y0, cz, tw, bh, td * 0.94, p.body);
    else {
      // wedge built along x, turned a quarter to run along z
      kit.frame({ x: cx, y: 0, z: cz }, rotY90, () => kit.wedge(-td / 2, y0, 0, td, bh, tw * 0.94, p.body));
    }
    kit.use('detail');
    const mx = along ? t.x0 + U * 0.6 : cx,
      mz = along ? cz : cz + td / 2 - U * 0.6;
    const mh = Math.min(H - 0.3, bh + H * 0.3);
    kit.post(mx, y0, mz, U * 0.35, mh - U * 0.1, U * 0.35, p.trim); // ends inside its beacon
    kit.box(mx, y0 + mh - U * 0.2, mz, U * 0.45, U * 0.4, U * 0.45, p.light);
  } else if (roof === 'halo') {
    // a floating square frame on four posts
    const b = Math.min(U * 0.45, H * 0.15);
    const hy = Math.min(y0 + Math.min(H * 0.6, Math.max(tw, td) * 0.4), h - b * 1.6);
    const ins = Math.max(Math.min(tw, td) * 0.12, b * 1.3);
    const x0 = t.x0 + ins,
      x1 = t.x1 - ins,
      z0 = t.z0 + ins,
      z1 = t.z1 - ins;
    kit.post(cx, y0, cz, tw * 0.7, b * 1.2, td * 0.7, p.deep);
    for (const [px, pz] of [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ])
      kit.post(px, y0, pz, b, hy - y0, b, p.trim);
    kit.boxMinMax(x0 - b, hy, z0 - b, x1 + b, hy + b * 1.4, z0 + b, p.trim);
    kit.boxMinMax(x0 - b, hy, z1 - b, x1 + b, hy + b * 1.4, z1 + b, p.trim);
    kit.boxMinMax(x0 - b, hy, z0 + b, x0 + b, hy + b * 1.4, z1 - b, p.trim);
    kit.boxMinMax(x1 - b, hy, z0 + b, x1 + b, hy + b * 1.4, z1 - b, p.trim);
    kit.use('detail').boxMinMax(x0 + b, hy + b * 0.4, z0 + b * 0.6, x1 - b, hy + b, z0 + b * 0.9, p.light);
  } else {
    // machine deck: parapet, plant boxes, a tank on legs, a mast
    const pp = U * 0.3,
      ph = Math.min(U * 0.7, H * 0.4);
    kit.boxMinMax(t.x0, y0, t.z0, t.x1, y0 + ph, t.z0 + pp, p.trim);
    kit.boxMinMax(t.x0, y0, t.z1 - pp, t.x1, y0 + ph, t.z1, p.trim);
    kit.boxMinMax(t.x0, y0, t.z0 + pp, t.x0 + pp, y0 + ph, t.z1 - pp, p.trim);
    kit.boxMinMax(t.x1 - pp, y0, t.z0 + pp, t.x1, y0 + ph, t.z1 - pp, p.trim);
    kit.use('detail');
    // plant boxes, each in its own cell of the deck (never overlapping one another)
    const nBox = rng.int(2, 4);
    const along = tw >= td;
    const cellL = ((along ? tw : td) - pp * 4) / nBox;
    for (let i = 0; i < nBox; i++) {
      if (rng.chance(0.25)) continue;
      const bl = cellL * rng.range(0.45, 0.8),
        bs = (along ? td : tw) * rng.range(0.2, 0.4),
        bh = Math.min(H * 0.5, U * rng.range(1, 2.4));
      const c0 = (along ? t.x0 : t.z0) + pp * 2 + cellL * (i + 0.5);
      const side = (along ? cz : cx) + rng.range(-0.2, 0.2) * (along ? td : tw);
      if (along)
        kit.frustum(c0, y0, side, bl, bs, bl, bs, bh, i % 2 ? p.deep : p.body, 0, 0, { bottom: false });
      else kit.frustum(side, y0, c0, bs, bl, bs, bl, bh, i % 2 ? p.deep : p.body, 0, 0, { bottom: false });
    }
    const tr = Math.min(tw, td) * 0.14;
    const tx = t.x0 + pp + tr * 1.3,
      tz = t.z1 - pp - tr * 1.3;
    const legH = Math.min(H * 0.3, U * 1.2);
    for (const [lx, lz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      kit.post(tx + lx * tr * 0.6, y0, tz + lz * tr * 0.6, U * 0.15, legH, U * 0.15, p.deep);
    kit.use('mass').prism(tx, y0 + legH, tz, 8, tr, tr, Math.min(H * 0.35, tr * 1.6), p.trim);
    const mh = Math.min(H - 0.2, U * 6);
    const mx = t.x1 - pp - U * 0.6,
      mz = t.z0 + pp + U * 0.6;
    kit.use('detail').post(mx, y0, mz, U * 0.2, mh - U * 0.1, U * 0.2, p.trim);
    kit.box(mx, y0 + mh - U * 0.15, mz, U * 0.36, U * 0.3, U * 0.36, p.light);
  }
  kit.use('mass');
}

const rotY90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);

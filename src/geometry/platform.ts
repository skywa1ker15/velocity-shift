/**
 * Gameplay-structure geometry: walkable slabs, their undersides, ramps' stringers and supports.
 *
 * The collision rule: the visible ENVELOPE of a walkable piece is exactly its collision box. The
 * top face is the same face, with the same size, so landing reads true to the centimetre. Layering
 * happens inside the envelope (a recessed shadow groove under the deck); everything that hangs
 * below (keels, girders, ribs, pylons) is visual-only, stays inside the footprint shrunk by a
 * margin, and only goes as deep as the clearance the caller measured. Nothing is ever built above
 * the walkable top.
 */
import * as THREE from 'three';
import type { Kit, Paint } from './kit';
import type { ArchPaint } from './paint';
import { Rng } from './rng';

export interface SlabSpec {
  w: number;
  h: number;
  d: number;
}

/**
 * The slab's envelope, local frame: top face at y = 0, centred on x/z, body down to -h. Writes
 * into the kit's current layer. Thin or small slabs stay one exact box.
 */
export function buildSlab(kit: Kit, s: SlabSpec, surface: Paint, groove: Paint) {
  const { w, h, d } = s;
  if (h < 0.45 || Math.min(w, d) < 1.2) {
    kit.box(0, -h / 2, 0, w, h, d, surface);
    return;
  }
  const td = Math.min(0.45, Math.max(0.2, h * 0.32)); // the deck
  const gh = Math.min(0.16, Math.max(0.08, h * 0.12)); // the shadow groove under it
  const g = Math.min(0.1, Math.min(w, d) * 0.04); // how deep the groove cuts in
  kit.box(0, -td / 2, 0, w, td, d, surface);
  kit.box(0, -td - gh / 2, 0, w - 2 * g, gh, d - 2 * g, groove);
  const bh = h - td - gh;
  if (bh > 0.01) kit.box(0, -td - gh - bh / 2, 0, w, bh, d, surface);
}

export type UndersideKind = 'keel' | 'girder' | 'ribs';

export interface UndersideSpec extends SlabSpec {
  seed: number;
  /** Free depth under the slab's bottom face (from a clearance query). */
  depth: number;
  kind?: UndersideKind;
}

/**
 * Structure hanging under a slab, local frame as buildSlab (bottom face at y = -h). Stays inside
 * the footprint shrunk by `MARGIN` and above -h - depth.
 */
export const UNDER_MARGIN = 0.3;
export function buildUnderside(kit: Kit, s: UndersideSpec, p: ArchPaint): UndersideKind | null {
  const rng = new Rng(s.seed);
  const m = UNDER_MARGIN;
  const w = s.w - 2 * m,
    d = s.d - 2 * m;
  const y0 = -s.h;
  const D = Math.min(s.depth, Math.max(1.2, Math.min(7, Math.sqrt(s.w * s.d) * 0.45)));
  if (w < 1 || d < 1 || D < 0.6) return null;
  const elong = Math.max(w, d) / Math.min(w, d);
  const kind: UndersideKind =
    s.kind ?? (elong > 2.2 && Math.max(w, d) > 8 ? 'girder' : rng.pick(['keel', 'keel', 'ribs'] as const));

  if (kind === 'keel') {
    // a stepped, chamfered keel: three tiers narrowing to a lit tip
    const h1 = D * 0.3,
      h2 = D * 0.32,
      h3 = D * 0.38;
    kit.frustum(0, y0 - h1, 0, w * 0.82, d * 0.82, w, d, h1, p.trim, 0, 0, { top: false });
    kit.frustum(0, y0 - h1 - h2, 0, w * 0.5, d * 0.5, w * 0.66, d * 0.66, h2, p.deep, 0, 0);
    kit.frustum(0, y0 - h1 - h2 - h3, 0, w * 0.08, d * 0.08, w * 0.36, d * 0.36, h3, p.body, 0, 0);
    // glow seam sitting in the step between tier one and two
    kit.frustum(0, y0 - h1 - 0.06, 0, w * 0.72, d * 0.72, w * 0.72, d * 0.72, 0.05, p.light, 0, 0, {
      top: false,
    });
    // corner gussets
    const gy = y0 - h1 * 0.5;
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      kit.beam(
        { x: sx * w * 0.46, y: y0 - 0.02, z: sz * d * 0.46 },
        { x: sx * w * 0.22, y: gy - h2 * 0.9, z: sz * d * 0.22 },
        0.18,
        0.18,
        p.deep,
      );
    return kind;
  }

  if (kind === 'girder') {
    // two box girders under the long edges, cross ribs, X bracing, a lit spine
    const alongZ = d >= w;
    const L = alongZ ? d : w,
      S = alongZ ? w : d;
    const gd = Math.min(D * 0.55, Math.max(0.5, Math.min(1.6, S * 0.14)));
    const gw = Math.min(0.45, S * 0.08);
    const rot = alongZ
      ? null
      : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    kit.frame({ x: 0, y: 0, z: 0 }, rot, () => {
      for (const sx of [-1, 1]) {
        const x = sx * (S / 2 - gw / 2);
        kit.box(x, y0 - gd / 2, 0, gw, gd, L, p.trim);
        // bottom flange, wider than the web
        kit.box(x, y0 - gd - 0.06, 0, gw * 1.8, 0.12, L - 0.2, p.deep);
      }
      const bays = Math.max(2, Math.round(L / 3.5));
      for (let i = 0; i <= bays; i++) {
        const z = -L / 2 + 0.2 + (i / bays) * (L - 0.4);
        kit.box(0, y0 - gd * 0.35, z, S - gw * 2, gd * 0.7, 0.22, p.deep);
        if (i < bays && i % 2 === 0) {
          const z2 = -L / 2 + 0.2 + ((i + 1) / bays) * (L - 0.4);
          const yb = y0 - gd * 0.72;
          // the two members of the X sit 6 cm apart vertically: they cross without sharing a plane
          kit.beam(
            { x: -S / 2 + gw, y: yb - 0.03, z },
            { x: S / 2 - gw, y: yb - 0.03, z: z2 },
            0.12,
            0.12,
            p.deep,
          );
          kit.beam(
            { x: S / 2 - gw, y: yb + 0.03, z },
            { x: -S / 2 + gw, y: yb + 0.03, z: z2 },
            0.12,
            0.12,
            p.deep,
          );
        }
      }
      // lit spine under the deck
      kit.box(0, y0 - 0.08, 0, 0.16, 0.12, L * 0.8, p.light);
      // drop panels: hanging fins between some ribs give the long slab a rhythm in silhouette
      if (D > gd + 0.8) {
        const fh = Math.min(D - gd, gd * 1.2);
        for (let i = 1; i < bays; i += 2) {
          const z = -L / 2 + 0.2 + (i / bays) * (L - 0.4);
          kit.frustum(0, y0 - gd - fh, z, S * 0.18, 0.18, S * 0.5, 0.18, fh, p.body);
        }
      }
    });
    return kind;
  }

  // ribs: an umbrella of ribs gathering into a hanging hub
  const hubR = Math.min(w, d) * 0.16;
  const hubH = D * 0.85;
  kit.prism(0, y0 - hubH, 0, 8, hubR * 0.45, hubR, hubH, p.body, { phase: Math.PI / 8 });
  kit.prism(0, y0 - hubH - 0.01, 0, 8, hubR * 0.5, hubR * 0.5, 0.1, p.light, { phase: Math.PI / 8 });
  const nr = rng.pick([4, 6, 8]);
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * Math.PI * 2 + Math.PI / nr;
    // a ray from the centre to the footprint rectangle
    const cx = Math.cos(a),
      cz = Math.sin(a);
    const t = Math.min(Math.abs(w / 2 / (cx || 1e-6)), Math.abs(d / 2 / (cz || 1e-6))) * 0.94;
    kit.beam(
      { x: cx * t, y: y0 - 0.02, z: cz * t },
      { x: cx * hubR * 0.7, y: y0 - hubH * 0.7, z: cz * hubR * 0.7 },
      0.22,
      0.28,
      p.trim,
    );
  }
  // a ring beam under the deck at mid-radius
  kit.frustum(0, y0 - 0.25, 0, w * 0.62, d * 0.62, w * 0.62, d * 0.62, 0.22, p.deep, 0, 0, { top: false });
  return 'ribs';
}

/**
 * A tapered support pylon from y = 0 (its top, under a slab) down `depth`, centred on the origin,
 * footprint r. A flared head, a fluted shaft, collars, and a lit band.
 */
export function buildPylon(kit: Kit, r: number, depth: number, p: ArchPaint, seed: number) {
  const rng = new Rng(seed);
  const head = Math.min(depth * 0.12, r * 2.5);
  kit.frustum(0, -head, 0, r * 1.1, r * 1.1, r * 2, r * 2, head, p.trim, 0, 0, { top: false });
  const n = rng.pick([6, 8]);
  kit.prism(0, -depth, 0, n * 2, r * 1.15, r * 0.95, depth - head, p.body, {
    flute: 0.16,
    phase: Math.PI / n,
    caps: false,
  });
  const nc = Math.max(1, Math.floor(depth / 18));
  for (let i = 1; i <= nc; i++) {
    const y = -head - (i / (nc + 1)) * (depth - head);
    kit.prism(0, y, 0, n, r * 1.2, r * 1.2, 0.5, i === 1 ? p.light : p.deep, { phase: Math.PI / n });
  }
}

/**
 * Stringers under a ramp. Local frame of the ramp's box: top at +h/2, length along z.
 * They run the middle 70 % so they never reach into the floors the ramp lands on.
 */
export function buildRampStringers(kit: Kit, w: number, h: number, len: number, p: ArchPaint) {
  if (w < 1.5 || len < 3) return;
  const y0 = -h / 2;
  const L = len * 0.7;
  const sd = Math.min(0.7, len * 0.05);
  for (const sx of [-1, 1]) kit.box(sx * (w / 2 - 0.35), y0 - sd / 2, 0, 0.26, sd, L, p.trim);
  const n = Math.max(2, Math.round(L / 3));
  for (let i = 0; i <= n; i++)
    kit.box(0, y0 - sd * 0.3, -L / 2 + (i / n) * L, w - 0.9, sd * 0.6, 0.18, p.deep);
  kit.box(0, y0 - 0.06, 0, 0.14, 0.1, L * 0.9, p.light);
}

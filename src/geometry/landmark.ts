/**
 * Landmarks: the few giant, unique silhouettes on the horizon that a player can navigate by.
 * Each one fills an envelope (w × h × d, base centred on the local origin) and never leaves it.
 * They combine the tower and framework kits at a larger scale so they belong to the same family.
 */
import * as THREE from 'three';
import { buildTower } from './building';
import { buildSkyBridge, buildTruss } from './framework';
import type { Kit } from './kit';
import type { ArchPaint } from './paint';
import { Rng } from './rng';

export type LandmarkKind = 'arch' | 'twin' | 'cluster' | 'ring' | 'mesa';
export const LANDMARK_KINDS: readonly LandmarkKind[] = ['arch', 'twin', 'cluster', 'ring', 'mesa'];

export interface LandmarkSpec {
  w: number;
  h: number;
  d: number;
  seed: number;
  kind?: LandmarkKind;
  detailFrom?: number;
}

export function buildLandmark(kit: Kit, spec: LandmarkSpec, p: ArchPaint): LandmarkKind {
  const rng = new Rng(spec.seed);
  const kind = spec.kind ?? rng.pick(LANDMARK_KINDS);
  const { w, h, d } = spec;
  const df = spec.detailFrom;
  const sub = (x: number, z: number, sw: number, sh: number, sd: number, extra = {}) =>
    kit.frame({ x, y: 0, z }, null, () =>
      buildTower(kit, { w: sw, h: sh, d: sd, seed: rng.int(1, 1e9), detailFrom: df, ...extra }, p),
    );

  if (kind === 'twin') {
    // two towers of different heights, tied by bridges at two levels
    const tw = w * 0.36;
    const h1 = h,
      h2 = h * rng.range(0.7, 0.85);
    sub(-w / 2 + tw / 2, 0, tw, h1, d * 0.8);
    sub(w / 2 - tw / 2, 0, tw, h2, d * 0.8);
    const gap0 = -w / 2 + tw,
      gap1 = w / 2 - tw;
    for (const f of [0.45, 0.72]) {
      const y = h2 * f;
      kit.begin('bridge');
      buildSkyBridge(
        kit,
        { x: gap0 - tw * 0.08, y, z: 0 },
        { x: gap1 + tw * 0.08, y, z: 0 },
        Math.min(d * 0.3, 8),
        p,
      );
      kit.end();
    }
  } else if (kind === 'cluster') {
    // a crown of needles around a taller centre
    sub(0, 0, w * 0.34, h, d * 0.34, { style: 'spire', roof: 'needle' });
    const n = rng.int(3, 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const r = 0.31;
      sub(Math.cos(a) * w * r, Math.sin(a) * d * r, w * 0.3, h * rng.range(0.45, 0.75), d * 0.3, {
        style: 'spire',
      });
    }
  } else if (kind === 'ring') {
    // a slender core wearing a giant octagonal ring frame across its upper third
    sub(0, 0, w * 0.3, h * 0.92, d * 0.3, { style: rng.pick(['fins', 'frame'] as const) });
    const R = Math.min(w, h * 0.5) * 0.46;
    const cy = h * 0.7;
    const yR = Math.min(R, h - cy - 1);
    kit.begin('ring');
    kit.use('mass');
    const n = 8;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 8;
      pts.push(new THREE.Vector3(Math.cos(a) * R, cy + Math.sin(a) * yR, 0));
    }
    const m = Math.max(1, R * 0.05);
    for (let i = 0; i < n; i++) {
      const a = pts[i],
        b = pts[(i + 1) % n];
      // neighbouring segments alternate their depth, so the joints never share a face plane
      const alt = i % 2 ? 1.12 : 1;
      kit.beam(a, b, m * 2.2, m * 1.2 * alt, p.trim, new THREE.Vector3(0, 0, 1));
      // the light runs short of the joints, so its end caps never meet the frame's
      kit
        .use('detail')
        .beam(
          a.clone().lerp(b, 0.05),
          b.clone().lerp(a, 0.05),
          m * 0.7,
          m * 1.6 * alt,
          p.light,
          new THREE.Vector3(0, 0, 1),
        );
      kit.use('mass');
    }
    // spokes holding it to the core
    [0, 3, 4, 7].forEach((i, k) =>
      kit.beam({ x: 0, y: cy, z: 0 }, pts[i], m * (1 - k * 0.07), m * (1 - k * 0.07), p.deep),
    );
    kit.end();
  } else if (kind === 'mesa') {
    // a stepped megablock: offset slabs with deep overhangs held on raking columns
    const n = rng.int(3, 4);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const sh = (h / n) * rng.range(0.8, 1.1);
      const top = Math.min(h, y + sh);
      const sw = w * (1 - i * 0.16) * rng.range(0.85, 1),
        sd = d * (1 - i * 0.12) * rng.range(0.85, 1);
      const ox = rng.range(-1, 1) * (w - sw) * 0.5,
        oz = rng.range(-1, 1) * (d - sd) * 0.5;
      // the slab: a body set back under a heavy overhanging cap
      const cap = Math.min(sh * 0.22, 14);
      kit.begin(`mesa${i}`);
      kit.use('mass');
      kit.box(ox, y + (sh - cap) / 2, oz, sw * 0.82, sh - cap, sd * 0.82, p.body);
      kit.box(ox, top - cap / 2, oz, sw, cap, sd, p.trim);
      kit.box(ox, top - cap - 0.7, oz, sw * 0.86, 1.2, sd * 0.86, p.light);
      // window slots on the body
      const slots = Math.max(2, Math.floor((sh - cap) / 8));
      for (let k = 1; k < slots; k++) {
        const sy = y + (k / slots) * (sh - cap);
        kit.use('detail').box(ox, sy, oz, sw * 0.84, 1.4, sd * 0.84, p.glass);
      }
      // raking columns under the overhang
      kit.use('detail');
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const cw = Math.max(0.8, sw * 0.03);
        // the column's section stays above the slab's foot (and inside the envelope)
        const foot = { x: ox + sx * sw * 0.41, y: y + cw, z: oz + sz * sd * 0.41 };
        const head = { x: ox + sx * sw * 0.47, y: top - cap, z: oz + sz * sd * 0.47 };
        kit.beam(foot, head, cw, cw, p.deep);
      }
      kit.end();
      y = top;
      if (y >= h - 1) break;
    }
  } else {
    // arch: two raking legs meeting a trussed deck high above, a hanging lit ring
    const legW = Math.min(w * 0.16, d * 0.6);
    const top = h * 0.82;
    kit.begin('arch');
    kit.use('mass');
    for (const sx of [-1, 1]) {
      const fx = sx * (w / 2 - legW / 2);
      const hx = sx * (w * 0.3);
      // each leg: a frustum leaning inwards (top shifted towards the centre)
      kit.frustum(fx, 0, 0, legW, d * 0.7, legW * 0.6, d * 0.45, top, p.body, hx - fx, 0);
    }
    const span = w * 0.6 + legW * 0.6;
    kit.box(0, top + (h - top) * 0.3, 0, span * 0.97, (h - top) * 0.6, d * 0.5, p.trim);
    const member = (h - top) * 0.035;
    const ty = h - member; // the chords' section stays under the envelope's top
    buildTruss(
      kit,
      { x: -span / 2, y: ty, z: 0 },
      { x: span / 2, y: ty, z: 0 },
      d * 0.4,
      (h - top) * 0.4,
      p.deep,
      p.deep,
      member,
    );
    kit.use('detail').box(0, top - 0.5, 0, span * 0.8, 0.8, d * 0.52, p.light);
    // hanging ring
    const R = Math.min(w * 0.18, top * 0.25);
    kit.use('mass').prism(0, top - R * 2.4, 0, 12, R, R, R * 0.12, p.light, { phase: 0 });
    kit.beam({ x: 0, y: top, z: 0 }, { x: 0, y: top - R * 2.3, z: 0 }, 0.6, 0.6, p.deep);
    kit.end();
  }
  kit.use('mass');
  return kind;
}

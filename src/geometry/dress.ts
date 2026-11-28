/**
 * Dressing: turns a level's plain data into designed architecture, at render time only.
 *
 * Level data (src/levels/*, owned by level design / world generation) stays exactly as authored and
 * so does every collider. This pass reads the data and decides, per piece:
 *   - walkable slabs → layered envelope (exactly the collider) + an underside structure that fits
 *     the clearance below it + support pylons for big decks with open air beneath;
 *   - pitched slabs (ramps) → stringers and ribs under them;
 *   - tall decorative boxes ("monoliths") → generated towers that fill the same envelope;
 *   - decorative cylinders → fluted shafts;
 *   - the course's surroundings → sky-bridges between neighbouring towers and a ring of distant
 *     landmarks.
 * Everything is seeded from the data itself (positions and sizes), so a level always dresses the
 * same way with no unseeded randomness involved.
 */
import * as THREE from 'three';
import type { DecorDef, LevelData, MatId, SolidDef } from '../levels/types';
import { GeoBuilder } from '../render/geometry';
import { buildTower } from './building';
import { Clearance, levelClearance } from './clearance';
import { buildFlutedShaft, buildSkyBridge } from './framework';
import { Kit, type Paint } from './kit';
import { buildLandmark } from './landmark';
import type { ArchPaint } from './paint';
import { buildPylon, buildRampStringers, buildSlab, buildUnderside, UNDER_MARGIN } from './platform';
import { Rng, seedOf } from './rng';
import { buildDetail, type DetailPaints } from './detail';
import { worldOf } from '../levels/world/compose';

export interface DressPaints {
  /** The paint LevelView would give a solid (colour + shader flags). */
  surface(mat: MatId, wallrun?: boolean, glow?: number): Paint;
  /** The paint LevelView would give decoration of this material. */
  decor(mat: MatId, glow?: number): Paint;
  /** Architecture paints for a body of this material. */
  arch(mat: MatId): ArchPaint;
  /** A darker version of a paint (same material role, so universes repaint it consistently). */
  shade(p: Paint, k: number): Paint;
  /** The green of things that grow (optional: defaults to a shade of the 'alt' decoration). */
  flora?(): Paint;
}

export interface DressTargets {
  /** Shadow-casting static mesh (collider envelopes go here). */
  solid: GeoBuilder;
  /** Non-colliding decoration mesh (undersides, tower masses, landmarks). */
  decor: GeoBuilder;
  /** Architecture silhouette for the chunk containing (x, z); frustum-culled per chunk. */
  mass(x: number, z: number): GeoBuilder;
  /** Detail layer for the chunk containing (x, z); drawn only near the camera. */
  detail(x: number, z: number): GeoBuilder;
}

export interface DressStats {
  slabs: number;
  undersides: number;
  pylons: number;
  ramps: number;
  towers: number;
  bridges: number;
  landmarks: number;
  columns: number;
  /** Environment detail pieces along the course's edges (levels/world/details.ts). */
  details: number;
}

export interface DressResult {
  /** Solid indices whose envelope was written by the dressing (LevelView skips its plain box). */
  solids: Set<number>;
  /** Decor indices replaced by generated geometry (LevelView skips them). */
  decor: Set<number>;
  stats: DressStats;
  /** Why slabs got no underside: what was in the way (by kind), for tuning and the debug overlay. */
  blocked: Record<string, number>;
  /** World-space bounds of every visual-only piece hung near the course (tests check clearance). */
  hung: {
    tag: string;
    aabb: { min: [number, number, number]; max: [number, number, number] };
    owner: string;
  }[];
}

export interface DressOptions {
  /** Distant landmarks (on by default). */
  landmarks?: boolean;
  /** Sky-bridges between neighbouring towers (on by default). */
  bridges?: boolean;
  /** Environment detail along the course's edges (on by default). */
  details?: boolean;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function quatOf(s: {
  q?: [number, number, number, number];
  r?: [number, number, number];
}): THREE.Quaternion | null {
  if (s.q) return new THREE.Quaternion(s.q[0], s.q[1], s.q[2], s.q[3]);
  if (s.r) return new THREE.Quaternion().setFromEuler(_e.set(s.r[0], s.r[1], s.r[2], 'XYZ'));
  return null;
}

/** A walkable slab: flat in its own frame, solid, not a wall-run surface, not glowing. */
export function isSlab(s: SolidDef): boolean {
  if (s.collide === false || s.wallrun || s.glow) return false;
  if (s.mat !== 'base' && s.mat !== 'alt' && s.mat !== 'dark') return false;
  const [w, h, d] = s.s;
  return h <= 2.5 && h < 0.5 * Math.min(w, d) && Math.min(w, d) >= 1.2;
}

/**
 * A tall, upright decorative block standing for a building (a "monolith"). Big tilted blocks are
 * terrain (Faceted's folded hills), not buildings, and stay as authored.
 */
export function isMonolith(d: DecorDef): boolean {
  if (d.shape !== 'box' || d.spin || d.bob || d.glow) return false;
  if (d.mat !== 'base' && d.mat !== 'alt' && d.mat !== 'dark') return false;
  if (d.s[1] < 25 || Math.min(d.s[0], d.s[2]) < 5 || d.s[1] < 2 * Math.max(d.s[0], d.s[2])) return false;
  if (d.r) {
    const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(d.r[0], d.r[1], d.r[2], 'XYZ'));
    if (up.y < 0.95) return false;
  }
  return true;
}

/** World-space AABB of a box after rotation. */
function boxAabb(p: readonly number[], s: readonly number[], q: THREE.Quaternion | null) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    _v.set(
      ((i & 1) * 2 - 1) * s[0] * 0.5,
      (((i >> 1) & 1) * 2 - 1) * s[1] * 0.5,
      (((i >> 2) & 1) * 2 - 1) * s[2] * 0.5,
    );
    if (q) _v.applyQuaternion(q);
    min[0] = Math.min(min[0], p[0] + _v.x);
    min[1] = Math.min(min[1], p[1] + _v.y);
    min[2] = Math.min(min[2], p[2] + _v.z);
    max[0] = Math.max(max[0], p[0] + _v.x);
    max[1] = Math.max(max[1], p[1] + _v.y);
    max[2] = Math.max(max[2], p[2] + _v.z);
  }
  return { min, max };
}

export function dressLevel(
  data: LevelData,
  paints: DressPaints,
  out: DressTargets,
  opts: DressOptions = {},
): DressResult {
  const stats: DressStats = {
    slabs: 0,
    undersides: 0,
    pylons: 0,
    ramps: 0,
    towers: 0,
    bridges: 0,
    landmarks: 0,
    columns: 0,
    details: 0,
  };
  const res: DressResult = { solids: new Set(), decor: new Set(), stats, hung: [], blocked: {} };

  // ----- the dressing LevelBuilder hangs under slabs (keels): found per slab, replaced if we can
  const slabIdx: number[] = [];
  data.solids.forEach((s, i) => isSlab(s) && slabIdx.push(i));
  const keels = new Map<number, number[]>();
  const keelAll = new Set<number>();
  for (const i of slabIdx) {
    const s = data.solids[i];
    // keels are found in the slab's own frame, so slabs turned by the course's bends count too
    const q = quatOf(s);
    const inv = q ? q.clone().invert() : null;
    const [w, h, d] = s.s;
    const bottom = -h / 2;
    const mine: number[] = [];
    data.decor.forEach((dd, j) => {
      if (dd.shape !== 'box' || dd.spin || dd.bob || dd.glow) return;
      if (dd.mat !== 'dark' && dd.mat !== 'alt' && dd.mat !== 'base') return;
      const dq = quatOf(dd);
      if (!!dq !== !!q || (q && dq && Math.abs(q.dot(dq)) < 0.9999)) return;
      if (Math.abs(dd.p[0] - s.p[0]) > w + 8 || Math.abs(dd.p[2] - s.p[2]) > d + 8) return;
      _v.set(dd.p[0] - s.p[0], dd.p[1] - s.p[1], dd.p[2] - s.p[2]);
      if (inv) _v.applyQuaternion(inv);
      const top = _v.y + dd.s[1] / 2;
      if (top > bottom + 0.01 || top < bottom - 4) return;
      if (Math.abs(_v.x) + dd.s[0] / 2 > w / 2 + 1e-3 || Math.abs(_v.z) + dd.s[2] / 2 > d / 2 + 1e-3) return;
      mine.push(j);
    });
    if (mine.length) {
      keels.set(i, mine);
      for (const j of mine) keelAll.add(j);
    }
  }
  const clear: Clearance = levelClearance(data, keelAll);
  const courseMinY = data.bot.length ? Math.min(...data.bot.map((b) => b.p[1])) : 0;

  // ----- slabs: envelope + underside + pylons ------------------------------------------------
  const solidKit = new Kit(out.solid, out.solid);
  // structure hung under the course goes into the chunk it stands in (culled with it)
  const hangKits = new Map<GeoBuilder, Kit>();
  const hangAt = (x: number, z: number) => {
    const b = out.mass(x, z);
    let k = hangKits.get(b);
    if (!k) hangKits.set(b, (k = new Kit(b, b)));
    return k;
  };
  for (const i of slabIdx) {
    const s = data.solids[i];
    const q = quatOf(s);
    const [w, h, d] = s.s;
    const surface = paints.surface(s.mat, s.wallrun, s.glow);
    const groove = paints.shade(surface, 0.5);
    // envelope: exactly the collider, layered inside
    const top = new THREE.Vector3(0, h / 2, 0);
    if (q) top.applyQuaternion(q);
    solidKit.frame({ x: s.p[0] + top.x, y: s.p[1] + top.y, z: s.p[2] + top.z }, q, () =>
      buildSlab(solidKit, { w, h, d }, surface, groove),
    );
    res.solids.add(i);
    stats.slabs++;

    const up = _v.set(0, 1, 0);
    if (q) up.applyQuaternion(q);
    const ignore = new Set(['solid:' + i]);
    const ap = paints.arch(s.mat);
    const under: ArchPaint = {
      ...ap,
      body: paints.shade(surface, 0.72),
      trim: paints.decor('dark'),
      deep: paints.shade(paints.decor('dark'), 0.6),
    };
    if (up.y > 0.985) {
      // upright: hang an underside into the clearance below
      const yaw = q ? new THREE.Euler().setFromQuaternion(q, 'YXZ').y : 0;
      const yq = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      const m = UNDER_MARGIN;
      const bottom = s.p[1] - h / 2;
      // the whole footprint if it is clear, else a smaller or half footprint that is (walls passing
      // down through a slab's end, or the overlapping ends of floors at a turn, block only a part)
      const alongZ = d >= w;
      const cands: [number, number, number][] = [
        [0, 1, 1],
        [0, 0.7, 0.7],
        [-0.25, 0.5, 1],
        [0.25, 0.5, 1],
        [0, 0.45, 0.45],
      ];
      let depth = 0,
        fw = 0,
        fd = 0,
        off = new THREE.Vector3();
      for (const [o, fl, fs] of cands) {
        const cw = alongZ ? w * fs : w * fl,
          cd = alongZ ? d * fl : d * fs;
        const lo = new THREE.Vector3(alongZ ? 0 : o * w, 0, alongZ ? o * d : 0).applyQuaternion(yq);
        const foot = boxAabb([s.p[0] + lo.x, 0, s.p[2] + lo.z], [cw - 2 * m, 0, cd - 2 * m], yq);
        const dd = clear.depthBelow(
          foot.min[0],
          foot.min[2],
          foot.max[0],
          foot.max[2],
          bottom,
          8,
          0.25,
          ignore,
        );
        if (dd >= 0.9 && Math.min(cw, cd) - 2 * m >= 1) {
          depth = dd;
          fw = cw;
          fd = cd;
          off = new THREE.Vector3(alongZ ? 0 : o * w, 0, alongZ ? o * d : 0);
          break;
        }
      }
      if (depth < 0.9) {
        const foot = boxAabb([s.p[0], 0, s.p[2]], [w - 2 * m, 0, d - 2 * m], yq);
        const hit = clear.hits(
          { min: [foot.min[0], bottom - 0.6, foot.min[2]], max: [foot.max[0], bottom, foot.max[2]] },
          0.25,
          ignore,
        )[0];
        const k = hit?.tag?.startsWith('decor:')
          ? 'decor:' + data.decor[+hit.tag.slice(6)].shape + '/' + data.decor[+hit.tag.slice(6)].mat
          : (hit?.tag?.split(':')[0] ?? 'none');
        res.blocked[k] = (res.blocked[k] ?? 0) + 1;
      } else {
        const seed = seedOf(s.p[0], s.p[1], s.p[2], w, d);
        const hangKit = hangAt(s.p[0], s.p[2]);
        hangKit.begin('under:' + i);
        let built = false;
        const at = off.clone().applyQuaternion(yq);
        hangKit.frame({ x: s.p[0] + at.x, y: s.p[1] + h / 2, z: s.p[2] + at.z }, yq, () => {
          built = !!buildUnderside(hangKit, { w: fw, h, d: fd, depth, seed }, under);
        });
        hangKit.end();
        if (built) {
          stats.undersides++;
          for (const j of keels.get(i) ?? []) res.decor.add(j);
        }
      }
      // support pylons under big decks with open air beneath them
      if (w * d >= 90 && depth >= 0.9) {
        const L = Math.max(w, d);
        const along = d >= w ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
        along.applyQuaternion(yq);
        const spots = L >= 40 ? [-0.3, 0.3] : [0];
        const r = Math.min(2.4, Math.max(0.8, Math.min(w, d) * 0.1));
        for (const f of spots) {
          const px = s.p[0] + along.x * L * f,
            pz = s.p[2] + along.z * L * f;
          const yTop = bottom - 0.05;
          const free = clear.depthBelow(
            px - r * 2.2,
            pz - r * 2.2,
            px + r * 2.2,
            pz + r * 2.2,
            yTop,
            90,
            1.5,
            ignore,
            0.3,
          );
          if (free < 20) continue;
          const hangKit = hangAt(px, pz);
          hangKit.begin('pylon:' + i);
          hangKit.frame({ x: px, y: yTop, z: pz }, yq, () =>
            buildPylon(hangKit, r, free, under, seedOf(px, pz)),
          );
          hangKit.end();
          stats.pylons++;
        }
      }
    } else if (up.y > 0.55 && d > 3 && w >= 1.5) {
      // a ramp: stringers under its middle, if the space under it is free along its length
      const sd = Math.min(0.7, d * 0.05);
      const ign = new Set([...ignore, ...rampNeighbours(data, i)]);
      let ok = true;
      for (let k = 0; k <= 6 && ok; k++) {
        const c = new THREE.Vector3(0, -h / 2 - sd / 2 - 0.05, (k / 6 - 0.5) * d * 0.7).applyQuaternion(q!);
        const x = s.p[0] + c.x,
          y = s.p[1] + c.y,
          z = s.p[2] + c.z;
        const r = w / 2;
        ok = clear.free(
          { x0: x - r, x1: x + r, y0: y - sd / 2, y1: y + sd / 2, z0: z - r, z1: z + r },
          0,
          ign,
        );
      }
      if (ok) {
        const hangKit = hangAt(s.p[0], s.p[2]);
        hangKit.begin('ramp:' + i);
        hangKit.frame({ x: s.p[0], y: s.p[1], z: s.p[2] }, q, () =>
          buildRampStringers(hangKit, w, h, d, under),
        );
        hangKit.end();
        stats.ramps++;
      }
    }
  }
  for (const k of hangKits.values())
    for (const p of k.parts) res.hung.push({ tag: p.name, aabb: p.aabb, owner: p.name.split(':')[1] });

  // ----- monoliths → towers -------------------------------------------------------------------
  const towers: { i: number; p: number[]; s: number[]; q: THREE.Quaternion | null; top: number }[] = [];
  data.decor.forEach((dd, j) => {
    if (!isMonolith(dd)) return;
    const q = quatOf(dd);
    const [w, h, d] = dd.s;
    const base = new THREE.Vector3(0, -h / 2, 0);
    if (q) base.applyQuaternion(q);
    const kit = new Kit(out.mass(dd.p[0], dd.p[2]), out.detail(dd.p[0], dd.p[2]));
    const ap = paints.arch(dd.mat);
    kit.frame({ x: dd.p[0] + base.x, y: dd.p[1] + base.y, z: dd.p[2] + base.z }, q, () =>
      buildTower(
        kit,
        {
          w,
          h,
          d,
          seed: seedOf(dd.p[0], dd.p[1], dd.p[2], w, h, d),
          detailFrom: courseMinY - 40 - (dd.p[1] - h / 2),
        },
        ap,
      ),
    );
    res.decor.add(j);
    stats.towers++;
    towers.push({ i: j, p: dd.p, s: dd.s, q, top: dd.p[1] + h / 2 });
  });

  // ----- sky-bridges between upright neighbours on the same side of the course --------------
  if (opts.bridges !== false) {
    const used = new Set<number>();
    for (let a = 0; a < towers.length; a++) {
      if (used.has(a) || towers[a].q) continue;
      for (let b = a + 1; b < towers.length; b++) {
        if (used.has(b) || towers[b].q) continue;
        const A = towers[a],
          B = towers[b];
        const dx = B.p[0] - A.p[0],
          dz = B.p[2] - A.p[2];
        const dist = Math.hypot(dx, dz);
        const gap = dist - (Math.max(A.s[0], A.s[2]) + Math.max(B.s[0], B.s[2])) / 2;
        if (gap < 8 || gap > 60) continue;
        const lo = Math.max(A.p[1] - A.s[1] / 2, B.p[1] - B.s[1] / 2),
          hi = Math.min(A.top, B.top);
        if (hi - lo < 30) continue;
        const rng = new Rng(seedOf(A.p[0], B.p[0], A.p[2], B.p[2]));
        const y = lo + (hi - lo) * rng.range(0.55, 0.8);
        // from facade to facade, along the line between their centres
        const ux = dx / dist,
          uz = dz / dist;
        const ra =
          Math.min(A.s[0] / 2 / Math.max(Math.abs(ux), 1e-3), A.s[2] / 2 / Math.max(Math.abs(uz), 1e-3)) *
          0.6;
        const rb =
          Math.min(B.s[0] / 2 / Math.max(Math.abs(ux), 1e-3), B.s[2] / 2 / Math.max(Math.abs(uz), 1e-3)) *
          0.6;
        const pa = { x: A.p[0] + ux * ra, y, z: A.p[2] + uz * ra },
          pb = { x: B.p[0] - ux * rb, y, z: B.p[2] - uz * rb };
        const wdt = Math.min(7, Math.min(A.s[0], A.s[2], B.s[0], B.s[2]) * 0.35);
        // the bridge must not cross the course: keep 14 m from everything but its two towers
        const ign = new Set(['decor:' + A.i, 'decor:' + B.i]);
        let ok = true;
        const n = Math.ceil(dist / 6);
        for (let k = 0; k <= n && ok; k++) {
          const t = k / n;
          const x = pa.x + (pb.x - pa.x) * t,
            z = pa.z + (pb.z - pa.z) * t;
          ok = clear.free(
            { x0: x - wdt, x1: x + wdt, y0: y - 2, y1: y + wdt * 2, z0: z - wdt, z1: z + wdt },
            14,
            ign,
          );
        }
        if (!ok) continue;
        const kit = new Kit(
          out.mass((pa.x + pb.x) / 2, (pa.z + pb.z) / 2),
          out.detail((pa.x + pb.x) / 2, (pa.z + pb.z) / 2),
        );
        buildSkyBridge(kit, pa, pb, wdt, paints.arch(data.decor[A.i].mat));
        used.add(a);
        used.add(b);
        stats.bridges++;
        break;
      }
    }
  }

  // ----- landmarks on the horizon -------------------------------------------------------------
  if (opts.landmarks !== false && data.bot.length > 4) {
    const bot = data.bot;
    let len = 0;
    for (let k = 1; k < bot.length; k++)
      len += Math.hypot(bot[k].p[0] - bot[k - 1].p[0], bot[k].p[2] - bot[k - 1].p[2]);
    const K = Math.max(3, Math.min(8, Math.round(len / 220) + 2));
    const rng = new Rng(seedOf(len, bot[0].p[0], bot[0].p[2], K));
    const ap = paints.arch('dark');
    for (let k = 0; k < K; k++) {
      const at = Math.min(bot.length - 2, Math.floor(((k + 0.5) / K) * (bot.length - 1)));
      const a = bot[at].p,
        b = bot[at + 1].p;
      let fx = b[0] - a[0],
        fz = b[2] - a[2];
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl;
      fz /= fl;
      const side = k % 2 ? 1 : -1;
      for (let tries = 0; tries < 6; tries++) {
        const dist = rng.range(170, 300);
        const ahead = rng.range(-60, 160);
        const w = rng.range(60, 110),
          d = rng.range(40, 80);
        const x = a[0] + -fz * side * dist + fx * ahead,
          z = a[2] + fx * side * dist + fz * ahead;
        const baseY = a[1] - rng.range(110, 160);
        const h = a[1] - baseY + rng.range(70, 170);
        const env = { x0: x - w / 2, x1: x + w / 2, y0: baseY, y1: baseY + h, z0: z - d / 2, z1: z + d / 2 };
        if (!clear.free(env, 50)) continue;
        clear.add({ ...env, tag: 'landmark' });
        const yaw = Math.atan2(fx, fz) + rng.range(-0.4, 0.4);
        const kit = new Kit(out.mass(x, z), out.detail(x, z));
        kit.frame({ x, y: baseY, z }, new THREE.Quaternion().setFromAxisAngle(UP, yaw), () =>
          buildLandmark(kit, { w, h, d, seed: rng.int(1, 1e9), detailFrom: courseMinY - 60 - baseY }, ap),
        );
        stats.landmarks++;
        break;
      }
    }
  }

  // ----- decorative cylinders → fluted shafts ---------------------------------------------------
  data.decor.forEach((dd, j) => {
    if (dd.shape !== 'pillar' || dd.spin || dd.bob) return;
    const colKit = hangAt(dd.p[0], dd.p[2]);
    const q = quatOf(dd);
    const r = Math.min(dd.s[0], dd.s[2]) / 2;
    const base = new THREE.Vector3(0, -dd.s[1] / 2, 0);
    if (q) base.applyQuaternion(q);
    colKit.frame({ x: dd.p[0] + base.x, y: dd.p[1] + base.y, z: dd.p[2] + base.z }, q, () =>
      buildFlutedShaft(colKit, r, dd.s[1], paints.decor(dd.mat, dd.glow)),
    );
    res.decor.add(j);
    stats.columns++;
  });

  // ----- environment detail along the course's edges (placed by the world composer) ----------
  const details = opts.details !== false ? worldOf(data)?.details : undefined;
  if (details?.length) {
    const stone = paints.decor('base');
    const flora = paints.flora?.() ?? paints.shade(paints.decor('alt'), 0.8);
    const dp: DetailPaints = {
      stone,
      shade: paints.shade(stone, 0.78),
      dark: paints.shade(paints.decor('dark'), 0.8),
      metal: paints.decor('dark'),
      light: paints.decor('accent', 0.9),
      flora,
      floraDeep: paints.shade(flora, 0.68),
    };
    const kits = new Map<GeoBuilder, Kit>();
    for (const d of details) {
      const b = out.detail(d.p[0], d.p[2]);
      let kit = kits.get(b);
      if (!kit) kits.set(b, (kit = new Kit(b, b)));
      const k = kit;
      k.frame({ x: d.p[0], y: d.p[1], z: d.p[2] }, new THREE.Quaternion().setFromAxisAngle(UP, d.yaw), () =>
        buildDetail(k, d, dp),
      );
      stats.details++;
    }
  }

  return res;
}

/** Solids a ramp touches at its ends (its landing floors): its stringers may sit near them. */
function rampNeighbours(data: LevelData, i: number): string[] {
  const s = data.solids[i];
  const R = Math.hypot(...s.s) / 2 + 1;
  const out: string[] = [];
  data.solids.forEach((o, j) => {
    if (j === i) return;
    const dx = Math.max(Math.abs(o.p[0] - s.p[0]) - o.s[0] / 2, 0),
      dy = Math.max(Math.abs(o.p[1] - s.p[1]) - o.s[1] / 2, 0),
      dz = Math.max(Math.abs(o.p[2] - s.p[2]) - o.s[2] / 2, 0);
    if (Math.hypot(dx, dy, dz) < R) out.push('solid:' + j);
  });
  return out;
}

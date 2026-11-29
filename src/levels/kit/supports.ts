/**
 * Supports: stands a zone on the ground.
 *
 * The courses float (ruins over a cloud sea, blocks in an open sky). Campaign zones are places: a
 * terrace is the top of a building, a wall rises from the street, a beam across a lane rests on
 * posts. Authors and the section library still write plain floors and walls; this pass, run when a
 * zone is closed, gives every collider that would otherwise hang in the air what holds it up:
 *
 *  - a floor or a wall with nothing under it gets a body down to whatever is below it (another
 *    solid, else the ground): the building it is the top of;
 *  - a beam with a floor a little way below it (an arch to slide under, a lintel) gets a post at
 *    each end instead, so the way under it stays open;
 *  - a fixed island (a static mover from the section library's gaps) gets a pier.
 *
 * Everything added is decoration (no collision), slightly proud of the footprint it carries so the
 * render-time dressing (geometry/dress.ts) does not take it for a keel and so no two faces share a
 * plane. `floating()` is the check the completion tests run: every collider must reach the ground
 * through things it touches.
 */
import type { DecorDef, LevelData, MatId, SolidDef } from '../types';
import { solidAabb, type Aabb } from '../world/space';

/** How far a body stands proud of what it carries (per side). */
const PROUD = 0.06;
/** A beam counts as "over a floor" when the floor is at most this far below it. */
const BEAM_CLEAR = 4.8;
const EPS = 0.05;

const rotated = (s: SolidDef) => !!s.q || (!!s.r && (s.r[0] !== 0 || s.r[1] !== 0 || s.r[2] !== 0));
const overlap1 = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

/** A route the runner takes (waypoints in order): nothing may be built in the space it passes through. */
export type Route = readonly (readonly [number, number, number])[];

/** Points along the routes, a stride apart, at body height. */
function routeSamples(routes: readonly Route[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const r of routes)
    for (let i = 0; i + 1 < r.length; i++) {
      const a = r[i],
        b = r[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.9, a[2] + (b[2] - a[2]) * t]);
      }
    }
  return out;
}

/**
 * Add what holds each collider up. `skip`: solids that are carried by what they touch (lintels,
 * ledges corbelled from a wall). `routes`: the lines the runner takes; a support that would stand
 * in the way of one is left out.
 */
export function addSupports(
  d: LevelData,
  ground: number,
  skip: ReadonlySet<object> = new Set(),
  routes: readonly Route[] = [],
) {
  const samples = routeSamples(routes);
  const blocks = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const hx = sx / 2 + 0.55,
      hy = sy / 2 + 0.95,
      hz = sz / 2 + 0.55;
    for (const p of samples)
      if (Math.abs(p[0] - cx) < hx && Math.abs(p[1] - cy) < hy && Math.abs(p[2] - cz) < hz) return true;
    return false;
  };
  const solids = d.solids.filter((s) => s.collide !== false);
  const boxes = solids.map((s) => solidAabb(s));
  const order = solids.map((_, i) => i).sort((a, b) => boxes[a].min[1] - boxes[b].min[1]);
  const out: DecorDef[] = [];
  for (const i of order) {
    const s = solids[i],
      a = boxes[i];
    if (skip.has(s) || rotated(s)) continue;
    if (a.min[1] <= ground + EPS) continue;
    // what is under its footprint: every solid whose top is at or below its underside, and
    // anything it stands in (a wall rising through a floor's end holds that part of it)
    const under: { b: Aabb; top: number }[] = [];
    for (let j = 0; j < solids.length; j++) {
      if (j === i) continue;
      const b = boxes[j];
      if (overlap1(a.min[0], a.max[0], b.min[0], b.max[0]) <= EPS) continue;
      if (overlap1(a.min[2], a.max[2], b.min[2], b.max[2]) <= EPS) continue;
      if (b.min[1] >= a.min[1] - EPS) continue;
      under.push({ b, top: Math.min(b.max[1], a.min[1]) });
    }
    // the footprint cut along every edge of what is under it: each cell rests on one height
    const cut = (k: 0 | 2) => {
      const v = [a.min[k], a.max[k]];
      for (const u of under)
        for (const e of [u.b.min[k], u.b.max[k]]) if (e > a.min[k] + EPS && e < a.max[k] - EPS) v.push(e);
      v.sort((p, q) => p - q);
      return v.filter((e, n) => n === 0 || e - v[n - 1] > 1e-6);
    };
    const xs = cut(0),
      zs = cut(2);
    const restAt = (x: number, z: number) => {
      let r = ground;
      for (const u of under)
        if (x > u.b.min[0] && x < u.b.max[0] && z > u.b.min[2] && z < u.b.max[2] && u.top > r) r = u.top;
      return r;
    };
    const w = a.max[0] - a.min[0],
      dz = a.max[2] - a.min[2];
    const area = w * dz;
    let held = 0,
      overFloor = 0,
      floorTop = -Infinity;
    const cells: { x0: number; x1: number; z0: number; z1: number; rest: number }[] = [];
    for (let iz = 0; iz + 1 < zs.length; iz++)
      for (let ix = 0; ix + 1 < xs.length; ix++) {
        const rest = restAt((xs[ix] + xs[ix + 1]) / 2, (zs[iz] + zs[iz + 1]) / 2);
        const ca = (xs[ix + 1] - xs[ix]) * (zs[iz + 1] - zs[iz]);
        if (a.min[1] - rest <= EPS) held += ca;
        else {
          if (rest > ground + EPS && a.min[1] - rest <= BEAM_CLEAR) {
            overFloor += ca;
            floorTop = Math.max(floorTop, rest);
          }
          // merge with the cell to its left when they rest at the same height
          const last = cells[cells.length - 1];
          if (last && last.z0 === zs[iz] && last.x1 === xs[ix] && Math.abs(last.rest - rest) < 1e-6)
            last.x1 = xs[ix + 1];
          else cells.push({ x0: xs[ix], x1: xs[ix + 1], z0: zs[iz], z1: zs[iz + 1], rest });
        }
      }
    if (held >= area - 1e-6) continue;
    const beam = Math.min(w, dz) <= 2.2 && Math.max(w, dz) >= 2.5 && s.s[1] <= 2.5;
    if (beam && overFloor >= area * 0.6) {
      // a beam over a floor: posts at the two ends of its long axis, so the way under stays open
      const gap = a.min[1] - floorTop;
      const alongX = w >= dz;
      const t = Math.min(0.7, Math.min(w, dz));
      for (const e of [-1, 1]) {
        const px = alongX ? (e < 0 ? a.min[0] + t / 2 : a.max[0] - t / 2) : (a.min[0] + a.max[0]) / 2,
          pz = alongX ? (a.min[2] + a.max[2]) / 2 : e < 0 ? a.min[2] + t / 2 : a.max[2] - t / 2;
        if (blocks(px, floorTop + gap / 2, pz, alongX ? t : w, gap, alongX ? dz : t)) continue;
        out.push({
          shape: 'box',
          p: [px, floorTop + gap / 2, pz],
          s: [alongX ? t : w + PROUD * 2, gap, alongX ? dz + PROUD * 2 : t],
          mat: 'dark',
        });
      }
      continue;
    }
    // rows of cells that match the row before (same span, same height) join into one body
    const bodies: typeof cells = [];
    for (const c of cells) {
      const prev = bodies.find(
        (q) => q.z1 === c.z0 && q.x0 === c.x0 && q.x1 === c.x1 && Math.abs(q.rest - c.rest) < 1e-6,
      );
      if (prev) prev.z1 = c.z1;
      else bodies.push({ ...c });
    }
    const mat: MatId = s.mat === 'dark' ? 'dark' : 'base';
    for (const c of bodies) {
      const gap = a.min[1] - c.rest;
      const bw = c.x1 - c.x0,
        bd = c.z1 - c.z0;
      if (bw < 0.15 || bd < 0.15) continue;
      const cx = (c.x0 + c.x1) / 2,
        cz = (c.z0 + c.z1) / 2;
      if (blocks(cx, c.rest + gap / 2, cz, bw, gap, bd)) continue;
      // proud of the footprint on its outer sides only (inner seams between bodies stay flush)
      const px0 = c.x0 === a.min[0] ? PROUD : 0,
        px1 = c.x1 === a.max[0] ? PROUD : 0,
        pz0 = c.z0 === a.min[2] ? PROUD : 0,
        pz1 = c.z1 === a.max[2] ? PROUD : 0;
      out.push({
        shape: 'box',
        p: [cx + (px1 - px0) / 2, c.rest + gap / 2, cz + (pz1 - pz0) / 2],
        s: [bw + px0 + px1, gap, bd + pz0 + pz1],
        mat,
      });
    }
  }
  // fixed islands from the section library (static movers): a pier under each
  for (const e of d.entities) {
    if (
      e.type !== 'mover' ||
      e.path.length !== 1 ||
      e.ghost ||
      e.lethal ||
      e.visible === false ||
      skip.has(e)
    )
      continue;
    if (Math.min(e.s[0], e.s[2]) < 3) continue;
    const p = e.path[0];
    const bottom = p[1] - e.s[1] / 2;
    if (bottom <= ground + EPS) continue;
    out.push({
      shape: 'box',
      p: [p[0], (bottom + ground) / 2 - 0.02, p[2]],
      s: [e.s[0] - 0.8, bottom - ground - 0.04, e.s[2] - 0.8],
      mat: 'base',
    });
  }
  d.decor.push(...out);
  return out.length;
}

/** Decoration that can hold something up: a still, opaque block or shaft of real size. */
const carries = (c: DecorDef) =>
  (c.shape === 'box' || c.shape === 'pillar') &&
  !c.spin &&
  !c.bob &&
  (c.mat === 'base' || c.mat === 'alt' || c.mat === 'dark') &&
  Math.min(c.s[0], c.s[2]) >= 0.2 &&
  c.s[1] >= 0.2;

function decorBox(c: DecorDef): Aabb {
  const hx = c.s[0] / 2,
    hy = c.s[1] / 2,
    hz = c.s[2] / 2;
  const r = c.r;
  if (!r || (r[0] === 0 && r[2] === 0)) {
    const cs = Math.abs(Math.cos(r?.[1] ?? 0)),
      sn = Math.abs(Math.sin(r?.[1] ?? 0));
    return {
      min: [c.p[0] - (cs * hx + sn * hz), c.p[1] - hy, c.p[2] - (sn * hx + cs * hz)],
      max: [c.p[0] + (cs * hx + sn * hz), c.p[1] + hy, c.p[2] + (sn * hx + cs * hz)],
    };
  }
  const e = Math.hypot(hx, hy, hz);
  return { min: [c.p[0] - e, c.p[1] - e, c.p[2] - e], max: [c.p[0] + e, c.p[1] + e, c.p[2] + e] };
}

const touching = (a: Aabb, b: Aabb, pad: number) =>
  a.min[0] <= b.max[0] + pad &&
  a.max[0] >= b.min[0] - pad &&
  a.min[1] <= b.max[1] + pad &&
  a.max[1] >= b.min[1] - pad &&
  a.min[2] <= b.max[2] + pad &&
  a.max[2] >= b.min[2] - pad;

/**
 * Colliders that do not reach the ground through what they touch (solids and carrying
 * decoration). Empty when the zone stands.
 */
export function floating(d: LevelData, ground: number): { index: number; solid: SolidDef }[] {
  const nodes: { box: Aabb; solid: number }[] = [];
  d.solids.forEach((s, i) => {
    if (s.collide !== false) nodes.push({ box: solidAabb(s), solid: i });
  });
  for (const c of d.decor) if (carries(c)) nodes.push({ box: decorBox(c), solid: -1 });
  // a coarse grid over xz keeps the neighbour search cheap
  const CELL = 8;
  const grid = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    for (let ix = Math.floor(n.box.min[0] / CELL); ix <= Math.floor(n.box.max[0] / CELL); ix++)
      for (let iz = Math.floor(n.box.min[2] / CELL); iz <= Math.floor(n.box.max[2] / CELL); iz++) {
        const k = ix + ',' + iz;
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push(i);
      }
  });
  const held = new Uint8Array(nodes.length);
  const queue: number[] = [];
  nodes.forEach((n, i) => {
    if (n.box.min[1] <= ground + 0.3) {
      held[i] = 1;
      queue.push(i);
    }
  });
  while (queue.length) {
    const i = queue.pop()!;
    const a = nodes[i].box;
    for (let ix = Math.floor((a.min[0] - 0.1) / CELL); ix <= Math.floor((a.max[0] + 0.1) / CELL); ix++)
      for (let iz = Math.floor((a.min[2] - 0.1) / CELL); iz <= Math.floor((a.max[2] + 0.1) / CELL); iz++)
        for (const j of grid.get(ix + ',' + iz) ?? []) {
          if (held[j] || !touching(a, nodes[j].box, 0.08)) continue;
          held[j] = 1;
          queue.push(j);
        }
  }
  const out: { index: number; solid: SolidDef }[] = [];
  nodes.forEach((n, i) => {
    if (n.solid >= 0 && !held[i]) out.push({ index: n.solid, solid: d.solids[n.solid] });
  });
  return out;
}

/**
 * Pairs of colliders that overlap in a way that shows: two faces on the same plane, facing the
 * same way, sharing area (they flicker against each other), or one box wholly inside another.
 * Boxes that merely pass through each other (a wall rising through a floor) are ordinary
 * construction. Rotated solids (ramps) are left out.
 */
export function overlapping(d: LevelData): { a: number; b: number; why: string }[] {
  const idx: number[] = [];
  d.solids.forEach((s, i) => {
    if (s.collide !== false && !rotated(s)) idx.push(i);
  });
  const boxes = idx.map((i) => solidAabb(d.solids[i]));
  const out: { a: number; b: number; why: string }[] = [];
  const PLANE = 0.004,
    SHARE = 0.05;
  for (let i = 0; i < idx.length; i++)
    for (let j = i + 1; j < idx.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      const o = [0, 1, 2].map((k) => overlap1(a.min[k], a.max[k], b.min[k], b.max[k]));
      if (o[0] < -PLANE || o[1] < -PLANE || o[2] < -PLANE) continue;
      const inside = (p: Aabb, q: Aabb) =>
        [0, 1, 2].every((k) => p.min[k] >= q.min[k] - 1e-6 && p.max[k] <= q.max[k] + 1e-6);
      if (inside(a, b) || inside(b, a)) {
        out.push({ a: idx[i], b: idx[j], why: 'one inside the other' });
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const u = (k + 1) % 3,
          v = (k + 2) % 3;
        if (o[u] <= SHARE || o[v] <= SHARE) continue;
        if (Math.abs(a.max[k] - b.max[k]) < PLANE || Math.abs(a.min[k] - b.min[k]) < PLANE) {
          out.push({ a: idx[i], b: idx[j], why: 'faces share the plane ' + 'xyz'[k] });
          break;
        }
      }
    }
  return out;
}

/**
 * Zone dressing: what makes a zone's surroundings and its own edges read as a place, using the
 * systems the courses already have.
 *
 *  - District structures (levels/world/districts.ts) stand beside the line, built through the
 *    same Dresser and keep-out volumes as on the courses, so nothing is ever put where the runner
 *    can be. Zones choose which districts and which of their structures suit the chapter.
 *  - Edge detail (levels/world/details.ts): plants, lamp cables, drainpipes and buttresses along
 *    the rims of the zone's own floors, built at render time by the geometry kit into the level's
 *    detail chunks.
 *  - Kerbs: a low stone edge along every free side of a floor, so a terrace reads as built.
 *  - The ground: the street level everything stands on.
 *
 * It runs when a zone is closed, in world space (after corners). Everything it adds is
 * decoration. Deterministic: its own seeded sequence.
 */
import { makeRng } from '../../core/math';
import type { Slot } from '../../evolution/slots';
import type { DecorDef, LevelData, SolidDef } from '../types';
import type { ComposedLevel, WorldPlan } from '../world/compose';
import { layDetails } from '../world/details';
import { DISTRICTS, type DistrictId } from '../world/districts';
import { Dresser } from '../world/dresser';
import { range, VarietyPool } from '../world/pool';
import { decorAabb, keepOutFor, Line, solidAabb } from '../world/space';

export interface DressOpts {
  seed: number;
  /** Districts to draw structures from, by weight, and which of each district's structures to use (default: all). */
  districts?: Partial<Record<DistrictId, number>>;
  only?: Partial<Record<DistrictId, string[]>>;
  /** Structures per 10 m of line (default 0.7). */
  density?: number;
  /** Edge-detail flavours, taken in turn along the line every 60 m (default: none). */
  details?: DistrictId[];
  /** How readily plants are chosen for edge detail (default 1). */
  flora?: number;
  /** Kerbs along the free edges of floors (default true). */
  kerbs?: boolean;
  /** Lay the ground plane (default true). */
  groundPlane?: boolean;
}

const rotated = (s: SolidDef) => !!s.q || (!!s.r && (s.r[0] !== 0 || s.r[1] !== 0 || s.r[2] !== 0));

/** The zone's lines as the "slots" the world systems read: a point every few metres with its heading. */
function slotsOf(route: LevelData['bot']): Slot[] {
  const out: Slot[] = [];
  let dist = 0;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i].p,
      b = route[i + 1].p;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (len < 0.05) continue;
    const f: [number, number, number] = [(b[0] - a[0]) / len, 0, (b[2] - a[2]) / len];
    const n = Math.max(1, Math.round(len / 4));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push({
        k: 'ground',
        p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.9, a[2] + (b[2] - a[2]) * t],
        u: [0, 1, 0],
        f,
        d: dist + len * t,
        s: 10,
      });
    }
    dist += len;
  }
  return out;
}

export function dressZone(
  d: LevelData,
  ground: number,
  o: DressOpts,
): { structures: number; details: number; kerbs: number } {
  const rng = makeRng(o.seed);
  const slots = slotsOf(d.bot);
  const stats = { structures: 0, details: 0, kerbs: 0 };

  // ----- district structures beside the line ------------------------------------------------------
  const weights = Object.entries(o.districts ?? {}).filter(([, w]) => (w ?? 0) > 0) as [DistrictId, number][];
  if (weights.length && slots.length > 8) {
    const keep = keepOutFor(d, slots);
    // the shard route is a line the runner takes too
    for (const s of slotsOf(d.campaign?.shardRoute ?? []))
      keep.add({
        min: [s.p[0] - 3.4, s.p[1] - 2.6, s.p[2] - 3.4],
        max: [s.p[0] + 3.4, s.p[1] + 5.2, s.p[2] + 3.4],
      });
    // what already stands beside the line (houses, towers) keeps its space
    for (const c of d.decor) {
      if (c.s[0] * c.s[1] * c.s[2] < 12) continue;
      const b = decorAabb(c);
      keep.add({
        min: [b.min[0] - 1, b.min[1] - 1, b.min[2] - 1],
        max: [b.max[0] + 1, b.max[1] + 1, b.max[2] + 1],
      });
    }
    const line = new Line(slots);
    const out: DecorDef[] = [];
    const dr = new Dresser(keep, out, 6);
    const pool = new VarietyPool(
      weights.map(([value, weight]) => ({ value, weight })),
      rng,
      { memory: 2, recentPenalty: 0.5 },
    );
    const density = o.density ?? 0.7;
    let lastSide = 1;
    for (let z = 10 + rng() * 6; z < line.length - 6; z += (10 / density) * range(rng, 0.7, 1.3)) {
      const fr = line.at(z);
      const did = pool.pick();
      if (!fr || !did) continue;
      const dist = DISTRICTS[did];
      const allowed = o.only?.[did];
      const kit = dist.kit.filter((k) => !allowed || allowed.includes(k.id));
      if (!kit.length) continue;
      let r = rng() * kit.reduce((a, k) => a + k.weight, 0);
      let pick = kit[kit.length - 1];
      for (const k of kit) {
        r -= k.weight;
        if (r < 0) {
          pick = k;
          break;
        }
      }
      const side = rng() < 0.7 ? -lastSide : lastSide;
      const lat = range(rng, pick.lat[0], pick.lat[1]);
      if (pick.build(dr, fr, rng, side, lat)) lastSide = side;
      else if (pick.build(dr, fr, rng, -side, lat * 1.2 + 2)) lastSide = -side;
    }
    // a tall plain block would be taken for a tower by the render-time dressing: keep these as
    // the plain masonry they are by laying them in courses under 25 m
    for (const c of out) {
      if (c.shape === 'box' && c.s[1] >= 25 && !c.r?.[0] && !c.r?.[2] && !c.spin && !c.bob) {
        const n = Math.ceil(c.s[1] / 22);
        const h = c.s[1] / n,
          y0 = c.p[1] - c.s[1] / 2;
        for (let k = 0; k < n; k++)
          d.decor.push({ ...c, p: [c.p[0], y0 + h * (k + 0.5), c.p[2]], s: [c.s[0], h, c.s[2]] });
      } else d.decor.push(c);
    }
    stats.structures = dr.stats.structures;
  }

  // ----- kerbs along the free edges of floors ------------------------------------------------------
  if (o.kerbs !== false) {
    const solids = d.solids.filter((s) => s.collide !== false && !rotated(s));
    const boxes = solids.map((s) => solidAabb(s));
    const occupied = (x: number, y: number, z: number) => {
      for (const b of boxes)
        if (
          x > b.min[0] &&
          x < b.max[0] &&
          z > b.min[2] &&
          z < b.max[2] &&
          y > b.min[1] - 0.05 &&
          y < b.max[1] + 2.2
        )
          return true;
      return false;
    };
    solids.forEach((s, i) => {
      const [w, h, dd] = s.s;
      if (s.wallrun || h > 2.6 || w < 4 || dd < 4 || (s.mat !== 'base' && s.mat !== 'alt')) return;
      const b = boxes[i];
      const top = b.max[1];
      // nothing standing over it at this edge, nothing level with it beyond the edge
      const edges: [number, number, number, number, boolean][] = [
        [b.min[0], b.min[2], b.max[0], b.min[2], true],
        [b.min[0], b.max[2], b.max[0], b.max[2], true],
        [b.min[0], b.min[2], b.min[0], b.max[2], false],
        [b.max[0], b.min[2], b.max[0], b.max[2], false],
      ];
      for (const [x0, z0, x1, z1, alongX] of edges) {
        const len = alongX ? x1 - x0 : z1 - z0;
        if (len < 4) continue;
        const outX = alongX ? 0 : x0 === b.min[0] ? -1 : 1,
          outZ = alongX ? (z0 === b.min[2] ? -1 : 1) : 0;
        let free = true;
        for (let k = 0; k < 7 && free; k++) {
          const t = (k + 0.5) / 7;
          const px = x0 + (x1 - x0) * t,
            pz = z0 + (z1 - z0) * t;
          // beyond the edge: no floor to step onto (within a step up or a short drop)
          for (const dy of [-1.2, -0.6, -0.1, 0.4])
            if (occupied(px + outX * 0.4, top + dy, pz + outZ * 0.4)) free = false;
          // on the edge itself: nothing standing there already (a wall)
          if (occupied(px - outX * 0.25, top + 0.5, pz - outZ * 0.25)) free = false;
        }
        if (!free) continue;
        d.decor.push({
          shape: 'box',
          p: [(x0 + x1) / 2 - outX * 0.2, top + 0.09, (z0 + z1) / 2 - outZ * 0.2],
          s: alongX ? [len - 0.1, 0.18, 0.4] : [0.4, 0.18, len - 0.1],
          mat: 'dark',
        });
        stats.kerbs++;
      }
    });
  }

  // ----- edge detail along the zone's own rims -------------------------------------------------------
  if (o.details?.length && slots.length > 8) {
    const line = new Line(slots);
    const kinds = o.details;
    const details = layDetails(
      d,
      line,
      (dist) => kinds[Math.floor(dist / 60) % kinds.length],
      (o.seed ^ 0x51ed270b) >>> 0,
      o.flora ?? 1,
    );
    stats.details = details.length;
    const plan: WorldPlan = {
      levelId: 'campaign-zone',
      motif: 'a campaign zone',
      stretches: [],
      landmarks: [],
      setPieces: [],
      groups: [],
      details,
      stats: {
        decor: 0,
        structures: stats.structures,
        rejected: 0,
        moving: 0,
        props: 0,
        lineLength: line.length,
        refused: {},
      },
    };
    (d as ComposedLevel).world = plan;
  }

  // ----- the ground everything stands on ---------------------------------------------------------------
  if (o.groundPlane !== false) {
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (const s of d.solids) {
      x0 = Math.min(x0, s.p[0] - s.s[0] / 2);
      x1 = Math.max(x1, s.p[0] + s.s[0] / 2);
      z0 = Math.min(z0, s.p[2] - s.s[2] / 2);
      z1 = Math.max(z1, s.p[2] + s.s[2] / 2);
    }
    const M = 260;
    d.decor.push({
      shape: 'box',
      p: [(x0 + x1) / 2, ground - 1, (z0 + z1) / 2],
      s: [x1 - x0 + 2 * M, 2, z1 - z0 + 2 * M],
      // chapter 2 (maren): a drowned city stands in black water, not on a street
      mat: d.campaign?.water ? 'dark' : 'base',
    });
  }
  return stats;
}

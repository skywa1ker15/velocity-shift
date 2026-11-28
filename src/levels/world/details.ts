/**
 * Environment detail: the small things that make a course's own edges read as a place.
 *
 * Districts dress the distance; this dresses what the runner is standing on. Walking the line, it
 * finds the outer edge of the floor on each side and hangs detail there, chosen by the district
 * the stretch belongs to:
 *
 *   rubble    broken stone on a ledge under the rim, grit on the floor beside it
 *   pipes     pipe runs clamped to the side face, a drop, a valve, a lit junction box
 *   cables    posts off the rim with cables sagging between them and a hanging lamp
 *   supports  buttress fins and a stringer under the edge
 *   ruin      what is left of a parapet, a column stump, a fallen drum
 *   plants    vines over the edge, grass along the rim, a shrub on the ledge
 *
 * Everything is decoration (no collision) and nothing stands on the walkable floor above ankle
 * height: the tall pieces stand on a ledge just outside the rim, where there is nothing to walk
 * on. An edge is used only when it is at least `MIN_EDGE` m from the line, runs straight for the
 * detail's length, has open air beyond it, and is clear of checkpoints, the finish, hazards and
 * moving pieces. The geometry is built at render time by geometry/detail.ts into the level's
 * existing detail chunks (drawn only near the camera), so it adds no draw calls.
 *
 * Deterministic: its own seeded sequence, so adding detail never changes where anything else is.
 */
import { makeRng, quatFromEuler } from '../../core/math';
import { exclusionZones } from '../../evolution/slots';
import type { LevelData, SolidDef } from '../types';
import type { DistrictId } from './districts';
import { range } from './pool';
import { Line, type Frame, type V3 } from './space';

export type DetailKind = 'rubble' | 'pipes' | 'cables' | 'supports' | 'ruin' | 'plants';
export const DETAIL_KINDS: readonly DetailKind[] = [
  'rubble',
  'pipes',
  'cables',
  'supports',
  'ruin',
  'plants',
];

export interface DetailDef {
  kind: DetailKind;
  /** A point on the floor's outer rim, at the height of its top. */
  p: V3;
  /** Rotation about Y of the detail's frame: +X points outward off the rim, +Z along it. */
  yaw: number;
  /** Length along the rim (m) and the floor's thickness (m). */
  len: number;
  h: number;
  seed: number;
  /** Distance of the rim from the line (m), for tests. */
  lat: number;
}

/** What suits each district, as weights. */
export const DISTRICT_DETAIL: Record<DistrictId, Partial<Record<DetailKind, number>>> = {
  metropolis: { pipes: 2, cables: 3, supports: 1.5, plants: 0.6 },
  rooftops: { pipes: 3, cables: 2, rubble: 1, plants: 0.8 },
  foundry: { pipes: 4, cables: 1.5, supports: 2, rubble: 0.5 },
  drift: { plants: 3, rubble: 2, ruin: 1 },
  colonnade: { ruin: 3, plants: 2, rubble: 1.5 },
  canyon: { rubble: 3, plants: 2, supports: 1.5 },
  expanse: { plants: 2.5, rubble: 1.5, cables: 0.5 },
  scaffold: { supports: 3.5, cables: 2, pipes: 1.5 },
  ruins: { ruin: 3.5, rubble: 2.5, plants: 2.5 },
  machine: { pipes: 3.5, cables: 2.5, supports: 2 },
};

/** The rim must be at least this far from the line for anything to hang there. */
export const MIN_EDGE = 2.9;
/** Mean spacing of detail along each side (m). */
const EVERY = 9;

const LEN: Record<DetailKind, [number, number]> = {
  rubble: [2.4, 4],
  pipes: [5, 8],
  cables: [6, 9],
  supports: [4, 6.5],
  ruin: [3, 5],
  plants: [3, 5.5],
};

/** A point in a solid's own frame (inverse of its rotation). */
function toLocal(s: SolidDef, x: number, y: number, z: number): V3 {
  let dx = x - s.p[0],
    dy = y - s.p[1],
    dz = z - s.p[2];
  const q = s.q
    ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }
    : s.r
      ? quatFromEuler(s.r[0], s.r[1], s.r[2])
      : null;
  if (q) {
    const qx = -q.x,
      qy = -q.y,
      qz = -q.z,
      qw = q.w;
    const tx = 2 * (qy * dz - qz * dy),
      ty = 2 * (qz * dx - qx * dz),
      tz = 2 * (qx * dy - qy * dx);
    const rx = dx + qw * tx + (qy * tz - qz * ty),
      ry = dy + qw * ty + (qz * tx - qx * tz),
      rz = dz + qw * tz + (qx * ty - qy * tx);
    dx = rx;
    dy = ry;
    dz = rz;
  }
  return [dx, dy, dz];
}
const inside = (s: SolidDef, x: number, y: number, z: number, pad = 0) => {
  const l = toLocal(s, x, y, z);
  return (
    Math.abs(l[0]) < s.s[0] / 2 + pad &&
    Math.abs(l[1]) < s.s[1] / 2 + pad &&
    Math.abs(l[2]) < s.s[2] / 2 + pad
  );
};

/** Places detail along a course's edges. */
export class DetailPlacer {
  private solids: SolidDef[];
  private zones: ReturnType<typeof exclusionZones>;
  private avoid: { p: V3; r: number }[] = [];

  constructor(
    private data: LevelData,
    private line: Line,
  ) {
    this.solids = data.solids.filter((s) => s.collide !== false);
    this.zones = exclusionZones(data.entities);
    for (const c of data.checkpoints) this.avoid.push({ p: c.p, r: 5 });
    this.avoid.push({ p: data.finish.p, r: 9 });
    for (const e of data.entities) {
      const p = (e as { p?: V3 }).p;
      const lethal = e.type === 'hazard' || (e as { lethal?: boolean }).lethal;
      if (p && lethal) this.avoid.push({ p, r: 5.5 });
      if (e.type === 'mover' && lethal) for (const q of e.path) this.avoid.push({ p: q, r: 5.5 });
    }
    for (const b of data.breakables) this.avoid.push({ p: b.p, r: 1.6 });
    for (const c of data.collectibles) this.avoid.push({ p: c.p, r: 2 });
  }

  /** The floor under a point of the line: an upright solid whose top is at the line's floor. */
  private floorAt(fr: Frame): SolidDef | null {
    for (const s of this.solids) {
      if (s.s[1] > 3) continue;
      const l = toLocal(s, fr.p[0], fr.floor, fr.p[2]);
      if (Math.abs(l[1] - s.s[1] / 2) > 0.06) continue;
      if (Math.abs(l[0]) <= s.s[0] / 2 && Math.abs(l[2]) <= s.s[2] / 2) return s;
    }
    return null;
  }

  /** Distance from the line to the floor's rim on `side` (0: no usable rim). */
  private rim(fr: Frame, floor: SolidDef, side: number, ahead: number): number {
    let last = 0;
    for (let s = 0.4; s <= 16; s += 0.1) {
      const q = Line.local(fr, side * s, 0, ahead);
      const l = toLocal(floor, q[0], q[1], q[2]);
      if (Math.abs(l[0]) > floor.s[0] / 2 || Math.abs(l[2]) > floor.s[2] / 2) break;
      last = s;
    }
    return last >= 15.9 ? 0 : last;
  }

  private open(x: number, y: number, z: number): boolean {
    for (const s of this.solids) if (inside(s, x, y, z, 0.05)) return false;
    for (const b of this.zones)
      if (x >= b.min[0] && y >= b.min[1] && z >= b.min[2] && x <= b.max[0] && y <= b.max[1] && z <= b.max[2])
        return false;
    return true;
  }

  /**
   * A detail of `kind` on `side` of the line at frame `fr`, or null when the rim there will not
   * take it.
   */
  place(kind: DetailKind, fr: Frame, side: number, rng: () => number): DetailDef | null {
    if (!fr.upright || fr.kind !== 'ground') return null;
    const floor = this.floorAt(fr);
    if (!floor) return null;
    // upright floors only
    if (Math.abs(toLocal(floor, floor.p[0], floor.p[1] + 1, floor.p[2])[1] - 1) > 1e-3) return null;
    const len = range(rng, LEN[kind][0], LEN[kind][1]);
    const lat = this.rim(fr, floor, side, 0);
    if (lat < MIN_EDGE) return null;
    // the rim runs parallel to the line for the whole length
    for (const a of [-len / 2, len / 2]) if (Math.abs(this.rim(fr, floor, side, a) - lat) > 0.12) return null;
    const p = Line.local(fr, side * lat, 0, 0);
    // open air beyond the rim, at the ledge, above it and down the side face
    for (const a of [-len / 2, 0, len / 2])
      for (const [out, up] of [
        [0.35, -0.2],
        [0.35, 1.2],
        [0.6, -1.4],
        [0.9, 0.4],
      ]) {
        const q = Line.local(fr, side * (lat + out), up, a);
        if (!this.open(q[0], q[1], q[2])) return null;
      }
    for (const o of this.avoid) {
      if (Math.abs(o.p[1] - p[1]) > 6) continue;
      if (Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < o.r + len / 2) return null;
    }
    // nowhere along its length may the line pass close: neither here (a curve toward the rim)
    // nor further on (a hairpin, a floor used twice)
    const ends = [-len / 2, 0, len / 2].map((a) => Line.local(fr, side * lat, 0, a));
    for (const f of this.line.frames) {
      if (Math.abs(f.floor - fr.floor) > 5) continue;
      if (Math.abs(f.d - fr.d) < len / 2 + 4) {
        for (const e of ends) if (Math.hypot(f.p[0] - e[0], f.p[2] - e[2]) < MIN_EDGE - 0.3) return null;
      } else if (Math.hypot(f.p[0] - p[0], f.p[2] - p[2]) < MIN_EDGE + len / 2) return null;
    }
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    return {
      kind,
      p: [r3(p[0]), r3(p[1]), r3(p[2])],
      yaw: r3(Line.yaw(fr) + (side > 0 ? Math.PI : 0)),
      len: r3(len),
      h: r3(floor.s[1]),
      seed: Math.floor(rng() * 0x7fffffff),
      lat: r3(lat),
    };
  }
}

/**
 * Lay detail along the whole line. `districtAt` names the district at a distance along it;
 * `flora` scales how readily plants are chosen (0: none, for worlds of metal).
 */
export function layDetails(
  data: LevelData,
  line: Line,
  districtAt: (d: number) => DistrictId,
  seed: number,
  flora = 1,
): DetailDef[] {
  const rng = makeRng(seed >>> 0);
  const placer = new DetailPlacer(data, line);
  const out: DetailDef[] = [];
  for (const side of [1, -1]) {
    let last: DetailKind | null = null;
    // where this side's last detail ends, measured at the frames themselves (frames are sparse
    // where the line leaves the ground, so two distances can land on one frame)
    let taken = -Infinity;
    for (let d = 14 + rng() * EVERY; d < line.length - 14;) {
      const fr = line.at(d);
      const weights = DISTRICT_DETAIL[districtAt(d)];
      const kinds = (Object.keys(weights) as DetailKind[]).filter((k) => !(k === 'plants' && flora <= 0));
      // weighted pick, never the same kind twice running on a side
      let total = 0;
      const ws = kinds.map((k) => {
        const w = (weights[k] ?? 0) * (k === 'plants' ? flora : 1) * (k === last ? 0.15 : 1);
        total += w;
        return w;
      });
      let r = rng() * total;
      let kind = kinds[kinds.length - 1];
      for (let i = 0; i < kinds.length; i++) {
        r -= ws[i];
        if (r < 0) {
          kind = kinds[i];
          break;
        }
      }
      const def = fr && kind && fr.d > taken ? placer.place(kind, fr, side, rng) : null;
      if (def && fr && fr.d - def.len / 2 > taken) {
        out.push(def);
        last = def.kind;
        taken = fr.d + def.len / 2 + 1;
        d += def.len + range(rng, 0.5, 1.5) * EVERY * 0.75;
      } else d += range(rng, 2.5, 4.5);
    }
  }
  return out;
}

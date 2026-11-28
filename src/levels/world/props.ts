/**
 * Destructible props: breakable things arranged the way things stand in a place, each arrangement
 * with its own way of coming apart.
 *
 * Props are built from the existing breakable kinds (their models and cut physics already exist in
 * BreakableView), composed into archetypes: a stack of crates, a row of hanging glass, a colonnade,
 * a barricade line. Every archetype is a *group* with a behaviour, and the group behaves as one
 * thing when any member breaks (see cascade.ts):
 *
 *   collapse  a stack: knock out a lower piece and everything above it comes down after it
 *   topple    a row of columns or pillars: they go over one after another, like dominoes, at
 *             running pace in the direction you are travelling
 *   shatter   glass and crystal: the break races outward from the one you hit
 *   scatter   loose clutter: the whole pile goes at once
 *   swing     hanging signs: the neighbours swing loose and drop a beat later
 *   split     single cut-through targets: only the one you hit (clean, no chain)
 *   burst     energy and relics: the one you hit, and the rest of the shrine bursts with it
 *   explode   an explosive barrel and what stands round it: the charge takes the group and
 *             everything else within reach, and sets off the next charge
 *
 * Placement follows the same fairness rules as the slashable world: on a real floor, never inside
 * geometry, never near hazards, checkpoints or the finish, and never where the reference line's body
 * passes (running the line touches none of them). They stand at blade range beside it, so a runner
 * can smash or cut them on the move, in the air or off a wall, without ever being blocked.
 */
import { quatFromEuler } from '../../core/math';
import { exclusionZones } from '../../evolution/slots';
import { BREAKABLE_SPECS } from '../../gameplay/breakables';
import type { BreakableDef, BreakableKind, LevelData, SolidDef } from '../types';
import { range, type Rng } from './pool';
import { Line, type Frame, type V3 } from './space';

export type Behaviour =
  | 'collapse'
  | 'topple'
  | 'shatter'
  | 'scatter'
  | 'swing'
  | 'split'
  | 'burst'
  // world: an explosive charge that takes its surroundings with it (cascade.ts)
  | 'explode';

export type PropId =
  | 'crateStack'
  | 'cratePile'
  | 'barricade'
  | 'colonnade'
  | 'glassRow'
  | 'signRow'
  | 'pylonCluster'
  | 'containerStack'
  | 'pillarRow'
  | 'targetRow'
  | 'relicShrine'
  | 'barrelCluster'
  | 'powderCache'
  | 'benchRest'
  | 'lampRow'
  | 'signPost'
  | 'fenceLine'
  | 'urnRow'
  | 'windowRow'
  | 'doorway'
  | 'hangSignRow';

export const PROP_IDS: readonly PropId[] = [
  'crateStack',
  'cratePile',
  'barricade',
  'colonnade',
  'glassRow',
  'signRow',
  'pylonCluster',
  'containerStack',
  'pillarRow',
  'targetRow',
  'relicShrine',
  'barrelCluster',
  'powderCache',
  'benchRest',
  'lampRow',
  'signPost',
  'fenceLine',
  'urnRow',
  'windowRow',
  'doorway',
  'hangSignRow',
];

/** Metres an explosive barrel reaches: props this close to a charge go with it. */
export const BLAST_RADIUS = 4.6;

/** One member of an archetype, in the line's local space at the archetype's anchor. */
interface Member {
  kind: BreakableKind;
  /** Extra metres outward (away from the line) and along it. */
  out: number;
  along: number;
  /** Height of the placement point over the floor (stacked or hanging pieces). */
  up: number;
  /** Turn relative to facing back along the line. */
  turn?: number;
  scale?: number;
  /** Rests on the floor (debris lands there) rather than on another piece or a cable. */
  grounded: boolean;
  hang?: number;
}

export interface Archetype {
  behaviour: Behaviour;
  /** Distance of the nearest member's centre from the line (m). */
  lat: [number, number];
  members: (rng: Rng) => Member[];
  /**
   * Rows only: members that do not fit are left out as long as at least this many stand (a
   * colonnade with a gap where something else already stands). Absent: all or nothing.
   */
  minMembers?: number;
}

const CRATE = 0.9;

export const ARCHETYPES: Record<PropId, Archetype> = {
  crateStack: {
    behaviour: 'collapse',
    lat: [1.55, 1.9],
    members: (rng) => {
      const n = rng() < 0.5 ? 2 : 3;
      const k = range(rng, 0.85, 1);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'crate' as const,
        out: 0,
        along: 0,
        up: i * CRATE * k,
        turn: range(rng, -0.25, 0.25),
        scale: k * (1 - i * 0.06),
        grounded: i === 0,
      }));
    },
  },
  cratePile: {
    behaviour: 'scatter',
    lat: [1.55, 1.9],
    members: (rng) => {
      const k = range(rng, 0.8, 0.95);
      return [
        { kind: 'crate', out: 0, along: -0.55, up: 0, turn: range(rng, -0.3, 0.3), scale: k, grounded: true },
        {
          kind: 'crate',
          out: 0.1,
          along: 0.55,
          up: 0,
          turn: range(rng, -0.3, 0.3),
          scale: k,
          grounded: true,
        },
        {
          kind: 'crate',
          out: 0.05,
          along: 0,
          up: CRATE * k,
          turn: range(rng, -0.4, 0.4),
          scale: k * 0.9,
          grounded: false,
        },
      ];
    },
  },
  barricade: {
    behaviour: 'scatter',
    minMembers: 2,
    lat: [1.75, 2.05],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'barrier' as const,
        out: 0,
        along: i * 2.3,
        up: 0,
        // barriers stand along the line, like a roadside fence
        turn: Math.PI / 2 + range(rng, -0.12, 0.12),
        grounded: true,
      }));
    },
  },
  colonnade: {
    behaviour: 'topple',
    minMembers: 3,
    lat: [1.55, 1.8],
    members: (rng) => {
      const n = 3 + Math.floor(rng() * 3);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'column' as const,
        out: 0,
        along: i * 2.4,
        up: 0,
        grounded: true,
      }));
    },
  },
  glassRow: {
    behaviour: 'shatter',
    minMembers: 3,
    lat: [1.5, 1.75],
    members: (rng) => {
      const n = 3 + Math.floor(rng() * 2);
      const y = range(rng, 1.9, 2.3);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'panel' as const,
        out: 0,
        along: i * 1.9,
        up: y,
        turn: Math.PI / 2,
        grounded: false,
        hang: range(rng, 1.4, 2.4),
      }));
    },
  },
  signRow: {
    behaviour: 'swing',
    minMembers: 2,
    lat: [1.4, 1.65],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'sign' as const,
        out: 0,
        along: i * 2.2,
        up: range(rng, 2.3, 2.7),
        turn: Math.PI / 2 + range(rng, -0.2, 0.2),
        grounded: false,
        hang: range(rng, 1, 2),
      }));
    },
  },
  pylonCluster: {
    behaviour: 'shatter',
    lat: [1.5, 1.8],
    members: () => [
      { kind: 'pylon', out: 0, along: 0, up: 0, grounded: true },
      { kind: 'pylon', out: 0.75, along: 0.9, up: 0, grounded: true, scale: 0.85 },
      { kind: 'pylon', out: 0.1, along: 1.8, up: 0, grounded: true, scale: 0.95 },
    ],
  },
  containerStack: {
    behaviour: 'collapse',
    lat: [1.9, 2.15],
    members: (rng) => [
      { kind: 'container', out: 0, along: 0, up: 0, turn: Math.PI / 2, grounded: true },
      {
        kind: 'crate',
        out: 0,
        along: range(rng, -0.3, 0.3),
        up: 1.2,
        turn: range(rng, -0.4, 0.4),
        grounded: false,
      },
    ],
  },
  pillarRow: {
    behaviour: 'topple',
    minMembers: 2,
    lat: [1.75, 1.95],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'pillar' as const,
        out: 0,
        along: i * 3,
        up: 0,
        grounded: true,
        scale: 0.85,
      }));
    },
  },
  targetRow: {
    behaviour: 'split',
    minMembers: 2,
    lat: [1.55, 1.8],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'target' as const,
        out: 0,
        along: i * 2.2,
        up: 0,
        turn: range(rng, 0.5, 0.9),
        grounded: true,
      }));
    },
  },
  relicShrine: {
    behaviour: 'burst',
    lat: [1.6, 1.85],
    members: () => [
      { kind: 'column', out: 0, along: -1.4, up: 0, grounded: true, scale: 0.8 },
      { kind: 'relic', out: 0, along: 0, up: 0, grounded: true },
      { kind: 'column', out: 0, along: 1.4, up: 0, grounded: true, scale: 0.8 },
    ],
  },
  // ----- everyday destructibles ------------------------------------------------------------------
  barrelCluster: {
    // barrels stood together, one a size smaller: the lot goes flying
    behaviour: 'scatter',
    lat: [1.5, 1.8],
    members: (rng) => {
      const k = range(rng, 0.9, 1.05);
      const ms: Member[] = [
        { kind: 'barrel', out: 0, along: 0, up: 0, turn: range(rng, 0, 3), scale: k, grounded: true },
        { kind: 'barrel', out: 0.62, along: 0.5, up: 0, turn: range(rng, 0, 3), scale: k, grounded: true },
        {
          kind: 'barrel',
          out: 0.05,
          along: 0.95,
          up: 0,
          turn: range(rng, 0, 3),
          scale: k * 0.82,
          grounded: true,
        },
      ];
      if (rng() < 0.5)
        ms.push({
          kind: 'crate',
          out: 0.7,
          along: -0.45,
          up: 0,
          turn: range(rng, -0.4, 0.4),
          scale: 0.75,
          grounded: true,
        });
      return ms;
    },
  },
  powderCache: {
    // the charge first (cascade.ts: `explode` reads member 0 as the charge), then what it takes
    behaviour: 'explode',
    lat: [1.55, 1.8],
    members: (rng) => {
      const ms: Member[] = [
        { kind: 'blastBarrel', out: 0, along: 0, up: 0, turn: range(rng, 0, 3), grounded: true },
        { kind: 'barrel', out: 0.7, along: 0.35, up: 0, turn: range(rng, 0, 3), scale: 0.95, grounded: true },
      ];
      if (rng() < 0.6)
        ms.push({
          kind: 'crate',
          out: 0.55,
          along: -0.75,
          up: 0,
          turn: range(rng, -0.3, 0.3),
          scale: 0.8,
          grounded: true,
        });
      return ms;
    },
  },
  benchRest: {
    // a bench with something left on it: cut the bench and what it carried comes down
    behaviour: 'collapse',
    lat: [1.5, 1.75],
    members: (rng) => [
      { kind: 'bench', out: 0, along: 0, up: 0, turn: Math.PI / 2 + range(rng, -0.08, 0.08), grounded: true },
      rng() < 0.5
        ? {
            kind: 'crate',
            out: 0,
            along: range(rng, -0.4, 0.4),
            up: 0.47,
            turn: range(rng, -0.5, 0.5),
            scale: 0.5,
            grounded: false,
          }
        : { kind: 'urn', out: 0, along: range(rng, -0.4, 0.4), up: 0.47, scale: 0.75, grounded: false },
    ],
  },
  lampRow: {
    // street lamps down the kerb: they go over one after another
    behaviour: 'topple',
    minMembers: 2,
    lat: [1.4, 1.65],
    members: (rng) => {
      const n = 3 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'lamp' as const,
        out: 0,
        along: i * 3.4,
        up: 0,
        turn: Math.PI / 2,
        grounded: true,
      }));
    },
  },
  signPost: {
    // a lamp post carrying a board on chains: cut the post and the board drops
    behaviour: 'collapse',
    lat: [1.45, 1.65],
    members: (rng) => {
      const hang = range(rng, 0.3, 0.45);
      return [
        { kind: 'lamp', out: 0, along: 0, up: 0, turn: Math.PI / 2, grounded: true },
        // hung from the ladder bar (2.62 m up), beside the post
        {
          kind: 'hangSign',
          out: 0,
          along: 0.78,
          up: 2.62 - 0.4 - hang,
          turn: Math.PI / 2,
          grounded: false,
          hang,
        },
      ];
    },
  },
  fenceLine: {
    behaviour: 'scatter',
    minMembers: 2,
    lat: [1.35, 1.6],
    members: (rng) => {
      const n = 3 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'fence' as const,
        out: 0,
        along: i * 2.2,
        up: 0,
        turn: Math.PI / 2 + range(rng, -0.05, 0.05),
        grounded: true,
      }));
    },
  },
  urnRow: {
    behaviour: 'shatter',
    minMembers: 2,
    lat: [1.4, 1.7],
    members: (rng) => {
      const n = 3 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'urn' as const,
        out: i % 2 ? 0.25 : 0,
        along: i * 1.25,
        up: 0,
        turn: range(rng, 0, 3),
        scale: range(rng, 0.85, 1.15),
        grounded: true,
      }));
    },
  },
  windowRow: {
    // windows of a lost house front, turned to meet the runner: the break runs along them
    behaviour: 'shatter',
    minMembers: 2,
    lat: [1.7, 1.9],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      const turn = range(rng, 1.0, 1.25);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'window' as const,
        out: 0,
        along: i * 2.3,
        up: 0,
        turn,
        grounded: true,
      }));
    },
  },
  doorway: {
    behaviour: 'split',
    minMembers: 1,
    lat: [1.65, 1.85],
    members: (rng) => {
      const n = 1 + Math.floor(rng() * 2);
      const turn = range(rng, 0.85, 1.15);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'door' as const,
        out: 0,
        along: i * 2.6,
        up: 0,
        turn,
        grounded: true,
      }));
    },
  },
  hangSignRow: {
    behaviour: 'swing',
    minMembers: 2,
    lat: [1.4, 1.65],
    members: (rng) => {
      const n = 2 + Math.floor(rng() * 2);
      return Array.from({ length: n }, (_, i) => ({
        kind: 'hangSign' as const,
        out: 0,
        along: i * 2.1,
        up: range(rng, 2.2, 2.6),
        turn: Math.PI / 2 + range(rng, -0.15, 0.15),
        grounded: false,
        hang: range(rng, 0.45, 0.9),
      }));
    },
  },
};

/** A placed group of breakables that behave as one. */
export interface PropGroup {
  id: string;
  archetype: PropId;
  behaviour: Behaviour;
  /** Indices into the course's breakables, in order (bottom to top, or along the line). */
  members: number[];
  /** The line's heading where it stands (xz), so a topple goes the way you run. */
  dir: [number, number];
  /** Set piece it belongs to, if any. */
  setPiece?: string;
  /**
   * Explosive groups: other breakables within the charge's reach (nearest first). They break
   * with it, and a charge among them goes off in turn.
   */
  blast?: number[];
}

/** Is a point inside a solid (oriented box)? */
function inside(s: SolidDef, x: number, y: number, z: number, pad = 0) {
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
    dx = dx + qw * tx + (qy * tz - qz * ty);
    dy = dy + qw * ty + (qz * tx - qx * tz);
    dz = dz + qw * tz + (qx * ty - qy * tx);
  }
  return (
    Math.abs(dx) < s.s[0] / 2 + pad && Math.abs(dy) < s.s[1] / 2 + pad && Math.abs(dz) < s.s[2] / 2 + pad
  );
}

/** Clearance from the reference line's body (capsule radius 0.36 plus a margin). */
export const BODY_CLEAR = 0.36 + 0.55;

/** Checks a breakable against the course and everything placed so far. */
export class Placer {
  private solids: SolidDef[];
  private zones: ReturnType<typeof exclusionZones>;
  private hazards: V3[] = [];
  private taken: V3[];
  private segs: [V3, V3][] = [];

  constructor(
    private data: LevelData,
    line: Line,
  ) {
    this.solids = data.solids.filter((s) => s.collide !== false);
    this.zones = exclusionZones(data.entities);
    for (const e of data.entities) {
      const p = (e as { p?: V3 }).p;
      if (p && (e.type === 'hazard' || (e as { lethal?: boolean }).lethal)) this.hazards.push(p);
      if (e.type === 'mover' && (e as { lethal?: boolean }).lethal)
        for (const q of e.path) this.hazards.push(q);
    }
    this.taken = [...data.breakables.map((b) => b.p), ...data.collectibles.map((c) => c.p)];
    const fs = line.frames;
    for (let i = 0; i + 1 < fs.length; i++) {
      const a = fs[i].p,
        b = fs[i + 1].p;
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 30) this.segs.push([a, b]);
    }
  }

  private solidAt(x: number, y: number, z: number, pad = 0) {
    for (const s of this.solids) if (inside(s, x, y, z, pad)) return true;
    return false;
  }

  /** Horizontal distance from p to the line's body path, among segments at a similar height. */
  lineDistance(p: V3): number {
    let best = Infinity;
    for (const [a, b] of this.segs) {
      if (Math.min(a[1], b[1]) - 2.2 > p[1] + 3 || Math.max(a[1], b[1]) + 1.5 < p[1]) continue;
      const vx = b[0] - a[0],
        vz = b[2] - a[2];
      const L2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[2] - a[2]) * vz) / L2));
      const d = Math.hypot(p[0] - a[0] - vx * t, p[2] - a[2] - vz * t);
      if (d < best) best = d;
    }
    return best;
  }

  /** Can a breakable of `kind` stand at p (placement point) facing yaw? */
  fits(kind: BreakableKind, p: V3, yaw: number, scale: number, grounded: boolean): boolean {
    const s = BREAKABLE_SPECS[kind];
    const c = Math.cos(yaw),
      sn = Math.sin(yaw);
    for (const ix of [-1, 0, 1])
      for (const iy of [-1, 0, 1])
        for (const iz of [-1, 0, 1]) {
          const lx = ix * s.hx * scale,
            lz = iz * s.hz * scale;
          const x = p[0] + lx * c + lz * sn,
            y = p[1] + (s.cy + iy * s.hy * 0.95) * scale,
            z = p[2] - lx * sn + lz * c;
          if (this.solidAt(x, y, z, 0)) return this.no('solid');
          for (const b of this.zones)
            if (
              x >= b.min[0] &&
              y >= b.min[1] &&
              z >= b.min[2] &&
              x <= b.max[0] &&
              y <= b.max[1] &&
              z <= b.max[2]
            )
              return this.no('moving');
        }
    if (grounded) {
      for (const [ox, oz] of [
        [0, 0],
        [s.hx, 0],
        [-s.hx, 0],
        [0, s.hz],
        [0, -s.hz],
      ])
        if (
          !this.solidAt(
            p[0] + ox * scale * c + oz * scale * sn,
            p[1] - 0.06,
            p[2] - ox * scale * sn + oz * scale * c,
          )
        )
          return this.no('floor');
      // and the top of that floor really is at p (not a ledge a little higher)
      if (this.solidAt(p[0], p[1] + 0.06, p[2])) return this.no('ledge');
    }
    // never where the line's body runs: every corner of its footprint stays clear of it
    for (const [ix, iz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const lx = ix * s.hx * scale,
        lz = iz * s.hz * scale;
      const q: V3 = [p[0] + lx * c + lz * sn, p[1], p[2] - lx * sn + lz * c];
      if (this.lineDistance(q) < BODY_CLEAR) return this.no('line');
    }
    const d = this.data;
    for (const cp of d.checkpoints)
      if (Math.hypot(cp.p[0] - p[0], cp.p[2] - p[2]) < 4.5) return this.no('checkpoint');
    if (Math.hypot(d.finish.p[0] - p[0], d.finish.p[2] - p[2]) < 8) return this.no('finish');
    for (const h of this.hazards) if (Math.hypot(h[0] - p[0], h[2] - p[2]) < 5.5) return this.no('hazard');
    for (const t of this.taken) {
      if (Math.hypot(t[0] - p[0], t[2] - p[2]) < 3 && Math.abs(t[1] - p[1]) < 4) return this.no('taken');
    }
    return true;
  }

  /** Why placements were refused (for tuning and tests). */
  readonly refused: Record<string, number> = {};
  private no(why: string) {
    this.refused[why] = (this.refused[why] ?? 0) + 1;
    return false;
  }

  take(p: V3) {
    this.taken.push(p);
  }

  /** A mark to roll back to if what is placed next is taken out again. */
  mark() {
    return this.taken.length;
  }
  rollback(mark: number) {
    this.taken.length = mark;
  }
}

/**
 * Place one archetype at frame `fr` on `side` (+1 right, -1 left). Returns the breakables (not yet
 * added) or null if any member does not fit: an archetype goes in whole or not at all.
 */
export function placeArchetype(
  placer: Placer,
  line: Line,
  a: Archetype,
  fr: Frame,
  side: number,
  rng: Rng,
  idBase: string,
): BreakableDef[] | null {
  if (!fr.upright) return null;
  const lat = range(rng, a.lat[0], a.lat[1]);
  const ms = a.members(rng);
  const out: BreakableDef[] = [];
  const mine: V3[] = [];
  const baseYaw = Math.atan2(-fr.f[0], -fr.f[2]); // facing back along the line
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const skip = () => a.minMembers !== undefined;
    if (m.along) {
      // members along the line need the line to keep straight and level that far
      const f = line.at(fr.d + m.along);
      if (
        !f ||
        !f.upright ||
        Math.abs(f.floor - fr.floor) > 0.05 ||
        f.f[0] * fr.f[0] + f.f[2] * fr.f[2] < 0.995
      ) {
        if (skip()) continue;
        return null;
      }
    }
    const p0 = Line.local(fr, side * (lat + m.out), m.up, m.along);
    const p: V3 = [
      Math.round(p0[0] * 1000) / 1000,
      Math.round(p0[1] * 1000) / 1000,
      Math.round(p0[2] * 1000) / 1000,
    ];
    const yaw = baseYaw + (m.turn ?? 0);
    const k = m.scale ?? 1;
    if (!placer.fits(m.kind, p, yaw, k, m.grounded)) {
      if (skip()) continue;
      return null;
    }
    const def: BreakableDef = { id: `${idBase}-${i}`, kind: m.kind, p, yaw };
    if (k !== 1) def.scale = Math.round(k * 1000) / 1000;
    if (m.grounded) def.ground = p[1];
    if (m.hang) def.hang = m.hang;
    out.push(def);
    mine.push(p);
  }
  if (a.minMembers !== undefined && out.length < a.minMembers) return null;
  for (const p of mine) placer.take(p);
  return out;
}

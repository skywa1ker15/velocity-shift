/**
 * The zone builder: one campaign zone, authored as a line of pieces.
 *
 * A zone is laid out "unrolled": a cursor (lane centre x, floor height y, position z) heads +Z and
 * every piece builds at the cursor and moves it on. Pieces are the course sections that already
 * exist (levels/sections.ts: gaps, stairs, wall chains, chutes…) and the kit pieces here (arenas,
 * rooms, shafts, joins), so one zone can mix them freely. Corners (`corner()`) are real 90° changes
 * of direction: when the zone is closed everything built is mapped onto the true path by the same
 * mechanism the courses' turns use (levels/bend.ts), including the campaign block (fight floors,
 * the shard, secrets, pages, goals and story cues).
 *
 * In unrolled space +X is the runner's LEFT (heading +Z) and a runner's yaw is PI.
 *
 * Closing the zone (`close()`):
 *  1. lays the exit (the zone's `finish` volume and its gate);
 *  2. applies the corners;
 *  3. writes the bot's main line and the shard route;
 *  4. stands everything on the ground (supports.ts): zones are places, nothing floats;
 *  5. dresses the surroundings and the floors' edges (dressing.ts).
 *
 * Deterministic: the only random source is the seeded generator `rng`.
 */
import { routeState, type RouteState } from './route';
import type { CommsCue, EnemySpawn, FightDef, GoalDef, TrapDef, ZoneCampaign } from '../../campaign/contract';
import { makeRng, type Vec3Tuple } from '../../core/math';
import { applyBends, BendMap, mark, type Frame, type Marks } from '../bend';
import { LevelBuilder, type PlatOpts } from '../LevelBuilder';
import { Course } from '../sections';
import type { BotPoint, LevelData, PowerKind } from '../types';
import { dressZone, type DressOpts } from './dressing';
import { addSupports } from './supports';

export type Pt = [number, number, number, string?, number?];

export interface ZoneOpts {
  /** Prefix for ids (unique per zone), e.g. 'c1-01-a'. */
  id: string;
  seed: number;
  /** Height of the ground everything stands on (streets, water). */
  ground: number;
  /** Where the runner starts: lane centre, floor height, z (default the origin). */
  start?: Vec3Tuple;
}

/** A LevelBuilder for zones: floors are plain slabs (no floating keel: zones stand on the ground). */
export class ZoneBuilder extends LevelBuilder {
  override plat(x: number, y: number, z: number, w: number, d: number, o: PlatOpts = {}) {
    super.plat(x, y, z, w, d, { ...o, dress: false });
  }
}

/** A box in unrolled space: centre and size. */
export interface Box {
  p: Vec3Tuple;
  s: Vec3Tuple;
}

export class Zone {
  readonly b = new ZoneBuilder();
  /** The cursor, and the section library on the same cursor. */
  readonly course: Course;
  readonly campaign: ZoneCampaign;
  readonly rng: () => number;
  readonly id: string;
  readonly ground: number;
  /** Solids that are part of something else's support (never given a body of their own). */
  readonly noSupport = new Set<object>();
  private readonly marks: Marks;
  /** How the zone is dressed when it is closed (see dressing.ts). Kerbs and the ground by default. */
  dressing: Omit<DressOpts, 'seed'> = {};
  /** What the dressing added (for tests and the debug overlay). */
  dressed = { structures: 0, details: 0, kerbs: 0 };
  private readonly seed: number;
  private detours: { at: number; pts: Pt[]; skipTo?: number }[] = [];
  private uidN = 0;
  private closed = false;

  /**
   * The run turns: every other checkpoint lane is preceded by a sweeping 90° turn (alternating left
   * and right) and now and then a climb or a drop, so a run winds across the world instead of
   * running down one line. Off for zones whose pieces assume one straight axis (pursuits, bosses,
   * and Chapter 2's water).
   */
  turny = false;
  turnN = 0;
  /**
   * Overhaul phase 4: how this zone's run winds (routeStyle in joins.ts): a chapter's own turns,
   * climbs and drops, varied by its own seed, harder later in the chapter. Replaces the fixed
   * left-right rhythm every zone used to share.
   */
  route: RouteState;

  constructor(o: ZoneOpts) {
    this.id = o.id;
    this.turny = /^c[13456]-\d\d-/.test(o.id) && !/^c3-07|^c3-10|^c1-10|^c[456]-05-[d-z]/.test(o.id);
    this.route = routeState(o.id, o.seed);
    this.ground = o.ground;
    this.rng = makeRng(o.seed);
    this.seed = o.seed;
    this.marks = mark(this.b.data);
    const start = o.start ?? [0, 0, 0];
    this.course = new Course(this.b, start, { id: o.id, level: 1 });
    this.campaign = { ground: o.ground };
    this.b.data.campaign = this.campaign;
    this.b.spawnCheckpoint(start[0], start[1], start[2]);
  }

  // ----- the cursor ---------------------------------------------------------------------------
  get x() {
    return this.course.x;
  }
  set x(v: number) {
    this.course.x = v;
  }
  get y() {
    return this.course.y;
  }
  set y(v: number) {
    this.course.y = v;
  }
  get z() {
    return this.course.z;
  }
  set z(v: number) {
    this.course.z = v;
  }

  uid(kind: string) {
    return `${this.id}-${kind}-${this.uidN++}`;
  }

  /** Where the main line is at unrolled position z: lane centre x and floor height (from its waypoints). */
  lineAt(z: number): { x: number; y: number } {
    let best: Pt | null = null,
      bd = Infinity;
    for (const p of this.course.bot as Pt[]) {
      const d = Math.abs(p[2] - z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best ? { x: best[0], y: best[1] } : { x: this.x, y: this.y };
  }

  // ----- the line -----------------------------------------------------------------------------
  /** A waypoint of the main line: `dx` from the lane centre, `dy` over the floor, absolute z. */
  pt(dx: number, dy: number, z: number, act?: string, r?: number) {
    this.course.bot.push([this.x + dx, this.y + dy, z, act, r]);
  }
  /** A waypoint at absolute unrolled coordinates. */
  at(x: number, y: number, z: number, act?: string, r?: number) {
    this.course.bot.push([x, y, z, act, r]);
  }
  /**
   * Waypoints that only the shard route takes, leaving the main line here and coming back to it
   * (absolute unrolled coordinates). The main line is not changed.
   */
  detour(...pts: Pt[]) {
    this.detours.push({ at: this.course.bot.length, pts });
  }
  /**
   * Build a side branch: pieces built inside `fn` put their waypoints on the shard route only (a
   * detour from here), and the cursor comes back to where it was. Use it for optional places off
   * the line (a tower to climb, a cellar) built with the same kit pieces as the line itself.
   */
  branch(fn: () => void) {
    const n = this.course.bot.length;
    const [x, y, z] = [this.x, this.y, this.z];
    fn();
    const pts = this.course.bot.splice(n) as Pt[];
    this.detours.push({ at: n, pts });
    this.x = x;
    this.y = y;
    this.z = z;
  }
  /**
   * A fork: the main line is whatever `fn` builds; the shard route takes `pts` instead of the
   * waypoints `fn` adds (a shortcut, a high road), rejoining the main line after them.
   */
  alternative(pts: Pt[], fn: () => void) {
    const at = this.course.bot.length;
    fn();
    this.detours.push({ at, pts, skipTo: this.course.bot.length });
  }

  /** A checkpoint on the floor at z (default: the cursor), facing along the line. */
  checkpoint(z = this.z, dx = 0, y = this.y, size: Vec3Tuple = [7, 6, 3]) {
    return this.b.checkpoint(this.x + dx, y, z, Math.PI, size);
  }

  // ----- the campaign block -------------------------------------------------------------------
  fight(def: FightDef) {
    (this.campaign.fights ??= []).push(def);
    return def;
  }
  goal(def: GoalDef) {
    (this.campaign.goals ??= []).push(def);
    return def;
  }
  shard(x: number, y: number, z: number) {
    this.campaign.shard = { p: [x, y, z] };
  }
  /** wiring: a timed power-up pickup (Evolve's; it is bent onto the path with everything else). */
  powerup(kind: PowerKind, x: number, y: number, z: number) {
    (this.b.data.powerups ??= []).push({ kind, p: [x, y, z] });
  }
  secret(id: string, p: Vec3Tuple, s: Vec3Tuple) {
    (this.campaign.secrets ??= []).push({ id, p, s });
  }
  page(id: string, x: number, y: number, z: number) {
    (this.campaign.pages ??= []).push({ id, p: [x, y, z] });
  }
  comms(cue: CommsCue) {
    (this.campaign.comms ??= []).push(cue);
  }

  // ----- joins --------------------------------------------------------------------------------
  /**
   * A corner: a square landing on which the line turns 90° (dir 1 = left, toward +X; -1 = right).
   * Everything built after it lies along the new heading.
   */
  corner(dir: 1 | -1, w = 10) {
    const z0 = this.z;
    this.b.plat(this.x, this.y, z0 + w / 2, w, w);
    const R = 0.01,
      L = (R * Math.PI) / 2;
    this.course.bends.push({ z: z0 + w / 2, x: this.x, y: this.y, dir, R, L, w: 0 });
    // the turn point sits just short of the bend, so it stays on the incoming heading
    this.pt(0, 0, z0 + w / 2 - 0.2, undefined, 1.4);
    this.z = z0 + w + L;
    return { z: z0 + w / 2 };
  }

  // ----- closing ------------------------------------------------------------------------------
  /**
   * Close the zone. `exit`: where its exit stands (default: at the cursor), `w` its width. The
   * exit is the zone's `finish` volume: a stone gate the runner shifts through.
   */
  close(o: { w?: number; gate?: boolean } = {}): LevelData {
    if (this.closed) throw new Error('zone already closed');
    this.closed = true;
    const b = this.b,
      d = b.data,
      w = o.w ?? 8;
    // the exit: the finish volume, and the shift gate that marks it
    d.finish = { p: [this.x, this.y + 3, this.z], s: [w, 6, 3] };
    if (o.gate !== false) this.shiftGate(this.x, this.y, this.z, w);
    this.pt(0, 0, this.z + 1.5);

    // corners: map everything onto the real path
    const all: (BotPoint | Pt)[] = [...this.course.bot];
    for (const dt of this.detours) all.push(...dt.pts);
    const bends = this.course.bends;
    applyBends(d, this.marks, bends, all);
    // (a corner is taken on foot: the view assist is for the courses' sweeping turns only)
    if (d.turns) d.turns = d.turns.filter((t) => t.R >= 1);
    if (d.turns && !d.turns.length) delete d.turns;
    if (bends.length) bendCampaign(this.campaign, new BendMap(bends));

    // the bot's lines: the main line, and the same line with the shard detours taken
    b.bot(...(this.course.bot as Pt[]));
    const routes: [number, number, number][][] = [d.bot.map((p) => p.p)];
    if (this.detours.length) {
      const route: BotPoint[] = [];
      const main = d.bot;
      let k = 0;
      const sorted = [...this.detours].sort((a, c) => a.at - c.at);
      let skip = -1;
      for (let i = 0; i <= main.length; i++) {
        while (k < sorted.length && sorted[k].at === i) {
          for (const p of sorted[k].pts) route.push({ p: [p[0], p[1], p[2]], act: p[3], r: p[4] });
          if (sorted[k].skipTo !== undefined) skip = Math.max(skip, sorted[k].skipTo!);
          k++;
        }
        if (i < main.length && i >= skip) route.push(main[i]);
      }
      this.campaign.shardRoute = route;
      routes.push(route.map((p) => p.p));
    }
    // stand it on the ground (never in the way of a line the runner takes)
    addSupports(d, this.ground, this.noSupport, routes);
    // dress its surroundings and its edges
    this.dressed = dressZone(d, this.ground, { ...this.dressing, seed: (this.seed * 2654435761) >>> 0 });
    return d;
  }

  /** The exit's look: a stone arch with a lit veil across it (no moving parts). */
  private shiftGate(x: number, y: number, z: number, w: number) {
    const b = this.b,
      h = 6.4;
    for (const sx of [-1, 1]) {
      b.decor('box', [x + sx * (w / 2 + 0.6), y + h / 2, z], [1.2, h, 1.6], 'base');
      b.decor('box', [x + sx * (w / 2 + 0.6), y + h + 0.25, z], [1.6, 0.5, 2], 'dark');
      b.decor('box', [x + sx * (w / 2 - 0.08), y + h / 2, z], [0.12, h - 0.4, 0.3], 'accent', { glow: 1 });
    }
    b.decor('box', [x, y + h + 1, z], [w + 3.2, 1, 1.8], 'base');
    b.decor('box', [x, y + h + 1.7, z], [w + 4.2, 0.4, 2.2], 'alt');
    b.decor('box', [x, y + h + 0.42, z], [w, 0.12, 0.3], 'accent', { glow: 1 });
    // the veil: a thin lit pane the runner passes through
    b.decor('box', [x, y + h / 2, z + 0.05], [w - 0.3, h - 0.5, 0.04], 'glass', { glow: 0.5 });
  }
}

// ----- bending the campaign block ---------------------------------------------------------------
const odd = (f: Frame) => Math.abs(Math.round(f.a / (Math.PI / 2))) % 2 === 1;
const swapXZ = (s: Vec3Tuple, f: Frame): Vec3Tuple => (odd(f) ? [s[2], s[1], s[0]] : s);

function bendBox<T extends Box>(v: T, map: BendMap): T {
  const f = map.frame(v.p[2]);
  if (f.id) return v;
  return { ...v, p: f.pt(v.p), s: swapXZ(v.s, f) };
}

function bendSpawn(s: EnemySpawn, map: BendMap): EnemySpawn {
  const f = map.frame(s.p[2]);
  if (f.id) return s;
  const out: EnemySpawn = { ...s, p: f.pt(s.p), yaw: (s.yaw ?? Math.PI) + f.a };
  // ch1b: a patrol's round, point by point
  if (s.patrol) out.patrol = s.patrol.map((q) => map.frame(q[2]).pt(q));
  // a boss's targets and a spawn's line follow the bend too
  if (s.line)
    out.line = s.line.map((q) => {
      const [x, y, z] = map.frame(q[2]).pt([q[0], q[1], q[2]]);
      return (q.length > 3 ? [x, y, z, q[3]] : [x, y, z]) as typeof q;
    });
  return out;
}

/** Map a zone's campaign block (authored unrolled) onto the bent path, in place. */
export function bendCampaign(c: ZoneCampaign, map: BendMap) {
  const pt = (p: Vec3Tuple) => map.frame(p[2]).pt(p);
  if (c.shard) c.shard = { ...c.shard, p: pt(c.shard.p) };
  if (c.secrets) c.secrets = c.secrets.map((s) => bendBox(s, map));
  if (c.pages) c.pages = c.pages.map((p) => ({ ...p, p: pt(p.p) }));
  if (c.comms) c.comms = c.comms.map((cue) => (cue.at ? { ...cue, at: bendBox(cue.at, map) } : cue));
  if (c.goals)
    c.goals = c.goals.map((g) =>
      // ch1b: an `unseen` goal's box bends like a `reach` goal's
      g.kind === 'reach' || g.kind === 'unseen' ? { ...g, ...bendBox({ p: g.p, s: g.s }, map) } : g,
    );
  // ch1b: defended targets and sparking panels
  if (c.targets) c.targets = c.targets.map((t) => ({ ...t, p: pt(t.p) }));
  if (c.sparks) c.sparks = c.sparks.map((sp) => bendBox(sp, map));
  if (c.fights)
    c.fights = c.fights.map((f) => {
      const out: FightDef = { ...f };
      out.floors = f.floors.map((fl) => {
        // one rigid frame per floor (the frame of its middle), so the polygon keeps its shape
        const cz = fl.poly.reduce((a, v) => a + v[1], 0) / fl.poly.length;
        const fr = map.frame(cz);
        if (fr.id) return fl;
        return {
          ...fl,
          poly: fl.poly.map(([x, z]) => {
            const q = fr.pt([x, fl.y, z]);
            return [q[0], q[2]] as [number, number];
          }),
        };
      });
      if (f.links) out.links = f.links.map((l) => ({ ...l, a: pt(l.a), b: pt(l.b) }));
      if (f.air) {
        const lo = pt(f.air[0]),
          hi = pt(f.air[1]);
        out.air = [
          [Math.min(lo[0], hi[0]), lo[1], Math.min(lo[2], hi[2])],
          [Math.max(lo[0], hi[0]), hi[1], Math.max(lo[2], hi[2])],
        ];
      }
      if (f.trigger) out.trigger = bendBox(f.trigger, map);
      out.waves = f.waves.map((w) => ({ ...w, spawns: w.spawns.map((s) => bendSpawn(s, map)) }));
      if (f.barriers) out.barriers = f.barriers.map((v) => bendBox(v, map));
      if (f.traps) out.traps = f.traps.map((t): TrapDef => ({ ...t, area: bendBox(t.area, map) }));
      if (f.obstacles) out.obstacles = f.obstacles.map((v) => bendBox(v, map));
      return out;
    });
}

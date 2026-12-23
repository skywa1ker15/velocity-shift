/**
 * Phase 3 section library: building blocks that extend a course from where it used to finish.
 *
 * A `Course` is a cursor heading +Z along a lane (centre x, floor height y, position z). Each
 * section builds its geometry, its own autopilot line, a checkpoint on its first floor, and its
 * Difficulty Director encounter: variants tagged with the encounter id and a tier range (see
 * gameplay/Director.ts). The rules every section keeps:
 *  - tier 0 is the plain section; higher tiers add hazards only inside moves the line already
 *    makes (a laser inside a jump's arc, a beam inside a slide), narrower or crumbling footing on a
 *    line that crosses it at full pace, shorter collapse delays (never under TELEGRAPH_TIME), more
 *    to cut, and optional routes — never a move the runner may not have;
 *  - every floor a section ends on is at least 10 m long, so the next one starts on solid ground;
 *  - no gap needs the stamina sprint (gaps are sized for full pace, 11 m/s).
 *
 * Sections are composed per course, in its own theme and pacing, following the progression:
 * levels 1-2 fundamentals only, level 3 adds the rotating world, level 6 on adds left/right turns
 * and level 7 on up/down turns, combined later.
 */
import { arc, faceAt, floorAt, type Lane } from './profile';
import type { LevelBuilder } from './LevelBuilder';
import { layFirstJump, layFirstSlide, layFirstWall, net } from './firsts';
import { layBounce, layRails, laySwings, type Lay } from './rides';
import { tube } from './tubes';
import type { Vec3Tuple } from '../core/math';
import { applyBends, mark, type Bend, type Marks } from './bend';
import type { BotPoint, DifficultyDim, MatId, PowerKind } from './types';

type P = [number, number, number, string?, number?];

export interface Theme {
  /** Prefix for ids (unique per course). */
  id: string;
  /** Course number (1..9): gates the rotating-world sections. */
  level: number;
  base?: MatId;
  alt?: MatId;
  /** The course starts here, on a checkpoint of its own: the first section does not add another. */
  fresh?: boolean;
}

export class Course {
  readonly bot: (BotPoint | P)[] = [];
  x: number;
  y: number;
  z: number;
  private n = 0;
  private gate = 100;
  private lastCp = -1e9;
  /** Phase 5: the turns laid so far (applied to everything this course built when it is closed). */
  readonly bends: Bend[] = [];
  private marks: Marks;

  constructor(
    private b: LevelBuilder,
    start: Vec3Tuple,
    private theme: Theme,
  ) {
    [this.x, this.y, this.z] = start;
    b.data.encounters ??= [];
    this.marks = mark(b.data);
    if (theme.fresh) this.lastCp = this.z;
  }

  private get base(): MatId {
    return this.theme.base ?? 'base';
  }
  private get alt(): MatId {
    return this.theme.alt ?? 'alt';
  }
  private uid(kind: string) {
    return `${this.theme.id}-${kind}-${this.n++}`;
  }
  private pt(dx: number, dy: number, z: number, act?: string, r?: number) {
    this.bot.push([this.x + dx, this.y + dy, z, act, r]);
  }
  /** A checkpoint on the floor at z (spaced so no two are closer than 20 m or further than 85). */
  private cp(z: number, y = this.y) {
    if (z - this.lastCp < 20) return;
    this.b.checkpoint(this.x, y, z);
    this.lastCp = z;
  }
  private encounter(kind: string, dims: DifficultyDim[], max: number, intense = false) {
    const id = this.uid(kind);
    this.b.data.encounters!.push({ id, p: [this.x, this.y + 1, this.z], max, dims, intense, kind });
    return id;
  }
  /** A static box that exists only in some tiers (a mover that never moves). */
  private variantBox(enc: string, tiers: [number, number], p: Vec3Tuple, s: Vec3Tuple, mat: MatId) {
    this.b.entity({ type: 'mover', enc, tiers, s, path: [p], speed: 1, mat });
  }
  private laser(enc: string, tiers: [number, number], p: Vec3Tuple, s: Vec3Tuple) {
    this.b.entity({ type: 'hazard', enc, tiers, p, s });
  }

  /** Big things beside and below the line: scale, depth and slow motion. */
  private scenery(z0: number, z1: number, k: number) {
    const b = this.b,
      y = this.y;
    const side = k % 2 ? 1 : -1;
    b.monolith(this.x + side * (34 + (k % 3) * 9), y - 70, (z0 + z1) / 2, 14, 110 + (k % 4) * 25, 14, 'dark');
    b.monolith(this.x - side * (60 + (k % 2) * 20), y - 90, z1, 22, 150, 22, 'dark');
    b.ring(
      this.x,
      y + 14 + (k % 3) * 4,
      (z0 + z1) / 2,
      26 + (k % 3) * 6,
      0.9,
      [Math.PI / 2, 0, 0],
      [0, 0, 0.05 * side],
      'alt',
      0.2,
    );
    b.strip([this.x + side * 34, y + 10, (z0 + z1) / 2], [0.3, 40, 0.3], 0.8);
  }

  // ===== sections ===========================================================================

  /** Open high-speed runway: a sprint stretch. Tiers add Spindle gates and Prisms to cut. */
  runway(len = 60) {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    const enc = this.encounter('runway', ['density', 'visual'], 2);
    b.plat(this.x, y, z0 + len / 2, 14, len, { mat: this.base });
    this.cp(z0 + 6);
    let gate0 = 0;
    for (let z = z0 + 8; z < z0 + len - 4; z += 12, gate0++) {
      b.column(this.x - 7.6, y, z, 10, 0.5);
      b.column(this.x + 7.6, y, z, 10, 0.5);
      // the columns carry lintels: the runway is an avenue of gates, with banners on every other one
      b.decor('box', [this.x, y + 10.3, z], [17.4, 0.7, 0.9], 'dark');
      b.decor('box', [this.x, y + 11.3, z], [19.6, 0.45, 1.1], this.alt);
      b.decor('box', [this.x, y + 9.9, z], [14, 0.08, 0.2], 'accent', { glow: 1 });
      if (gate0 % 2 === 0)
        for (const sx of [-1, 1])
          b.decor('box', [this.x + sx * 5.6, y + 8.2, z], [1.1, 3.2, 0.06], 'accent', { glow: 0.35 });
    }
    const gate = this.gate++;
    [18, 26, 34].forEach((dz, i) =>
      b.breakable('spindle', this.x + (i % 2 ? -2 : 2), y, z0 + dz, { ground: y, gate, enc, tiers: [1, 2] }),
    );
    b.breakable('prism', this.x - 2.3, y, z0 + 44, { enc, tiers: [2, 2] });
    b.breakable('core', this.x + 2.4, y, z0 + 50, { enc, tiers: [2, 2] });
    // a trail of floating motes beside the line, to sweep up with the blade as you pass
    for (let i = 0; i < 5; i++)
      b.breakable('mote', this.x - 1.5, y + (i % 2 ? 0.3 : -0.1), z0 + 9 + i * 1.6, { enc, tiers: [1, 2] });
    this.scenery(z0, z0 + len, this.n);
    this.pt(0, 0, z0 + len - 2);
    this.z = z0 + len;
  }

  /**
   * Hurdles: arches to slide under and rails to jump, in rhythm. Tier 1 hangs a low laser inside
   * every jump's arc; tier 2 adds a beam inside every slide. `pitch`: metres from one arch to the next
   * (in low gravity a jump needs more room to come down before it).
   */
  hurdles(n = 3, pitch = 21) {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    const enc = this.encounter('hurdles', ['obstacle', 'reaction'], 2);
    const len = n * pitch + 14;
    b.plat(this.x, y, z0 + len / 2, 9, len, { mat: this.base });
    this.cp(z0 + 4);
    // a long set gets a second checkpoint between two hurdles (after a rail, before the next arch)
    if (len > 90) this.cp(z0 + 6 + Math.floor(n / 2) * pitch - 3);
    for (let k = 0; k < n; k++) {
      const s0 = z0 + 6 + k * pitch;
      const arch = s0 + 4,
        rail = s0 + 15;
      b.solid({ p: [this.x, y + 1.05 + 0.7, arch], s: [9, 1.4, 1.6], mat: this.alt });
      b.strip([this.x, y + 1.02, arch - 0.82], [8, 0.05, 0.05], 0.9);
      b.solid({ p: [this.x, y + 0.4, rail], s: [8.4, 0.8, 0.6], mat: this.alt });
      this.laser(enc, [1, 2], [this.x, y + 0.3, rail + 2.4], [8.4, 0.25, 0.2]);
      this.laser(enc, [2, 2], [this.x, y + 1.45, arch + 2], [8.4, 0.3, 0.2]);
      this.pt(0, 0, arch - 2.6, 's');
      this.pt(0, 0, arch + 4, 'u');
      this.pt(0, 0, rail - 1.8, 'j', 0.6);
    }
    for (let z = z0 + 4; z < z0 + len; z += 8) b.column(this.x - 5.4, y, z, 7, 0.45);
    // the bypass: a clear lane on the right, sealed by a glass wall. Cut the glass and it is yours
    // (no hurdles at all); the seal comes back with the attempt.
    const open = 'open-' + enc;
    // it runs beside the main lane and rejoins it after the last rail
    b.plat(this.x + 7.25, y, z0 + (len - 6) / 2, 5.5, len - 6, { mat: this.alt });
    b.solid({ p: [this.x + 4.85, y + 1.6, z0 + 5 + (len - 14) / 2], s: [0.4, 3.2, len - 14], mat: this.alt });
    b.breakable('glass', this.x + 7.25, y, z0 + 5, { yaw: 0, ground: y, fires: open });
    b.entity({
      type: 'mover',
      on: open,
      visible: false,
      s: [5.5, 3.2, 0.3],
      path: [
        [this.x + 7.25, y + 1.6, z0 + 5.3],
        [this.x + 7.25, y - 4, z0 + 5.3],
      ],
      speed: 40,
      mode: 'once',
    });
    this.pt(0, 0, z0 + len - 2);
    this.z = z0 + len;
  }

  /**
   * A laser gate powered by a conduit beside the lane. The curtain drops into the floor and rises
   * again on a telegraphed cycle (tiers shorten the open window: 1.8 / 1.5 / 1.2 s, all far longer
   * than the 0.6 s it takes to cross). Cut the conduit and the gate is dead for the attempt.
   */
  laserGate() {
    const b = this.b,
      y = this.y,
      z0 = this.z;
    const enc = this.encounter('lasergate', ['reaction', 'environment'], 2);
    const off = 'off-' + enc;
    b.plat(this.x, y, z0 + 20, 10, 40, { mat: this.base });
    this.cp(z0 + 4);
    const zg = z0 + 24;
    [1.8, 1.5, 1.2].forEach((rest, t) =>
      b.entity({
        type: 'mover',
        enc,
        tiers: [t, t],
        off,
        lethal: true,
        ghost: true,
        telegraph: true,
        s: [9.6, 4, 0.3],
        path: [
          [this.x, y - 2.6, zg],
          [this.x, y + 1.6, zg],
        ],
        speed: 9,
        rest,
        pause: 1.4,
      }),
    );
    // the emitters either side and the conduit that feeds them
    for (const sx of [-5.1, 5.1]) b.decor('box', [this.x + sx, y + 2, zg], [0.6, 4, 0.6], 'dark');
    b.strip([this.x - 4.75, y + 2, zg], [0.08, 3.6, 0.1], 1);
    b.strip([this.x + 4.75, y + 2, zg], [0.08, 3.6, 0.1], 1);
    b.breakable('conduit', this.x + 3.9, y, zg - 6, { ground: y, fires: off });
    b.strip([this.x + 4.6, y + 0.05, zg - 3], [0.1, 0.05, 6], 0.8);
    this.pt(0, 0, zg - 7, 'g');
    this.pt(0, 0, zg + 8);
    this.pt(0, 0, z0 + 38);
    this.z = z0 + 40;
  }

  /**
   * Islands over a drop. Tier 0: 7 m wide; tier 1: 4 m wide; tier 2: the middle islands crumble
   * (0.9 s after you land, crossed at full pace in about 0.6 s).
   *
   * `wide` (0..1, endless runs) stretches every island for a runner arriving faster than a sprint:
   * up to 5 m longer and 2 m wider, with a lit line across the edge to jump from. `safe` (the first
   * sectors) slopes a floor up under every gap, so a missed jump costs time and not a fall. `drop`:
   * each island lies this much lower than the last (low gravity: a runner who steps off the edge at
   * full pace floats down onto the next).
   */
  gaps(n = 4, gap = 3.5, wide = 0, safe = false, drop = 0) {
    const len = 7 + 5 * wide,
      core = 4 + 2 * wide;
    const b = this.b;
    let y = this.y;
    const enc = this.encounter('gaps', ['traversal', 'precision'], 2);
    // run-up
    b.plat(this.x, y, this.z + 7, 10, 14, { mat: this.base });
    this.cp(this.z + 4);
    let z = this.z + 14;
    // (over wide gaps the take-offs are held to the line: a sideways step carries far in a long jump)
    const j = gap > 5 || drop ? 'j+line' : 'j';
    this.pt(0, 0, z - 1.4, j, 0.6);
    for (let i = 0; i < n; i++) {
      const zs = z + gap,
        zc = zs + len / 2;
      const last = i === n - 1;
      if (safe) net(this.lay, z, zs, 1.5 + drop, core + 2, -drop);
      y = this.y -= drop;
      if (last) {
        b.plat(this.x, y, zs + 7, 10, 14, { mat: this.base });
        z = zs + 14;
        break;
      }
      // the 4 m core is always there; tier 0 widens it, tier 2 swaps the middle ones for crumbling tiles
      const crumbles = i > 0;
      const wing = core / 2 + 0.75;
      this.variantBox(enc, crumbles ? [0, 1] : [0, 2], [this.x, y - 0.5, zc], [core, 1, len], this.base);
      this.variantBox(enc, [0, 0], [this.x - wing, y - 0.5, zc], [1.5, 1, len], this.base);
      this.variantBox(enc, [0, 0], [this.x + wing, y - 0.5, zc], [1.5, 1, len], this.base);
      if (wide > 0) {
        // the take-off line, and a keel of rock under the island so it reads as an island at range
        b.strip([this.x, y + 0.03, zs + len - 0.5], [core - 0.8, 0.05, 0.16], 1);
        b.decor('shard', [this.x, y - 3.2, zc], [core * 0.42, 2.6, len * 0.34], 'dark');
        b.decor('shard', [this.x + core * 0.24, y - 2.3, zc + len * 0.2], [0.8, 1.7, 1], 'dark');
      }
      if (crumbles)
        b.entity({
          type: 'collapse',
          enc,
          tiers: [2, 2],
          p: [this.x, y - 0.5, zc],
          s: [core, 1, len],
          delay: (0.9 * len) / 7,
          mat: this.alt,
        });
      b.breakable('lantern', this.x + 1.3, y + 2.6, zs - gap / 2, { enc, tiers: [1, 2] });
      this.pt(0, 0, zs + len - 1.4, j, 0.6);
      z = zs + len;
    }
    this.pt(0, 0, z - 2);
    this.z = z;
  }

  /** A failing bridge: tiles drop after you pass. Tiers shorten the delay (1.2 / 0.95 / 0.8 s). */
  collapseRun(n = 5) {
    const b = this.b,
      y = this.y,
      z0 = this.z;
    const enc = this.encounter('collapse', ['environment', 'reaction'], 2);
    b.plat(this.x, y, z0 + 5, 10, 10, { mat: this.base });
    this.cp(z0 + 4);
    [1.2, 0.95, 0.8].forEach((delay, t) => {
      for (let i = 0; i < n; i++)
        b.entity({
          type: 'collapse',
          enc,
          tiers: [t, t],
          p: [this.x, y - 0.3, z0 + 13 + i * 6],
          s: [6, 0.6, 5.8],
          delay,
          mat: this.alt,
        });
    });
    const end = z0 + 10 + n * 6;
    b.plat(this.x, y, end + 7, 10, 14, { mat: this.base });
    this.pt(0, 0, end + 12);
    this.z = end + 14;
  }

  /**
   * Three walls in a row, left / right / left, kicking from one to the next. `H`: their height, `land`:
   * the width of the floor after them (in low gravity every kick gains height and carries wide).
   */
  wallChain(H = 9, land = 10) {
    const b = this.b,
      y = this.y,
      E = this.z + 12;
    b.plat(this.x, y, this.z + 6, 10, 12, { mat: this.base });
    this.cp(this.z + 3);
    b.wall(this.x + 3, y - 2, E + 4, 0.8, H, 16);
    b.wall(this.x - 3, y - 2, E + 18, 0.8, H, 16);
    b.wall(this.x + 3, y - 2, E + 32, 0.8, H, 16);
    b.plat(this.x, y, E + 52, land, 24, { mat: this.base });
    this.pt(1.7, 0, E - 4);
    this.pt(1.7, 0, E - 1.1, 'j', 0.8);
    this.pt(2.2, 1, E + 3);
    this.pt(2.2, 1, E + 9, 'wj');
    this.pt(-2.2, 1, E + 17);
    this.pt(-2.2, 1, E + 23, 'wj');
    this.pt(2.2, 1, E + 31);
    this.pt(2.2, 1, E + 37, 'wj');
    this.pt(0, 0, E + 54);
    this.z = E + 64;
  }

  /** Ten metres of nothing: jump, then jump again in mid-air (`safe`: over a floor, as in `gaps`). */
  doubleGap(safe = false) {
    const b = this.b,
      y = this.y,
      z0 = this.z;
    b.plat(this.x, y, z0 + 7, 10, 14, { mat: this.base });
    this.cp(z0 + 4);
    if (safe) net(this.lay, z0 + 14, z0 + 24, 2.4, 10);
    b.plat(this.x, y, z0 + 24 + 8, 10, 16, { mat: this.base });
    this.pt(0, 0, z0 + 13.4, 'jj', 0.8);
    this.pt(0, 0, z0 + 38);
    this.z = z0 + 40;
  }

  /** Terraces up (or down) in steps of 0.6 m, each `len` long. */
  stairs(steps = 4, dy = 0.6, len = 10) {
    const b = this.b,
      z0 = this.z;
    b.plat(this.x, this.y, z0 + 5, 10, 10, { mat: this.base });
    this.cp(z0 + 3);
    let z = z0 + 10;
    for (let i = 0; i < steps; i++) {
      if (dy > 0) this.pt(0, 0, z - 0.6, len > 10 ? 'j+line' : 'j', 0.8);
      this.y += dy;
      b.plat(this.x, this.y, z + len / 2, 10, len, { mat: i % 2 ? this.alt : this.base });
      z += len;
    }
    b.plat(this.x, this.y, z + 5, 10, 10, { mat: this.base });
    this.pt(0, 0, z + 8);
    this.z = z + 10;
  }

  /**
   * A slide chute: a ramp down with low beams across it, slide the whole way (gravity keeps the
   * slide fed). Tier 1 adds two more beams. `level` puts the line's first point on the floor it is
   * taken from. (The courses keep theirs at the ramp's foot. There the way along the route stands still
   * for a second and a half, and in a chase the Fade would not.)
   */
  chute(drop = 6, len = 26, level = false) {
    const b = this.b,
      z0 = this.z,
      y0 = this.y;
    const enc = this.encounter('chute', ['reaction'], 1);
    b.plat(this.x, y0, z0 + 5, 9, 10, { mat: this.base });
    this.cp(z0 + 3);
    const y1 = y0 - drop;
    b.ramp([this.x, y0, z0 + 10], [this.x, y1, z0 + 10 + len], 8);
    const at = (z: number) => y0 + ((y1 - y0) * (z - z0 - 10)) / len;
    for (const [f, tiers] of [
      [0.3, undefined],
      [0.45, [1, 1]],
      [0.6, undefined],
      [0.75, [1, 1]],
    ] as const) {
      const z = z0 + 10 + len * f;
      if (tiers)
        this.variantBox(
          enc,
          tiers as [number, number],
          [this.x, at(z) + 1.05 + 0.6, z],
          [8.6, 1.2, 0.8],
          this.alt,
        );
      else b.solid({ p: [this.x, at(z) + 1.05 + 0.6, z], s: [8.6, 1.2, 0.8], mat: this.alt });
    }
    this.y = y1;
    b.plat(this.x, y1, z0 + 10 + len + 8, 9, 16, { mat: this.base });
    this.pt(0, level ? drop : 0, z0 + 8, 's');
    this.pt(0, 0, z0 + 10 + len + 5, 'u');
    this.pt(0, 0, z0 + 10 + len + 14);
    this.z = z0 + 10 + len + 16;
  }

  /**
   * A drawbridge (an environmental event): it stands up as you arrive; crossing the plate in front
   * of it lowers it, telegraphed, with a light cue. The line waits for it.
   */
  drawbridge(span = 18) {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    const id = this.uid('bridge');
    b.plat(this.x, y, z0 + 13, 12, 26, { mat: this.base });
    this.cp(z0 + 4);
    b.trigger([this.x, y + 2, z0 + 6], [12, 4, 3], 'ev-' + id);
    b.entity({
      type: 'structure',
      id,
      on: 'ev-' + id,
      p: [this.x, y, z0 + 26],
      r: [-Math.PI / 2, 0, 0],
      warn: 0.8,
      steps: [{ t: 1.4, rot: [1, 0, 0, 90], ease: 'out' }],
      parts: [
        { p: [0, -0.5, span / 2], s: [6, 1, span], mat: this.alt },
        { p: [0, 0.03, span / 2], s: [0.3, 0.06, span - 1], mat: 'accent' },
      ],
    });
    // the towers that hold the chains
    for (const sx of [-4, 4]) b.decor('box', [this.x + sx, y + 6, z0 + 25.5], [1.2, 12, 1.2], 'dark');
    b.decor('box', [this.x, y + 12.4, z0 + 25.5], [9.2, 0.8, 1.2], 'dark');
    b.strip([this.x, y + 11.9, z0 + 25.5], [7, 0.08, 0.2], 1);
    // the chains that hold it up: cut one and the bridge drops now
    for (const sx of [-2.6, 2.6])
      b.breakable('chain', this.x + sx, y + 4.2, z0 + 24.6, { fires: 'ev-' + id });
    b.plat(this.x, y, z0 + 26 + span + 8, 12, 16, { mat: this.base });
    this.pt(0, 0, z0 + 22, 'w');
    this.pt(0, 0, z0 + 26 + span / 2);
    this.pt(0, 0, z0 + 26 + span + 12);
    this.z = z0 + 26 + span + 16;
  }

  /** Over the block (level 7 on): the floor curls up a 6 m face, over the top and down again. */
  climbOver() {
    const b = this.b,
      z0 = this.z,
      S = this.y,
      U = S + 16;
    const lane: Lane = [this.x - 3, this.x + 3];
    b.plat(this.x, S, z0 + 6, 10, 12, { mat: this.base });
    this.cp(z0 + 3);
    const z = z0 + 12;
    floorAt(b, lane, S, z, z + 10);
    arc(b, lane, S + 5, z + 10, 5, 0, 90, 'inside');
    faceAt(b, lane, z + 15, S + 5, S + 11, -1);
    arc(b, lane, S + 11, z + 20, 5, -90, -180, 'outside');
    b.plat(this.x, U, z + 30, 6, 20, { h: U - S + 2, mat: this.base });
    this.cp(z + 28, U);
    arc(b, lane, U - 5, z + 40, 5, 180, 90, 'outside');
    faceAt(b, lane, z + 45, S + 5, U - 5, 1);
    arc(b, lane, S + 5, z + 50, 5, -90, 0, 'inside');
    floorAt(b, lane, S, z + 50, z + 62);
    b.plat(this.x, S, z + 68, 10, 12, { mat: this.base });
    this.pt(0, 0, z + 2);
    this.pt(0, 1.5, z + 13.5, undefined, 2.5);
    this.pt(0, 8, z + 15, undefined, 2.5);
    this.pt(0, 14.5, z + 16.5, undefined, 2.5);
    this.pt(0, 16, z + 26, undefined, 2.5);
    this.pt(0, 16, z + 37);
    this.pt(0, 14.5, z + 43.5, undefined, 2.5);
    this.pt(0, 8, z + 45, undefined, 2.5);
    this.pt(0, 0.5, z + 46.5, undefined, 2.5);
    this.pt(0, 0, z + 60, undefined, 2.5);
    this.z = z + 74;
  }

  /**
   * The world turns (level 3 on): a square tube rolls a quarter turn left (or right) round you as you
   * run, then the next one rolls you back upright. Whatever is under you stays the floor.
   */
  roll(dir: 1 | -1 = 1, deg = 90) {
    const b = this.b,
      z0 = this.z,
      y = this.y,
      L = 30;
    b.plat(this.x, y, z0 + 6, 10, 12, { mat: this.base });
    this.cp(z0 + 3);
    const a = this.uid('roll'),
      c = this.uid('unroll');
    const z = z0 + 12;
    tube(b, y, a, z, z + L, { x: this.x, steps: [{ t: 1.6, rot: [0, 0, 1, dir * deg] }] });
    b.trigger([this.x, y + 2, z + 1.5], [4, 4, 2], a);
    tube(b, y, c, z + L, z + 2 * L, {
      x: this.x,
      r0: dir * deg,
      steps: [{ t: 1.6, rot: [0, 0, 1, -dir * deg] }],
    });
    b.trigger([this.x, y + 2, z + L + 1.5], [4, 4, 2], c);
    b.plat(this.x, y, z + 2 * L + 4, 10, 8, { mat: this.base });
    this.pt(0, 0, z - 1);
    this.pt(0, 2, z + 12, undefined, 2.5);
    this.pt(0, 2, z + L - 2, undefined, 2.5);
    this.pt(0, 2, z + L + 14, undefined, 2.5);
    this.pt(0, 2, z + 2 * L - 2, undefined, 2.5);
    this.pt(0, 0, z + 2 * L + 6, undefined, 2);
    this.z = z + 2 * L + 8;
  }

  // ===== Phase 5: a world that turns, and breaks ============================================

  /** Evolve: a timed power-up floating over the lane, `dz` metres on from here. */
  power(kind: PowerKind, dz = 5, dx = 0) {
    (this.b.data.powerups ??= []).push({ kind, p: [this.x + dx, this.y + 1.1, this.z + dz] });
  }

  /**
   * A sweeping quarter turn (dir 1 = left, -1 = right) of centreline radius R. The deck is laid as
   * a fan of slabs round a hub spire; the outer edge carries a lit rail and direction chevrons.
   * Everything built after it lies along the new heading (see levels/bend.ts).
   */
  turn(dir: 1 | -1, R = 28) {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    const W = 12,
      N = 9,
      L = (R * Math.PI) / 2,
      step = L / N;
    const lenOut = (R + W / 2) * (Math.PI / 2 / N) + 0.3;
    const out = -dir; // lateral sign of the outside of the curve
    this.cp(z0 - 1); // on the floor that leads in (checkpoints sit on straights)
    for (let i = 0; i < N; i++) {
      const zc = z0 + (i + 0.5) * step;
      // neighbours overlap (a fan of rectangles): alternate tops by 2 cm so no two faces coincide
      const top = y - (i % 2 ? 0.04 : 0.02);
      b.plat(this.x, top, zc, W, lenOut, { mat: i % 2 ? this.alt : this.base });
      // outer rail: a low wall with a lit cap, and a chevron pointing into the turn
      const ox = this.x + out * (W / 2 + 0.25);
      b.decor('box', [ox, top + 0.45, zc], [0.5, 0.9, lenOut], this.alt);
      b.decor('box', [ox, top + 0.93, zc], [0.2, 0.08, lenOut - 0.3], 'accent', { glow: 1 });
      b.decor('box', [ox + out * 0.3, top + 2.4, zc], [0.1, 1.5, 0.9], 'accent', {
        glow: 1,
        r: [0, 0, dir * 0.5],
      });
      // inner kerb light
      b.decor('box', [this.x - out * (W / 2 - 0.2), top + 0.04, zc], [0.15, 0.05, step * 0.6], 'accent', {
        glow: 0.7,
      });
      if (i % 3 === 1) b.column(this.x + out * (W / 2 + 4), y - 12, zc, 30, 0.9, 'dark');
      // every other slab carries a gate: an avenue of arches fanning through the curve, so the
      // turn is framed and reads from a distance (posts, a lintel, a wider beam above it)
      if (i % 2 === 1) {
        for (const sx of [-1, 1])
          b.decor('box', [this.x + sx * (W / 2 + 0.95), top + 3.75, zc], [0.7, 7.5, 0.7], 'dark');
        b.decor('box', [this.x, top + 7.6, zc], [W + 3.4, 0.7, 0.9], 'dark');
        b.decor('box', [this.x, top + 8.65, zc], [W + 5.6, 0.45, 1.1], this.alt);
        b.decor('box', [this.x, top + 7.2, zc], [W - 1, 0.08, 0.2], 'accent', { glow: 1 });
        // banners hang from alternate gates, on the outside of the line
        if (i % 4 === 1)
          for (const sx of [-1, 1])
            b.decor('box', [this.x + sx * 4.4, top + 5.85, zc], [1.0, 2.7, 0.06], 'accent', { glow: 0.35 });
      }
      // spokes: beams from the deck in to the hub, so the curve hangs off the spire like a wheel
      if (i % 3 === 1) {
        const len = R - W / 2 - 4.2;
        const lx = this.x - out * (W / 2 + len / 2);
        b.decor('box', [lx, top - 1.0, zc], [len, 0.7, 0.7], 'dark');
        b.decor('box', [lx, top - 0.62, zc], [len - 0.6, 0.06, 0.16], 'accent', { glow: 0.7 });
      }
    }
    // a lit collar round the hub at deck height, turning slowly
    b.ring(
      this.x + dir * R,
      y - 0.4,
      z0 + L / 2,
      5.2,
      0.45,
      [Math.PI / 2, 0, 0],
      [0, 0, 0.12 * dir],
      'accent',
      0.7,
    );
    b.ring(
      this.x + dir * R,
      y + 9,
      z0 + L / 2,
      7.5,
      0.3,
      [Math.PI / 2, 0, 0],
      [0, 0, -0.07 * dir],
      'alt',
      0.2,
    );
    // the hub the track sweeps round, and a halo over the deck
    b.monolith(this.x + dir * R, y - 80, z0 + L / 2, 9, 130, 9, 'dark');
    b.ring(
      this.x + dir * R,
      y + 26,
      z0 + L / 2,
      R * 0.55,
      0.7,
      [Math.PI / 2, 0, 0],
      [0, 0, 0.06 * dir],
      'alt',
      0.3,
    );
    this.bends.push({ z: z0, x: this.x, y, dir, R, L, w: W });
    for (let i = 1; i <= N; i += 2) this.pt(0, 0, z0 + i * step, undefined, 2.5);
    this.z = z0 + L;
  }

  /** An S-bend: a turn one way, a short straight, and a turn back. */
  sBend(dir: 1 | -1, R = 28, straight = 14) {
    this.turn(dir, R);
    this.b.plat(this.x, this.y, this.z + straight / 2, 12, straight, { mat: this.base });
    this.cp(this.z + straight / 2);
    this.pt(0, 0, this.z + straight - 1);
    this.z += straight;
    this.turn(-dir as 1 | -1, R);
  }

  /**
   * A slashable wall: a block stands in the lane with a tunnel straight through it, sealed by a
   * marked wall only the blade opens. The route everyone has goes round the block (a rail to jump
   * on the left, an arch to slide on the right); the tunnel is the clean line, with cores to cut.
   */
  breakWall() {
    const b = this.b,
      z0 = this.z,
      y = this.y,
      len = 46;
    const enc = this.encounter('breakwall', ['density', 'visual'], 1);
    b.plat(this.x, y, z0 + len / 2, 13, len, { mat: this.base });
    this.cp(z0 + 4);
    const a = z0 + 14,
      c = z0 + 30,
      mid = (a + c) / 2;
    for (const sx of [-2.5, 2.5])
      b.solid({ p: [this.x + sx, y + 2.1, mid], s: [1, 4.2, c - a], mat: this.alt });
    b.solid({ p: [this.x, y + 3.7, mid], s: [6, 1, c - a], mat: this.alt });
    // the way in is marked: a lit frame, and a line on the floor leading to it
    for (const sx of [-2.1, 2.1]) b.strip([this.x + sx, y + 1.6, a - 0.05], [0.12, 3.2, 0.1], 1);
    b.strip([this.x, y + 3.25, a - 0.05], [4.3, 0.12, 0.1], 1);
    b.strip([this.x, y + 0.03, a - 5], [0.25, 0.05, 9], 0.9);
    const open = 'open-' + enc;
    b.breakable('wall', this.x, y, a + 0.1, { ground: y, fires: open });
    b.entity({
      type: 'mover',
      on: open,
      visible: false,
      s: [4, 3.2, 0.3],
      path: [
        [this.x, y + 1.6, a + 0.5],
        [this.x, y - 5, a + 0.5],
      ],
      speed: 40,
      mode: 'once',
    });
    b.shortcut(this.uid('tunnel'), [this.x, y + 1.6, mid], [4, 3.2, 8]);
    b.breakable('core', this.x - 0.9, y, a + 5, { ground: y });
    b.breakable('core', this.x + 0.9, y, a + 10, { ground: y });
    b.breakable('container', this.x, y, c + 4, { ground: y, enc, tiers: [1, 1] });
    // round the block: left a rail, right an arch
    b.solid({ p: [this.x - 4.75, y + 0.4, mid - 2], s: [3.5, 0.8, 0.6], mat: this.alt });
    b.solid({ p: [this.x + 4.75, y + 1.75, mid], s: [3.5, 1.4, 1.6], mat: this.alt });
    b.strip([this.x + 4.75, y + 1.02, mid - 0.82], [3.2, 0.05, 0.05], 0.9);
    this.pt(-4.75, 0, a - 3, undefined, 1.2);
    this.pt(-4.75, 0, mid - 3.8, 'j', 0.6);
    this.pt(-4.75, 0, c + 2, undefined, 1.5);
    this.pt(0, 0, z0 + len - 2);
    this.z = z0 + len;
  }

  /**
   * A hall of standing pillars and stacked containers beside the line: nothing in the way, a lot
   * to cut on the run. Tiers add more of both.
   */
  pillarHall(len = 56) {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    const enc = this.encounter('hall', ['density', 'visual'], 2);
    b.plat(this.x, y, z0 + len / 2, 14, len, { mat: this.base });
    this.cp(z0 + 4);
    let k = 0;
    for (let z = z0 + 10; z < z0 + len - 6; z += 7, k++) {
      const side = k % 2 ? 1 : -1;
      b.breakable('pillar', this.x + side * 2.4, y, z, {
        ground: y,
        enc,
        tiers: k % 3 === 0 ? [0, 2] : [1, 2],
      });
      if (k % 2 === 0)
        b.breakable('container', this.x - side * 4.2, y, z + 3, {
          ground: y,
          enc,
          tiers: [k % 4 ? 2 : 0, 2],
        });
      b.breakable('sign', this.x - side * 1.6, y + 2.5, z + 3.5, { enc, tiers: [2, 2] });
    }
    for (let z = z0 + 4; z < z0 + len; z += 8) {
      b.column(this.x - 7.6, y, z, 9, 0.6);
      b.column(this.x + 7.6, y, z, 9, 0.6);
      b.decor('box', [this.x, y + 9.3, z], [16.4, 0.6, 0.9], 'dark');
      b.decor('box', [this.x, y + 8.95, z], [13, 0.08, 0.2], 'accent', { glow: 0.9 });
      // long banners down the hall, alternating sides
      const bs = Math.round((z - z0) / 8) % 2 ? 1 : -1;
      b.decor('box', [this.x + bs * 6.2, y + 6.7, z], [1.2, 4.2, 0.06], 'accent', { glow: 0.3 });
    }
    this.vault(z0 + 24, this.theme.level % 2 ? 1 : -1);
    this.scenery(z0, z0 + len, this.n + 1);
    this.pt(0, 0, z0 + len - 2);
    this.z = z0 + len;
  }

  /**
   * A side room off a hall, 7 m from the line, behind a weak wall: small weathered bricks with a
   * crack and two bricks already gone, set in a heavy dark frame (the walls that stay). Only the
   * blade opens it. Inside: a relic, a Flux Bloom and a clutter of urns, crates and a barrel.
   * Nothing on the line changes: the room hangs off the floor's edge between two columns.
   */
  private vault(zc: number, side: 1 | -1) {
    const b = this.b,
      y = this.y;
    const D = 5,
      W = 6,
      H = 3.8;
    const x0 = this.x + side * 7; // the hall floor's edge
    const cx = x0 + side * (D / 2 + 0.5);
    b.plat(cx, y, zc, D + 1, W + 1, { mat: this.alt, dress: false });
    // the room: back, sides and roof
    b.solid({ p: [x0 + side * (D + 0.75), y + H / 2, zc], s: [0.5, H, W + 1], mat: 'dark' });
    for (const sz of [-1, 1])
      b.solid({ p: [cx, y + H / 2, zc + sz * (W / 2 + 0.25)], s: [D + 1, H, 0.5], mat: 'dark' });
    b.solid({ p: [cx, y + H + 0.25, zc], s: [D + 1, 0.5, W + 1], mat: 'dark' });
    // the front: a heavy frame round a 4 m opening, and the weak wall that fills it
    for (const sz of [-1, 1])
      b.solid({ p: [x0 + side * 0.25, y + H / 2, zc + sz * 2.5], s: [0.5, H, 1], mat: 'dark' });
    b.solid({ p: [x0 + side * 0.25, y + 3.5, zc], s: [0.5, 0.6, 4], mat: 'dark' });
    const open = `open-${this.theme.id}-vault-${Math.round(zc)}`;
    b.breakable('wall', x0 + side * 0.25, y, zc, { ground: y, yaw: (side * Math.PI) / 2, fires: open });
    b.entity({
      type: 'mover',
      on: open,
      visible: false,
      s: [0.3, 3.2, 4],
      path: [
        [x0 + side * 0.45, y + 1.6, zc],
        [x0 + side * 0.45, y - 6, zc],
      ],
      speed: 40,
      mode: 'once',
    });
    // what it keeps: light at the back, and things worth the detour
    b.strip([x0 + side * (D + 0.45), y + 2.7, zc], [0.1, 0.12, W - 1.6], 0.9);
    b.strip([x0 + side * (D + 0.45), y + 0.5, zc], [0.1, 0.06, W - 1.6], 0.6);
    b.breakable('relic', x0 + side * 4.3, y, zc);
    b.breakable('bloom', x0 + side * 2.6, y, zc - 1.5);
    b.breakable('urn', x0 + side * 4.5, y, zc + 1.8, { yaw: 0.7 });
    b.breakable('urn', x0 + side * 4.6, y, zc - 2.1, { yaw: 2.1, scale: 0.85 });
    b.breakable('crate', x0 + side * 2.1, y, zc + 2.2, { yaw: 0.25, scale: 0.9 });
    b.breakable('crate', x0 + side * 1.3, y, zc + 2.4, { yaw: -0.5, scale: 0.6 });
    b.breakable('barrel', x0 + side * 3.3, y, zc + 2.3, { yaw: 1.2 });
  }

  /**
   * The lane forks and rejoins: the low road keeps to the floor over two gaps; the high road
   * climbs a ramp to a deck of cores and motes, then comes back down.
   */
  splitRoute() {
    const b = this.b,
      z0 = this.z,
      y = this.y;
    b.plat(this.x, y, z0 + 7, 13, 14, { mat: this.base });
    this.cp(z0 + 4);
    const z = z0 + 14,
      lo = this.x - 3.4,
      hi = this.x + 3.4,
      H = 3;
    // low road: three decks, two 3.5 m gaps
    b.plat(lo, y, z + 7, 5.2, 14, { mat: this.base });
    b.plat(lo, y, z + 17.5 + 5, 5.2, 10, { mat: this.alt });
    b.plat(lo, y, z + 31 + 7.5, 5.2, 15, { mat: this.base });
    // high road: ramp, deck, ramp
    b.ramp([hi, y, z], [hi, y + H, z + 11], 5.2, { mat: this.alt });
    b.plat(hi, y + H, z + 11 + 12, 5.2, 24, { h: 0.6, mat: this.alt });
    b.ramp([hi, y + H, z + 35], [hi, y, z + 46], 5.2, { mat: this.alt });
    b.strip([hi, y + 0.03, z - 3], [0.25, 0.05, 5], 0.9);
    for (let i = 0; i < 4; i++) b.breakable('mote', hi - 1.2, y + H + (i % 2 ? 0.2 : 0), z + 13 + i * 1.8);
    b.breakable('core', hi + 1.1, y + H, z + 24, { ground: y + H });
    b.breakable('prism', hi - 1.1, y + H, z + 30, { ground: y + H });
    for (const zz of [z + 12, z + 34]) b.decor('box', [hi, y + H / 2 - 0.3, zz], [0.8, H - 0.6, 0.8], 'dark');
    b.plat(this.x, y, z + 46 + 8, 13, 16, { mat: this.base });
    this.pt(-3.4, 0, z + 2, undefined, 1.2);
    this.pt(-3.4, 0, z + 14 - 1.4, 'j', 0.6);
    this.pt(-3.4, 0, z + 27.5 - 1.4, 'j', 0.6);
    this.pt(-3.4, 0, z + 42, undefined, 1.5);
    this.pt(0, 0, z + 46 + 12);
    this.z = z + 46 + 16;
  }

  // ===== rides (levels/rides.ts) ============================================================

  private get lay(): Lay {
    const { b, x, y, z, base, alt } = this;
    return { b, x, y, z, base, alt, pt: this.pt.bind(this), cp: (at) => this.cp(at) };
  }
  /** Lay something of another module's at the cursor; it returns where the course goes on from. */
  place(lay: (l: Lay) => { x: number; y: number; z: number }) {
    const { x, y, z } = lay(this.lay);
    this.x = x;
    this.y = y;
    this.z = z;
  }
  /** Grind rails over a drop: `n` of them, hopping from each to the next (see layRails). */
  grindRails(n = 1, span = 40, wave = 0.8, side: 1 | -1 = 1, auto = true) {
    this.z = layRails(this.lay, n, span, wave, side, auto);
  }
  /** A chain of bounce pads over a drop, up to a landing `rise` metres higher (see layBounce). */
  bouncePads(n = 2, rise = 0, size = 5, weave = 0) {
    [this.z, this.y] = layBounce(this.lay, n, rise, size, weave);
  }
  /** The first jump, slide and wall-run of an endless run (see levels/firsts.ts). */
  firstJump(r: () => number) {
    [this.z, this.y] = layFirstJump(this.lay, r);
  }
  firstSlide(r: () => number) {
    this.z = layFirstSlide(this.lay, r);
  }
  firstWall(r: () => number) {
    this.z = layFirstWall(this.lay, r);
  }
  /** Bars to catch and swing from, over a drop (see laySwings). */
  swingBars(n = 2, step = 12, weave = 0) {
    this.z = laySwings(this.lay, n, step, weave);
  }

  /**
   * The finale: a launch pad over a gap through a turning halo, a crumbling run, a last Spindle
   * gate and the finish plaza. An intense encounter (the next would be held back a tier).
   */
  finale() {
    const b = this.b,
      y = this.y,
      z0 = this.z;
    const enc = this.encounter('finale', ['environment', 'reaction', 'density'], 2, true);
    b.plat(this.x, y, z0 + 10, 12, 20, { mat: this.base });
    this.cp(z0 + 4);
    // launch: a pad at the edge throws you over a 5 m gap through two counter-turning halos
    b.entity({ type: 'jumppad', p: [this.x, y + 0.6, z0 + 18], s: [6, 1.2, 4], v: [0, 12, 3] });
    b.ring(this.x, y + 3.4, z0 + 24, 6.5, 0.45, [0, 0, 0], [0, 0, 0.6], 'accent', 1);
    b.ring(this.x, y + 3.4, z0 + 24, 8.2, 0.25, [0, 0, 0], [0, 0, -0.4], 'alt', 0.4);
    b.plat(this.x, y, z0 + 25 + 10, 12, 20, { mat: this.base });
    this.cp(z0 + 40);
    // the crumbling run (delays by tier)
    [1.1, 0.9, 0.8].forEach((delay, t) => {
      for (let i = 0; i < 4; i++)
        b.entity({
          type: 'collapse',
          enc,
          tiers: [t, t],
          p: [this.x, y - 0.3, z0 + 48 + i * 6],
          s: [6, 0.6, 5.8],
          delay,
          mat: this.alt,
        });
    });
    // the plaza: a last gate to cut, then the line
    const zp = z0 + 69;
    b.plat(this.x, y, zp + 20, 16, 40, { mat: this.base });
    const gate = this.gate++;
    [8, 13, 18, 23].forEach((dz, i) =>
      b.breakable('spindle', this.x + (i % 2 ? -2.2 : 2.2), y, zp + dz, {
        ground: y,
        gate,
        enc,
        tiers: [1, 2],
      }),
    );
    b.breakable('seal', this.x - 2.6, y, zp + 4, { enc, tiers: [2, 2] });
    b.breakable('core', this.x + 2.6, y, zp + 28);
    b.breakable('sentinel', this.x - 5, y, zp + 2, { ground: y, enc, tiers: [2, 2] });
    b.breakable('sentinel', this.x - 5.5, y, zp + 7, { ground: y, enc, tiers: [2, 2] });
    for (let z = zp + 2; z < zp + 40; z += 6) {
      b.column(this.x - 8.6, y, z, 11, 0.6);
      b.column(this.x + 8.6, y, z, 11, 0.6);
    }
    this.scenery(z0, zp + 40, this.n + 3);
    b.ring(this.x, y + 20, zp + 30, 40, 1.6, [Math.PI / 2, 0, 0], [0, 0, 0.08], 'accent', 0.5);
    this.pt(0, 0, z0 + 14);
    this.pt(0, 0, z0 + 40, undefined, 2.5);
    this.pt(0, 0, zp + 30);
    this.z = zp + 40;
    return { finishZ: zp + 33 };
  }

  /** Close the course: the finish plaza (already laid by finale) and its gate. */
  finish(z: number, w = 12) {
    this.b.finish(this.x, this.y, z, w);
    this.b.gate(this.x, this.y, z + 5, w - 2, 8);
    // lay everything this course built along its real, turning path
    applyBends(this.b.data, this.marks, this.bends, this.bot);
  }
}

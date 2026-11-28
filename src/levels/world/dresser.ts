/**
 * The dresser: builds decoration structures in the local space of a point on the line and keeps
 * a structure only if every part of it is clear of the keep-out volumes.
 *
 * Local space: x to the right of the line, y up from its floor, z ahead along it. A structure is
 * started with `begin` (an origin and a turn about Y) and closed with `commit`, which adds all of
 * it or none of it, so the world never shows half a building cut off at a floor edge.
 *
 * Everything is ordinary `DecorDef` data on the existing decoration path (no new mesh code), so it
 * merges into the level's one static decoration mesh. Moving pieces (spin/bob) each cost a draw
 * call, so the dresser holds them to a small budget.
 */
import { quatFromAxisAngle, quatFromEuler, quatMul, type Quat } from '../../core/math';
import type { DecorDef, DecorShape, MatId } from '../types';
import { decorBoxes, Line, type Frame, type KeepOut, type V3 } from './space';

export interface PartOpts {
  glow?: number;
  /** Local rotation (XYZ, radians) applied before the structure's own turn. */
  rot?: V3;
  spin?: V3;
  bob?: number;
}

export interface DressStats {
  structures: number;
  rejected: number;
  parts: number;
  moving: number;
}

/** Quaternion → three.js Euler 'XYZ'. */
export function eulerXYZ(q: Quat): V3 {
  const { x, y, z, w } = q;
  const m11 = 1 - 2 * (y * y + z * z),
    m12 = 2 * (x * y - z * w),
    m13 = 2 * (x * z + y * w),
    m22 = 1 - 2 * (x * x + z * z),
    m23 = 2 * (y * z - x * w),
    m32 = 2 * (y * z + x * w),
    m33 = 1 - 2 * (x * x + y * y);
  const ry = Math.asin(Math.max(-1, Math.min(1, m13)));
  if (Math.abs(m13) < 0.9999999) return [Math.atan2(-m23, m33), ry, Math.atan2(-m12, m11)];
  return [Math.atan2(m32, m22), ry, 0];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export class Dresser {
  readonly stats: DressStats = { structures: 0, rejected: 0, parts: 0, moving: 0 };
  private open: DecorDef[] = [];
  private o: V3 = [0, 0, 0];
  private yaw = 0;
  private fwd: V3 = [0, 0, 1];
  private right: V3 = [-1, 0, 0];
  private qYaw: Quat = { x: 0, y: 0, z: 0, w: 1 };

  constructor(
    private keep: KeepOut,
    readonly out: DecorDef[],
    /** Most moving (separately drawn) pieces allowed in the course. */
    private movingBudget = 14,
  ) {}

  /** Start a structure at a point in the frame's local space, turned `turn` rad about Y. */
  begin(fr: Frame, side: number, up: number, ahead = 0, turn = 0) {
    this.open = [];
    this.o = Line.local(fr, side, up, ahead);
    this.yaw = Line.yaw(fr) + turn;
    this.fwd = [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
    this.right = [-this.fwd[2], 0, this.fwd[0]];
    this.qYaw = quatFromAxisAngle(0, 1, 0, this.yaw);
  }

  /** World point of a local point. */
  world(x: number, y: number, z: number): V3 {
    return [
      this.o[0] + this.right[0] * x + this.fwd[0] * z,
      this.o[1] + y,
      this.o[2] + this.right[2] * x + this.fwd[2] * z,
    ];
  }

  private part(shape: DecorShape, x: number, y: number, z: number, s: V3, mat: MatId, o: PartOpts = {}) {
    const q = o.rot ? quatMul(this.qYaw, quatFromEuler(o.rot[0], o.rot[1], o.rot[2])) : this.qYaw;
    const r = eulerXYZ(q);
    const p = this.world(x, y, z);
    const d: DecorDef = {
      shape,
      p: [round(p[0]), round(p[1]), round(p[2])],
      s: [round(s[0]), round(s[1]), round(s[2])],
      mat,
      r: [round(r[0]), round(r[1]), round(r[2])],
    };
    if (o.glow) d.glow = o.glow;
    if (o.spin) d.spin = o.spin;
    if (o.bob) d.bob = o.bob;
    this.open.push(d);
    return d;
  }

  /** A box centred at a local point: w across, h up, d along. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, mat: MatId, o?: PartOpts) {
    return this.part('box', x, y, z, [w, h, d], mat, o);
  }
  /** A vertical cylinder from its centre. */
  pillar(x: number, y: number, z: number, r: number, h: number, mat: MatId, o?: PartOpts) {
    return this.part('pillar', x, y, z, [r * 2, h, r * 2], mat, o);
  }
  shard(x: number, y: number, z: number, w: number, h: number, mat: MatId, o?: PartOpts) {
    return this.part('shard', x, y, z, [w, h, w], mat, o);
  }
  orb(x: number, y: number, z: number, r: number, mat: MatId, o?: PartOpts) {
    return this.part('orb', x, y, z, [r * 2, r * 2, r * 2], mat, o);
  }
  /** A torus: `radius` and `tube`; by default it stands facing along the line (a gate). */
  ring(x: number, y: number, z: number, radius: number, tube: number, mat: MatId, o: PartOpts = {}) {
    return this.part('ring', x, y, z, [radius, tube, radius], mat, o);
  }

  /** Can this structure still afford a moving piece? */
  canMove(n = 1) {
    return this.stats.moving + n <= this.movingBudget;
  }

  /** Keep the structure if all of it is clear; returns whether it was kept. */
  commit(): boolean {
    const parts = this.open;
    this.open = [];
    if (!parts.length) return false;
    for (const d of parts)
      for (const b of decorBoxes(d))
        if (!this.keep.clear(b)) {
          this.stats.rejected++;
          return false;
        }
    const moving = parts.filter((d) => d.spin || d.bob).length;
    if (moving && !this.canMove(moving)) {
      // drop the motion rather than the structure
      for (const d of parts) {
        delete d.spin;
        delete d.bob;
      }
    } else this.stats.moving += moving;
    this.out.push(...parts);
    this.stats.structures++;
    this.stats.parts += parts.length;
    return true;
  }

  /** Abandon the open structure. */
  cancel() {
    this.open = [];
  }
}

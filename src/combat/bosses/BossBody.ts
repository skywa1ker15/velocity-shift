/**
 * A boss's body as terrain: one kinematic rigid body per bone, carrying that bone's boxes, moved
 * every tick to the pose the boss's script solved. The runner stands on it, runs up it and is
 * carried by it through the physics world's surface tracking, exactly as on a moving platform.
 *
 * Fairness is built in: a box the script switches on while it overlaps the runner waits until the
 * runner is clear (a solid appearing round a body is a crush, never a fair one), and the script
 * keeps boxes of fast-moving attacking limbs switched off (an attack's damage is its own, judged by
 * the kind, never a shove into a wall).
 *
 * One body per fight per simulation, made on the boss's first spawn and kept across the fight's
 * resets (a lost phase), so restarts never pile up colliders. It is freed with the physics world.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { quatMul, quatRotate, quatRotateInv, type Quat, type V3 } from '../../core/math';
import { movementConfig as cfg } from '../../movement/movementConfig';
import type { MotionSource, PhysicsWorld } from '../../physics/PhysicsWorld';

export interface BodyBox {
  bone: number;
  /** Centre offset from the bone's joint and full size, in the bone's rest frame. */
  c: [number, number, number];
  s: [number, number, number];
  wallrun: boolean;
}

/** What the body needs to know about the runner (the capsule, feet at `pos`). */
export interface RunnerShape {
  pos: V3;
  height: number;
}

const RUNNER_R = cfg.radius;
const _a: V3 = { x: 0, y: 0, z: 0 };
const _b: V3 = { x: 0, y: 0, z: 0 };
const _q: Quat = { x: 0, y: 0, z: 0, w: 1 };

class BoneMotion implements MotionSource {
  readonly prevP = { x: 0, y: 0, z: 0 };
  prevQ: Quat = { x: 0, y: 0, z: 0, w: 1 };
  readonly p = { x: 0, y: 0, z: 0 };
  q: Quat = { x: 0, y: 0, z: 0, w: 1 };
}

export class BossBody {
  readonly motions: BoneMotion[] = [];
  private readonly bodies: RAPIER.RigidBody[] = [];
  /** Collider handle per box, whether the script wants it solid, and whether it is. */
  private readonly handles: number[] = [];
  readonly want: boolean[] = [];
  readonly on: boolean[] = [];
  /** Ticks each wanted box has waited for the runner to step clear. */
  readonly waited: number[] = [];
  /** Ticks a solid box has had the runner inside it, and how often one was let go for it. */
  private readonly inside: number[] = [];
  released = 0;

  constructor(
    private readonly phys: PhysicsWorld,
    readonly boxes: readonly BodyBox[],
    bones: number,
  ) {
    for (let i = 0; i < bones; i++) {
      const m = new BoneMotion();
      this.motions.push(m);
      this.bodies.push(phys.addKinematicBody(m.p, m.q));
    }
    for (const bx of boxes) {
      const h = phys.addBoxToBody(
        this.bodies[bx.bone],
        { x: bx.c[0], y: bx.c[1], z: bx.c[2] },
        { x: bx.s[0] / 2, y: bx.s[1] / 2, z: bx.s[2] / 2 },
        { x: 0, y: 0, z: 0, w: 1 },
        bx.wallrun,
        this.motions[bx.bone],
        -1,
      );
      phys.setEnabled(h, false);
      this.handles.push(h);
      this.want.push(false);
      this.on.push(false);
      this.waited.push(0);
      this.inside.push(0);
    }
  }

  /**
   * Move every bone to its new world transform: model-space joints `p` and rotations `q`, placed at
   * `origin` turned by `yaw`. `snap`: no motion this tick (a reset), nothing is carried.
   */
  pose(p: readonly V3[], q: readonly Quat[], origin: V3, yaw: number, snap = false) {
    const cy = Math.cos(yaw / 2),
      sy = Math.sin(yaw / 2);
    const rq: Quat = { x: 0, y: sy, z: 0, w: cy };
    for (let i = 0; i < this.motions.length; i++) {
      const m = this.motions[i];
      if (!snap) {
        m.prevP.x = m.p.x;
        m.prevP.y = m.p.y;
        m.prevP.z = m.p.z;
        m.prevQ = { ...m.q };
      }
      quatRotate(rq, p[i], _a);
      m.p.x = origin.x + _a.x;
      m.p.y = origin.y + _a.y;
      m.p.z = origin.z + _a.z;
      quatMul(rq, q[i], _q);
      m.q = { x: _q.x, y: _q.y, z: _q.z, w: _q.w };
      if (snap) {
        m.prevP.x = m.p.x;
        m.prevP.y = m.p.y;
        m.prevP.z = m.p.z;
        m.prevQ = { ...m.q };
      }
      this.phys.moveBody(this.bodies[i], m.p, m.q);
    }
  }

  /** Switch the boxes the script wants on (those clear of the runner) and the rest off. */
  sync(runner: RunnerShape | null) {
    for (let i = 0; i < this.boxes.length; i++) {
      if (!this.want[i]) {
        this.waited[i] = 0;
        if (this.on[i]) {
          this.on[i] = false;
          this.phys.setEnabled(this.handles[i], false);
        }
        continue;
      }
      if (this.on[i]) {
        // the safety net: a solid part the runner has ended up inside (pressed there by its own
        // motion against the ground or a wall) lets them go long before that could crush them
        if (runner && this.overlaps(i, runner, -0.04)) {
          if (++this.inside[i] >= 6) {
            this.inside[i] = 0;
            this.on[i] = false;
            this.released++;
            this.phys.setEnabled(this.handles[i], false);
          }
        } else this.inside[i] = 0;
        continue;
      }
      if (runner && this.overlaps(i, runner, 0.12)) {
        this.waited[i]++;
        continue;
      }
      this.waited[i] = 0;
      this.on[i] = true;
      this.phys.setEnabled(this.handles[i], true);
    }
  }

  /** Every box off at once (a reset). */
  clear() {
    for (let i = 0; i < this.boxes.length; i++) {
      this.want[i] = false;
      this.waited[i] = 0;
      if (this.on[i]) this.phys.setEnabled(this.handles[i], false);
      this.on[i] = false;
    }
  }

  /** Does box `i` (at its current pose) overlap the runner's capsule, grown by `margin`? */
  overlaps(i: number, r: RunnerShape, margin = 0): boolean {
    return this.distance(i, r) < margin;
  }

  /**
   * How far the runner's capsule is from box `i` (negative inside). Sampled along the capsule's
   * axis: exact enough for a body of metre-scale boxes.
   */
  distance(i: number, r: RunnerShape): number {
    const bx = this.boxes[i],
      m = this.motions[bx.bone];
    const hx = bx.s[0] / 2,
      hy = bx.s[1] / 2,
      hz = bx.s[2] / 2;
    let best = Infinity;
    // the capsule as the physics world has it: it hovers a step's height over the feet
    const lift = Math.min(cfg.stepHeight, Math.max(0, r.height - 2 * RUNNER_R));
    const lo = r.pos.y + lift + RUNNER_R,
      hi = r.pos.y + r.height - RUNNER_R;
    for (let k = 0; k <= 4; k++) {
      _a.x = r.pos.x - m.p.x;
      _a.y = lo + ((hi - lo) * k) / 4 - m.p.y;
      _a.z = r.pos.z - m.p.z;
      quatRotateInv(m.q, _a, _b);
      const dx = Math.abs(_b.x - bx.c[0]) - hx,
        dy = Math.abs(_b.y - bx.c[1]) - hy,
        dz = Math.abs(_b.z - bx.c[2]) - hz;
      const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
      const d = (out > 0 ? out : Math.max(dx, dy, dz)) - RUNNER_R;
      if (d < best) best = d;
    }
    return best;
  }

  /** The world position of a point given in bone `bone`'s rest frame (relative to its joint). */
  point(bone: number, lx: number, ly: number, lz: number, out: V3): V3 {
    const m = this.motions[bone];
    _a.x = lx;
    _a.y = ly;
    _a.z = lz;
    quatRotate(m.q, _a, out);
    out.x += m.p.x;
    out.y += m.p.y;
    out.z += m.p.z;
    return out;
  }
}

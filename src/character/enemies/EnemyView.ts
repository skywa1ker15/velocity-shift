/**
 * One enemy on screen: a single skinned, inked mesh (one draw call; a second in the shadow pass
 * when shadows are on), posed every frame from the `EnemyState` the simulation publishes and
 * nothing else.
 *
 * What it does with the state:
 *   position   interpolated between the last two ticks (`prevPos` → `pos`); the facing eased
 *   phase      the pose function for the phase, cross-faded from whatever was showing (anim.ts)
 *   movement   the stride advances by the distance actually covered; footfalls are reported
 *   asleep     statue stone, lights out; leaving it lights the figure and reports a wake
 *   wind-up    the lights swell and the body warms toward the light colour, steadily
 *   guard      at 0 the shield's bones come loose and fall as pieces
 *   health     at a half and a quarter a plate is shed; the lights dim; the carriage sags
 *   defeat     every bone comes loose: the figure flies apart as its own plates
 *
 * Loose bones are simple kinematic fragments (velocity, spin, gravity, one bounce, then rest;
 * each shrinks away at the end of its life), as the game's breakables are. They stay bones of the
 * same mesh, so a figure in pieces is still one draw call and costs no new geometry.
 *
 * The view draws no particles and plays no sound: it reports moments to its host, which does.
 */
import * as THREE from 'three';
import type { EnemyPhase, EnemyState } from '../../campaign/contract';
import { SIM_DT } from '../../core/loop';
import { angleDelta, clamp01, damp, moveToward, smoothstep } from '../../core/math';
import { sequence } from '../../render/fracture';
import { advanceStride, Blender, footfalls, idleInput, Pose, POSERS, solve, type AnimInput } from './anim';
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from './enemyMaterial';
import { bindInverses, makeBones, type EnemyModel, type Mark } from './rig';
import { KIND_SPECS, type KindSpec } from './spec';

/** What a view reports. Positions are only valid during the call: copy to keep. */
export interface ViewHost {
  step(v: EnemyView, at: THREE.Vector3): void;
  wake(v: EnemyView): void;
  /** A loose piece struck the ground (`size` is its reach in metres). */
  land(v: EnemyView, at: THREE.Vector3, size: number): void;
  /** A plate came off a worn-down figure. */
  shed(v: EnemyView, at: THREE.Vector3): void;
  /** The shield came away (state-driven: also without a `guardBreak` event). */
  shieldOff(v: EnemyView, at: THREE.Vector3): void;
  /** The figure broke apart. */
  broke(v: EnemyView, at: THREE.Vector3): void;
}

const ATTACHED = 0,
  FLYING = 1,
  RESTING = 2,
  GONE = 3,
  SETTLING = 4;
/** ch1-polish: how far beyond its own reach a loose piece keeps from the eye (m). */
export const EYE_CLEAR = 0.45;

/**
 * ch1-polish: push point `j` of `ctr` out of the sphere of radius `r` round the eye, along the line
 * from the eye (straight up when it is on it); with `fly`, its velocity toward the eye is removed.
 */
export function keepOut(
  eye: { x: number; y: number; z: number },
  ctr: Float32Array | number[],
  vel: Float32Array | number[],
  j: number,
  r: number,
  fly: boolean,
) {
  let dx = ctr[j] - eye.x,
    dy = ctr[j + 1] - eye.y,
    dz = ctr[j + 2] - eye.z;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return;
  // (a piece lying on the floor is only moved along it: it is not lifted toward the eye's level)
  if (!fly) {
    const h = Math.sqrt(Math.max(0, r * r - dy * dy));
    const l = Math.hypot(dx, dz);
    if (l >= h) return;
    const ux = l > 1e-4 ? dx / l : 1,
      uz = l > 1e-4 ? dz / l : 0;
    ctr[j] = eye.x + ux * h;
    ctr[j + 2] = eye.z + uz * h;
    return;
  }
  let d = Math.sqrt(d2);
  if (d < 1e-4) {
    dx = 0;
    dy = 1;
    dz = 0;
    d = 1;
  }
  const nx = dx / d,
    ny = dy / d,
    nz = dz / d;
  ctr[j] = eye.x + nx * r;
  ctr[j + 1] = eye.y + ny * r;
  ctr[j + 2] = eye.z + nz * r;
  const vn = vel[j] * nx + vel[j + 1] * ny + vel[j + 2] * nz;
  if (vn < 0) {
    vel[j] -= vn * nx;
    vel[j + 1] -= vn * ny;
    vel[j + 2] -= vn * nz;
  }
}

/** Seconds a piece takes to tip over onto its flat side once it has stopped bouncing. */
const SETTLE = 0.22;

/** A jump of more than this in one tick is a teleport: do not interpolate or stride across it. */
const TELEPORT = 2.5;
const WHITE = new THREE.Color(0xffffff);
const BLOCK_TINT = new THREE.Color(0xcfe6ff);

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _c = new THREE.Color();

export class EnemyView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly mat: EnemyMaterial;
  readonly spec: KindSpec;
  private bones: THREE.Bone[];
  private skeleton: THREE.Skeleton;
  private blender: Blender;
  private target: Pose;
  private out: Pose;
  private input: AnimInput = idleInput();

  /** The enemy this view shows (-1 when pooled). */
  id = -1;
  /** True once a dead figure's pieces have all gone: the view can be reused. */
  done = false;
  dead = false;
  phase: EnemyPhase = 'idle';
  /** Seconds this view has been showing its enemy. */
  age = 0;

  // motion
  private fresh = true;
  private yaw = 0;
  private speed = 0;
  private fwd = 1;
  private side = 0;
  private vy = 0;
  private stride = 0;
  private lastX = 0;
  private lastZ = 0;
  private prevPhase: EnemyPhase = 'idle';
  private clock = 0;

  // look
  private stone = 0;
  private stoneTo = 0;
  private glow = 1;
  private ignite = 0;
  private flash = 0;
  private flashTau = 0.05;
  private flashCol = new THREE.Color(0xffffff);
  private lastFlash = -9;
  private light = new THREE.Color();
  private flinch = 0;
  private hitX = 0;
  private hitZ = 1;

  // parts
  private state: Uint8Array;
  private bounced: Uint8Array;
  private vel: Float32Array;
  private ctr: Float32Array;
  private axis: Float32Array;
  private spin: Float32Array;
  private life: Float32Array;
  private settle: Float32Array;
  private lie: Float32Array;
  private loose = 0;
  private shieldOn = true;
  private shedCount = 0;
  private ground = 0;
  private rnd: () => number = sequence(1);

  constructor(
    readonly model: EnemyModel,
    /** Where loose pieces live: an object with an identity world transform. */
    private world: THREE.Object3D,
    private host: ViewHost,
  ) {
    this.spec = KIND_SPECS[model.kind];
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, model.elite ? this.spec.elitePalette : this.spec.palette);
    this.light.copy(this.mat.userData.accent.value);
    this.bones = makeBones(model);
    this.skeleton = new THREE.Skeleton(this.bones, bindInverses(model));
    this.mesh = new THREE.SkinnedMesh(model.geometry, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.group.add(this.bones[0], this.mesh);
    this.mesh.bind(this.skeleton, new THREE.Matrix4());
    // progression: a kind drawn on another kind's rig at its own size
    this.group.scale.setScalar(this.spec.scale ?? 1);
    const n = this.bones.length;
    this.blender = new Blender(n);
    this.target = new Pose(n);
    this.out = new Pose(n);
    this.state = new Uint8Array(n);
    this.bounced = new Uint8Array(n);
    this.vel = new Float32Array(n * 3);
    this.ctr = new Float32Array(n * 3);
    this.axis = new Float32Array(n * 3);
    this.spin = new Float32Array(n);
    this.life = new Float32Array(n);
    this.settle = new Float32Array(n);
    this.lie = new Float32Array(n * 4);
    this.group.visible = false;
  }

  get kind() {
    return this.model.kind;
  }
  get elite() {
    return this.model.elite;
  }
  /** Pieces flying or lying about. */
  get pieces() {
    return this.loose;
  }
  /** The light colour (tells, sparks). Live object: do not modify. */
  get lightColor() {
    return this.light;
  }

  /** Start showing an enemy. */
  begin(id: number) {
    this.restore();
    this.id = id;
    this.done = false;
    this.dead = false;
    this.fresh = true;
    this.age = 0;
    this.group.visible = true;
    this.rnd = sequence(0x9e37 + id * 7919);
    // a fixed offset per enemy, so a group does not breathe or look about in step
    this.clock = (id * 0.618034) % 1;
    this.clock *= 20;
  }

  /** Stop showing anything and return to the rest pose (the view goes back to the pool). */
  release() {
    this.restore();
    this.id = -1;
    this.group.visible = false;
  }

  private restore() {
    const m = this.model;
    for (let i = 0; i < this.bones.length; i++) {
      const b = this.bones[i],
        d = m.bones[i];
      const parent = d.parent >= 0 ? this.bones[d.parent] : this.group;
      if (b.parent !== parent) parent.add(b);
      if (d.parent >= 0) {
        const pp = m.bones[d.parent].p;
        b.position.set(d.p[0] - pp[0], d.p[1] - pp[1], d.p[2] - pp[2]);
      } else b.position.set(d.p[0], d.p[1], d.p[2]);
      b.rotation.set(0, 0, 0);
      b.scale.setScalar(1);
    }
    this.mesh.castShadow = true;
    this.state.fill(ATTACHED);
    this.bounced.fill(0);
    this.loose = 0;
    this.shieldOn = true;
    this.shedCount = 0;
    this.blender.reset();
    this.stone = this.stoneTo = 0;
    this.glow = 1;
    this.ignite = 0;
    this.flash = 0;
    this.flinch = 0;
    this.lastFlash = -9;
    this.speed = 0;
    this.vy = 0;
    this.stride = 0;
    const u = this.mat.userData;
    u.stone.value = 0;
    u.glowK.value = 1;
    u.flash.value.w = 0;
  }

  /** World position of a mark (as of the last rendered frame). */
  markWorld(mark: Mark, out: THREE.Vector3): THREE.Vector3 {
    const rest = this.model.bones[mark.bone].p;
    return out
      .set(mark.p[0] - rest[0], mark.p[1] - rest[1], mark.p[2] - rest[2])
      .applyMatrix4(this.bones[mark.bone].matrixWorld);
  }
  /** World position of the chest (hit sparks, the alert mark). */
  chestWorld(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.group.position).setY(this.group.position.y + this.spec.chest);
  }
  /** The eased facing (radians). */
  get facing() {
    return this.yaw;
  }

  /**
   * A blow reached the figure. `dx`, `dz`: its direction on the ground in world space (zero for
   * "unknown"). `calm`: Reduce Motion. The tint is rate-limited: blows in quick succession get one
   * clear answer and then small ones, so rapid weapons never strobe the figure.
   */
  hit(dx: number, dz: number, blocked: boolean, calm: boolean, time: number) {
    const l = Math.hypot(dx, dz);
    if (l > 1e-4) {
      // into the figure's own frame: x to its right, z behind it
      const c = Math.cos(this.yaw),
        s = Math.sin(this.yaw);
      this.hitX = (dx * c - dz * s) / l;
      this.hitZ = (dx * s + dz * c) / l;
    } else {
      this.hitX = 0;
      this.hitZ = 1;
    }
    const clear = time - this.lastFlash > 0.34;
    const peak = (blocked ? 0.5 : 0.85) * (calm ? 0.3 : 1) * (clear ? 1 : 0.35);
    if (peak > this.flash) {
      this.flash = peak;
      this.flashTau = calm ? 0.16 : blocked ? 0.075 : 0.06;
      this.flashCol.copy(blocked ? BLOCK_TINT : WHITE);
    }
    if (clear) this.lastFlash = time;
    this.flinch = Math.max(this.flinch, blocked ? 0.45 : 1);
  }

  /**
   * Follow the enemy's state. `alpha`: how far the frame is between the last two ticks (0..1).
   * `calm`: Reduce Motion.
   */
  update(s: EnemyState, alpha: number, dt: number, calm: boolean) {
    this.age += dt;
    const spec = this.spec;
    const dxT = s.pos.x - s.prevPos.x,
      dyT = s.pos.y - s.prevPos.y,
      dzT = s.pos.z - s.prevPos.z;
    const jumped = Math.hypot(dxT, dyT, dzT) > TELEPORT;
    const a = jumped ? 1 : alpha;
    const x = s.prevPos.x + dxT * a,
      y = s.prevPos.y + dyT * a,
      z = s.prevPos.z + dzT * a;

    if (this.fresh) {
      this.fresh = false;
      this.yaw = s.yaw;
      this.lastX = x;
      this.lastZ = z;
      this.phase = this.prevPhase = s.phase;
      this.stone = this.stoneTo = s.phase === 'asleep' ? 1 : 0;
      this.glow = 1 - this.stone;
      // parts already lost when the view first sees the enemy are simply absent
      if (this.model.guardBones.length && s.guard <= 0) {
        this.shieldOn = false;
        for (const b of this.model.guardBones) this.hide(b);
      }
      const lost = s.health <= s.maxHealth * 0.25 ? 2 : s.health <= s.maxHealth * 0.5 ? 1 : 0;
      for (let i = 0; i < lost && i < this.model.shedBones.length; i++) this.hide(this.model.shedBones[i]);
      this.shedCount = lost;
    }

    if (this.dead) {
      this.cool(dt);
      this.simulate(dt);
      if (this.loose === 0) this.done = true;
      return;
    }

    // ----- where it is and how it is moving
    this.group.position.set(x, y, z);
    this.ground = y;
    this.yaw += angleDelta(this.yaw, s.yaw) * (1 - Math.exp(-dt * 22));
    this.group.rotation.y = this.yaw;
    let dist = Math.hypot(x - this.lastX, z - this.lastZ);
    if (dist > TELEPORT) dist = 0;
    this.lastX = x;
    this.lastZ = z;
    const tv = jumped ? 0 : Math.hypot(dxT, dzT) / SIM_DT;
    this.speed = damp(this.speed, tv, 14, dt);
    this.vy = damp(this.vy, jumped ? 0 : dyT / SIM_DT, 14, dt);
    if (tv > 0.2) {
      // direction of travel relative to the facing
      const fx = -Math.sin(this.yaw),
        fz = -Math.cos(this.yaw);
      const f = (dxT * fx + dzT * fz) / (tv * SIM_DT),
        r = (dxT * -fz + dzT * fx) / (tv * SIM_DT);
      this.fwd = damp(this.fwd, f, 12, dt);
      this.side = damp(this.side, r, 12, dt);
    }
    const before = this.stride;
    this.stride = advanceStride(this.model.kind, this.stride, dist, this.speed);
    if ((s.phase === 'pursue' || s.phase === 'circle') && this.speed > 0.5) {
      const feet = footfalls(before, this.stride);
      if (feet & 1) this.host.step(this, this.markWorld(this.model.marks.footL, _v));
      if (feet & 2) this.host.step(this, this.markWorld(this.model.marks.footR, _v));
    }

    // ----- phase changes
    if (s.phase !== this.phase) {
      this.prevPhase = this.phase;
      this.phase = s.phase;
      if (this.prevPhase === 'asleep') {
        this.stoneTo = 0;
        this.ignite = 1;
        this.host.wake(this);
      } else if (s.phase === 'asleep') this.stoneTo = 1;
    }

    // ----- the pose
    const i = this.input;
    i.phase = s.phase;
    i.t = Math.max(0, s.phaseT - (1 - a) * SIM_DT);
    i.dur = s.phaseDur;
    i.attack = s.attack;
    i.speed = this.speed;
    i.fwd = this.fwd;
    i.side = this.side;
    i.vy = this.vy;
    i.stride = this.stride;
    i.time = this.clock + this.age;
    i.health = s.maxHealth > 0 ? clamp01(s.health / s.maxHealth) : 1;
    i.shield = this.shieldOn;
    i.hitX = this.hitX;
    i.hitZ = this.hitZ;
    i.motion = calm ? 0 : 1;
    POSERS[this.model.kind](this.target.clear(), this.model, i);
    this.blender.update(this.target, s.phase, s.attack, this.prevPhase, spec.weight, dt);
    const P = solve(this.out, this.blender.cur, this.model);
    // a blow jolts the trunk for a moment whatever the phase (a blocked one only a little)
    if (this.flinch > 0.002) {
      const ix = this.model.index,
        k = this.flinch * (calm ? 0.4 : 1) * (0.5 + 0.5 * (1 - spec.weight));
      P.r(ix.chest, 0.14 * k * this.hitZ, 0.2 * k * this.hitX).r(ix.head, 0.1 * k * this.hitZ);
      this.flinch *= Math.exp(-dt * 9);
    } else this.flinch = 0;
    // waking: a shudder as the stone lets go
    if (this.stone > 0.02 && this.stoneTo === 0 && !calm) {
      const ix = this.model.index,
        k = this.stone * (1 - this.stone) * 4;
      P.r(ix.chest, 0, 0, 0.03 * k * Math.sin(this.age * 31)).r(
        ix.head,
        0,
        0.05 * k * Math.sin(this.age * 23),
      );
    }
    this.apply(P);

    // ----- parts lost
    if (this.shieldOn && this.model.guardBones.length && s.guard <= 0) this.dropShield();
    const frac = i.health;
    const want = frac <= 0.25 ? 2 : frac <= 0.5 ? 1 : 0;
    while (this.shedCount < want && this.shedCount < this.model.shedBones.length && s.alive) {
      const b = this.model.shedBones[this.shedCount++];
      if (this.state[b] !== ATTACHED) continue;
      this.group.updateMatrixWorld(true);
      this.toss(b, 1.2, 2.4, 1.6);
      this.host.shed(this, this.pieceCentre(b, _v));
    }

    // ----- the look
    this.stone = moveToward(this.stone, this.stoneTo, dt / (0.45 + 0.25 * spec.weight));
    const p = s.phaseDur > 0 ? clamp01(i.t / s.phaseDur) : 0;
    let g = (1 - this.stone) * (0.85 + 0.15 * frac);
    let warm = 0;
    if (s.phase === 'windup') {
      // the warning: a steady swell, never a blink
      g += (calm ? 1.2 : 1.9) * p * p;
      warm = (calm ? 0.06 : 0.11) * p * p;
    } else if (s.phase === 'attack') g += 1.5 * (1 - p);
    else if (s.phase === 'alert') g += 0.6 * (1 - smoothstep(0, 0.5, i.t));
    this.ignite = Math.max(0, this.ignite - dt * 2);
    g += 1.1 * this.ignite * (1 - this.stone);
    this.glow = damp(this.glow, g, 16, dt);
    this.flash *= Math.exp(-dt / this.flashTau);
    if (this.flash < 0.004) this.flash = 0;
    this.paint(warm);

    if (!s.alive || s.phase === 'dead') this.die(0, 0);
    this.simulate(dt);
  }

  /** Keep a broken figure's pieces falling once its enemy is no longer listed. */
  coast(dt: number) {
    if (!this.dead) return;
    this.age += dt;
    this.cool(dt);
    this.simulate(dt);
    if (this.loose === 0) this.done = true;
  }

  /** The figure breaks apart. `dx`, `dz`: the direction of the blow on the ground (0, 0 = none). */
  die(dx: number, dz: number) {
    if (this.dead) return;
    this.dead = true;
    this.group.updateMatrixWorld(true);
    const spec = this.spec;
    const l = Math.hypot(dx, dz);
    const bx = l > 1e-4 ? dx / l : 0,
      bz = l > 1e-4 ? dz / l : 0;
    const cx = this.group.position.x,
      cy = this.group.position.y + spec.chest * 0.8,
      cz = this.group.position.z;
    const light = 1.25 - 0.5 * spec.weight;
    for (let b = this.bones.length - 1; b >= 1; b--) {
      if (this.state[b] !== ATTACHED) continue;
      const c = this.pieceCentre(b, _v);
      // outward from the middle of the body, carried along the blow, lifted
      let ox = c.x - cx,
        oy = c.y - cy,
        oz = c.z - cz;
      const ol = Math.hypot(ox, oy, oz) || 1;
      ox /= ol;
      oy /= ol;
      oz /= ol;
      const sp = (1.6 + 2.6 * this.rnd()) * light;
      const along = (1.4 + 2.2 * this.rnd()) * light;
      this.detach(
        b,
        ox * sp + bx * along,
        oy * sp * 0.6 + 2.0 + 2.4 * this.rnd() * light,
        oz * sp + bz * along,
        (3 + 7 * this.rnd()) * light,
        2.0 + 0.9 * this.rnd(),
      );
    }
    this.mesh.castShadow = false;
    this.host.broke(this, _v.set(cx, cy, cz));
  }

  /**
   * The shield comes away: its slabs part and are thrown off to the shield side (the figure's
   * left), clear of whoever is standing in front of it.
   */
  private dropShield() {
    this.shieldOn = false;
    this.group.updateMatrixWorld(true);
    const fx = -Math.sin(this.yaw),
      fz = -Math.cos(this.yaw);
    // the figure's left
    const lx = fz,
      lz = -fx;
    let first = true;
    for (const b of this.model.guardBones) {
      if (this.state[b] !== ATTACHED) continue;
      const c = this.pieceCentre(b, _v);
      if (first) this.host.shieldOff(this, c);
      first = false;
      const out = 2.2 + 1.8 * this.rnd(),
        ahead = 0.3 + 1.1 * this.rnd();
      this.detach(
        b,
        lx * out + fx * ahead,
        2.6 + 1.4 * this.rnd(),
        lz * out + fz * ahead,
        2.5 + 3 * this.rnd(),
        2.6 + 0.8 * this.rnd(),
      );
    }
  }

  /** Throw one attached bone off the figure, up and away from its middle. */
  private toss(b: number, out: number, up: number, life: number) {
    const c = this.pieceCentre(b, _d);
    let ox = c.x - this.group.position.x,
      oz = c.z - this.group.position.z;
    const ol = Math.hypot(ox, oz) || 1;
    ox /= ol;
    oz /= ol;
    this.detach(b, ox * out, up, oz * out, 4 + 5 * this.rnd(), life + 0.6 * this.rnd());
  }

  /** World centre of a bone's plates (matrices must be current). */
  private pieceCentre(b: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.model.centres[b],
      rest = this.model.bones[b].p;
    return out.set(c[0] - rest[0], c[1] - rest[1], c[2] - rest[2]).applyMatrix4(this.bones[b].matrixWorld);
  }

  private detach(b: number, vx: number, vy: number, vz: number, spin: number, life: number) {
    const bone = this.bones[b];
    this.world.attach(bone);
    const c = this.model.centres[b],
      rest = this.model.bones[b].p;
    _d.set(c[0] - rest[0], c[1] - rest[1], c[2] - rest[2]).applyQuaternion(bone.quaternion);
    const j = b * 3;
    this.ctr[j] = bone.position.x + _d.x;
    this.ctr[j + 1] = bone.position.y + _d.y;
    this.ctr[j + 2] = bone.position.z + _d.z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    // a fixed tumble axis per piece
    const ax = this.rnd() * 2 - 1,
      ay = this.rnd() * 2 - 1,
      az = this.rnd() * 2 - 1;
    const al = Math.hypot(ax, ay, az) || 1;
    this.axis[j] = ax / al;
    this.axis[j + 1] = ay / al;
    this.axis[j + 2] = az / al;
    this.spin[b] = spin * (this.rnd() < 0.5 ? -1 : 1);
    this.life[b] = life;
    this.bounced[b] = 0;
    this.state[b] = FLYING;
    this.loose++;
  }

  private hide(b: number) {
    this.state[b] = GONE;
    this.bones[b].scale.setScalar(0);
  }

  /** Put a pose on the bones that are still attached. */
  private apply(P: Pose) {
    const m = this.model,
      r = P.rot;
    for (let b = 0; b < this.bones.length; b++) {
      if (this.state[b] !== ATTACHED) continue;
      this.bones[b].rotation.set(r[b * 3], r[b * 3 + 1], r[b * 3 + 2]);
    }
    const hips = m.index.hips;
    const hp = m.bones[hips].p;
    this.bones[hips].position.set(hp[0] + P.off[0], hp[1] + P.off[1], hp[2] + P.off[2]);
    const sh = m.index.shield;
    if (sh !== undefined && this.state[sh] === ATTACHED) {
      const d = m.bones[sh],
        pp = m.bones[d.parent].p;
      this.bones[sh].position.set(
        d.p[0] - pp[0] + P.aux[0],
        d.p[1] - pp[1] + P.aux[1],
        d.p[2] - pp[2] + P.aux[2],
      );
    }
  }

  private paint(warm: number) {
    const u = this.mat.userData;
    u.stone.value = this.stone;
    u.glowK.value = this.glow;
    const f = this.flash;
    const amount = Math.max(f, warm);
    if (amount > 0) {
      _c.copy(this.light).lerp(this.flashCol, f / (f + warm));
      u.flash.value.set(_c.r, _c.g, _c.b, amount);
    } else u.flash.value.w = 0;
  }

  /** A broken figure's lights go out. */
  private cool(dt: number) {
    this.glow = Math.max(0, this.glow - dt * 3.5);
    this.flash *= Math.exp(-dt / this.flashTau);
    if (this.flash < 0.004) this.flash = 0;
    this.paint(0);
  }

  // ch1-polish: the eye (world space, live), when the presentation gives it: loose pieces keep out
  // of it, so a kill made from inside a figure (a Crossfall) does not leave the lens in its plates
  eye: THREE.Vector3 | null = null;

  /** Move the loose pieces. */
  private simulate(dt: number) {
    if (!this.loose || dt <= 0) return;
    const g = 16 + 6 * this.spec.weight;
    let alive = 0;
    for (let b = 1; b < this.bones.length; b++) {
      const st = this.state[b];
      if (st !== FLYING && st !== RESTING && st !== SETTLING) continue;
      const bone = this.bones[b];
      this.life[b] -= dt;
      if (this.life[b] <= 0) {
        this.state[b] = GONE;
        bone.scale.setScalar(0);
        continue;
      }
      alive++;
      const j = b * 3;
      if (st === FLYING) {
        this.vel[j + 1] -= g * dt;
        this.ctr[j] += this.vel[j] * dt;
        this.ctr[j + 1] += this.vel[j + 1] * dt;
        this.ctr[j + 2] += this.vel[j + 2] * dt;
        _q.setFromAxisAngle(_v.set(this.axis[j], this.axis[j + 1], this.axis[j + 2]), this.spin[b] * dt);
        bone.quaternion.premultiply(_q);
        const r = this.model.radii[b];
        const floor = this.ground + Math.max(0.03, r * 0.4);
        if (this.ctr[j + 1] < floor && this.vel[j + 1] < 0) {
          this.ctr[j + 1] = floor;
          if (this.bounced[b]) {
            // it has stopped bouncing: it tips over onto its flattest side and lies there
            this.state[b] = SETTLING;
            this.settle[b] = SETTLE;
            const thin = this.model.thin[b];
            _v.set(thin.axis === 0 ? 1 : 0, thin.axis === 1 ? 1 : 0, thin.axis === 2 ? 1 : 0).applyQuaternion(
              bone.quaternion,
            );
            _q.setFromUnitVectors(_v, _d.set(0, _v.y >= 0 ? 1 : -1, 0)).multiply(bone.quaternion);
            this.lie[b * 4] = _q.x;
            this.lie[b * 4 + 1] = _q.y;
            this.lie[b * 4 + 2] = _q.z;
            this.lie[b * 4 + 3] = _q.w;
          } else {
            this.bounced[b] = 1;
            this.host.land(this, _v.set(this.ctr[j], this.ground, this.ctr[j + 2]), r);
            this.vel[j + 1] *= -0.3;
            this.vel[j] *= 0.55;
            this.vel[j + 2] *= 0.55;
            this.spin[b] *= 0.45;
          }
        }
      } else if (st === SETTLING) {
        const k = 1 - Math.exp(-dt * 16);
        bone.quaternion.slerp(
          _q.set(this.lie[b * 4], this.lie[b * 4 + 1], this.lie[b * 4 + 2], this.lie[b * 4 + 3]),
          k,
        );
        const low = this.ground + this.model.thin[b].half + 0.01;
        this.ctr[j + 1] += (low - this.ctr[j + 1]) * k;
        this.ctr[j] += this.vel[j] * dt * 0.3;
        this.ctr[j + 2] += this.vel[j + 2] * dt * 0.3;
        if ((this.settle[b] -= dt) <= 0) {
          this.state[b] = RESTING;
          bone.quaternion.copy(_q);
          this.ctr[j + 1] = low;
        }
      }
      // ch1-polish: a piece about to pass through the eye is pushed aside (out to its keep-out
      // radius, its motion toward the eye taken away)
      if (this.eye) keepOut(this.eye, this.ctr, this.vel, j, this.model.radii[b] + EYE_CLEAR, st === FLYING);
      // each piece shrinks away at the end of its life
      bone.scale.setScalar(this.life[b] < 0.4 ? this.life[b] / 0.4 : 1);
      const c = this.model.centres[b],
        rest = this.model.bones[b].p;
      _d.set(c[0] - rest[0], c[1] - rest[1], c[2] - rest[2])
        .multiplyScalar(bone.scale.x)
        .applyQuaternion(bone.quaternion);
      bone.position.set(this.ctr[j] - _d.x, this.ctr[j + 1] - _d.y, this.ctr[j + 2] - _d.z);
    }
    this.loose = alive;
  }

  /** Cut short what is left of a broken figure (the oldest goes first when too many lie about). */
  hurry() {
    for (let b = 1; b < this.bones.length; b++)
      if (this.state[b] === FLYING || this.state[b] === RESTING || this.state[b] === SETTLING)
        this.life[b] = Math.min(this.life[b], 0.4);
  }

  /** Tests and captures: where things are and how the figure looks. */
  debug() {
    const ix = this.model.index;
    const wp = (b: number) => this.bones[b].getWorldPosition(new THREE.Vector3()).toArray();
    return {
      id: this.id,
      kind: this.model.kind,
      elite: this.model.elite,
      phase: this.phase,
      dead: this.dead,
      done: this.done,
      pieces: this.loose,
      shield: this.shieldOn,
      shed: this.shedCount,
      stone: this.stone,
      glow: this.glow,
      flash: this.mat.userData.flash.value.w,
      speed: this.speed,
      stride: this.stride,
      settled: this.blender.settled,
      pos: this.group.position.toArray(),
      yaw: this.yaw,
      hips: wp(ix.hips),
      head: wp(ix.head),
      footL: wp(ix.footL),
      footR: wp(ix.footR),
    };
  }

  dispose() {
    for (const b of this.bones) b.removeFromParent();
    this.group.removeFromParent();
    this.skeleton.dispose();
    this.mat.dispose();
  }
}

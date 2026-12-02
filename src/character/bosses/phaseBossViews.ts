/**
 * The generated chapters' bosses (chapters 4 to 6), each its own figure. Until the overhaul they
 * were Regent Anvil repainted; now each has a silhouette that reads from across an arena:
 *
 *  The Chorus (4)      no body at all: a crystal heart hung in three tilted rings of singing shards
 *                      under a crown of spires. It sings by spinning; it attacks by drawing the
 *                      rings in tight and flaring them out. Every phase lost, shards fall dark.
 *  Warden-Prime (5)    a tall, slim lancer on long jointed legs: a narrow helm with one vertical
 *                      slit, shoulder fins, a cape of plates, and a lance of light it draws back
 *                      and drives forward. Hurt, it loses plates and leans on the lance.
 *  The Curator (6)     a robed figure that floats: a long hooded robe of frames, a lens where a
 *                      face should be, thin arms, and picture frames orbiting it like a shield.
 *                      The frames turn to face the runner before it strikes; each phase breaks some.
 *
 * All three are read-only views of the published boss state, driven by the same frame as the
 * Anvil's (TideFrame) plus `damage` (the fight's 0..1 progress, from BossState.total). The shared
 * part (`BossFigure`) handles what every boss does: it rises at the intro, flinches and flashes
 * when a phase target falls (the damage goes up), dims as it is worn down, and collapses at the
 * end. `calm` (Reduce Motion) halves the idle motion.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../core/math';
import { PartBuilder } from '../../render/ink';
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from '../enemies/enemyMaterial';
import type { TideFrame } from './tidemotherView';

/** The frame every phase-boss view takes: the Tidemother's, plus how far the fight is through. */
export interface BossFrame extends TideFrame {
  /** 0..1: the fight's progress (each phase target struck moves it on). */
  damage?: number;
  /** An opening: spent, it sags and its light pulses (strike its targets now). */
  opening?: boolean;
}

/** What BossPresentation needs of a phase boss's figure. */
export interface PhaseBossFigure {
  readonly group: THREE.Group;
  /** Where its attack leaves from, world space (where the telegraph line starts). */
  readonly mouth: THREE.Vector3;
  update(f: BossFrame, dt: number, calm: boolean): void;
  dispose(): void;
}

type Opts = Parameters<PartBuilder['add']>[3];
type Palette = { plate: number; trim: number; dark: number; light: number; light2: number; stone: number };
const E = new THREE.Euler();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3(1, 1, 1);
function mx(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
}
const cyl = (r0: number, r1: number, h: number, n = 14) => new THREE.CylinderGeometry(r1, r0, h, n);
const ball = (r: number, n = 14) => new THREE.SphereGeometry(r, n, Math.max(8, n - 4));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const PLATE: Opts = { tone: 'sleeve' },
  DARK: Opts = { tone: 'glove' },
  TRIM: Opts = { tone: 'trim' },
  LIT: Opts = { accent: true, noInk: true };

/** A shard: a long bipyramid, pointed both ends (crystal). */
function shard(r: number, h: number) {
  const g = new THREE.OctahedronGeometry(1, 0);
  g.scale(r, h / 2, r);
  return g;
}
/** A picture frame: four bars round an empty middle, in the XY plane. */
function frame(pb: PartBuilder, w: number, h: number, t: number, at: THREE.Matrix4, o: Opts) {
  const bars: [number, number, number, number][] = [
    [0, h / 2 - t / 2, w, t],
    [0, -h / 2 + t / 2, w, t],
    [-w / 2 + t / 2, 0, t, h],
    [w / 2 - t / 2, 0, t, h],
  ];
  for (const [x, y, bw, bh] of bars)
    pb.add(box(bw, bh, t * 0.8), at.clone().multiply(mx(x, y, 0)), 0xffffff, o);
}

/** What every phase boss's figure does, whatever its shape. */
abstract class BossFigure implements PhaseBossFigure {
  readonly group = new THREE.Group();
  readonly mouth = new THREE.Vector3();
  protected readonly mat: EnemyMaterial;
  protected readonly glowMat: THREE.MeshBasicMaterial;
  protected readonly glow: THREE.Mesh;
  protected readonly body = new THREE.Group();
  protected t = 0;
  /** 0 crouched / unseen … 1 up. */
  protected rise = 0;
  protected turn = 0;
  /** 0..1, decays: the flinch when a phase target falls. */
  protected flinch = 0;
  /** 0..1, smoothed: how worn down it is. */
  protected worn = 0;
  /** 0..1: through its fall. */
  protected down = 0;
  /** The attack's light: builds through a wind-up, full when it fires. */
  protected gl = 0;
  private lastDamage = -1;
  private readonly meshes: THREE.Mesh[] = [];

  constructor(
    palette: Palette,
    protected readonly size: number,
  ) {
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, palette);
    this.mat.userData.rim.value.set(0.6, 0.9, 1, 0.55);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: palette.light,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.glowMat);
    this.glow.frustumCulled = false;
    this.group.add(this.body);
  }

  protected mesh(geo: THREE.BufferGeometry, parent: THREE.Object3D = this.body) {
    const m = new THREE.Mesh(geo, this.mat);
    m.castShadow = true;
    m.frustumCulled = false;
    parent.add(m);
    this.meshes.push(m);
    return m;
  }

  update(f: BossFrame, dt: number, calm: boolean) {
    this.t += dt;
    // rise at the intro; sink a little at a phase's end; fall at the last
    let rise = 1,
      down = 0;
    if (f.mode === 'wait') rise = 0;
    else if (f.mode === 'intro') rise = clamp(f.modeT / 1.6, 0, 1);
    else if (f.mode === 'under') rise = 1 - 0.35 * clamp(f.modeT / 1.4, 0, 1);
    else if (f.opening) rise = 0.82;
    else if (f.mode === 'fall' || f.mode === 'fallen')
      down = f.mode === 'fallen' ? 1 : clamp(f.modeT / 2, 0, 1);
    this.rise = damp(this.rise, rise, 4, dt);
    this.down = damp(this.down, down, 3, dt);
    // a phase target struck: the damage steps up, and it flinches
    const dmg = f.damage ?? 0;
    if (this.lastDamage >= 0 && dmg > this.lastDamage + 1e-3) this.flinch = 1;
    this.lastDamage = dmg;
    this.flinch = Math.max(0, this.flinch - dt * 1.6);
    this.worn = damp(this.worn, dmg, 2, dt);
    this.turn = damp(this.turn, f.yaw, 4, dt);
    const lit = f.firing
      ? 1
      : f.windup > 0
        ? 0.3 + 0.65 * f.windup
        : f.mode === 'roar'
          ? 0.8
          : f.opening
            ? 0.55 + 0.45 * Math.sin(this.t * 7)
            : 0.22;
    this.gl = damp(this.gl, lit * (1 - this.down), f.firing ? 18 : 4, dt);
    // the hit flash (white, then gone), and the glow fading as it is worn down and as it falls
    const u = this.mat.userData;
    u.flash.value.set(1, 1, 1, this.flinch * this.flinch * 0.75);
    u.glowK.value =
      (1 - 0.45 * this.worn) * (1 - 0.85 * this.down) * (0.85 + 0.15 * Math.sin(this.t * 9 * this.worn));
    this.group.position.set(f.x, f.y, f.z);
    this.group.rotation.set(0, this.turn, 0);
    this.group.scale.setScalar(this.size);
    this.pose(f, dt, calm ? 0.5 : 1);
    this.glowMat.opacity = this.gl * 0.8;
    this.group.updateMatrixWorld(true);
    this.aimFrom(this.mouth);
  }

  /** Move the parts: the shape's own idle, wind-up, strike, flinch, wear and fall. */
  protected abstract pose(f: BossFrame, dt: number, sway: number): void;
  /** Where the attack leaves from (set `out` to a world position). */
  protected abstract aimFrom(out: THREE.Vector3): void;

  dispose() {
    this.mat.dispose();
    this.glowMat.dispose();
    this.glow.geometry.dispose();
    for (const m of this.meshes) m.geometry.dispose();
  }
}

// ----- the Chorus ------------------------------------------------------------------------------
const CHORUS: Palette = {
  plate: 0x3d7f88,
  trim: 0xb8fff0,
  dark: 0x173638,
  light: 0x7fffe0,
  light2: 0xd8fff8,
  stone: 0x6a8a8c,
};
/** Shards per ring, inner to outer, and each ring's radius, height and tilt. */
const RINGS = [
  { n: 7, r: 3.2, y: 6.2, tilt: 0.25, spin: 0.9 },
  { n: 10, r: 5.0, y: 5.4, tilt: -0.35, spin: -0.6 },
  { n: 14, r: 7.0, y: 4.6, tilt: 0.15, spin: 0.35 },
];

export class ChorusView extends BossFigure {
  private readonly core: THREE.Mesh;
  private readonly crown: THREE.Mesh;
  private readonly rings: { pivot: THREE.Group; shards: THREE.Mesh[]; spin: number; a: number }[] = [];
  private draw = 0;

  constructor() {
    super(CHORUS, 1.15);
    // the heart: a cut crystal with a lit centre and a cage of slim bars
    const h = new PartBuilder();
    h.add(new THREE.OctahedronGeometry(1.6, 0), mx(0, 0, 0, 0, 0, 0, 1, 1.5, 1), 0xffffff, PLATE);
    h.add(new THREE.OctahedronGeometry(0.9, 0), mx(0, 0, -0.55, 0, 0, 0, 1, 1.4, 1), 0xffffff, LIT);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      h.add(cyl(0.07, 0.07, 4.8, 6), mx(Math.sin(a) * 1.35, 0, Math.cos(a) * 1.35, 0, 0, 0), 0xffffff, TRIM);
    }
    h.add(cyl(1.5, 1.5, 0.12, 18), mx(0, 2.4, 0), 0xffffff, TRIM);
    h.add(cyl(1.5, 1.5, 0.12, 18), mx(0, -2.4, 0), 0xffffff, TRIM);
    this.core = this.mesh(h.build(0.05));
    this.core.position.set(0, 5.4, 0);
    this.core.add(this.glow);
    this.glow.scale.setScalar(1.4);
    // the crown: spires of uneven height in a ring over the heart
    const c = new PartBuilder();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const tall = 1.6 + ((k * 7) % 4) * 0.55;
      c.add(
        shard(0.32, tall),
        mx(Math.sin(a) * 1.1, tall / 2, Math.cos(a) * 1.1, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3),
        0xffffff,
        k % 3 ? PLATE : LIT,
      );
    }
    c.add(cyl(1.3, 1.0, 0.3, 18), mx(0, 0, 0), 0xffffff, DARK);
    this.crown = this.mesh(c.build(0.05));
    this.crown.position.set(0, 8.4, 0);
    // the rings: separate shard meshes so each can fall dark and drop as the Chorus is worn down
    const one = new PartBuilder();
    one.add(shard(0.38, 2.4), mx(0, 0, 0), 0xffffff, PLATE);
    one.add(shard(0.14, 1.3), mx(0, 0, -0.26), 0xffffff, LIT);
    const shardGeo = one.build(0.04);
    for (const r of RINGS) {
      const pivot = new THREE.Group();
      pivot.position.set(0, r.y, 0);
      pivot.rotation.set(r.tilt, 0, r.tilt * 0.6);
      this.body.add(pivot);
      const shards: THREE.Mesh[] = [];
      for (let k = 0; k < r.n; k++) {
        const s = this.mesh(shardGeo.clone(), pivot);
        const a = (k / r.n) * Math.PI * 2;
        s.position.set(Math.sin(a) * r.r, 0, Math.cos(a) * r.r);
        s.rotation.set(0, a, 0.35);
        shards.push(s);
      }
      this.rings.push({ pivot, shards, spin: r.spin, a: 0 });
    }
    shardGeo.dispose();
  }

  protected pose(f: BossFrame, dt: number, sway: number) {
    // drawn in tight through a wind-up, thrown wide as it fires
    const want = f.firing ? -0.35 : f.windup > 0 ? f.windup : 0;
    this.draw = damp(this.draw, want, f.firing ? 20 : 5, dt);
    const sing = 1 + 2.5 * Math.max(0, this.draw) + (f.mode === 'roar' || f.mode === 'intro' ? 2 : 0);
    const bobY = Math.sin(this.t * 1.1) * 0.35 * sway;
    const sink = (1 - this.rise) * 4 + this.down * 4.2;
    this.body.position.set(0, bobY - sink, 0);
    this.body.rotation.set(this.flinch * 0.25, 0, Math.sin(this.t * 0.7) * 0.05 * sway);
    this.core.rotation.y += dt * (0.6 + this.draw) * sway;
    this.core.scale.setScalar(1 + 0.12 * this.gl + 0.1 * this.flinch);
    this.crown.rotation.y -= dt * 0.25 * sway;
    this.crown.position.y = 8.4 + this.down * -2.5;
    this.crown.rotation.x = this.down * 0.9;
    // how many shards a ring has left, by wear: the outer ring goes first
    const lost = this.worn;
    this.rings.forEach((r, i) => {
      r.a += dt * r.spin * sing * sway;
      const shrink = 1 - 0.38 * Math.max(0, this.draw) + 0.25 * Math.max(0, -this.draw);
      r.pivot.rotation.y = r.a;
      r.pivot.scale.set(shrink, 1, shrink);
      const share = clamp(lost * 1.6 - (2 - i) * 0.2, 0, 0.85);
      const dark = Math.floor(r.shards.length * share);
      r.shards.forEach((s, k) => {
        // a dark shard drops out of the ring and lies where it lands; in the fall they all drop
        const gone = k < dark || this.down > 0.05;
        const floor = -(RINGS[i].y - 0.4) + ((k * 13) % 5) * 0.06;
        const y = gone ? floor : Math.sin(this.t * 2 + k) * 0.25 * sway;
        s.position.y = damp(s.position.y, y, gone ? 3 : 6, dt);
        s.rotation.x = damp(s.rotation.x, gone ? 1.3 : 0, 4, dt);
      });
    });
  }

  protected aimFrom(out: THREE.Vector3) {
    out.set(0, 0, -1.8);
    this.core.localToWorld(out);
  }
}

// ----- Warden-Prime ----------------------------------------------------------------------------
const PRIME: Palette = {
  plate: 0x5a6274,
  trim: 0xdfe6f2,
  dark: 0x1a1e2c,
  light: 0x5ab8ff,
  light2: 0xc4e6ff,
  stone: 0x8a90a0,
};

export class PrimeView extends BossFigure {
  private readonly hips = new THREE.Group();
  private readonly torso: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly armL: THREE.Mesh;
  private readonly armR: THREE.Mesh;
  private readonly thighL: THREE.Mesh;
  private readonly thighR: THREE.Mesh;
  private readonly shinL: THREE.Mesh;
  private readonly shinR: THREE.Mesh;
  private readonly lance: THREE.Mesh;
  private readonly cape: THREE.Mesh[] = [];
  private thrust = 0;
  private lastX = NaN;
  private lastZ = NaN;
  private speed = 0;
  private stride = 0;

  constructor() {
    super(PRIME, 1.2);
    // the torso: a narrow waist, a tapering chest, a high collar, shoulder fins
    const t = new PartBuilder();
    t.add(cyl(0.45, 0.6, 1.0, 12), mx(0, 0.5, 0), 0xffffff, DARK);
    t.add(cyl(0.6, 1.15, 2.2, 12), mx(0, 2.1, 0, 0, 0, 0, 1, 1, 0.7), 0xffffff, PLATE);
    t.add(cyl(1.2, 1.0, 0.25, 12), mx(0, 3.3, 0, 0, 0, 0, 1, 1, 0.75), 0xffffff, TRIM);
    t.add(box(0.12, 1.8, 0.1), mx(0, 2.1, -0.82), 0xffffff, LIT);
    for (const sx of [-1, 1]) {
      t.add(box(0.2, 1.8, 1.1), mx(sx * 1.25, 3.4, 0.1, 0, 0, sx * 0.45), 0xffffff, PLATE);
      t.add(box(0.08, 1.6, 0.06), mx(sx * 1.32, 3.4, -0.48, 0, 0, sx * 0.45), 0xffffff, LIT);
    }
    t.add(cyl(0.7, 0.55, 0.5, 12), mx(0, 3.6, 0), 0xffffff, DARK);
    this.torso = this.mesh(t.build(0.05), this.hips);
    // the helm: tall, narrow, a single vertical slit lit from inside, a swept crest
    const h = new PartBuilder();
    h.add(cyl(0.42, 0.52, 1.4, 10), mx(0, 0.7, 0, 0, 0, 0, 0.8, 1, 1), 0xffffff, PLATE);
    h.add(box(0.12, 0.9, 0.1), mx(0, 0.8, -0.48), 0xffffff, LIT);
    h.add(box(0.12, 1.9, 0.9), mx(0, 1.4, 0.35, -0.5), 0xffffff, TRIM);
    this.head = this.mesh(h.build(0.04), this.torso);
    this.head.position.set(0, 3.75, 0);
    // arms: long and thin, plated forearms; the right holds the lance
    const arm = () => {
      const a = new PartBuilder();
      a.add(ball(0.35, 10), mx(0, 0, 0), 0xffffff, DARK);
      a.add(cyl(0.28, 0.22, 1.8, 10), mx(0, -1.0, 0), 0xffffff, PLATE);
      a.add(ball(0.26, 10), mx(0, -1.95, 0), 0xffffff, DARK);
      a.add(cyl(0.25, 0.36, 1.8, 10), mx(0, -2.9, 0), 0xffffff, TRIM);
      a.add(box(0.42, 0.5, 0.36), mx(0, -3.95, 0), 0xffffff, DARK);
      return a.build(0.04);
    };
    this.armL = this.mesh(arm(), this.torso);
    this.armL.position.set(1.4, 3.1, 0);
    this.armR = this.mesh(arm(), this.torso);
    this.armR.position.set(-1.4, 3.1, 0);
    // the lance: a long shaft of light with a forked head, held in the right hand
    const l = new PartBuilder();
    l.add(cyl(0.12, 0.12, 9, 8), mx(0, 0, -1.5, Math.PI / 2), 0xffffff, TRIM);
    l.add(cyl(0.06, 0.06, 8.6, 8), mx(0, 0, -1.6, Math.PI / 2, 0, 0, 1.6, 1, 1.6), 0xffffff, LIT);
    l.add(new THREE.ConeGeometry(0.32, 2.2, 6).rotateX(-Math.PI / 2), mx(0, 0, -7.1), 0xffffff, LIT);
    for (const sx of [-1, 1])
      l.add(box(0.1, 0.1, 1.4), mx(sx * 0.42, 0, -5.9, 0, sx * 0.4, 0), 0xffffff, TRIM);
    this.lance = this.mesh(l.build(0.04), this.armR);
    this.lance.position.set(0, -3.95, 0);
    this.lance.add(this.glow);
    this.glow.position.set(0, 0, -7.4);
    this.glow.scale.setScalar(0.8);
    // legs: long thighs, reversed shins (digitigrade), small spurred feet
    const thigh = new PartBuilder();
    thigh.add(ball(0.42, 10), mx(0, 0, 0), 0xffffff, DARK);
    thigh.add(cyl(0.4, 0.3, 2.6, 10), mx(0, -1.3, 0), 0xffffff, PLATE);
    thigh.add(box(0.5, 1.4, 0.2), mx(0, -1.2, -0.38), 0xffffff, TRIM);
    const shin = new PartBuilder();
    shin.add(ball(0.3, 10), mx(0, 0, 0), 0xffffff, DARK);
    shin.add(cyl(0.28, 0.2, 2.8, 10), mx(0, -1.4, 0), 0xffffff, PLATE);
    shin.add(box(0.6, 0.25, 1.3), mx(0, -2.85, -0.35), 0xffffff, DARK);
    shin.add(new THREE.ConeGeometry(0.12, 0.6, 5).rotateX(Math.PI / 2), mx(0, -2.85, 0.5), 0xffffff, TRIM);
    const thighGeo = thigh.build(0.04),
      shinGeo = shin.build(0.04);
    this.thighL = this.mesh(thighGeo, this.hips);
    this.thighL.position.set(0.55, 0, 0);
    this.thighR = this.mesh(thighGeo.clone(), this.hips);
    this.thighR.position.set(-0.55, 0, 0);
    this.shinL = this.mesh(shinGeo, this.thighL);
    this.shinL.position.set(0, -2.6, 0);
    this.shinR = this.mesh(shinGeo.clone(), this.thighR);
    this.shinR.position.set(0, -2.6, 0);
    // the cape: five long plates hung from the collar, each its own piece so damage can take them
    for (let k = 0; k < 5; k++) {
      const p = new PartBuilder();
      p.add(box(0.5, 3.6, 0.1), mx(0, -1.8, 0), 0xffffff, k % 2 ? PLATE : DARK);
      p.add(box(0.06, 3.2, 0.12), mx(0, -1.8, 0.02), 0xffffff, TRIM);
      const m = this.mesh(p.build(0.04), this.torso);
      m.position.set((k - 2) * 0.45, 3.5, 0.75);
      m.rotation.set(0.12, 0, (k - 2) * 0.08);
      this.cape.push(m);
    }
    this.hips.position.set(0, 5.4, 0);
    this.body.add(this.hips);
  }

  protected pose(f: BossFrame, dt: number, sway: number) {
    if (!Number.isNaN(this.lastX) && dt > 0) {
      const v = Math.hypot(f.x - this.lastX, f.z - this.lastZ) / dt;
      this.speed = damp(this.speed, Math.min(10, v), 6, dt);
    }
    this.lastX = f.x;
    this.lastZ = f.z;
    this.stride += dt * (1.4 + this.speed * 0.8);
    const walk = clamp(this.speed / 6, 0, 1);
    const sw = Math.sin(this.stride * 2);
    // the lance: drawn back and up through the wind-up, driven forward when it fires
    const want = f.firing ? 1 : f.windup > 0 ? -f.windup : 0;
    this.thrust = damp(this.thrust, want, f.firing ? 24 : 6, dt);
    const roar = f.mode === 'roar' || f.mode === 'intro' ? Math.sin(clamp(f.modeT / 1.8, 0, 1) * Math.PI) : 0;
    // crouch (intro, phase end), kneel (fall), leaning on the lance as it is worn down
    const kneel = this.down;
    const crouch = (1 - this.rise) * 0.8 + kneel * 0.7;
    this.hips.position.y = 5.4 - crouch * 2.6 + Math.abs(Math.cos(this.stride * 2)) * 0.18 * walk;
    this.thighL.rotation.set(sw * 0.5 * walk - crouch * 0.9 - kneel * 0.4, 0, 0.04);
    this.thighR.rotation.set(-sw * 0.5 * walk - crouch * 0.9 + kneel * 0.6, 0, -0.04);
    this.shinL.rotation.set(crouch * 1.6 + Math.max(0, -sw) * 0.5 * walk, 0, 0);
    this.shinR.rotation.set(crouch * 1.6 + Math.max(0, sw) * 0.5 * walk, 0, 0);
    const lean = this.worn * 0.18 + this.flinch * 0.35 + kneel * 0.4;
    this.torso.rotation.set(
      lean - roar * 0.3 + Math.sin(this.t * 1.3) * 0.02 * sway + this.thrust * 0.2,
      this.thrust * -0.35,
      sw * 0.05 * walk,
    );
    this.head.rotation.set(-roar * 0.45 + this.flinch * 0.4, Math.sin(this.t * 0.5) * 0.1 * sway, 0);
    this.armR.rotation.set(0.9 + this.thrust * (this.thrust > 0 ? 0.65 : 0.9) + roar * 0.8, 0, -0.1);
    this.armL.rotation.set(
      0.2 - sw * 0.3 * walk + Math.max(0, this.thrust) * 0.5 + roar * 1.2,
      0,
      0.25 + roar * 0.4,
    );
    // the lance points along the arm's line, levelled toward the runner as it is driven
    this.lance.rotation.set(-0.9 - this.thrust * 0.6, 0, 0);
    this.lance.position.z = -this.thrust * 1.4;
    // the cape loses plates as Prime is worn down, and they sway with the stride
    const lost = Math.floor(this.worn * 4.2);
    this.cape.forEach((p, k) => {
      const order = [0, 4, 1, 3, 2][k];
      p.visible = order >= lost;
      p.rotation.x = 0.12 + walk * 0.3 + Math.sin(this.t * 2 + k) * 0.05 * sway + kneel * 0.5;
    });
  }

  protected aimFrom(out: THREE.Vector3) {
    out.set(0, 0, -7.6);
    this.lance.localToWorld(out);
  }
}

// ----- the Curator -----------------------------------------------------------------------------
const CURATOR: Palette = {
  plate: 0xece6da,
  trim: 0x2c2a28,
  dark: 0x6e6862,
  light: 0xff4a64,
  light2: 0xffb0bc,
  stone: 0xb8b0a4,
};
const FRAMES = 8;

export class CuratorView extends BossFigure {
  private readonly robe: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly lens: THREE.Mesh;
  private readonly armL: THREE.Mesh;
  private readonly armR: THREE.Mesh;
  private readonly orbit = new THREE.Group();
  private readonly frames: THREE.Mesh[] = [];
  private face = 0;

  constructor() {
    super(CURATOR, 1.3);
    // the robe: a long lathed bell, banded at the hem, with frame panels sewn down its front
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 12; k++) {
      const y = (k / 12) * 7;
      const r = 0.55 + Math.pow(1 - k / 12, 1.6) * 2.1;
      pts.push(new THREE.Vector2(r, y));
    }
    const r = new PartBuilder();
    r.add(new THREE.LatheGeometry(pts, 20), mx(0, 0, 0), 0xffffff, PLATE);
    r.add(cyl(2.62, 2.62, 0.25, 20), mx(0, 0.15, 0), 0xffffff, TRIM);
    r.add(cyl(1.0, 1.0, 0.18, 16), mx(0, 5.2, 0), 0xffffff, TRIM);
    for (let k = 0; k < 3; k++) frame(r, 0.9, 1.2, 0.12, mx(0, 1.6 + k * 1.35, -1.9 + k * 0.42, -0.12), TRIM);
    r.add(cyl(0.9, 1.1, 1.0, 16), mx(0, 7.2, 0), 0xffffff, DARK);
    // the hood behind the lens
    r.add(ball(1.15, 16), mx(0, 8.1, 0.25, 0, 0, 0, 1, 1.15, 1), 0xffffff, PLATE);
    this.robe = this.mesh(r.build(0.05));
    // the head: a lens in a heavy ring, ribbed like a camera's
    const h = new PartBuilder();
    h.add(cyl(0.95, 0.95, 0.5, 20), mx(0, 0, 0, Math.PI / 2), 0xffffff, TRIM);
    for (let k = 0; k < 3; k++)
      h.add(
        cyl(0.98 - k * 0.15, 0.98 - k * 0.15, 0.12, 20),
        mx(0, 0, -0.3 - k * 0.12, Math.PI / 2),
        0xffffff,
        DARK,
      );
    this.head = this.mesh(h.build(0.04));
    this.head.position.set(0, 8.1, -0.75);
    const lensGeo = new THREE.CircleGeometry(0.62, 24);
    this.lens = new THREE.Mesh(
      lensGeo,
      new THREE.MeshBasicMaterial({ color: CURATOR.light, toneMapped: false, transparent: true }),
    );
    this.lens.position.set(0, 0, -0.67);
    this.lens.rotation.y = Math.PI;
    this.head.add(this.lens);
    this.head.add(this.glow);
    this.glow.position.set(0, 0, -0.8);
    this.glow.scale.setScalar(0.9);
    // arms: long sleeves, thin hands with long fingers
    const arm = () => {
      const a = new PartBuilder();
      a.add(cyl(0.3, 0.55, 2.6, 12), mx(0, -1.3, 0), 0xffffff, PLATE);
      a.add(cyl(0.58, 0.58, 0.14, 12), mx(0, -2.55, 0), 0xffffff, TRIM);
      a.add(cyl(0.12, 0.1, 1.2, 8), mx(0, -3.1, 0), 0xffffff, DARK);
      for (let k = -1; k <= 1; k++)
        a.add(cyl(0.04, 0.03, 0.9, 6), mx(k * 0.12, -4.0, 0, 0, 0, k * 0.15), 0xffffff, DARK);
      return a.build(0.04);
    };
    this.armL = this.mesh(arm());
    this.armL.position.set(1.15, 6.8, 0);
    this.armR = this.mesh(arm());
    this.armR.position.set(-1.15, 6.8, 0);
    // the frames: eight picture frames in orbit, each with a lit canvas
    this.orbit.position.set(0, 5, 0);
    this.body.add(this.orbit);
    for (let k = 0; k < FRAMES; k++) {
      const p = new PartBuilder();
      const w = 1.6 + (k % 3) * 0.4,
        hh = 2.0 + ((k + 1) % 3) * 0.35;
      frame(p, w, hh, 0.22, mx(0, 0, 0), TRIM);
      p.add(box(w - 0.36, hh - 0.36, 0.06), mx(0, 0, 0.04), 0xffffff, k % 2 ? LIT : DARK);
      const m = this.mesh(p.build(0.04), this.orbit);
      this.frames.push(m);
    }
  }

  protected pose(f: BossFrame, dt: number, sway: number) {
    // the frames turn to face the runner through a wind-up; the lens flares when it fires
    const want = f.firing ? 1 : f.windup > 0 ? f.windup : 0;
    this.face = damp(this.face, want, f.firing ? 20 : 5, dt);
    const roar = f.mode === 'roar' || f.mode === 'intro' ? Math.sin(clamp(f.modeT / 1.8, 0, 1) * Math.PI) : 0;
    // it floats; it sinks into its robe as it falls
    const hover = 1.2 + Math.sin(this.t * 0.9) * 0.3 * sway;
    this.body.position.y = hover * (1 - this.down) - (1 - this.rise) * 3 - this.down * 1.2;
    this.body.rotation.set(this.flinch * 0.3 + this.down * 0.35, 0, Math.sin(this.t * 0.4) * 0.04 * sway);
    this.robe.scale.set(1, 1 - this.down * 0.45, 1);
    this.head.position.y = 8.1 - this.down * 3.2;
    this.head.rotation.set(-roar * 0.35 + this.flinch * 0.5, Math.sin(this.t * 0.35) * 0.15 * sway, 0);
    const lm = this.lens.material as THREE.MeshBasicMaterial;
    lm.opacity = (0.55 + 0.45 * this.gl) * (1 - this.down * 0.8);
    this.lens.scale.setScalar(1 + this.gl * 0.15 - this.worn * 0.12);
    // the arms: spread through a roar, one raised as the frames are aimed
    this.armL.rotation.set(-this.face * 1.1 - roar * 0.6, 0, 0.35 + roar * 0.6 + this.down * 0.5);
    this.armR.rotation.set(-0.15 - roar * 0.6, 0, -0.35 - roar * 0.6 - this.down * 0.5);
    // the orbit: wide and slow at rest, tight and fast through a wind-up; frames break as it wears
    this.orbit.rotation.y += dt * (0.35 + this.face * 1.4) * sway;
    const lost = Math.floor(this.worn * (FRAMES - 2));
    this.frames.forEach((m, k) => {
      const a = (k / FRAMES) * Math.PI * 2;
      const rad = (5.2 - this.face * 1.4) * (1 - this.down * 0.2);
      const y = Math.sin(a * 2 + this.t * 0.8) * 1.4 * sway;
      // a broken frame falls and lies at the Curator's feet; in the fall they all come down
      const broken = k < lost || this.down > 0.05;
      const fy = broken ? -4.6 + (k % 3) * 0.1 : y;
      m.position.set(Math.sin(a) * rad, damp(m.position.y, fy, broken ? 3 : 8, dt), Math.cos(a) * rad);
      // at rest each frame faces outward; aimed, they turn toward the front of the Curator
      const aim = Math.PI - this.orbit.rotation.y;
      const rx = broken ? 1.45 : 0;
      m.rotation.set(
        damp(m.rotation.x, rx, 4, dt),
        a + (aim - a) * this.face * 0.6,
        broken ? 0.6 : Math.sin(this.t + k) * 0.1,
      );
    });
  }

  protected aimFrom(out: THREE.Vector3) {
    out.set(0, 0, -0.9);
    this.head.localToWorld(out);
  }
}

/** The figure for a phase boss kind ('anvil' keeps its own view). */
export function makePhaseBossView(kind: string): PhaseBossFigure | null {
  if (kind === 'chorus') return new ChorusView();
  if (kind === 'prime') return new PrimeView();
  if (kind === 'curator') return new CuratorView();
  return null;
}

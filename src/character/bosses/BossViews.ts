/**
 * The bosses' figures on screen: Sable (posed procedurally from what she is doing, as the runner
 * figure is), the Gatekeeper (posed from the simulation's own rig, interpolated between ticks), and
 * the crown's four bells. Read-only: they never touch the simulation.
 */
import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../../core/math';
import {
  B,
  GK_BONES,
  GK_J,
  GK_REST,
  GK_SEALS,
  J,
  newGkPose,
  solveGk,
} from '../../combat/bosses/gatekeeperRig';

const GK_REST_ARR = GK_REST;
const B_CHEST = B.chest,
  B_HEAD = B.head,
  B_FORE_R = B.foreR,
  B_FORE_L = B.foreL;
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from '../enemies/enemyMaterial';
import { lathe, PartBuilder } from '../../render/ink';
import { buildGatekeeper, type GatekeeperModel } from './gatekeeperModel';
import { buildSable, SABLE_PALETTE, type SableModel } from './sableModel';

// progression (boss redesign): gunmetal plate, worn steel trim, near-black underlayer, molten orange
// seams and a blue core (the second light)
const GK_PALETTE = {
  plate: 0x505866,
  trim: 0x8f98a6,
  dark: 0x202329,
  light: 0xff6a1f,
  light2: 0x4fb8ff,
  stone: 0xb9b2a6,
};

function bonesOf(defs: { name: string; parent: number; p: [number, number, number] }[]) {
  const bones = defs.map((d) => {
    const b = new THREE.Bone();
    b.name = d.name;
    return b;
  });
  defs.forEach((d, i) => {
    if (d.parent >= 0) {
      const pp = defs[d.parent].p;
      bones[i].position.set(d.p[0] - pp[0], d.p[1] - pp[1], d.p[2] - pp[2]);
      bones[d.parent].add(bones[i]);
    } else bones[i].position.set(d.p[0], d.p[1], d.p[2]);
  });
  const inv = defs.map((d) => new THREE.Matrix4().makeTranslation(-d.p[0], -d.p[1], -d.p[2]));
  return { bones, inv };
}

const _off = new THREE.Vector3();
const _q = new THREE.Quaternion();

// ===== the Gatekeeper ========================================================================================
let gkModel: GatekeeperModel | null = null;
export const gatekeeperModel = () => (gkModel ??= buildGatekeeper());

/**
 * What the Gatekeeper is doing, for the view's own motion (talons, stacks, lights). All optional:
 * a figure standing still in a zone passes nothing.
 */
export interface GkDrive {
  /** 0..1 through a wind-up (0 when not winding up), and the attack. */
  windup: number;
  attack: string;
  /** The boss mode ('fight', 'rest', 'stagger', 'roar', 'fall', 'fallen', 'statue', …) and phase (0-based). */
  mode: string;
  phase: number;
  /** Reduce Motion: smaller, slower secondary motion. */
  calm: boolean;
}

const smooth01 = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** A soft round glow (additive sprite texture), made once. */
let glowTex: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

const ORANGE = new THREE.Color(0xff7a2a);
const BLUE = new THREE.Color(0x5cc4ff);
const ARC_POINTS = 10;
const EMBERS = 56;

const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _vc = new THREE.Vector3();
const _X = new THREE.Vector3(1, 0, 0);

export class GatekeeperView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly mat: EnemyMaterial;
  private bones: THREE.Bone[];
  private j = new Float64Array(GK_J);
  private pose = newGkPose();
  private model = gatekeeperModel();
  /** Seal states as drawn (eased): 0 hidden, 1 shown bright. */
  private seal = new Float32Array(GK_SEALS.length);
  // ----- the view's own motion and lights
  private t = 0;
  private curl = new Float32Array(8);
  private hurtK = 0;
  private ventK = 0;
  private arcK = 0;
  private readonly glows: THREE.Sprite[] = [];
  private readonly arcs: { mesh: THREE.Mesh; pos: Float32Array; side: number; k: number }[] = [];
  private readonly arcMat: THREE.MeshBasicMaterial;
  private readonly embers: THREE.Points;
  private readonly emberPos: Float32Array;

  constructor() {
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, GK_PALETTE);
    // a cool silhouette light so the figure reads against dusk-lit stone
    this.mat.userData.rim.value.set(0.62, 0.74, 1, 0.62);
    const { bones, inv } = bonesOf(this.model.bones);
    this.bones = bones;
    this.mesh = new THREE.SkinnedMesh(this.model.geometry, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.add(bones[0]);
    this.mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    this.group.add(this.mesh);

    // the lights: core, visor, two wrists, four stack throats
    const sprite = (col: THREE.Color, size: number) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(),
          color: col,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0,
        }),
      );
      sp.scale.setScalar(size);
      sp.renderOrder = 4;
      this.group.add(sp);
      this.glows.push(sp);
      return sp;
    };
    sprite(BLUE, 4.2); // core
    sprite(ORANGE, 2.4); // visor
    sprite(ORANGE, 2.0); // wrists
    sprite(ORANGE, 2.0);
    for (let i = 0; i < this.model.stacks.length; i++) sprite(ORANGE, 2.2);

    // the arcs: two ribbons crawling along each gauntlet (smooth motion, steady brightness)
    this.arcMat = new THREE.MeshBasicMaterial({
      color: 0x9fdcff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (let a = 0; a < 4; a++) {
      const pos = new Float32Array(ARC_POINTS * 2 * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      const idx: number[] = [];
      for (let i = 0; i < ARC_POINTS - 1; i++) {
        const v = i * 2;
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, this.arcMat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
      this.arcs.push({ mesh, pos, side: a < 2 ? 1 : -1, k: a % 2 });
    }

    // the embers rising from the stacks
    this.emberPos = new Float32Array(EMBERS * 3);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.embers = new THREE.Points(
      eg,
      new THREE.PointsMaterial({
        color: 0xffa04a,
        size: 0.42,
        map: glowTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    );
    this.embers.frustumCulled = false;
    this.group.add(this.embers);
  }

  /** A seal cut or a heavy blow landed: a hot flare through the seams that eases out. */
  hurt() {
    this.hurtK = 1;
    this.arcK = 1;
  }
  /** The stacks vent (a roar, a quake, the fall): their throats flare and the embers surge. */
  vent(k = 1) {
    this.ventK = Math.max(this.ventK, k);
  }

  /** Where the stacks' mouths are, in world space (for smoke). */
  mouths(out: THREE.Vector3[]): number {
    const st = this.model.stacks;
    for (let i = 0; i < st.length && i < out.length; i++)
      this.modelPoint(B_CHEST, st[i].mouth, out[i]).applyMatrix4(this.group.matrixWorld);
    return Math.min(st.length, out.length);
  }

  /** A rest-pose model point carried by a rig bone, in the group's space. */
  private modelPoint(bone: number, p: readonly number[], out: THREE.Vector3): THREE.Vector3 {
    const pp = this.pose.p[bone],
      q = this.pose.q[bone],
      r = GK_REST_ARR[bone];
    return out
      .set(p[0] - r.x, p[1] - r.y, p[2] - r.z)
      .applyQuaternion(_qa.set(q.x, q.y, q.z, q.w))
      .add(_vc.set(pp.x, pp.y, pp.z));
  }

  /**
   * Pose it: the pose vectors of the last two ticks and how far between them, where it stands, its
   * stance yaw, and each seal's state ('open' bright, 'shut' dim, 'cut' gone). `drive` (optional):
   * what it is doing, for the talons, the stacks and the lights.
   */
  update(
    prev: ArrayLike<number>,
    cur: ArrayLike<number>,
    alpha: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    seals: ('open' | 'shut' | 'cut')[],
    dt: number,
    drive?: GkDrive,
  ) {
    for (let i = 0; i < GK_J; i++) {
      const angle = i === J.yaw || i === J.cyaw || i === J.fyawR || i === J.fyawL;
      this.j[i] = angle
        ? prev[i] + angleDelta(prev[i], cur[i]) * alpha
        : prev[i] + (cur[i] - prev[i]) * alpha;
    }
    solveGk(this.j, this.pose);
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, yaw, 0);
    const b = this.bones;
    for (let i = 0; i < GK_BONES.length; i++) {
      const bone = b[1 + i];
      const p = this.pose.p[i],
        q = this.pose.q[i];
      bone.position.set(p.x, p.y, p.z);
      bone.quaternion.set(q.x, q.y, q.z, q.w);
    }
    // the seals' bright plates ride with their limbs, scaled to show or hide
    for (let k = 0; k < GK_SEALS.length; k++) {
      const sl = GK_SEALS[k];
      const lim = this.pose;
      const bone = b[this.model.sealBone + k];
      const q = lim.q[sl.bone],
        p = lim.p[sl.bone];
      const off = _off.set(sl.c[0], sl.c[1], sl.c[2]).applyQuaternion(_q.set(q.x, q.y, q.z, q.w));
      bone.position.set(p.x + off.x, p.y + off.y, p.z + off.z);
      bone.quaternion.set(q.x, q.y, q.z, q.w);
      const want = seals[k] === 'open' ? 1 : 0;
      this.seal[k] = damp(this.seal[k], want, seals[k] === 'cut' ? 18 : 6, dt);
      bone.scale.setScalar(0.001 + this.seal[k]);
    }

    // ----- the view's own motion --------------------------------------------------------------
    const calm = !!drive?.calm;
    this.t += calm ? dt * 0.5 : dt;
    const t = this.t;
    const light = clamp(this.j[J.light], 0, 1) * (1 - clamp(this.j[J.stone], 0, 1));
    const mode = drive?.mode ?? 'statue';
    const still = mode === 'statue' || mode === 'fallen' || light < 0.05;
    const wind = drive ? smooth01(drive.windup) : 0;
    const late = (drive?.phase ?? 0) >= 2;
    this.hurtK = damp(this.hurtK, 0, 3.5, dt);
    this.ventK = damp(this.ventK, 0, 1.6, dt);
    this.arcK = damp(this.arcK, late ? 0.85 : 0.45, 2, dt);

    // the stacks follow the chest, and shudder a little as it gathers itself or vents
    const st = this.model.stacks;
    for (let i = 0; i < st.length; i++) {
      const bone = b[st[i].bone];
      const def = this.model.bones[st[i].bone];
      this.modelPoint(B_CHEST, def.p, _va);
      bone.position.copy(_va);
      const qc = this.pose.q[B_CHEST];
      const shud = still ? 0 : (wind * 0.04 + this.ventK * 0.05) * Math.sin(t * 23 + i * 1.7);
      _qb.setFromAxisAngle(_X, shud);
      bone.quaternion.set(qc.x, qc.y, qc.z, qc.w).multiply(_qb);
      bone.scale.setScalar(1 + this.ventK * 0.04);
    }
    // the talons: at rest a slow flex; clenched through a wind-up; splayed when a palm is down,
    // when it roars or reels
    const tl = this.model.talons;
    for (let i = 0; i < tl.length; i++) {
      const tn = tl[i];
      const bone = b[tn.bone];
      const hand = tn.follow - 1;
      const palm = tn.side > 0 ? this.j[J.palmR] : this.j[J.palmL];
      let want = still ? 0.3 : 0.22 + 0.08 * Math.sin(t * 0.8 + i * 0.6 + (tn.side > 0 ? 0 : 1.3));
      want += 0.55 * wind;
      if (mode === 'roar') want = -0.3;
      else if (mode === 'stagger') want = -0.15 + 0.12 * Math.sin(t * 9 + i);
      want -= 0.35 * clamp(palm, 0, 1);
      if (tn.thumb) want *= 0.6;
      this.curl[i] = damp(this.curl[i], want, 7, dt);
      const def = this.model.bones[tn.bone];
      this.modelPoint(hand, def.p, _va);
      bone.position.copy(_va);
      const qh = this.pose.q[hand];
      _qb.setFromAxisAngle(_X, this.curl[i]);
      bone.quaternion.set(qh.x, qh.y, qh.z, qh.w).multiply(_qb);
    }

    // ----- light: the seams breathe slowly (never a flicker), flare with a hit or a vent
    const breath = still ? 1 : 0.93 + 0.07 * Math.sin(t * 1.3);
    const u = this.mat.userData;
    u.stone.value = clamp(this.j[J.stone] + (1 - this.j[J.light]) * 0.55 * (1 - this.j[J.stone]), 0, 1);
    u.glowK.value = (0.15 + 0.85 * this.j[J.light]) * breath * (1 + 0.35 * this.hurtK + (late ? 0.12 : 0));
    // (a hit's flare rides on the wind-up tint: whichever is stronger)
    if (this.hurtK > 0.02) {
      const f = u.flash.value;
      if (this.hurtK * 0.35 > f.w) f.set(1, 0.72, 0.45, this.hurtK * (calm ? 0.15 : 0.35));
    }

    const L = this.model.lights;
    const g = this.glows;
    // core, visor
    this.modelPoint(B_CHEST, L.core, g[0].position);
    g[0].position.z -= 0.3;
    (g[0].material as THREE.SpriteMaterial).opacity =
      light * (0.55 + 0.25 * wind + (0.2 * (breath - 0.93)) / 0.07);
    g[0].scale.setScalar(4.2 * (1 + 0.25 * wind + 0.2 * this.hurtK));
    this.modelPoint(B_HEAD, L.visor, g[1].position);
    (g[1].material as THREE.SpriteMaterial).opacity = light * (0.5 + 0.4 * wind);
    // wrists
    for (let s2 = 0; s2 < 2; s2++) {
      this.modelPoint(s2 === 0 ? B_FORE_R : B_FORE_L, L.wrists[s2], g[2 + s2].position);
      (g[2 + s2].material as THREE.SpriteMaterial).opacity = light * (0.35 + 0.35 * wind);
    }
    // stack throats
    for (let i = 0; i < st.length; i++) {
      const sp = g[4 + i];
      this.modelPoint(B_CHEST, st[i].mouth, sp.position);
      (sp.material as THREE.SpriteMaterial).opacity = light * (0.3 + 0.6 * this.ventK);
      sp.scale.setScalar(2.2 * (1 + 0.6 * this.ventK));
    }

    // ----- the arcs: crawling along each gauntlet between the elbow and the wrist
    const arcOn = !still && light > 0.3;
    this.arcMat.opacity = arcOn ? light * this.arcK * (calm ? 0.35 : 0.7) : 0;
    for (const arc of this.arcs) {
      arc.mesh.visible = arcOn;
      if (!arcOn) continue;
      const fore = arc.side > 0 ? B_FORE_R : B_FORE_L;
      const r = GK_REST_ARR[fore];
      const pos = arc.pos;
      const ph = t * (calm ? 0.8 : 2.2) + arc.k * 2.3 + (arc.side > 0 ? 0 : 1.1);
      for (let i = 0; i < ARC_POINTS; i++) {
        const k = i / (ARC_POINTS - 1);
        // along the canister pack, wandering round it
        const jit = Math.sin(ph * 3.1 + i * 1.7) * 0.32 + Math.sin(ph * 5.3 + i * 2.9) * 0.18;
        const ang = ph + i * 0.55;
        const rr = 1.75 + jit;
        const local: [number, number, number] = [
          r.x + arc.side * Math.cos(ang) * rr,
          r.y - 1.5 - k * 7.2,
          Math.sin(ang) * rr,
        ];
        this.modelPoint(fore, local, _va);
        const w = 0.09 * (1 - Math.abs(k - 0.5));
        // a flat ribbon, across the forearm's own axis
        this.modelPoint(fore, [local[0], local[1], local[2] + w * 4], _vb);
        _vb.sub(_va).normalize().multiplyScalar(w);
        pos[i * 6] = _va.x - _vb.x;
        pos[i * 6 + 1] = _va.y - _vb.y;
        pos[i * 6 + 2] = _va.z - _vb.z;
        pos[i * 6 + 3] = _va.x + _vb.x;
        pos[i * 6 + 4] = _va.y + _vb.y;
        pos[i * 6 + 5] = _va.z + _vb.z;
      }
      (arc.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // ----- the embers: rising from the stacks on a fixed cycle (no randomness per frame)
    const emberOn = light > 0.2;
    const em = this.embers.material as THREE.PointsMaterial;
    em.opacity = emberOn ? light * (0.55 + 0.45 * this.ventK) : 0;
    this.embers.visible = emberOn;
    if (emberOn) {
      const n = calm ? EMBERS / 2 : EMBERS;
      const speed = 1 + this.ventK * 1.8;
      for (let i = 0; i < EMBERS; i++) {
        const sIdx = i % st.length;
        if (i >= n) {
          this.emberPos[i * 3 + 1] = -1e4;
          continue;
        }
        const life = (((t * 0.42 * speed + i * 0.6180339) % 1) + 1) % 1;
        const m = st[sIdx];
        const p = [
          m.mouth[0] + m.axis[0] * life * 5 + Math.sin(i * 12.9 + t * 0.7) * life * 1.4,
          m.mouth[1] + m.axis[1] * life * 5 + life * life * 2.5,
          m.mouth[2] + m.axis[2] * life * 5 + Math.cos(i * 7.3 + t * 0.6) * life * 1.4,
        ];
        this.modelPoint(B_CHEST, p, _va);
        this.emberPos[i * 3] = _va.x;
        this.emberPos[i * 3 + 1] = _va.y;
        this.emberPos[i * 3 + 2] = _va.z;
      }
      (this.embers.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** A flat tint over the stone (a wind-up's swell), 0..1. */
  tint(r: number, g: number, bl: number, a: number) {
    this.mat.userData.flash.value.set(r, g, bl, a);
  }

  dispose() {
    this.mat.dispose();
    this.arcMat.dispose();
    for (const a of this.arcs) a.mesh.geometry.dispose();
    for (const g of this.glows) g.material.dispose();
    this.embers.geometry.dispose();
    (this.embers.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}

// ===== Sable ===================================================================================================
let sbModel: SableModel | null = null;
export const sableModel = () => (sbModel ??= buildSable());

/** What her view reads each frame (from her EnemyState and her act). */
export interface SableFrame {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Ground speed and vertical speed (m/s), from her motion. */
  speed: number;
  vy: number;
  act: string;
  phase: string;
  attack: string;
  /** 0..1 through the current phase. */
  k: number;
  mode: string;
  modeT: number;
}

const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** ch1-polish: the strength of Sable's silhouette light. */
export const SABLE_RIM = 0.95;

export class SableView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly mat: EnemyMaterial;
  private b: Record<string, THREE.Bone> = {};
  private phase = 0;
  private t = 0;
  private air = 0;
  private lean = 0;
  private guard = 0;
  private gone = 0;
  private wall = 0;
  private slide = 0;
  private flash = 0;

  constructor() {
    const m = sableModel();
    this.mat = createEnemyMaterial();
    applyPalette(this.mat, SABLE_PALETTE);
    // ch1-polish: a violet light round her silhouette, so her shape reads against the stone
    this.mat.userData.rim.value.set(0.78, 0.6, 1, SABLE_RIM);
    const { bones, inv } = bonesOf(m.bones);
    for (const bn of bones) {
      bn.rotation.order = 'YXZ';
      this.b[bn.name] = bn;
    }
    this.mesh = new THREE.SkinnedMesh(m.geometry, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.add(bones[0]);
    this.mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    this.group.add(this.mesh);
  }

  update(f: SableFrame, dt: number, calm: boolean) {
    const b = this.b;
    this.t += dt;
    this.group.position.set(f.x, f.y, f.z);
    this.group.rotation.set(0, f.yaw, 0);
    const sp = clamp(f.speed / 11, 0, 1.4);
    const moving = clamp(f.speed / 1.2, 0, 1);
    const act = f.act;
    const airT = act === 'jump' || (Math.abs(f.vy) > 2.4 && act !== 'wall') ? 1 : 0;
    this.air = damp(this.air, airT, 10, dt);
    this.wall = damp(this.wall, act === 'wall' ? 1 : 0, 9, dt);
    this.slide = damp(
      this.slide,
      act === 'slide' || (f.phase === 'attack' && f.attack === 'sweep') ? 1 : 0,
      12,
      dt,
    );
    this.phase += dt * (4.2 + f.speed * 0.62);
    const fighting = f.mode === 'fight' || f.mode === 'intro';
    this.guard = damp(this.guard, fighting && f.phase !== 'stagger' ? 1 : 0, 8, dt);
    this.lean = damp(this.lean, 0.12 * moving + sp * 0.32, 6, dt);
    const ground = 1 - this.air;
    const rise = clamp(f.vy / 8, 0, 1) * this.air,
      fall = clamp(-f.vy / 12, 0, 1) * this.air;
    const breath = Math.sin(this.t * 1.6) * (1 - moving) * ground;
    const sl = this.slide;
    // ---- the body ----
    const crouch = this.guard * 0.07 + (f.phase === 'windup' ? 0.12 * smooth(f.k * 2) : 0);
    b.hips.position.y = 0.97 - crouch - sl * 0.5 + Math.abs(Math.sin(this.phase)) * 0.045 * sp * ground;
    b.hips.rotation.set(
      -this.lean * 0.6 + sl * 0.7 - crouch,
      Math.sin(this.phase) * 0.14 * ground * moving,
      this.wall * 0.4,
    );
    b.chest.rotation.set(
      -this.lean * 0.6 + breath * 0.012 + crouch * 0.6,
      -Math.sin(this.phase) * 0.2 * ground * moving,
      0,
    );
    b.head.rotation.set(this.lean * 0.8, 0, 0);
    // legs: the run cycle, a guard stance, the air
    for (const [sd, sx] of [
      ['R', 1],
      ['L', -1],
    ] as const) {
      const ph = this.phase + (sx > 0 ? 0 : Math.PI);
      const sw = Math.sin(ph);
      const lead = sx > 0 ? 1 : 0;
      const run = sw * (0.45 + sp * 0.55) * moving;
      const stance = this.guard * (1 - moving) * (lead ? 0.35 : -0.25);
      const airT2 = rise * (lead ? 1.2 : -0.3) + fall * (lead ? 0.3 : -0.45);
      b['thigh' + sd].rotation.set(
        (run * ground + airT2 + stance) * (1 - sl) + sl * (lead ? 1.45 : 0.85),
        0,
        sx * 0.06 * this.guard,
      );
      const knee =
        (0.25 * moving + Math.max(0, -Math.cos(ph)) * (0.9 + sp * 0.9) * moving + crouch * 3) * ground +
        rise * (lead ? 1.4 : 0.8) +
        fall * 0.5;
      b['shin' + sd].rotation.set(-knee * (1 - sl) - sl * (lead ? 0.1 : 1.1), 0, 0);
    }
    // arms: pumping on the run, the blade held in her guard, the attacks acted
    const pump = Math.sin(this.phase + Math.PI) * (0.5 + sp * 0.6) * moving * ground;
    let uR = pump * (1 - this.guard),
      zR = 0.15,
      fR = (0.9 + sp * 0.5) * moving * ground + 0.2,
      hR = 0.2;
    let uL = -pump * (1 - this.guard),
      zL = -0.15;
    const fL = fR;
    // guard: the sabre low and forward, the off hand back
    if (this.guard > 0.01) {
      const g = this.guard;
      uR += (-0.75 - uR) * g;
      zR += (0.25 - zR) * g;
      fR += (0.7 - fR) * g;
      hR += (1.15 - hR) * g;
      uL += (0.35 - uL) * g;
      zL += (-0.5 - zL) * g;
    }
    const k = f.k;
    if (f.phase === 'windup' || f.phase === 'attack') {
      const strike = f.phase === 'attack' ? smooth(k * 2.5) : 0;
      const coil = f.phase === 'windup' ? smooth(k * 1.6) : 1 - strike;
      switch (f.attack) {
        case 'dash':
        case 'riposte':
        case 'counter':
          // blade drawn back along the line, then driven through
          uR = 0.9 * coil - 1.5 * strike;
          zR = 0.6 * coil + 0.1;
          fR = 0.5 * coil + 0.1;
          hR = 1.5;
          uL = -0.6 * coil + 0.4 * strike;
          zL = -0.7;
          break;
        case 'flurry':
        case 'flurry2':
        case 'flurry3': {
          // cuts across, alternating
          const dir = f.attack === 'flurry2' ? -1 : 1;
          uR = -1.2;
          zR = dir * (1.1 * coil - 1.0 * strike) + 0.1;
          fR = 0.4;
          hR = 1.4;
          zL = -0.6;
          break;
        }
        case 'leap':
          // crouched, then the blade overhead coming down
          uR = f.phase === 'windup' ? 0.6 : -2.6 + 2.2 * strike;
          zR = 0.2;
          fR = 0.3;
          hR = 1.5;
          uL = f.phase === 'windup' ? -0.5 : -2.0;
          zL = -0.3;
          break;
        case 'sweep':
          uR = 0.6;
          zR = 0.9;
          hR = 1.2;
          uL = -0.4;
          zL = -1.0;
          break;
      }
    }
    if (act === 'cut') {
      const c = Math.sin(clamp(f.modeT / 0.5, 0, 1) * Math.PI);
      uR = -1.2;
      zR = 1.3 - 2.2 * c;
      hR = 1.4;
    }
    if (f.mode === 'yield') {
      uR = 0.1;
      zR = 0.2;
      fR = 0.2;
      hR = 0.1;
      b.head.rotation.x += 0.25;
    }
    if (f.phase === 'stagger') {
      b.chest.rotation.x -= 0.4;
      uR = -0.5;
      zR = 0.9;
      uL = -0.5;
      zL = -0.9;
    }
    // airborne: arms up and out
    uR -= (rise * 1.4 + fall * 1.8) * (1 - this.guard * 0.5);
    uL -= rise * 1.4 + fall * 1.8;
    zR += fall * 0.6;
    zL -= fall * 0.6;
    b.armUR.rotation.set(-uR, 0, zR);
    b.armFR.rotation.set(-fR, 0, 0);
    b.handR.rotation.set(-hR, 0, 0);
    b.armUL.rotation.set(-uL, 0, zL);
    b.armFL.rotation.set(-fL, 0, 0);
    // the coat streams behind with speed, flutters, lifts in a fall
    const stream = clamp(sp * 1.3, 0, 1);
    for (const [n, i] of [
      ['tailL', 0],
      ['tailR', 1],
    ] as const) {
      const kick = Math.sin(this.phase + i * Math.PI) * 0.16 * sp * ground;
      const flut = calm ? 0 : Math.sin(this.t * 7.5 + i * 2.1) * 0.06 * sp;
      b[n + '1'].rotation.set(
        // (a positive turn about X swings a hanging part forward: the coat streams back, so negative)
        -(0.15 + stream * 0.75 + fall * 0.9 - rise * 0.3 + kick + flut + sl * 0.5),
        0,
        (i ? 1 : -1) * (0.05 + fall * 0.2),
      );
      b[n + '2'].rotation.set(-(0.1 + stream * 0.4 + fall * 0.5 + flut * 1.5), 0, 0);
    }
    for (const [n, sx] of [
      ['flapL', -1],
      ['flapR', 1],
    ] as const)
      b[n].rotation.set(
        -0.08 * stream + Math.sin(this.phase + (sx > 0 ? 0 : Math.PI)) * 0.25 * sp * ground,
        0,
        sx * (0.05 + 0.1 * sp),
      );
    b.mantle.rotation.set(-(0.2 * stream + fall * 0.4), 0, -0.05 - 0.1 * stream);
    b.braid.rotation.set(-(0.1 + stream * 0.6 + fall * 0.8), 0, calm ? 0 : Math.sin(this.t * 2.1) * 0.1);
    b.braid2.rotation.set(-(0.15 + stream * 0.3), 0, 0);
    // leaving: a flash of the Still's light and she is gone
    const leaving = f.mode === 'leaving' || f.act === 'shift';
    this.gone = leaving ? Math.min(1, this.gone + dt / 0.5) : Math.max(0, this.gone - dt * 4);
    const sc = 1 - smooth(this.gone);
    this.group.scale.set(1 + this.gone * 0.3, Math.max(0.001, sc), 1 + this.gone * 0.3);
    // a wind-up warms her blade's light and her outline: eased, never a strobe
    const want = f.phase === 'windup' ? 0.35 + 0.45 * smooth(k) : 0;
    this.flash = damp(this.flash, want, 14, dt);
    this.mat.userData.flash.value.set(0.82, 0.62, 1, (calm ? 0.5 : 1) * this.flash * 0.22);
    this.mat.userData.glowK.value = 1 + this.flash * 1.2;
  }

  dispose() {
    this.mat.dispose();
    this.group.removeFromParent();
  }
}

// ===== the crown's bells ======================================================================================
let bellGeo: THREE.BufferGeometry | null = null;
function bellGeometry() {
  if (bellGeo) return bellGeo;
  const b = new PartBuilder()
    .add(
      lathe(
        [
          [0.05, -1.5],
          [1.35, -1.45],
          [1.25, -1.1],
          [0.95, -0.3],
          [0.85, 0.6],
          [0.6, 1.0],
          [0.15, 1.1],
          [0, 1.1],
        ],
        10,
      ),
      null,
      0xb5823f,
      { tone: 'trim' },
    )
    .add(
      lathe(
        [
          [1.38, -1.5],
          [1.4, -1.32],
        ],
        10,
      ),
      null,
      0x3a2f2a,
      { tone: 'glove', noInk: true },
    )
    .add(
      lathe(
        [
          [0.25, 1.1],
          [0.25, 1.6],
        ],
        6,
      ),
      null,
      0x3a2f2a,
      { tone: 'glove' },
    );
  bellGeo = b.build(0.035);
  return bellGeo;
}

/** One bell over a bell frame: it falls when its rope is cut and is hauled back up later. */
export class BellView {
  readonly group = new THREE.Group();
  private drop = 0;
  private landed = false;
  constructor(mat: THREE.Material) {
    const m = new THREE.Mesh(bellGeometry(), mat);
    m.castShadow = true;
    this.group.add(m);
  }
  /** Hanging at (x, y, z) (its middle); `cut`: its rope is cut and it drops `drop` metres. True the frame it lands. */
  update(x: number, y: number, z: number, cut: boolean, dt: number, drop: number): boolean {
    let land = false;
    if (cut) {
      this.drop = Math.min(1, this.drop + dt / 0.6);
      if (this.drop >= 1 && !this.landed) {
        this.landed = true;
        land = true;
      }
    } else {
      this.drop = Math.max(0, this.drop - dt / 1.6);
      if (this.drop <= 0) this.landed = false;
    }
    const fallK = cut ? this.drop * this.drop : smooth(this.drop);
    this.group.position.set(x, y - drop * fallK, z);
    this.group.rotation.set(0, 0, cut ? 0.12 * this.drop : 0);
    return land;
  }
}

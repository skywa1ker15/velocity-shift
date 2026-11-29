/**
 * Frozen stallholders (owner: Chapter 1 combat polish; 1-5 Market of Echoes): the figure caught
 * mid-step inside a stasis shell, and its release when the shell is cut.
 *
 * The level kit lays the figure out as still decoration (levels/kit/bazaar.ts frozenHolder); the
 * level view leaves those parts to this view (fx/hazardKinds.ts holderFigures), which draws the same
 * figure as a few jointed, inked parts so it can move:
 *
 *   frozen   exactly the kit's pose: one foot lifted mid-step, leaning after a jar it dropped, the
 *            jar hanging in the air before it, all of it tinted with the shell's stasis light
 *   release  (1.6 s, from the moment the shell breaks) a shiver as the stasis lets go and the tint
 *            drains, the lifted foot comes down and the jar drops and lands, the body straightens,
 *            and it turns to the runner with a small bow; then it stands, breathing
 *
 * Presentation only: it reads which breakables the bus reports destroyed. One draw call per figure
 * (three in a zone). Motion is a fixed function of the time since release (no randomness), and with
 * Reduce Motion the shiver is left out.
 */
import * as THREE from 'three';
import type { PresentationCtx } from '../../core/presentation';
import type { LevelData } from '../../levels/types';
import { holderFigures, type HolderFigure } from '../../fx/hazardKinds';
import { PartBuilder, xf } from '../../render/ink';
import { createEnemyMaterial, applyPalette, type EnemyMaterial } from './enemyMaterial';

/** Seconds the release takes. */
export const RELEASE_TIME = 1.6;

// the figure's colours: dark trousers, a teal shirt, a cream apron, a warm face, a glazed jar
const TROUSERS = 0x2c2a33;
const SHIRT = 0x2f8a86;
const APRON = 0xe8dcc0;
const SKIN = 0xd9a27a;
const JAR = 0x7fc4d8;
const STASIS = 0x9fd8ff;

/** Joints of the figure (each a group): hips, each leg from the hip, the body from the waist, the arms, the head, the jar. */
interface Figure {
  def: HolderFigure;
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  body: THREE.Object3D;
  arms: THREE.Object3D;
  head: THREE.Object3D;
  jar: THREE.Object3D;
  mat: EnemyMaterial;
  /** Seconds since the shell broke (-1: still frozen). */
  t: number;
}

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a));

export class HolderViews {
  private figures: Figure[] = [];
  private readonly group = new THREE.Group();
  private off: (() => void) | null = null;
  private geos: THREE.BufferGeometry[] = [];
  readonly dbg = { figures: 0, freed: 0, t: [] as number[] };

  constructor(private readonly ctx: PresentationCtx) {
    this.group.name = 'holders';
  }

  level(data: LevelData) {
    this.clear();
    const list = holderFigures(data);
    if (!list.length) return;
    this.ctx.scene.add(this.group);
    for (const h of list) this.figures.push(this.build(h));
    this.dbg.figures = this.figures.length;
    this.off = this.ctx.bus.on('destroy', (e) => {
      const f = this.figures.find((q) => q.def.index === e.index);
      if (f && f.t < 0) {
        f.t = 0;
        this.dbg.freed++;
      }
    });
  }

  clear() {
    this.off?.();
    this.off = null;
    for (const f of this.figures) f.mat.dispose();
    for (const g of this.geos) g.dispose();
    this.geos.length = 0;
    this.figures.length = 0;
    this.group.clear();
    this.group.removeFromParent();
    this.dbg.figures = this.dbg.freed = 0;
    this.dbg.t.length = 0;
  }

  frame(dt: number) {
    if (!this.figures.length) return;
    const calm = !this.ctx.motion().screenFx;
    this.dbg.t.length = 0;
    for (const f of this.figures) {
      if (f.t >= 0 && dt > 0) f.t += dt;
      this.pose(f, calm);
      this.dbg.t.push(Math.round(f.t * 100) / 100);
    }
  }

  // ----- the figure -------------------------------------------------------------------------------
  private part(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number, mat: EnemyMaterial, ink = 0.03) {
    const b = new PartBuilder();
    b.add(geo, m, color);
    const g = b.build(ink);
    this.geos.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    return mesh;
  }

  private build(h: HolderFigure): Figure {
    const mat = createEnemyMaterial();
    applyPalette(mat, { plate: SHIRT, trim: APRON, dark: TROUSERS, light: STASIS, stone: STASIS });
    const root = new THREE.Group();
    root.position.set(h.x, h.y, h.z);
    root.rotation.y = h.yaw;
    // legs hang from hip joints 0.9 m up
    const hip = (x: number, z: number) => {
      const j = new THREE.Group();
      j.position.set(x, 0.9, z);
      j.add(this.part(new THREE.BoxGeometry(0.22, 0.9, 0.22), xf(0, -0.45, 0), TROUSERS, mat));
      root.add(j);
      return j;
    };
    const legL = hip(-0.15, 0);
    const legR = hip(0.15, 0.15);
    // the body from the waist (0.9 m): shirt, apron, the arms (one slab, as the kit has it), the head
    const body = new THREE.Group();
    body.position.set(0, 0.9, 0.05);
    body.add(this.part(new THREE.BoxGeometry(0.55, 0.75, 0.32), xf(0, 0.35, 0), SHIRT, mat));
    body.add(this.part(new THREE.BoxGeometry(0.5, 0.6, 0.05), xf(0, 0.15, 0.16), APRON, mat, 0.02));
    const arms = new THREE.Group();
    arms.position.set(0, 0.62, 0.0);
    arms.add(this.part(new THREE.BoxGeometry(0.6, 0.12, 0.5), xf(0, -0.08, 0.32), SHIRT, mat));
    body.add(arms);
    const head = new THREE.Group();
    head.position.set(0, 0.82, 0.04);
    head.add(
      this.part(new THREE.SphereGeometry(0.17, 12, 9), xf(0, 0.13, 0, 0, 0, 0, 0.94, 1.06, 0.94), SKIN, mat),
    );
    body.add(head);
    root.add(body);
    const jar = new THREE.Group();
    jar.add(
      this.part(new THREE.SphereGeometry(0.17, 10, 8), xf(0, 0, 0, 0, 0, 0, 0.88, 1.12, 0.88), JAR, mat),
    );
    root.add(jar);
    this.group.add(root);
    const f: Figure = { def: h, root, legL, legR, body, arms, head, jar, mat, t: -1 };
    this.pose(f, true);
    return f;
  }

  /** Pose for the time since release (frozen before it). */
  private pose(f: Figure, calm: boolean) {
    const t = Math.max(0, f.t);
    const freed = f.t >= 0;
    // stasis tint: full while frozen, draining over the first half second
    const tint = freed ? 1 - span(t, 0, 0.55) : 1;
    f.mat.userData.stone.value = 0.55 * tint;
    // a shiver as the stasis lets go (left out with Reduce Motion)
    const shiver = freed && !calm ? Math.sin(t * 70) * 0.025 * (1 - span(t, 0, 0.3)) : 0;
    // the lifted foot comes down; the lean straightens; the arms drop
    const down = span(t, 0.2, 0.7);
    f.legR.rotation.x = 0.3 * (1 - down);
    f.legL.rotation.x = 0;
    const lean = 0.15 * (1 - span(t, 0.25, 0.85));
    // the small bow: down and back up
    const bow = freed ? 0.32 * Math.sin(Math.PI * span(t, 0.95, RELEASE_TIME)) : 0;
    f.body.rotation.x = lean + bow + shiver;
    f.body.rotation.z = shiver * 0.6;
    // (reaching after the jar, then dropped to its sides, then lifted a little as it bows)
    const drop = span(t, 0.2, 0.75);
    f.arms.rotation.x = 0.5 + 0.4 * drop - (freed ? 0.3 * span(t, 0.75, 1.1) : 0);
    // it looks round toward the eye once it stands (the head turns, the body follows a little)
    const look = span(t, 0.8, 1.2);
    if (look > 0) {
      const eye = this.ctx.eye;
      const want = Math.atan2(eye.x - f.def.x, eye.z - f.def.z) - f.def.yaw;
      const d = Math.atan2(Math.sin(want), Math.cos(want));
      f.root.rotation.y = f.def.yaw + d * 0.35 * look;
      f.head.rotation.y = d * 0.4 * look;
    } else {
      f.root.rotation.y = f.def.yaw;
      f.head.rotation.y = 0;
    }
    // breathing, once it stands (slow and small: it never strobes)
    const breath = t > RELEASE_TIME ? Math.sin((t - RELEASE_TIME) * 2.2) * 0.012 : 0;
    f.body.scale.set(1, 1 + breath, 1);
    // the jar: hangs where it was dropped, then falls and lands by its feet
    const fall = span(t, 0.15, 0.5);
    const fallY = 0.9 - 0.73 * (fall * fall);
    f.jar.position.set(0, freed ? fallY : 0.9, 0.9);
    f.jar.rotation.z = freed ? 0.6 * span(t, 0.45, 0.7) : 0;
  }
}

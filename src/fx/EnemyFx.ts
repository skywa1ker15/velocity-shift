/**
 * Enemy feedback: everything round an enemy that is not the figure itself.
 *
 *   tells      the ground marker of a wind-up's reach (EnemyMarks) and, when the attacker is out
 *              of view, a chevron on the edge of the screen pointing at it (ScreenMarks)
 *   hits       sparks and drawn marks where a blow reaches an enemy, different for each weapon
 *              and different again when the shield or armour took it
 *   moments    waking, footfalls, the alert, an attack let go, a shield torn off, a defeat
 *   the runner a mark showing where a blow came from, a soft edge to the frame and a short camera
 *              reaction when Integrity is lost
 *
 * Sprites and sparks go through the game's shared effects kit (one pool, one set of comfort
 * rules); sounds through the audio engine. Both are found through their hubs and both may be
 * absent (tests, or before the first click): everything here then simply does less.
 *
 * Reduce Motion ("calm"): no camera reaction, no burst or focus-line sprites, fewer sparks, and
 * the screen marks fade in and out gently at constant size. Nothing blinks in either mode: marks
 * rise and fall on eased curves, and the wind-up marker only ever fills.
 */
import * as THREE from 'three';
import { audioHub, type AudioEngine } from '../audio/AudioEngine';
import type { AttackReach, WeaponId } from '../campaign/contract';
import type { KindSpec } from '../character/enemies/spec';
import { nearness } from '../character/enemies/spec';
import { clamp, clamp01, smoothstep } from '../core/math';
import type { PresentationCtx } from '../core/presentation';
import { EnemyMarks } from './EnemyMarks';
import { Sprite } from './Fx';
import { fxHub, type FxKit } from './FxKit';
import { edgeMark, ringMark, ScreenMarks, ScreenShape, type EdgeMark } from './ScreenMarks';

const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(0xffffff);
const STEEL = new THREE.Color(0xcfe6ff);
const HURT = new THREE.Color(0xff3b30);
/** ch1-polish: dust from a break is never thrown closer to the eye than this (m, times its size). */
export const DUST_CLEAR = 1.6;
const _push = new THREE.Vector3();
/** `at`, or (when nearer the eye than `r`) the point `r` from the eye along the line through it, in `out`. */
export function clearOfEye(
  at: THREE.Vector3,
  eye: THREE.Vector3,
  r: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const d = at.distanceTo(eye);
  if (d >= r) return at;
  if (d < 1e-3) return out.copy(eye).setY(eye.y + r);
  return out
    .copy(at)
    .sub(eye)
    .multiplyScalar(r / d)
    .add(eye);
}
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _w = new THREE.Vector3();
const _c = new THREE.Color();
const _e: EdgeMark = { on: false, x: 0, y: 0, angle: 0 };

/** The tell an enemy view carries: where its marker lies and how far it has faded in. */
export class Tell {
  alpha = 0;
  fill = 0;
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  reach: AttackReach | null = null;
  /** The edge-of-view marker's own fade. */
  edge = 0;
  reset() {
    this.alpha = this.fill = this.edge = 0;
    this.reach = null;
  }
}

interface HurtCue {
  rel: number;
  t: number;
  dur: number;
  heavy: boolean;
  aimed: boolean;
}

export interface EnemyFxDebug {
  marks: number;
  screen: number;
  hurt: number;
  vignette: number;
  calm: boolean;
  counts: Record<string, number>;
}

export class EnemyFx {
  readonly marks = new EnemyMarks();
  readonly screen = new ScreenMarks();
  private hurts: HurtCue[] = [];
  private vignette = 0;
  private glint = { t: 1, x: 0, y: 0, col: new THREE.Color() };
  private lastLand = -9;
  private clock = 0;
  private mounted = false;
  /** How many of each moment have been shown (tests). */
  readonly counts: Record<string, number> = {};

  constructor(private ctx: PresentationCtx) {}

  private get kit(): FxKit | null {
    return fxHub.kit;
  }
  private get audio(): AudioEngine | null {
    return audioHub.engine;
  }
  /** Reduce Motion (or motion turned right down). */
  get calm(): boolean {
    return !this.ctx.motion().screenFx;
  }

  /** Something is still on screen or still fading (so frames must keep coming). */
  get busy(): boolean {
    return (
      this.hurts.length > 0 ||
      this.vignette > 0 ||
      this.glint.t < 1 ||
      this.marks.count > 0 ||
      this.screen.count > 0
    );
  }

  /** Put the two marker meshes in the scenes (once something needs them). */
  mount() {
    if (this.mounted) return;
    this.mounted = true;
    this.ctx.scene.add(this.marks.mesh);
    this.ctx.viewScene.add(this.screen.mesh);
  }
  unmount() {
    if (!this.mounted) return;
    this.mounted = false;
    this.marks.mesh.removeFromParent();
    this.screen.mesh.removeFromParent();
    this.marks.begin();
    this.marks.end();
    this.screen.begin(1);
    this.screen.end();
    this.hurts.length = 0;
    this.vignette = 0;
    this.glint.t = 1;
  }

  private note(what: string) {
    this.counts[what] = (this.counts[what] ?? 0) + 1;
  }

  /** How close and on which side a world point is heard. */
  private hear(at: THREE.Vector3, out: { near: number; pan: number }) {
    const cam = this.ctx.camera;
    _w.copy(at).applyMatrix4(cam.matrixWorldInverse);
    const d = _w.length();
    out.near = nearness(d);
    out.pan = clamp(_w.x / Math.max(1.5, d), -1, 1);
    return out;
  }
  private ear = { near: 0, pan: 0 };

  // ===== moments ==================================================================================

  wake(at: THREE.Vector3, eye: THREE.Vector3, spec: KindSpec, light: THREE.Color) {
    this.note('wake');
    const e = this.hear(at, this.ear);
    this.audio?.enemyWake(spec.weight, e.near, e.pan);
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    const calm = this.calm;
    // the stone lets go: cracks across the floor, dust off the shoulders, chips falling, the eye lit
    kit.stickers.spawn(at, kit.dust, {
      sprite: Sprite.crack,
      size: 1.3 + 1.2 * spec.weight,
      grow: 1.25,
      life: 0.9,
      normal: UP,
      rot: kit.next() * 6.283,
    });
    _p.copy(at).setY(at.y + spec.chest);
    kit.puffs(_p, calm ? 3 : 5 + Math.round(3 * spec.weight), 1.5 + spec.weight, 0.4 + 0.3 * spec.weight);
    const chips = kit.some(calm ? 3 : 7, 0.4);
    for (let i = 0; i < chips; i++) {
      const a = (i / chips) * 6.283 + kit.next();
      _q.set(Math.cos(a) * (1 + kit.next()), 1.2 + 1.6 * kit.next(), Math.sin(a) * (1 + kit.next()));
      _w.copy(at).setY(at.y + spec.height * (0.55 + 0.4 * kit.next()));
      kit.stickers.spawn(_w, kit.dust, {
        sprite: i % 2 ? Sprite.fleck : Sprite.chunk,
        size: 0.12 + 0.1 * kit.next(),
        life: 0.55 + 0.25 * kit.next(),
        vel: _q,
        gravity: 9,
        drag: 0.6,
        rot: a,
        spin: (kit.next() - 0.5) * 10,
      });
    }
    kit.stickers.spawn(eye, light, { sprite: Sprite.glint, size: 0.5, grow: 1.6, life: 0.4, delay: 0.12 });
  }

  step(at: THREE.Vector3, spec: KindSpec) {
    const e = this.hear(at, this.ear);
    if (e.near <= 0.01) return;
    this.note('step');
    this.audio?.enemyStep(spec.weight, e.near, e.pan);
    const kit = this.kit;
    // only the heavy ones raise dust
    if (kit && spec.weight > 0.6 && e.near > 0.12) {
      _q.set(0, 0.5, 0);
      kit.stickers.spawn(at, kit.dust, {
        sprite: Sprite.puff,
        frames: 4,
        size: 0.42,
        grow: 1.8,
        life: 0.34,
        vel: _q,
        drag: 3,
        rot: kit.next() * 6.283,
      });
    }
  }

  alert(head: THREE.Vector3, spec: KindSpec, light: THREE.Color) {
    this.note('alert');
    const e = this.hear(head, this.ear);
    this.audio?.enemyAlert(spec.weight, e.near, e.pan);
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    // three action lines over the head
    for (let i = -1; i <= 1; i++) {
      _p.copy(head).setY(head.y + 0.42);
      _q.set(0, 0.5, 0);
      kit.stickers.spawn(_p, light, {
        sprite: Sprite.tick,
        size: 0.34,
        grow: 1.2,
        life: 0.42,
        rot: Math.PI / 2 - i * 0.5,
        vel: _q,
        drag: 3,
        delay: (i + 1) * 0.03,
      });
    }
  }

  /** The warning sound of a wind-up (the marker itself follows the enemy's state: see `tell`). */
  tellSound(at: THREE.Vector3, attack: string) {
    this.note('tell');
    const e = this.hear(at, this.ear);
    this.audio?.enemyTell(attack, e.near, e.pan);
  }

  attack(at: THREE.Vector3, yaw: number, attack: string, spec: KindSpec, light: THREE.Color) {
    this.note('attack');
    const e = this.hear(at, this.ear);
    this.audio?.enemyAttack(attack, e.near, e.pan);
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    _q.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _p.copy(at).setY(at.y + spec.chest * 0.8);
    if (spec.weight > 0.6) {
      // a heavy shove: dust thrown ahead of it
      kit.puffs(_p.setY(at.y + 0.2), this.calm ? 2 : 4, 2.4, 0.5, _q);
    } else {
      // speed lines left behind along the line of the lunge
      kit.stickers.spawn(_p, light, {
        sprite: Sprite.speed,
        size: Math.min(1.1, kit.eyeDist(_p) * 0.16),
        grow: 1.4,
        life: 0.22,
        rot: kit.screenRot(_q),
        stretch: 1.5,
        alpha: 0.7,
      });
    }
  }

  /**
   * A blow reached an enemy. `dir`: the blow's travel (unit, may be zero). Landed hits throw
   * stone chips and a mark in the weapon's own hand; blocked ones ring off plate.
   */
  hit(
    at: THREE.Vector3,
    dir: THREE.Vector3,
    by: WeaponId | 'env' | 'body',
    blocked: boolean,
    light: THREE.Color,
  ) {
    this.note(blocked ? 'block' : 'hit');
    const e = this.hear(at, this.ear);
    this.audio?.enemyHit(by, blocked, e.near, e.pan);
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    const calm = this.calm;
    const d = kit.eyeDist(at);
    const fit = (s: number) => Math.min(s, Math.max(0.2, d * 0.22));
    const n = (k: number) => kit.count(calm ? k * 0.4 : k);
    if (dir.lengthSq() < 1e-6) dir.copy(kit.camera.getWorldDirection(_w));
    if (blocked) {
      // plate holds: a hexagon stamps where it struck, sparks skid back off it
      kit.stickers.spawn(at, STEEL, { sprite: Sprite.hex, size: fit(0.9), grow: 1.5, life: 0.26 });
      _q.copy(dir).multiplyScalar(-1).addScaledVector(UP, 0.35);
      kit.sparks.emit(at, _q, n(12), STEEL, { speed: 6, spread: 1.1, life: 0.28, size: 0.045, gravity: 12 });
      for (let i = -1; i <= 1; i++)
        kit.stickers.spawn(at, WHITE, {
          sprite: Sprite.tick,
          size: fit(0.3),
          life: 0.18,
          rot: kit.screenRot(_q) + i * 0.6,
          vel: _w.copy(_q).multiplyScalar(2),
          drag: 4,
        });
      return;
    }
    // every landed blow: a small impact, sparks in the enemy's light, chips of stone along the blow
    if (!calm)
      kit.stickers.spawn(at, WHITE, {
        sprite: Sprite.star,
        frames: 4,
        size: fit(0.55),
        grow: 1.5,
        life: 0.2,
      });
    _c.copy(light).lerp(WHITE, 0.35);
    kit.sparks.emit(at, dir, n(10), _c, { speed: 5, spread: 0.9, life: 0.3, size: 0.05, gravity: 10 });
    const chips = n(by === 'breaker' ? 6 : 3);
    for (let i = 0; i < chips; i++) {
      const r = kit.next();
      _q.copy(dir)
        .multiplyScalar(2 + 3 * r)
        .addScaledVector(UP, 1.5 + 2 * kit.next());
      _q.x += (kit.next() - 0.5) * 2.4;
      _q.z += (kit.next() - 0.5) * 2.4;
      kit.stickers.spawn(at, kit.dust, {
        sprite: i % 2 ? Sprite.chunk : Sprite.fleck,
        size: fit(0.13 + 0.1 * r),
        life: 0.5 + 0.2 * r,
        vel: _q,
        gravity: 11,
        drag: 0.5,
        rot: r * 6.283,
        spin: (r - 0.5) * 12,
      });
    }
    const along = kit.screenRot(dir);
    switch (by) {
      case 'fangs':
        // two short bites, crossed
        for (const k of [-0.45, 0.45])
          kit.stickers.spawn(at, WHITE, {
            sprite: Sprite.cutmark,
            size: fit(0.7),
            grow: 1.15,
            life: 0.16,
            rot: along + Math.PI / 2 + k,
            delay: k > 0 ? 0.05 : 0,
          });
        break;
      case 'caster':
        kit.stickers.spawn(at, STEEL, {
          sprite: Sprite.halo,
          frames: 2,
          size: fit(0.7),
          grow: 2,
          life: 0.26,
        });
        for (let i = 0; i < 3; i++) {
          _q.set(kit.next() - 0.5, kit.next() - 0.3, kit.next() - 0.5).multiplyScalar(3);
          kit.stickers.spawn(at, STEEL, {
            sprite: Sprite.zap,
            size: fit(0.34),
            life: 0.2,
            vel: _q,
            drag: 3,
            rot: i * 2.1,
          });
        }
        break;
      case 'breaker':
        // the floor answers: a crack and a ring of dust under the figure
        _p.copy(at).setY(at.y - 1.0);
        kit.stickers.spawn(_p, kit.dust, {
          sprite: Sprite.crack,
          size: 1.8,
          grow: 1.3,
          life: 0.7,
          normal: UP,
          rot: along,
        });
        kit.shock(_p, 1.6, kit.dust, 2);
        if (!calm)
          kit.stickers.spawn(at, WHITE, { sprite: Sprite.spikes, size: fit(1.5), grow: 1.4, life: 0.16 });
        break;
      case 'lash':
        kit.stickers.spawn(at, WHITE, {
          sprite: Sprite.streak,
          size: fit(1.5),
          life: 0.18,
          rot: along,
          stretch: 1.8,
        });
        break;
      case 'gauntlets':
        kit.stickers.spawn(at, _c, { sprite: Sprite.implode, size: fit(1.1), grow: 0.5, life: 0.16 });
        kit.stickers.spawn(at, WHITE, {
          sprite: Sprite.sunburst,
          size: fit(0.8),
          grow: 1.6,
          life: 0.2,
          delay: 0.1,
        });
        break;
      case 'line':
        kit.stickers.spawn(at, WHITE, {
          sprite: Sprite.ray,
          size: fit(1.8),
          life: 0.2,
          rot: along,
          stretch: 1.4,
        });
        kit.stickers.spawn(at, _c, { sprite: Sprite.glint, size: fit(0.5), grow: 1.5, life: 0.26 });
        break;
      case 'env':
      case 'body':
        kit.puffs(at, 3, 2, 0.4, dir);
        break;
      default:
        // the sword: one bold cut across the line of the blow
        kit.stickers.spawn(at, WHITE, {
          sprite: Sprite.cutmark,
          size: fit(1.15),
          grow: 1.2,
          life: 0.2,
          rot: along + Math.PI / 2,
        });
    }
  }

  /** A blow that staggers: a fan of spikes thrown the way the figure reels. */
  stagger(at: THREE.Vector3, dir: THREE.Vector3) {
    this.note('stagger');
    const kit = this.kit;
    if (!kit || this.calm || kit.eyeDist(at) > 40) return;
    if (dir.lengthSq() < 1e-6) return;
    kit.stickers.spawn(at, WHITE, {
      sprite: Sprite.stagger,
      size: Math.min(1.1, kit.eyeDist(at) * 0.2),
      grow: 1.3,
      life: 0.2,
      rot: kit.screenRot(dir),
    });
  }

  shieldOff(at: THREE.Vector3, light: THREE.Color) {
    this.note('guardBreak');
    const e = this.hear(at, this.ear);
    this.audio?.guardBreak(e.near, e.pan);
    this.ctx.cameraFx.beat({ stop: 0.05 });
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    const calm = this.calm;
    const d = kit.eyeDist(at);
    const fit = (s: number) => Math.min(s, Math.max(0.3, d * 0.24));
    // the guard gives: the hexagon bursts outward, plate scraps and sparks fly, the seam's light spills
    kit.stickers.spawn(at, STEEL, { sprite: Sprite.hex, size: fit(1.2), grow: 2.4, life: 0.34 });
    if (!calm) kit.stickers.spawn(at, WHITE, { sprite: Sprite.spikes, size: fit(2), grow: 1.5, life: 0.18 });
    kit.sparks.emit(at, UP, kit.count(calm ? 8 : 22), STEEL, {
      speed: 7,
      spread: 1.6,
      life: 0.45,
      size: 0.055,
    });
    kit.glints(at, calm ? 3 : 7, 2.4, fit(0.3), light, 1);
    const scraps = kit.some(calm ? 2 : 5, 0.4);
    for (let i = 0; i < scraps; i++) {
      const a = (i / scraps) * 6.283 + kit.next();
      _q.set(Math.cos(a) * 3, 2.5 + 2 * kit.next(), Math.sin(a) * 3);
      kit.stickers.spawn(at, STEEL, {
        sprite: Sprite.scrap,
        size: fit(0.26 + 0.12 * kit.next()),
        life: 0.7,
        vel: _q,
        gravity: 12,
        drag: 0.5,
        rot: a,
        spin: (kit.next() - 0.5) * 14,
      });
    }
  }

  broke(at: THREE.Vector3, ground: number, spec: KindSpec, light: THREE.Color, elite: boolean) {
    // (`at` is replaced below by a copy when it is too near the eye; the caller's vector is kept)
    this.note('death');
    const e = this.hear(at, this.ear);
    this.audio?.enemyDefeat(spec.weight, e.near, e.pan);
    if (elite || spec.weight > 0.6) this.ctx.cameraFx.beat({ stop: 0.04 });
    const kit = this.kit;
    if (!kit || e.near <= 0) return;
    const calm = this.calm;
    const big = 1 + 0.9 * spec.weight;
    // ch1-polish: a figure broken from inside it (a Crossfall) does not burst in the lens: the
    // dust and glints are thrown from a point pushed out to DUST_CLEAR from the eye
    at = clearOfEye(at, this.ctx.eye, DUST_CLEAR * big, _push);
    // its light goes out in one small burst; dust rolls off the floor; the dust hangs a moment
    if (!calm) kit.burst(at, 1.1 * big, light, false);
    kit.glints(at, calm ? 3 : 6 + (elite ? 4 : 0), 2.2, Math.min(0.34, kit.eyeDist(at) * 0.1), light, 1);
    kit.puffs(at, calm ? 3 : Math.round(5 * big), 2 + spec.weight, 0.5 * big);
    _p.copy(at).setY(ground);
    kit.shock(_p, 1.2 * big, kit.dust, 2);
    kit.stickers.spawn(at, kit.dust, {
      sprite: Sprite.settle,
      frames: 3,
      size: 1.2 * big,
      grow: 1.7,
      life: 0.9,
      alpha: 0.7,
      delay: 0.12,
      vel: _q.set(0, 0.4, 0),
      drag: 2,
    });
  }

  /** A loose piece struck the floor. */
  land(at: THREE.Vector3, size: number, spec: KindSpec) {
    // pieces land in clusters: answer the first of each and let the rest go by
    if (this.clock - this.lastLand < 0.07) return;
    this.lastLand = this.clock;
    const e = this.hear(at, this.ear);
    if (e.near <= 0.02) return;
    this.audio?.enemyStep(0.25 + 0.5 * spec.weight, e.near * 0.6, e.pan);
    const kit = this.kit;
    if (!kit || size < 0.12) return;
    _q.set(0, 0.6, 0);
    kit.stickers.spawn(at, kit.dust, {
      sprite: Sprite.puff,
      frames: 4,
      size: 0.3 + size * 0.5,
      grow: 1.8,
      life: 0.32,
      vel: _q,
      drag: 3,
      rot: kit.next() * 6.283,
    });
  }

  shed(at: THREE.Vector3) {
    this.note('shed');
    const kit = this.kit;
    if (!kit || kit.eyeDist(at) > 40) return;
    kit.puffs(at, 2, 1.2, 0.3);
  }

  // ===== the runner ===============================================================================

  /**
   * The runner lost Integrity. `from`: where the blow came from (null: unknown). `heavy`: more
   * than one pip at once, or the last one.
   */
  hurt(from: { x: number; y: number; z: number } | null, heavy: boolean) {
    this.note('hurt');
    this.mount();
    this.audio?.runnerHit(heavy);
    const calm = this.calm;
    const cam = this.ctx.camera;
    let rel = 0;
    if (from) {
      _w.set(from.x, from.y, from.z).applyMatrix4(cam.matrixWorldInverse);
      rel = Math.atan2(_w.x, -_w.z);
    }
    if (this.hurts.length >= 3) this.hurts.shift();
    this.hurts.push({ rel, t: 0, dur: calm ? 1.2 : 0.95, heavy, aimed: !!from });
    this.vignette = Math.max(this.vignette, heavy ? 1 : 0.75);
    if (calm) return;
    // a short flinch away from the blow; the aim itself never moves
    const k = heavy ? 1.4 : 1;
    const fx = this.ctx.cameraFx;
    fx.kick('nod', (Math.cos(rel) >= 0 ? 0.11 : -0.11) * k);
    if (from) fx.kick('dutch', -Math.sign(Math.sin(rel) || 1) * 0.6 * k * Math.abs(Math.sin(rel)));
    fx.kick('lurch', 0.5 * k);
    fx.shake(0.2 * k);
  }

  /** A pip came back. */
  healed() {
    this.note('heal');
    this.audio?.integrityPip();
  }

  /** A shard reached its counter: a glint there (NDC). */
  arrive(x: number, y: number, color: THREE.Color) {
    this.mount();
    this.glint.t = 0;
    this.glint.x = x;
    this.glint.y = y;
    this.glint.col.copy(color);
  }

  // ===== per frame ================================================================================

  /** Before the frame's markers are added. */
  begin(dt: number) {
    this.clock += dt;
    this.marks.begin();
    this.screen.begin(this.ctx.camera.aspect);
    for (const h of this.hurts) h.t += dt;
    while (this.hurts.length && this.hurts[0].t >= this.hurts[0].dur) this.hurts.shift();
    this.vignette = Math.max(0, this.vignette - dt / (this.calm ? 1.1 : 0.7));
    if (this.glint.t < 1) this.glint.t = Math.min(1, this.glint.t + dt / 0.45);
  }

  /**
   * One enemy's tell this frame. `winding`: it is in its wind-up (the marker follows it and
   * fills); `striking`: the attack is under way (the marker stays where the wind-up left it).
   */
  tell(
    t: Tell,
    winding: boolean,
    striking: boolean,
    p: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    reach: AttackReach | null,
    chest: THREE.Vector3,
    light: THREE.Color,
    dt: number,
  ) {
    const show = (winding || striking) && !!reach;
    if (winding && reach) {
      t.x = x;
      t.y = y;
      t.z = z;
      t.yaw = yaw;
      t.reach = reach;
      t.fill = p;
    } else if (striking) t.fill = 1;
    t.alpha = show ? Math.min(1, t.alpha + dt / 0.12) : Math.max(0, t.alpha - dt / 0.22);
    if (t.alpha > 0 && t.reach) {
      this.mount();
      const a = smoothstep(0, 1, t.alpha);
      this.marks.add(t.x, t.y, t.z, t.yaw, t.reach, t.fill, light, a * (this.calm ? 0.8 : 1));
    }
    // off screen: a chevron on the edge of the view, pointing at it; it rises with the wind-up
    const cam = this.ctx.camera;
    let want = false;
    if (winding || (striking && p < 0.5)) {
      _w.copy(chest).applyMatrix4(cam.matrixWorldInverse);
      edgeMark(_w.x, _w.y, _w.z, Math.tan((cam.fov * Math.PI) / 360), cam.aspect, _e);
      want = !_e.on;
    }
    t.edge = want ? Math.min(1, t.edge + dt / 0.14) : Math.max(0, t.edge - dt / 0.2);
    if (t.edge > 0 && want) {
      this.mount();
      const k = smoothstep(0, 1, t.edge);
      const size = this.calm ? 0.075 : 0.066 + 0.02 * (winding ? p : 1);
      this.screen.add(
        ScreenShape.chevron,
        _e.x,
        _e.y,
        size,
        size,
        _e.angle,
        light,
        k * (0.6 + 0.4 * (winding ? p : 1)),
      );
    }
  }

  /** After the frame's markers: the runner's own cues, then upload. */
  end() {
    const aspect = this.ctx.camera.aspect;
    const calm = this.calm;
    if (this.vignette > 0) {
      const v = this.vignette;
      this.screen.add(ScreenShape.vignette, 0, 0, aspect, 1, 0, HURT, v * v * (calm ? 0.22 : 0.42));
    }
    for (const h of this.hurts) {
      const u = h.t / h.dur;
      // in fast, out slowly; under Reduce Motion it neither grows nor travels
      const a = smoothstep(0, 0.12, u) * (1 - smoothstep(0.35, 1, u));
      const grow = calm ? 1 : 1 + 0.25 * (1 - smoothstep(0, 0.25, u));
      const size = (h.heavy ? 0.7 : 0.62) * grow;
      if (h.aimed) {
        ringMark(h.rel, 0.02, aspect, _e);
        this.screen.add(ScreenShape.wedge, _e.x, _e.y, size, size, _e.angle, HURT, a * (calm ? 0.7 : 0.95));
      }
    }
    if (this.glint.t < 1) {
      const u = this.glint.t;
      const s = 0.03 + 0.05 * Math.sin(clamp01(u) * Math.PI);
      this.screen.add(ScreenShape.glint, this.glint.x, this.glint.y, s, s, 0, this.glint.col, 1 - u * u);
    }
    this.marks.end();
    this.screen.end();
  }

  debug(): EnemyFxDebug {
    return {
      marks: this.marks.count,
      screen: this.screen.count,
      hurt: this.hurts.length,
      vignette: this.vignette,
      calm: this.calm,
      counts: { ...this.counts },
    };
  }

  dispose() {
    this.unmount();
    this.marks.dispose();
    this.screen.dispose();
  }
}

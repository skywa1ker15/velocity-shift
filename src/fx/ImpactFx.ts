/**
 * Impact and destruction effects: what a blow looks like where it lands, and what a breaking
 * object throws off. The world layer moves the fragments themselves; this adds only sprites,
 * particles and light.
 *
 * A blow (`hit`) is read by what was struck:
 *  - a guardian (sentinel, target) takes a directional flash along the cut, a stagger burst thrown
 *    the way the blade travelled, and, on a heavy or special hit, a ring on the ground under it;
 *  - a structure (wall, pillar, column, container) answers with weight: a wide impact, masonry;
 *  - a prop stays light: a cut mark and a small star.
 *
 * A break (`destroy`) is read by material (splinters, panes, masonry, scrap and sparks, charge),
 * by size (the big ones roll a shock across the floor, raise a sheet of dust and leave a cloud
 * that settles) and by how it was broken. An explosive group (`burst`) or charge detonates. Chain breaks
 * are budgeted: the first piece of a cascade and every fourth get a reduced effect, the rest a
 * puff and a chip, so ten pieces coming down cost about as much as two.
 */
import * as THREE from 'three';
import type { PresentationEvents } from '../core/presentation';
import { Sprite } from './Fx';
import type { FxKit, MenuBreak } from './FxKit';
import type { FormPalette } from './forms';

type Hit = PresentationEvents['hit'];
type Destroy = PresentationEvents['destroy'];
type Collapse = PresentationEvents['collapse'];

/** How big an object's destruction is drawn (burst size in metres), by kind. */
export const BURST_SIZE: Partial<Record<string, number>> = {
  wall: 3.6,
  pillar: 2.3,
  container: 2.1,
  core: 2.1,
  energy: 2.0,
  sentinel: 1.8,
  column: 1.7,
  relic: 1.8,
  seal: 1.6,
  glass: 1.5,
  crate: 1.3,
  conduit: 1.4,
  prism: 1.2,
  bloom: 1.2,
  lantern: 1.2,
};
/** How far below its centre the ground is, for the kinds that stand on it. */
const STAND: Partial<Record<string, number>> = {
  sentinel: 1.1,
  wall: 1.5,
  pillar: 1.9,
  column: 1.15,
  container: 0.6,
};

/** How much of a destruction effect to draw. */
export type Detail = 'full' | 'medium' | 'cheap' | 'none';

export const DESTRUCTION_BUDGET = {
  /** A cascade is "the same cascade" while its chain breaks come closer together than this (seconds). */
  window: 0.7,
  /** Within a cascade, every this-many-th piece gets a medium effect; the rest are cheap. */
  every: 4,
  /** Beyond these distances (metres) effects are reduced, then dropped. */
  far: 38,
  gone: 70,
  /** Sprites and particles a piece may spawn at each level (tests hold the effects to these). */
  sprites: { full: 64, medium: 6, cheap: 2, none: 0 } as Record<Detail, number>,
};

/**
 * Decide how much to draw for one break. `nth` is the piece's place in the current cascade (1 for
 * the first chain break), 0 for a break that is not part of one.
 */
export function destroyDetail(by: 'sword' | 'body' | 'chain', dist: number, nth: number): Detail {
  const B = DESTRUCTION_BUDGET;
  if (dist > B.gone) return 'none';
  if (by === 'chain') {
    if (dist > B.far) return 'cheap';
    return nth === 1 || nth % B.every === 0 ? 'medium' : 'cheap';
  }
  return dist > B.far ? 'medium' : 'full';
}

const UP = new THREE.Vector3(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);
const WOOD = new THREE.Color(0xd99a5c);
const STEEL = new THREE.Color(0xc9d2e0);
const GLASS = new THREE.Color(0xd8f4ff);
const FIRE = new THREE.Color(0xff8a3a);
const FIRE_CORE = new THREE.Color(0xfff1b0);
const SMOKE = new THREE.Color(0x2a2226);
const _c = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _n = new THREE.Vector3();
const _col = new THREE.Color();

export class ImpactFx {
  /** Seconds, advanced by the effects layer each frame (budget windows). */
  now = 0;
  private chainAt = -9;
  private chainN = 0;
  private collapseAt = -9;
  /** What the last break was given (tests). */
  lastDetail: Detail = 'none';

  constructor(private kit: FxKit) {}

  clear() {
    this.chainAt = this.collapseAt = -9;
    this.chainN = 0;
  }

  private fit(size: number, at: THREE.Vector3, share = 0.3) {
    return Math.min(size, Math.max(0.14, this.kit.eyeDist(at) * share));
  }

  // ===== a blow lands ==================================================================================
  hit(e: Hit, pal: FormPalette, accent: THREE.Color) {
    if (e.by === 'chain') return; // a chain reaction has no blow: its break is drawn by destroy()
    const kit = this.kit,
      st = kit.stickers,
      c = e.at;
    const sword = e.by === 'sword';
    const toCam = _n.copy(kit.camera.position).sub(c).normalize();
    const s = e.strength === 1 ? 0.8 : e.strength === 2 ? 1.1 : 1.35;
    if (sword) {
      // the cut itself, inked across the object: a white-hot mark and an echo in the blade's colour
      st.spawn(c, WHITE, {
        sprite: e.strength >= 2 ? Sprite.cutmark : Sprite.streak,
        size: this.fit((0.8 + e.power * 0.5) * s, c),
        stretch: e.strength >= 2 ? 2.4 : 3.6,
        life: 0.16 + (e.strength - 1) * 0.03,
        normal: toCam,
        along: e.along,
      });
      st.spawn(c, pal.body, {
        sprite: Sprite.streak,
        size: this.fit((1.1 + e.power * 0.5) * s, c),
        stretch: 3,
        life: 0.24,
        normal: toCam,
        along: e.along,
        alpha: 0.65,
      });
      if (e.strength >= 2)
        // a tone behind a heavy blow: a patch of halftone, the comic's own shading
        st.spawn(c, pal.body, {
          sprite: Sprite.halftone,
          size: this.fit(1.5 * s, c, 0.4),
          grow: 1.3,
          life: 0.22,
          alpha: 0.55,
          rot: 0.4,
        });
    }
    st.spawn(c, sword ? pal.body : kit.dust, {
      sprite: Sprite.star,
      frames: 4,
      size: this.fit(sword ? 0.7 * s : 0.6, c, 0.22),
      grow: 1.6,
      life: 0.26,
      normal: toCam,
    });
    if (e.role === 'guardian') this.guardian(e, pal, s);
    else if (e.role === 'structure') {
      // weight: a wide flat impact and masonry knocked out of the face
      st.spawn(c, kit.dust, {
        sprite: Sprite.spikes,
        size: this.fit(1.7 * s, c, 0.4),
        grow: 1.4,
        life: 0.2,
        rot: kit.next() * 3,
      });
      this.debris(c, e.mat, e.along, 2, 2.2, 0.6, accent);
    }
    if (e.bullseye) kit.glints(c, 10, 3, this.fit(0.34, c, 0.1), accent, 1);
  }

  /** A guardian is struck: a flash along the cut, a stagger burst the way it is knocked, a ground ring. */
  private guardian(e: Hit, pal: FormPalette, s: number) {
    const kit = this.kit,
      st = kit.stickers,
      c = e.at;
    const toCam = _n; // (still holds the direction to the camera)
    // the directional flash: speed lines laid along the cut, through the figure
    st.spawn(c, WHITE, {
      sprite: Sprite.speed,
      size: this.fit(1.5 * s, c, 0.42),
      stretch: 1.9,
      life: 0.15,
      normal: toCam,
      along: e.along,
    });
    // the stagger: an angular burst thrown the way the blade travelled, a little past the figure
    _p.copy(c).addScaledVector(e.along, 0.35);
    st.spawn(_p, pal.body, {
      sprite: Sprite.stagger,
      size: this.fit(1.25 * s, c, 0.36),
      grow: 1.4,
      life: 0.24,
      normal: toCam,
      along: e.along,
    });
    kit.sparks.emit(c, e.along, kit.count(8 + e.strength * 4), pal.core, {
      speed: 7,
      spread: 0.9,
      life: 0.35,
      size: 0.05,
      gravity: 6,
    });
    if (e.by === 'sword' && e.strength >= 2) {
      const drop = STAND[e.target];
      if (drop !== undefined) {
        // on the ground under it: a heavy ring, cracks, and dust rolling out
        _q.set(c.x, c.y - drop + 0.03, c.z);
        st.spawn(_q, pal.body, { sprite: Sprite.gring, size: 1.3 * s, grow: 2.3, life: 0.42, normal: UP });
        st.spawn(_q, SMOKE, {
          sprite: Sprite.crack,
          size: 1.5 * s,
          grow: 1.25,
          life: 0.7,
          normal: UP,
          rot: kit.next() * 3,
        });
        kit.shock(_q, 1.1 * s, kit.dust, 2.4, 0.05);
      } else {
        // a hanging target: the ring opens round it, facing you
        st.spawn(c, pal.body, {
          sprite: Sprite.halo,
          frames: 2,
          size: this.fit(0.8 * s, c, 0.2),
          grow: 2.6,
          life: 0.34,
          normal: toCam,
        });
      }
    }
  }

  // ===== something breaks =============================================================================
  destroy(e: Destroy, pal: FormPalette, accent: THREE.Color): Detail {
    const kit = this.kit;
    let nth = 0;
    if (e.by === 'chain') {
      if (this.now - this.chainAt > DESTRUCTION_BUDGET.window) this.chainN = 0;
      this.chainAt = this.now;
      nth = ++this.chainN;
    }
    // an opening wall is always seen, and a charge going off is never reduced to a puff
    let detail = destroyDetail(e.by, e.dist, nth);
    if (detail === 'none' && e.opensPath) detail = 'cheap';
    const explosive = ImpactFx.explosive(e);
    if (ImpactFx.charge(e) && e.dist <= DESTRUCTION_BUDGET.far) detail = 'full';
    this.lastDetail = detail;
    if (detail === 'none') return detail;
    const c = e.at;
    const spread = e.profile?.spread ?? 1.5,
      lift = e.profile?.lift ?? 0.6;
    if (detail === 'cheap') {
      // one puff of dust and a chip: enough to see it go
      _v.copy(e.along).multiplyScalar(1.2).addScaledVector(UP, 0.8);
      kit.stickers.spawn(c, kit.dust, {
        sprite: Sprite.puff,
        frames: 4,
        size: this.fit(0.6, c, 0.2),
        grow: 2,
        life: 0.4,
        vel: _v,
        drag: 3,
        rot: kit.next() * 6.283,
      });
      this.debris(c, e.mat, e.along, 1, spread, lift, accent);
      return detail;
    }
    const sword = e.by === 'sword';
    const big = BURST_SIZE[e.kind] ?? (e.role === 'structure' ? 2 : e.role === 'guardian' ? 1.6 : 1.1);
    if (detail === 'medium') {
      if (explosive) kit.burst(c, big, FIRE, false);
      else if (big >= 2) kit.burst(c, big * 0.7, e.mat === 'metal' ? WHITE : accent, false);
      else
        kit.stickers.spawn(c, kit.dust, {
          sprite: Sprite.star,
          frames: 4,
          size: this.fit(0.6, c, 0.2),
          grow: 1.6,
          life: 0.26,
        });
      kit.puffs(c, 1, 2.2, 0.45);
      this.debris(c, e.mat, e.along, 2, spread, lift, accent);
      if (e.opensPath) kit.shock(_p.set(c.x, c.y - 1.5, c.z), big * 0.9, kit.dust);
      return detail;
    }
    // ----- full -----
    const toCam = _n.copy(kit.camera.position).sub(c).normalize();
    // the break itself: a cel explosion sized to the object, with what its material throws off
    if (explosive) this.detonate(c, big);
    else if (big > 0 && (sword || big >= 2)) {
      const hot = e.mat === 'metal' ? WHITE : sword ? pal.body : accent;
      kit.burst(c, sword ? big : big * 0.7, hot, big >= 2);
    }
    if (big >= 2 && !explosive) {
      // something large came down: dust rolls out along the floor, fire is thrown the way you
      // run, a sheet of dust stands up from its foot and a cloud is left to settle
      const drop = STAND[e.kind] ?? 0.5;
      _p.set(c.x, c.y - drop, c.z);
      kit.shock(_p, big * 0.9, kit.dust);
      _q.set(kit.carry.x, 0, kit.carry.z);
      if (_q.lengthSq() < 1) _q.copy(e.along);
      _q.normalize();
      kit.flames(c, _q, big >= 3 ? 8 : 5, 5 + big, big * 0.42, sword ? pal.body : accent, 0.9);
      _r.crossVectors(UP, toCam).normalize();
      this.dustSheet(_p, _r, big, e.kind === 'wall' ? 3 : 2);
      this.settle(c, big, e.kind === 'wall' ? 3 : 2);
      this.chunkTrails(c, e.mat, e.along, e.kind === 'wall' ? 6 : 4, spread, lift, accent);
    }
    if (e.kind === 'wall') {
      // a whole wall: the blast runs the width of the opening
      _r.crossVectors(UP, toCam).normalize();
      for (const k of [-1.35, 1.35]) {
        _p.copy(c)
          .addScaledVector(_r, k)
          .addScaledVector(UP, k > 0 ? 0.5 : -0.3);
        kit.burst(_p, big * 0.62, sword ? pal.body : accent, false, 0.04);
      }
      kit.puffs(c, 8, 4, 0.7);
    }
    this.material(c, e.mat, e.along, toCam, spread, lift, accent);
    if (e.kind === 'relic') {
      // the relic answers the blade: a shock ring and a fountain of gold light
      kit.stickers.spawn(c, accent, {
        sprite: Sprite.ring,
        frames: 2,
        size: 1.6,
        grow: 4,
        life: 0.6,
        normal: UP,
      });
      kit.glints(c, 14, 2.2, this.fit(0.36, c, 0.12), accent, 1);
    }
    return detail;
  }

  /** What each material throws off when it breaks. */
  private material(
    c: THREE.Vector3,
    mat: Destroy['mat'],
    along: THREE.Vector3,
    toCam: THREE.Vector3,
    spread: number,
    lift: number,
    accent: THREE.Color,
  ) {
    const kit = this.kit;
    switch (mat) {
      case 'wood':
        kit.puffs(c, 5, 2.2, 0.4);
        this.debris(c, mat, along, 6, spread, lift, accent);
        break;
      case 'stone':
        kit.puffs(c, 5, 2.4, 0.42);
        this.debris(c, mat, along, 5, spread, lift, accent);
        kit.glints(c, 4, 3, this.fit(0.3, c, 0.1), accent, 1);
        break;
      case 'metal':
        kit.sparks.emit(c, along, kit.count(18), WHITE, {
          speed: 7,
          spread: 1.2,
          life: 0.4,
          size: 0.05,
          gravity: 9,
        });
        this.debris(c, mat, along, 3, spread, lift, accent);
        kit.glints(c, 4, 3.5, this.fit(0.3, c, 0.1), accent, 1);
        break;
      case 'glass':
        this.debris(c, mat, along, 7, spread, lift, accent);
        kit.glints(c, 8, 4.5, this.fit(0.32, c, 0.1), WHITE, 1);
        kit.sparks.emit(c, along, kit.count(10), accent, {
          speed: 5,
          spread: 1.4,
          life: 0.45,
          size: 0.04,
          gravity: 10,
        });
        break;
      case 'energy':
        // the barrier bursts: rings of light along the cut and a spray of charge
        kit.stickers.spawn(c, accent, {
          sprite: Sprite.ring,
          frames: 2,
          size: this.fit(2.4, c, 0.5),
          grow: 2.4,
          life: 0.4,
          normal: toCam,
        });
        kit.stickers.spawn(c, WHITE, {
          sprite: Sprite.halo,
          frames: 2,
          size: this.fit(1.2, c, 0.3),
          grow: 3,
          life: 0.34,
          normal: toCam,
          delay: 0.07,
        });
        this.debris(c, mat, along, 4, spread, lift, accent);
        kit.sparks.emit(c, along, kit.count(30), accent, {
          speed: 8,
          spread: 2.6,
          life: 0.5,
          size: 0.06,
          gravity: 2,
        });
        kit.glints(c, 6, 5, this.fit(0.4, c, 0.12), accent, 1);
        break;
    }
  }

  /** Pieces of the material itself, thrown and tumbling (the world layer's fragments are the object; these are its chips). */
  private debris(
    c: THREE.Vector3,
    mat: Destroy['mat'],
    along: THREE.Vector3,
    n: number,
    spread: number,
    lift: number,
    accent: THREE.Color,
  ) {
    const kit = this.kit,
      st = kit.stickers;
    n = kit.some(n, 0.3);
    const sprite =
      mat === 'wood'
        ? Sprite.splinter
        : mat === 'glass'
          ? Sprite.pane
          : mat === 'metal'
            ? Sprite.scrap
            : mat === 'energy'
              ? Sprite.zap
              : Sprite.chunk;
    const col =
      mat === 'wood'
        ? WOOD
        : mat === 'glass'
          ? GLASS
          : mat === 'metal'
            ? STEEL
            : mat === 'energy'
              ? accent
              : kit.dust;
    const size =
      mat === 'wood' ? 0.42 : mat === 'glass' ? 0.26 : mat === 'metal' ? 0.3 : mat === 'energy' ? 0.34 : 0.3;
    const turn = kit.next() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + turn;
      const sp = 1.2 + spread * (0.7 + (i % 3) * 0.3);
      _v.set(
        along.x * 2.2 + Math.cos(a) * sp + kit.carry.x * 0.3,
        1.6 + lift * 2 + (i % 3) * 0.9,
        along.z * 2.2 + Math.sin(a) * sp + kit.carry.z * 0.3,
      );
      st.spawn(c, i % 3 === 2 && mat === 'stone' ? _col.copy(col).multiplyScalar(0.8) : col, {
        sprite: i % 4 === 3 && mat !== 'energy' ? Sprite.fleck : sprite,
        size: this.fit(size * (0.75 + (i % 3) * 0.22), c, 0.11),
        life: mat === 'energy' ? 0.22 : 0.62 + (i % 2) * 0.12,
        vel: _v,
        drag: mat === 'energy' ? 3 : 1.2,
        gravity: mat === 'energy' ? 0 : 9,
        rot: a,
        spin: mat === 'energy' ? 0 : (i % 2 ? 1 : -1) * (4 + (i % 3) * 2),
      });
    }
  }

  /** Lumps thrown high out of a big break, each drawing a short trail of dust behind it. */
  private chunkTrails(
    c: THREE.Vector3,
    mat: Destroy['mat'],
    along: THREE.Vector3,
    n: number,
    spread: number,
    lift: number,
    accent: THREE.Color,
  ) {
    const kit = this.kit,
      st = kit.stickers;
    n = kit.some(n, 0.3);
    const sprite =
      mat === 'metal'
        ? Sprite.scrap
        : mat === 'wood'
          ? Sprite.splinter
          : mat === 'glass'
            ? Sprite.pane
            : Sprite.chunk;
    const col =
      mat === 'metal'
        ? STEEL
        : mat === 'wood'
          ? WOOD
          : mat === 'glass'
            ? GLASS
            : mat === 'energy'
              ? accent
              : kit.dust;
    const turn = kit.next() * 6.283;
    const G = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + turn;
      const sp = 2 + spread * 0.9;
      _v.set(
        along.x * 2.6 + Math.cos(a) * sp,
        4.4 + lift * 2.5 + (i % 3) * 1.1,
        along.z * 2.6 + Math.sin(a) * sp,
      );
      st.spawn(c, col, {
        sprite,
        size: this.fit(0.5 + (i % 3) * 0.14, c, 0.13),
        life: 0.95,
        vel: _v,
        gravity: G,
        rot: a,
        spin: (i % 2 ? 1 : -1) * 5,
      });
      // its trail: puffs left where it will have been a moment later (two beats along its arc)
      for (let k = 1; k <= 2; k++) {
        const t = k * 0.13;
        _q.set(c.x + _v.x * t, c.y + _v.y * t - 0.5 * G * t * t, c.z + _v.z * t);
        st.spawn(_q, kit.dust, {
          sprite: Sprite.puff,
          frames: 4,
          size: this.fit(0.34 - k * 0.07, _q, 0.1),
          grow: 1.8,
          life: 0.34,
          delay: t,
          alpha: 0.85,
          rot: a + k,
        });
      }
    }
  }

  /** A sheet of dust standing up from the foot of a big break, `n` banks wide along `across`. */
  private dustSheet(foot: THREE.Vector3, across: THREE.Vector3, big: number, n: number) {
    const kit = this.kit;
    const w = Math.min(1.7, big * 0.5);
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
      _q.copy(foot).addScaledVector(across, k * w * 1.1);
      _q.y += w * 0.42;
      _v.copy(across).multiplyScalar(k * 0.9);
      _v.y = 0.55;
      kit.stickers.spawn(_q, kit.dust, {
        sprite: Sprite.dustwall,
        frames: 2,
        size: this.fit(w * 1.5, _q, 0.4),
        stretch: 1.35,
        grow: 1.55,
        life: 0.72,
        vel: _v,
        drag: 1.4,
        delay: 0.04 + i * 0.03,
        alpha: 0.92,
      });
    }
  }

  /** The cloud a big break leaves: it hangs, opens into wisps and sinks. */
  private settle(c: THREE.Vector3, big: number, n: number) {
    const kit = this.kit;
    for (let i = 0; i < n; i++) {
      const a = i * 2.1 + kit.next() * 2;
      _q.set(c.x + Math.cos(a) * big * 0.3, c.y + 0.2 + (i % 2) * 0.5, c.z + Math.sin(a) * big * 0.3);
      _v.set(Math.cos(a) * 0.5, 0.45, Math.sin(a) * 0.5);
      kit.stickers.spawn(_q, kit.dust, {
        sprite: Sprite.settle,
        frames: 3,
        size: this.fit(big * 0.55, _q, 0.3),
        grow: 1.75,
        life: 1.35,
        vel: _v,
        drag: 0.9,
        gravity: 0.5,
        delay: 0.3 + i * 0.12,
        alpha: 0.7,
        rot: a,
      });
    }
  }

  /** An explosive object goes off: flash, fireball, a ring of fire, two shocks, smoke that rises. */
  private detonate(c: THREE.Vector3, big: number) {
    const kit = this.kit,
      st = kit.stickers;
    const size = Math.max(2.2, big * 1.5);
    kit.burst(c, size, FIRE, true);
    kit.burst(c, size * 0.55, FIRE_CORE, false, 0.05);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      _v.set(Math.cos(a), 0.35, Math.sin(a)).normalize();
      kit.flames(c, _v, 1, 7, size * 0.3, k % 3 === 0 ? FIRE_CORE : FIRE, 0.2);
    }
    _p.set(c.x, c.y - 0.5, c.z);
    kit.shock(_p, size * 0.7, kit.dust, 2.6);
    kit.shock(_p, size * 0.45, FIRE, 3.2, 0.09);
    kit.sparks.emit(c, UP, kit.count(30), FIRE_CORE, {
      speed: 9,
      spread: 2.6,
      life: 0.7,
      size: 0.06,
      gravity: 6,
    });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      _q.set(c.x + Math.cos(a) * 0.5, c.y + 0.3, c.z + Math.sin(a) * 0.5);
      _v.set(Math.cos(a) * 0.4, 1.5, Math.sin(a) * 0.4);
      st.spawn(_q, SMOKE, {
        sprite: Sprite.settle,
        frames: 3,
        size: this.fit(size * 0.5, _q, 0.3),
        grow: 1.9,
        life: 1.2,
        vel: _v,
        drag: 0.8,
        delay: 0.18 + i * 0.1,
        alpha: 0.8,
        rot: a,
      });
    }
  }

  /** An explosive charge (the world layer's blast barrel): it detonates however it is set off. */
  static charge(e: Destroy) {
    return e.kind === 'blastBarrel';
  }
  /**
   * Whether a break detonates, and so earns fire and a shake: only a charge does. What its blast
   * takes with it (and a `burst` group, which simply goes all at once) breaks the ordinary way.
   */
  static explosive(e: Destroy) {
    return ImpactFx.charge(e);
  }

  // ===== a large piece of the level comes down ===========================================================
  collapse(e: Collapse) {
    if (e.dist > 120) return;
    const kit = this.kit,
      c = e.at;
    // a run of floor pieces going one after another shares one cloud
    const full = this.now - this.collapseAt > 0.25 && e.dist < 70;
    this.collapseAt = this.now;
    const big = e.kind === 'structure' ? 4 : 2.4;
    if (!full) {
      _v.set(0, 0.5, 0);
      kit.stickers.spawn(c, kit.dust, {
        sprite: Sprite.settle,
        frames: 3,
        size: this.fit(big * 0.5, c, 0.3),
        grow: 1.6,
        life: 1.0,
        vel: _v,
        gravity: 0.5,
        alpha: 0.65,
        rot: kit.next() * 6.283,
      });
      return;
    }
    kit.shock(c, big, kit.dust, 2.4);
    if (e.kind === 'structure') kit.shock(c, big * 0.6, kit.dust, 3.2, 0.12);
    _r.crossVectors(UP, _n.copy(kit.camera.position).sub(c).normalize()).normalize();
    this.dustSheet(c, _r, big, e.kind === 'structure' ? 3 : 2);
    this.settle(c, big, e.kind === 'structure' ? 3 : 2);
    // grit falling with it
    for (let i = 0; i < kit.some(4); i++) {
      const a = i * 1.9;
      _q.set(c.x + Math.cos(a) * big * 0.4, c.y + 0.4, c.z + Math.sin(a) * big * 0.4);
      _v.set(Math.cos(a) * 1.5, 1.5, Math.sin(a) * 1.5);
      kit.stickers.spawn(_q, kit.dust, {
        sprite: Sprite.fleck,
        size: this.fit(0.26, _q, 0.1),
        life: 0.8,
        vel: _v,
        gravity: 9,
        spin: i % 2 ? 5 : -5,
        rot: a,
      });
    }
  }

  // ===== the menu backdrop (no bus there) ================================================================
  menuBreak(info: MenuBreak, accent: THREE.Color) {
    const kit = this.kit,
      c = info.centre;
    const big = BURST_SIZE[info.kind] ?? 0;
    if (kit.eyeDist(c) > 60) return;
    kit.stickers.spawn(c, info.by === 'sword' ? accent : kit.dust, {
      sprite: Sprite.star,
      frames: 4,
      size: 0.7,
      grow: 1.6,
      life: 0.26,
    });
    if (big > 0 && (info.by === 'sword' || big >= 2))
      kit.burst(c, big * 0.8, info.mat === 'metal' ? WHITE : accent, big >= 2);
    if (big >= 2) kit.shock(_p.set(c.x, c.y - (STAND[info.kind] ?? 0.5), c.z), big * 0.9, kit.dust);
    kit.puffs(c, 3, 2.2, 0.4);
    this.debris(c, info.mat, info.along, 4, 1.5, 0.6, accent);
  }
}

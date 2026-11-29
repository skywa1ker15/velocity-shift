/**
 * The effects kit: the pooled sprite and particle systems, the slash trail and the screen effect,
 * with the small set of drawn-effect helpers everything else is composed from (dust puffs, glints,
 * the cel explosion, tongues of flame, the rolling ground shock).
 *
 * `app/Game.ts` builds one and hands it to the combat effects layer (`fx/CombatFx.ts`); the
 * movement feedback in Game.ts draws through the same kit, so every effect shares one sprite pool,
 * one palette of dust and one set of comfort rules:
 *  - nothing is drawn against the lens: effects near the eye are sized to their distance;
 *  - counts scale with the graphics tier and the player's Particles setting;
 *  - variation comes from fixed sequences, never from Math.random or the clock.
 */
import * as THREE from 'three';
import type { UniverseEffect } from '../render/UniversePost';
import { Sprite, type Sparks, type Stickers } from './Fx';
import type { SlashFx } from './SlashFx';

export interface FxKitDeps {
  stickers: Stickers;
  sparks: Sparks;
  slash: SlashFx;
  camera: THREE.PerspectiveCamera;
  post: UniverseEffect;
  /** Particle multiplier: the graphics tier's density times the player's Particles setting. */
  density: () => number;
  /** Metres from the runner's eye (taken from the simulation, so it is right mid-tick too). */
  eyeDist: (at: THREE.Vector3) => number;
  /** The universe's dust colour and the share of the runner's velocity new dust inherits (live objects). */
  dust: THREE.Color;
  carry: THREE.Vector3;
}

/** What the menu backdrop reports when its autopilot breaks something (no bus events there). */
export interface MenuBreak {
  kind: string;
  mat: 'wood' | 'stone' | 'metal' | 'glass' | 'energy';
  centre: THREE.Vector3;
  by: 'sword' | 'body';
  along: THREE.Vector3;
  power: number;
}

// enemy-view: where a layer that Game.ts does not hand the kit to finds it. The kit registers
// itself when built, so enemy effects draw through the same pools and comfort rules as the rest.
export const fxHub: { kit: FxKit | null } = { kit: null };

const UP = new THREE.Vector3(0, 1, 0);
const _p0 = new THREE.Vector3();
const _w = new THREE.Vector3();
const _fr = new THREE.Vector3();
const _fu = new THREE.Vector3();
const _fv = new THREE.Vector3();

export class FxKit {
  readonly stickers: Stickers;
  readonly sparks: Sparks;
  readonly slash: SlashFx;
  readonly camera: THREE.PerspectiveCamera;
  readonly post: UniverseEffect;
  readonly dust: THREE.Color;
  readonly carry: THREE.Vector3;
  readonly eyeDist: (at: THREE.Vector3) => number;
  private density: () => number;
  /** A cheap deterministic sequence for effect variation. */
  private seed = 0.123;
  private turn = 0;
  /** Set by the combat layer: effects for a break in the menu backdrop. */
  menuBreak: (info: MenuBreak) => void = () => {};
  /** Set by the combat layer: what it did lately (tests and captures; see CombatFxDebug). */
  debug: () => unknown = () => null;

  constructor(d: FxKitDeps) {
    this.stickers = d.stickers;
    this.sparks = d.sparks;
    this.slash = d.slash;
    this.camera = d.camera;
    this.post = d.post;
    this.dust = d.dust;
    this.carry = d.carry;
    this.eyeDist = d.eyeDist;
    this.density = d.density;
    fxHub.kit = this; // enemy-view
  }

  /** The next value of the variation sequence (0..1). */
  next() {
    this.seed = (this.seed * 1.618 + 0.37) % 1;
    return this.seed;
  }

  /** A particle count scaled by the graphics tier and the Particles setting (at least one). */
  count(n: number) {
    return Math.max(1, Math.round(n * this.density()));
  }
  /** As `count`, but never below `floor` of the asked number: for effects that must stay readable. */
  some(n: number, floor = 0.3) {
    return Math.max(1, Math.round(n * Math.min(1, this.density() + floor)));
  }
  /** The raw multiplier (0.35 on the low tier .. 1.5 on ultra, times the Particles setting). */
  get scale() {
    return this.density();
  }

  /** Dust puffs thrown outward from a point (optionally biased along `dir`). */
  puffs(at: THREE.Vector3, n: number, speed: number, size: number, dir?: THREE.Vector3) {
    n = this.some(n, 0.25);
    _p0.copy(at);
    this.turn += 0.731;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.turn + i * 1.7;
      _w.set(Math.cos(a) * speed, 0.5 + (i % 3) * 0.35, Math.sin(a) * speed);
      if (dir) _w.multiplyScalar(0.45).addScaledVector(dir, speed);
      _w.x += this.carry.x;
      _w.z += this.carry.z;
      this.stickers.spawn(_p0, this.dust, {
        sprite: Sprite.puff,
        frames: 4,
        size: size * (0.75 + (i % 3) * 0.2),
        grow: 2,
        life: 0.36 + (i % 2) * 0.1,
        vel: _w,
        drag: 4,
        gravity: -0.6,
        rot: a,
      });
    }
  }

  /** Four-point glints flung from a point (`up` = 1 rising, -1 thrown down). */
  glints(at: THREE.Vector3, n: number, speed: number, size: number, color: THREE.Color, up: number) {
    _p0.copy(at);
    this.turn += 0.31;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.turn;
      _w.set(Math.cos(a) * speed + this.carry.x, up * (1.5 + (i % 3)), Math.sin(a) * speed + this.carry.z);
      this.stickers.spawn(_p0, color, {
        sprite: Sprite.glint,
        size: size * (0.7 + (i % 3) * 0.25),
        grow: 0.3,
        life: 0.4 + (i % 2) * 0.12,
        vel: _w,
        drag: 3,
        gravity: 4,
        rot: a,
      });
    }
  }

  /** A cel explosion facing the camera: flash, fireball, smoke. `focus` adds a ring of focus lines. */
  burst(at: THREE.Vector3, size: number, color: THREE.Color, focus = false, delay = 0) {
    // never in the runner's face: an explosion is sized to how far away it is (about a third of
    // the view's height at its largest), and one that would go off against the lens is not drawn
    const d = this.eyeDist(at);
    if (d < 1.1) return;
    size = Math.min(size, d * 0.27);
    const r = this.next();
    this.stickers.spawn(at, color, {
      sprite: Sprite.burst,
      frames: 4,
      size,
      grow: 1.7,
      life: 0.44,
      rot: r * 6.283,
      delay,
    });
    if (focus)
      this.stickers.spawn(at, color, {
        sprite: Sprite.spikes,
        size: size * 1.6,
        grow: 1.5,
        life: 0.2,
        rot: r * 3,
        delay,
      });
  }

  /** Tongues of flame thrown from a point along `dir`, fanned by `spread` (they face the camera). */
  flames(
    at: THREE.Vector3,
    dir: THREE.Vector3,
    n: number,
    speed: number,
    size: number,
    color: THREE.Color,
    spread = 0.6,
    delay = 0,
  ) {
    const cam = this.camera;
    _fr.setFromMatrixColumn(cam.matrixWorld, 0);
    _fu.setFromMatrixColumn(cam.matrixWorld, 1);
    // flames near the eye are drawn small (they frame the action, they do not hide it)
    size = Math.min(size, Math.max(0.16, this.eyeDist(at) * 0.19));
    n = this.some(n, 0.3);
    for (let i = 0; i < n; i++) {
      const r = this.next();
      const a = (i / n - 0.5 + (r - 0.5) * 0.3) * 2 * spread;
      // fan the direction in the screen plane
      _fv
        .copy(dir)
        .multiplyScalar(Math.cos(a))
        .addScaledVector(_fr, Math.sin(a) * (i % 2 ? 1 : -1) * 0.7)
        .addScaledVector(_fu, Math.sin(a) * 0.7);
      const k = speed * (0.7 + r * 0.6);
      // the sprite's +X follows the motion as seen on screen
      const rot = Math.atan2(_fv.dot(_fu), _fv.dot(_fr));
      _fv.multiplyScalar(k);
      _fv.x += this.carry.x;
      _fv.z += this.carry.z;
      this.stickers.spawn(at, color, {
        sprite: Sprite.flame,
        frames: 3,
        size: size * (0.8 + r * 0.5),
        grow: 1.35,
        life: 0.3 + r * 0.16,
        vel: _fv,
        drag: 2.2,
        rot,
        delay,
      });
    }
  }

  /** A ring of dust rolling out across the ground. */
  shock(at: THREE.Vector3, size: number, color: THREE.Color, grow = 2.2, delay = 0) {
    // it rolls out across the floor ahead of you, not under your feet
    size = Math.min(size, Math.max(0.5, this.eyeDist(at) * 0.5));
    this.stickers.spawn(at, color, { sprite: Sprite.shock, size, grow, life: 0.46, normal: UP, delay });
  }

  /**
   * The rotation that lays a camera-facing sprite's +X along a world direction as it appears on
   * screen (so streaks, bolts and shards point the way they travel).
   */
  screenRot(dir: THREE.Vector3) {
    const cam = this.camera;
    _fr.setFromMatrixColumn(cam.matrixWorld, 0);
    _fu.setFromMatrixColumn(cam.matrixWorld, 1);
    return Math.atan2(dir.dot(_fu), dir.dot(_fr));
  }

  /** Drop everything the kit draws (a level is being torn down). */
  clear() {
    this.stickers.clear();
    this.sparks.clear();
    this.slash.clear();
  }
}

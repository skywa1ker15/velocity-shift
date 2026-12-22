/**
 * What rails, bounce pads and swinging bars look, sound and feel like to use. Presentation only: it
 * listens to the simulation's signals ('grind', 'grindOff', 'swing', 'swingOff', 'jumppad') and, every
 * frame of a grind, throws sparks off the rail and keeps its sound going.
 */
import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import type { CameraRig } from '../camera/CameraRig';
import type { Entity } from '../entities/Entities';
import type { FxKit } from '../fx/FxKit';
import { Sprite } from '../fx/Fx';
import type { SimEvents } from '../gameplay/Simulation';
import type { MovementController } from '../movement/MovementController';
import { MoveState } from '../movement/types';

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

export class RideFx {
  private sparkT = 0;

  constructor(
    private audio: AudioEngine,
    private rig: CameraRig,
    private fx: FxKit,
    private accent: THREE.Color,
  ) {}

  /** A ring opening flat under the feet, or across the way ahead. */
  private ring(at: THREE.Vector3, size: number, normal: THREE.Vector3, life: number) {
    this.fx.stickers.spawn(at, this.accent, {
      sprite: Sprite.ring,
      frames: 2,
      size,
      grow: 2.6,
      life,
      normal,
    });
  }

  /** Returns true when the signal was a move of the runner's (it counts toward the flow call-outs). */
  signal(kind: SimEvents['signal']['kind'], entity: Entity, pl: MovementController): boolean {
    const { audio, rig, fx } = this;
    const sp = pl.speed || 1;
    _d.set(pl.vel.x / sp, 0, pl.vel.z / sp);
    // just ahead of the feet: where a first-person player sees it
    _p.set(pl.pos.x + _d.x * 1.6, pl.pos.y + 0.05, pl.pos.z + _d.z * 1.6);
    switch (kind) {
      case 'grind':
        audio.grindOn();
        rig.onLand(9);
        this.ring(_p, 0.7, UP, 0.35);
        fx.sparks.emit(_p, UP, fx.count(14), this.accent, { speed: 4, spread: 1.2, life: 0.45, size: 0.05 });
        return true;
      case 'grindOff':
        fx.puffs(_p, 2, 1.4, 0.26, UP);
        return false;
      case 'swing':
        audio.barCatch();
        rig.onVault();
        _p.set(pl.pos.x + _d.x * 1.1, pl.pos.y + 2, pl.pos.z + _d.z * 1.1);
        this.ring(_p, 0.8, _d.negate(), 0.35);
        fx.glints(_p, 5, 2.4, 0.22, this.accent, 1);
        return true;
      case 'swingOff':
        audio.barRelease();
        rig.onDash();
        _p.set(pl.pos.x + _d.x * 5, pl.pos.y + 2.2, pl.pos.z + _d.z * 5);
        this.ring(_p, 1.6, _d.negate(), 0.4);
        return false;
      case 'jumppad': {
        if (entity.def.type !== 'jumppad' || !entity.def.to) return false;
        audio.bounce();
        rig.onDoubleJump();
        const { p, s } = entity.def;
        _p.set(p[0], p[1] - s[1] / 2 + 0.25, p[2]);
        this.ring(_p, 2.2, UP, 0.5);
        fx.puffs(_p, 5, 3, 0.34);
        return true;
      }
      default:
        return false;
    }
  }

  /** Every frame. `playing` false keeps the rail quiet (paused, menus). */
  update(pl: MovementController, playing: boolean, dt: number) {
    const on = playing && pl.state === MoveState.Rail;
    this.audio.grinding(on ? pl.speed : 0);
    if (!on || dt <= 0) return;
    this.sparkT -= dt;
    if (this.sparkT > 0) return;
    this.sparkT = 0.04;
    const sp = pl.speed || 1;
    _d.set(pl.vel.x / sp, 0, pl.vel.z / sp);
    // off the rail a little ahead, thrown to either side in turn, so they stream past low in view
    const side = this.fx.next() < 0.5 ? -1 : 1;
    _p.set(pl.pos.x + pl.vel.x * 0.12, pl.pos.y + 0.02 + pl.vel.y * 0.12, pl.pos.z + pl.vel.z * 0.12);
    const x = _d.x;
    _d.set(_d.z * side * 0.7 + x * 0.6, 0.55, -x * side * 0.7 + _d.z * 0.6);
    this.fx.sparks.emit(_p, _d, this.fx.count(3), this.accent, {
      speed: 4 + sp * 0.25,
      spread: 0.35,
      life: 0.35,
      size: 0.045,
    });
  }
}

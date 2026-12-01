/**
 * The Breaker's effects (chapter 3, emberlock): what a move looks and sounds like.
 *
 *  - a swing: a whoosh on the wind-up's end; where it struck, a burst of embers and grit;
 *  - the slam: a shockwave ring on the ground round the runner, a heavy thud and a small shake;
 *  - the uppercut: a burst under the runner and a rising ring of sparks.
 *
 * It reads the simulation's own record of the last move (`BreakerWeapon.last`), never input.
 * Rings and bursts grow and fade smoothly (no flicker); the shake goes through the camera's
 * comfort-gated, rate-limited effects.
 * Presentation only.
 */
import * as THREE from 'three';
import { audioHub } from '../audio/AudioEngine';
import type { BreakerWeapon } from '../combat/weapons/breaker';
import { SLAM } from '../combat/weapons/breaker';
import type { PresentationCtx } from '../core/presentation';
import type { Simulation } from '../gameplay/Simulation';
import { fxHub } from './FxKit';

const EMBER = new THREE.Color(0xff8a2a);
const GRIT = new THREE.Color(0xd8c0a0);
const _a = new THREE.Vector3();

export class BreakerFx {
  private sim: Simulation | null = null;
  private menu = false;
  private serial = -1;
  private winding = false;

  constructor(private ctx: PresentationCtx) {}

  private breaker(): BreakerWeapon | null {
    return (this.sim?.combat?.rack.weaponOf('breaker') as BreakerWeapon | undefined) ?? null;
  }

  level(sim: Simulation, menu: boolean) {
    this.clear();
    this.sim = sim;
    this.menu = menu;
    const w = this.breaker();
    if (w) this.serial = w.last.serial;
  }

  clear() {
    this.sim = null;
    this.serial = -1;
    this.winding = false;
  }

  frame() {
    const w = this.breaker();
    if (!w || this.menu) return;
    const wind = w.phase === 'windup';
    if (wind && !this.winding) audioHub.engine?.breakerWind();
    this.winding = wind;
    if (w.last.serial !== this.serial) this.move(w);
  }

  private move(w: BreakerWeapon) {
    const s = w.last;
    this.serial = s.serial;
    const au = audioHub.engine;
    const kit = fxHub.kit;
    const calm = !this.ctx.motion().screenFx;
    _a.set(s.at[0], s.at[1], s.at[2]);
    if (s.move === 'slam') {
      au?.breakerSlam();
      if (kit) {
        _a.y += 0.15;
        kit.shock(_a, SLAM.radius * 0.55, EMBER, 2.2);
        kit.glints(_a, calm ? 6 : 14, 6, 0.12, EMBER, 1.2);
        kit.glints(_a, calm ? 4 : 10, 4, 0.1, GRIT, 0.8);
      }
      this.ctx.cameraFx.shake(0.35);
    } else if (s.move === 'upper') {
      au?.breakerUpper();
      if (kit) {
        kit.burst(_a, 1.2, EMBER);
        kit.glints(_a, calm ? 4 : 10, 5, 0.1, EMBER, 2.5);
      }
    } else {
      au?.breakerSwing(s.hits > 0 || s.broke > 0);
      if (kit && (s.hits > 0 || s.broke > 0)) {
        kit.glints(_a, calm ? 4 : 9, 4, 0.1, EMBER, 0.8);
        kit.glints(_a, calm ? 3 : 6, 3, 0.1, GRIT, 0.5);
        this.ctx.cameraFx.shake(0.12);
      }
    }
  }

  dispose() {
    this.clear();
  }
}

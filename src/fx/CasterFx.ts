/**
 * The Arc Caster's effects (chapter 2): what a shot looks and sounds like.
 *
 *  - a bolt: a bright ribbon from the muzzle to where it struck (a wall, its full reach, or a
 *    target), fading in a fifth of a second, with a spray of sparks where it hit;
 *  - the Arc: the same along every jump of the chain, slower to fade, a crack per jump;
 *  - a click when the cell is empty.
 *
 * It reads the simulation's own record of the last shot (`CasterWeapon.last`), never input. The
 * ribbons are smooth fades (no flicker). Presentation only.
 */
import * as THREE from 'three';
import { audioHub } from '../audio/AudioEngine';
import type { CasterWeapon } from '../combat/weapons/caster';
import type { PresentationCtx } from '../core/presentation';
import type { Simulation } from '../gameplay/Simulation';
import { fxHub } from './FxKit';
import { LineTellFx, newLineTell, type LineTell } from './LineTellFx';

const SEGS = 4;
const BOLT = new THREE.Color(0x8fe9ff);
const ARC = new THREE.Color(0xc8a8ff);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export class CasterFx {
  private sim: Simulation | null = null;
  private menu = false;
  private readonly lines = new LineTellFx();
  private readonly tells: LineTell[] = Array.from({ length: SEGS }, () => newLineTell());
  /** The shot on show: its serial, its points, and how long it has been out. */
  private serial = -1;
  private pts: THREE.Vector3[] = Array.from({ length: SEGS + 1 }, () => new THREE.Vector3());
  private n = 0;
  private age = 9;
  private arc = false;
  private fresh = false;
  private charging = false;
  private clock = 0;

  constructor(private ctx: PresentationCtx) {
    ctx.scene.add(this.lines.mesh);
  }

  private caster(): CasterWeapon | null {
    return (this.sim?.combat?.rack.weaponOf('caster') as CasterWeapon | undefined) ?? null;
  }

  level(sim: Simulation, menu: boolean) {
    this.clear();
    this.sim = sim;
    this.menu = menu;
    const w = this.caster();
    if (w) this.serial = w.last.serial;
  }

  clear() {
    this.sim = null;
    this.serial = -1;
    this.age = 9;
    this.n = 0;
    this.charging = false;
  }

  frame(dt: number) {
    this.clock += dt;
    const w = this.caster();
    this.lines.begin();
    if (w && !this.menu) {
      if (w.last.serial !== this.serial) this.shot(w);
      // the hum as the Arc starts to charge
      const ch = w.charge > 0;
      if (ch && !this.charging) audioHub.engine?.casterCharge();
      this.charging = ch;
    }
    this.age += dt;
    const life = this.arc ? 0.4 : 0.2;
    if (this.age < life) {
      const calm = !this.ctx.motion().screenFx;
      for (let i = 0; i < this.n; i++)
        this.lines.line(
          this.tells[i],
          false,
          false,
          this.fresh,
          true,
          this.pts[i],
          this.pts[i + 1],
          this.arc ? ARC : BOLT,
          this.ctx.eye,
          this.clock,
          dt,
          calm,
        );
      this.fresh = false;
    }
    this.lines.end();
  }

  private shot(w: CasterWeapon) {
    const s = w.last;
    this.serial = s.serial;
    this.arc = s.kind === 'arc';
    this.age = 0;
    this.fresh = true;
    // the muzzle: a little right of and below the eye, forward along the view
    const cam = this.ctx.camera;
    _a.set(0.2, -0.2, -0.6).applyQuaternion(cam.quaternion).add(this.ctx.eye);
    this.pts[0].copy(_a);
    this.n = Math.min(SEGS, s.to.length);
    for (let i = 0; i < this.n; i++) this.pts[i + 1].set(s.to[i][0], s.to[i][1], s.to[i][2]);
    for (const t of this.tells) t.firing = false;
    const au = audioHub.engine;
    if (this.arc) au?.casterArc(Math.max(0, this.n - 1));
    else au?.casterBolt();
    const kit = fxHub.kit;
    if (kit && this.n) {
      const calm = !this.ctx.motion().screenFx;
      for (let i = 1; i <= this.n; i++) {
        _b.copy(this.pts[i]);
        kit.glints(_b, calm ? 3 : 6, 3, 0.1, this.arc ? ARC : BOLT, 0.6);
      }
    }
  }

  dispose() {
    this.lines.dispose();
    this.lines.mesh.removeFromParent();
  }
}

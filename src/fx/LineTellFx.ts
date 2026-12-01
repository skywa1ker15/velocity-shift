/**
 * Line tells (Chapter 2): the Lancer's painted line and its shot, the Skimmer's dive line.
 *
 * A wind-up draws a thin ribbon from the weapon to where it is aimed: faint and wavering while it
 * still follows the runner, then steady and brighter once it holds (the moment to step off it).
 * A Lancer's shot is a bright bolt along the same line that fades in a quarter of a second, with
 * a flash where it struck; a Skimmer's dive shows only its line.
 *
 * Ribbons are quads turned to face the camera about their own axis, all in one mesh with a fixed
 * pool (no allocation per frame). Brightness changes are smooth fades, never a flicker; a calm
 * setting (Reduce Motion) keeps the waver out.
 */
import * as THREE from 'three';

const MAX = 12;
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Vector3();
const _c = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);

export interface LineTell {
  /** 0..1 how much of the wind-up line is showing. */
  paint: number;
  /** 0..1 the bolt's brightness (fades out after a shot). */
  bolt: number;
  /** Was firing last frame (to start the bolt once). */
  firing: boolean;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
}

export const newLineTell = (): LineTell => ({
  paint: 0,
  bolt: 0,
  firing: false,
  ax: 0,
  ay: 0,
  az: 0,
  bx: 0,
  by: 0,
  bz: 0,
});

export class LineTellFx {
  readonly mesh: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private n = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 2 * 4 * 3);
    this.col = new Float32Array(MAX * 2 * 4 * 4);
    const idx: number[] = [];
    for (let q = 0; q < MAX * 2; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Start a frame's lines. */
  begin() {
    this.n = 0;
  }

  /**
   * One enemy's line this frame. `winding`: the wind-up is on; `held`: its line no longer follows
   * (painted solid); `firing`: the shot or dive is being delivered. `from`/`to` in world space.
   */
  line(
    t: LineTell,
    winding: boolean,
    held: boolean,
    firing: boolean,
    bolt: boolean,
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: THREE.Color,
    eye: THREE.Vector3,
    time: number,
    dt: number,
    calm: boolean,
  ) {
    t.paint += ((winding ? (held ? 1 : 0.45) : 0) - t.paint) * Math.min(1, dt * (winding ? 10 : 6));
    if (firing && !t.firing && bolt) t.bolt = 1;
    t.firing = firing;
    if (winding || firing) {
      t.ax = from.x;
      t.ay = from.y;
      t.az = from.z;
      t.bx = to.x;
      t.by = to.y;
      t.bz = to.z;
    }
    t.bolt = Math.max(0, t.bolt - dt * 4);
    _a.set(t.ax, t.ay, t.az);
    _b.set(t.bx, t.by, t.bz);
    if (t.paint > 0.01) {
      const waver = held || calm ? 0 : 0.5 + 0.5 * Math.sin(time * 9);
      _c.copy(color).multiplyScalar(t.paint * (0.55 + 0.25 * waver));
      this.quad(_a, _b, held ? 0.05 : 0.035, _c, eye);
    }
    if (t.bolt > 0.01) {
      _c.copy(color)
        .lerp(WHITE, 0.5)
        .multiplyScalar(1.6 * t.bolt);
      this.quad(_a, _b, 0.16 * (0.5 + t.bolt), _c, eye);
    }
  }

  /** Write the frame's quads to the geometry. */
  end() {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n * 6);
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }

  private quad(a: THREE.Vector3, b: THREE.Vector3, w: number, c: THREE.Color, eye: THREE.Vector3) {
    if (this.n >= MAX * 2) return;
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 0.05) return;
    _d.divideScalar(len);
    // side: across the line and across the view
    _e.subVectors(eye, a);
    _s.crossVectors(_d, _e);
    if (_s.lengthSq() < 1e-6) _s.set(0, 1, 0);
    _s.normalize().multiplyScalar(w / 2);
    const o = this.n * 12,
      k = this.n * 16;
    const P = this.pos,
      C = this.col;
    P[o] = a.x - _s.x;
    P[o + 1] = a.y - _s.y;
    P[o + 2] = a.z - _s.z;
    P[o + 3] = a.x + _s.x;
    P[o + 4] = a.y + _s.y;
    P[o + 5] = a.z + _s.z;
    P[o + 6] = b.x + _s.x;
    P[o + 7] = b.y + _s.y;
    P[o + 8] = b.z + _s.z;
    P[o + 9] = b.x - _s.x;
    P[o + 10] = b.y - _s.y;
    P[o + 11] = b.z - _s.z;
    for (let v = 0; v < 4; v++) {
      // the far end fades
      const f = v < 2 ? 1 : 0.35;
      C[k + v * 4] = c.r * f;
      C[k + v * 4 + 1] = c.g * f;
      C[k + v * 4 + 2] = c.b * f;
      C[k + v * 4 + 3] = 1;
    }
    this.n++;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}

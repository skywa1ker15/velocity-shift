/**
 * Ground markers at boss scale: where a colossus's foot, hand or shockwave is going to land, and
 * a duellist's line. The same ink as the ordinary enemies' markers (fx/EnemyMarks: an outline, a
 * light wash, a stronger fill that reaches the far edge at the moment of the blow), with the
 * shapes a boss needs:
 *
 *   lane     a strip `r1` long and `r0` wide ahead of the origin (a dash)
 *   sector   the band r0..r1 across `half` radians each side of the facing; a full circle with
 *            half = π (a disc when r0 = 0). It fills outward, r0 to r1 (a stomp, a slam, a wave)
 *   sweep    the same band, filling across instead, the way the hand travels (a sweep)
 *
 * One instanced mesh, one draw call for every marker. Nothing in it moves on the clock: only the
 * fill changes, and only as a wind-up runs. No blinking, no scrolling.
 */
import * as THREE from 'three';

export const MAX_BOSS_MARKS = 16;
const SHAPE = { lane: 0, sector: 1, sweep: 2 } as const;
export type BossMarkShape = keyof typeof SHAPE;

export class BossMarks {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private aPlace: THREE.InstancedBufferAttribute;
  private aShape: THREE.InstancedBufferAttribute;
  private aFill: THREE.InstancedBufferAttribute;
  private aCol: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    const geo = (this.geo = new THREE.InstancedBufferGeometry());
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3),
    );
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    const attr = (size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(MAX_BOSS_MARKS * size), size).setUsage(
        THREE.DynamicDrawUsage,
      );
    geo.setAttribute('aPlace', (this.aPlace = attr(4))); // x, y, z, yaw
    geo.setAttribute('aShape', (this.aShape = attr(4))); // shape, r0, r1, half
    geo.setAttribute('aFill', (this.aFill = attr(4))); // fill, dir, strong, line width
    geo.setAttribute('aCol', (this.aCol = attr(4)));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aShape, aFill, aCol;
        varying vec2 vP; varying vec4 vShape; varying vec4 vFill; varying vec4 vCol;
        void main() {
          float ext = (aShape.x < 0.5 ? max(aShape.z, aShape.y) : aShape.z) + 0.6;
          vec2 q = position.xz * ext;
          vP = vec2(q.x, -q.y);            // x to the right, y ahead
          float c = cos(aPlace.w), s = sin(aPlace.w);
          vec3 w = vec3(q.x * c + q.y * s, 0.0, -q.x * s + q.y * c) + aPlace.xyz;
          vShape = aShape; vFill = aFill; vCol = aCol;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vShape; varying vec4 vFill; varying vec4 vCol;
        void main() {
          float r0 = vShape.y, r1 = vShape.z, half_ = vShape.w;
          float fill = vFill.x, lw = vFill.w;
          float r = length(vP);
          float d, along;
          float deco = 0.0;
          if (vShape.x < 0.5) {
            // lane: r1 long, r0 wide, with fixed chevrons a metre apart
            vec2 b = abs(vP - vec2(0.0, r1 * 0.5)) - vec2(r0 * 0.5, r1 * 0.5);
            d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
            along = vP.y / max(r1, 0.01);
            deco = step(0.84, fract(vP.y + abs(vP.x) * 0.9 + 0.25));
          } else {
            float ang = atan(vP.x, vP.y);
            float dr = max(r - r1, r0 - r);
            float da = half_ > 3.1 ? -1e3 : (abs(ang) - half_) * max(r, 0.05);
            d = max(dr, da);
            if (vShape.x < 1.5) along = r0 > 0.01 || r1 < 0.01 ? (r - r0) / max(r1 - r0, 0.01) : r / r1;
            else along = (ang * vFill.y + half_) / max(2.0 * half_, 0.01);
            // the band's middle, faintly: it reads as a ring at any size
            deco = 1.0 - smoothstep(lw * 0.4, lw * 0.9, abs(r - (r0 + r1) * 0.5));
            deco *= step(0.01, r0);
          }
          float aa = 0.04 + lw * 0.2;
          float inside = 1.0 - smoothstep(-aa, aa, d);
          if (inside < 0.004 && d > lw * 2.0) discard;
          float line = 1.0 - smoothstep(lw, lw + aa, abs(d + lw));
          float filled = 1.0 - smoothstep(fill - 0.025, fill + 0.025, along);
          float strong = vFill.z;
          float a = inside * (0.08 + (0.36 * filled + 0.14 * deco) * strong) + line * (0.45 + 0.5 * strong);
          a = min(1.0, a) * vCol.a;
          if (a < 0.01) discard;
          vec3 col = mix(vCol.rgb, vCol.rgb * 1.45 + 0.1, filled * inside * 0.75 * strong + line * 0.45);
          gl_FragColor = vec4(col, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  begin() {
    this.n = 0;
  }

  /**
   * One marker. `fill` 0..1 through the wind-up; `dir` (sweep) which way it fills; `strong` 0..1
   * how much of a blow it is (the reach of a wave that follows is drawn fainter); `alpha` its fade.
   */
  add(
    shape: BossMarkShape,
    x: number,
    y: number,
    z: number,
    yaw: number,
    r0: number,
    r1: number,
    half: number,
    fill: number,
    dir: number,
    strong: number,
    color: THREE.Color,
    alpha: number,
  ): boolean {
    if (this.n >= MAX_BOSS_MARKS || alpha <= 0.003) return false;
    const i = this.n++;
    this.aPlace.setXYZW(i, x, y + 0.05, z, yaw);
    this.aShape.setXYZW(i, SHAPE[shape], r0, r1, half);
    // the outline is drawn thicker the bigger the marker, so it reads from across a terrace
    const lw = Math.min(0.22, Math.max(0.05, r1 * 0.011));
    this.aFill.setXYZW(i, fill, dir, strong, lw);
    this.aCol.setXYZW(i, color.r, color.g, color.b, alpha);
    return true;
  }

  end() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.aPlace.needsUpdate = true;
    this.aShape.needsUpdate = true;
    this.aFill.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }

  get count() {
    return this.n;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}

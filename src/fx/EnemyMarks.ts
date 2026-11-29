/**
 * Ground markers for enemy attacks: where a wind-up is going to land.
 *
 * One instanced mesh, one draw call for every marker on screen (twelve at most). Each marker is
 * a flat shape on the floor at the enemy's feet, turned to its facing:
 *
 *   lane   a strip `range` long and `width` wide, with chevrons along it (a lunge)
 *   arc    a sector of radius `range`, `width` radians across (a shield bash, a sweep)
 *   ring   a band of radius `range`, `width` metres thick (a stamp)
 *
 * The shape is drawn the way the rest of the game inks things: a solid outline, a light wash
 * inside, and a stronger fill that grows outward from the enemy as the wind-up runs, reaching the
 * far edge at the moment of the attack, so the marker shows WHEN as well as WHERE.
 *
 * Nothing in the shader moves on the clock: the only thing that changes is the fill, which
 * follows the wind-up. No blinking, no scrolling.
 */
import * as THREE from 'three';
import type { AttackReach } from '../campaign/contract';

export const MAX_MARKS = 12;
const SHAPE = { lane: 0, arc: 1, ring: 2 } as const;

export class EnemyMarks {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private aPlace: THREE.InstancedBufferAttribute;
  private aShape: THREE.InstancedBufferAttribute;
  private aCol: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    const geo = (this.geo = new THREE.InstancedBufferGeometry());
    // a unit square on the floor; the shader sizes it to each shape
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3),
    );
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    const attr = (size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKS * size), size).setUsage(
        THREE.DynamicDrawUsage,
      );
    geo.setAttribute('aPlace', (this.aPlace = attr(4))); // x, y, z, yaw
    geo.setAttribute('aShape', (this.aShape = attr(4))); // shape, range, width, fill
    geo.setAttribute('aCol', (this.aCol = attr(4)));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aShape, aCol;
        varying vec2 vP; varying vec4 vShape; varying vec4 vCol;
        void main() {
          // the square covers the shape with a margin for its outline
          float ext = aShape.y + 0.4;
          vec2 q = position.xz * ext;
          vP = vec2(q.x, -q.y);            // x to the enemy's right, y ahead of it
          float c = cos(aPlace.w), s = sin(aPlace.w);
          vec3 w = vec3(q.x * c + q.y * s, 0.0, -q.x * s + q.y * c) + aPlace.xyz;
          vShape = aShape; vCol = aCol;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec4 vShape; varying vec4 vCol;
        void main() {
          float range = vShape.y, width = vShape.z, fill = vShape.w;
          float r = length(vP);
          float d;      // signed distance to the shape's edge (metres, negative inside)
          float along;  // 0 at the enemy .. 1 at the far edge
          float deco = 0.0;
          if (vShape.x < 0.5) {
            vec2 b = abs(vP - vec2(0.0, range * 0.5)) - vec2(width * 0.5, range * 0.5);
            d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
            along = vP.y / range;
            // chevrons pointing along the lane: fixed marks, a metre apart
            float ch = fract(vP.y + abs(vP.x) * 0.9 + 0.25);
            deco = step(0.82, ch);
          } else if (vShape.x < 1.5) {
            float ang = atan(vP.x, vP.y);
            d = max(r - range, (abs(ang) - width * 0.5) * max(r, 0.05));
            along = r / range;
            // one inner arc at two thirds of the radius
            deco = 1.0 - smoothstep(0.03, 0.05, abs(r - range * 0.66));
          } else {
            d = abs(r - range) - width * 0.5;
            along = clamp((r - (range - width * 0.5)) / width, 0.0, 1.0);
          }
          float aa = 0.03;
          float inside = 1.0 - smoothstep(-aa, aa, d);
          if (inside < 0.004 && d > 0.1) discard;
          float line = 1.0 - smoothstep(0.045, 0.045 + aa, abs(d + 0.05));
          float filled = 1.0 - smoothstep(fill - 0.03, fill + 0.03, along);
          float a = inside * (0.1 + 0.32 * filled + 0.22 * deco) + line * 0.92;
          a = min(1.0, a) * vCol.a;
          if (a < 0.01) discard;
          // the wash is the light colour; the filled part runs hotter
          vec3 col = mix(vCol.rgb, vCol.rgb * 1.5 + 0.12, filled * inside * 0.7 + line * 0.5);
          gl_FragColor = vec4(col, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** Start a frame's worth of markers. */
  begin() {
    this.n = 0;
  }

  /** `fill`: 0..1 through the wind-up. `alpha`: the marker's own fade. Returns false when full. */
  add(
    x: number,
    y: number,
    z: number,
    yaw: number,
    reach: AttackReach,
    fill: number,
    color: THREE.Color,
    alpha: number,
  ): boolean {
    if (this.n >= MAX_MARKS || alpha <= 0.003) return false;
    const i = this.n++;
    this.aPlace.setXYZW(i, x, y + 0.03, z, yaw);
    this.aShape.setXYZW(i, SHAPE[reach.shape], reach.range, reach.width, fill);
    this.aCol.setXYZW(i, color.r, color.g, color.b, alpha);
    return true;
  }

  end() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.aPlace.needsUpdate = true;
    this.aShape.needsUpdate = true;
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

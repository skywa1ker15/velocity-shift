/**
 * Marks drawn on the screen itself rather than in the world: the edge-of-view marker for an
 * attack coming from off screen, the direction of a blow the runner has just taken, the soft
 * edge of the frame when Integrity is lost, and the glint where a shard reaches its counter.
 *
 * One instanced mesh, one draw call. Each instance is a quad placed in normalised screen
 * coordinates; the vertex shader writes clip space directly, so the marks sit still on the glass
 * whatever any camera is doing. It lives in the view scene, so it is drawn over the world and the
 * runner's own arms.
 *
 * Shapes are drawn as ink: a flat fill with a dark outline. Nothing here animates in the shader;
 * callers fade and size the marks with eased curves (and far more gently under Reduce Motion).
 *
 * The placement maths (`edgeMark`, `ringMark`) is pure and exported for tests.
 */
import * as THREE from 'three';

export const MAX_SCREEN_MARKS = 16;
export const ScreenShape = { chevron: 0, wedge: 1, vignette: 2, glint: 3 } as const;

export class ScreenMarks {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private aRect: THREE.InstancedBufferAttribute;
  private aLook: THREE.InstancedBufferAttribute;
  private aCol: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    const geo = (this.geo = new THREE.InstancedBufferGeometry());
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(MAX_SCREEN_MARKS * size), size).setUsage(
        THREE.DynamicDrawUsage,
      );
    geo.setAttribute('aRect', (this.aRect = attr(4))); // centre x, y (NDC), half width, half height (in screen heights)
    geo.setAttribute('aLook', (this.aLook = attr(2))); // rotation, shape
    geo.setAttribute('aCol', (this.aCol = attr(4)));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uAspect: { value: 16 / 9 } },
      vertexShader: /* glsl */ `
        attribute vec4 aRect, aCol; attribute vec2 aLook;
        uniform float uAspect;
        varying vec2 vUv; varying vec4 vCol; varying float vShape;
        void main() {
          vUv = position.xy; vCol = aCol; vShape = aLook.y;
          float c = cos(aLook.x), s = sin(aLook.x);
          vec2 q = position.xy * aRect.zw;
          q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          gl_Position = vec4(aRect.x + q.x / uAspect, aRect.y + q.y, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vCol; varying float vShape;
        float seg(vec2 p, vec2 a, vec2 b) {
          vec2 pa = p - a, ba = b - a;
          return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
        }
        void main() {
          vec3 ink = vec3(0.07, 0.07, 0.11);
          float a; vec3 col = vCol.rgb;
          if (vShape < 0.5) {
            // a double chevron pointing along +x
            vec2 p = vec2(vUv.x, abs(vUv.y));
            float d = min(seg(p, vec2(0.78, 0.0), vec2(0.18, 0.62)), seg(p, vec2(0.18, 0.0), vec2(-0.42, 0.62))) - 0.13;
            float fill = 1.0 - smoothstep(-0.02, 0.02, d);
            float edge = 1.0 - smoothstep(0.08, 0.12, d);
            col = mix(ink, vCol.rgb, fill);
            a = edge;
          } else if (vShape < 1.5) {
            // a tapered arc on a ring, bulging toward +x
            float r = length(vUv), ang = atan(vUv.y, vUv.x);
            float w = 0.04 * (1.0 - smoothstep(0.1, 0.48, abs(ang)));
            float d = abs(r - 0.8) - w;
            float fill = 1.0 - smoothstep(-0.006, 0.006, d);
            float edge = (1.0 - smoothstep(0.014, 0.026, d)) * (1.0 - smoothstep(0.48, 0.54, abs(ang)));
            col = mix(ink, vCol.rgb, fill);
            a = edge;
          } else if (vShape < 2.5) {
            // the edge of the frame, soft
            float r = length(vUv * vec2(0.92, 1.0));
            a = smoothstep(0.62, 1.3, r);
          } else {
            // a four-point glint
            vec2 p = abs(vUv);
            float d = p.x + p.y + min(p.x, p.y) * 2.6;
            a = 1.0 - smoothstep(0.82, 0.98, d);
            col = mix(vCol.rgb, vec3(1.0), 1.0 - smoothstep(0.2, 0.4, d));
          }
          a *= vCol.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(col, a);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9000;
    this.mesh.visible = false;
  }

  begin(aspect: number) {
    this.n = 0;
    this.mat.uniforms.uAspect.value = aspect;
  }

  /** `x`, `y`: centre in NDC. `hw`, `hh`: half size in screen heights (1 = half the screen's height). */
  add(
    shape: number,
    x: number,
    y: number,
    hw: number,
    hh: number,
    rot: number,
    color: THREE.Color,
    alpha: number,
  ): boolean {
    if (this.n >= MAX_SCREEN_MARKS || alpha <= 0.003) return false;
    const i = this.n++;
    this.aRect.setXYZW(i, x, y, hw, hh);
    this.aLook.setXY(i, rot, shape);
    this.aCol.setXYZW(i, color.r, color.g, color.b, alpha);
    return true;
  }

  end() {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.aRect.needsUpdate = true;
    this.aLook.needsUpdate = true;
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

export interface EdgeMark {
  /** The point is in view: no marker is needed. */
  on: boolean;
  /** Marker centre in NDC and the screen angle it points along (radians, 0 = right, +π/2 = up). */
  x: number;
  y: number;
  angle: number;
}

/**
 * Where on the edge of the view to mark a point that is not in view.
 * `cx`, `cy`, `cz`: the point in camera space (x right, y up, z toward the viewer, so in front is
 * negative). `tanV`: tan of half the vertical field of view. `aspect`: width / height.
 * The marker sits where the line from the middle of the screen toward the point leaves an inset
 * frame; a point straight behind is marked at the bottom.
 */
export function edgeMark(
  cx: number,
  cy: number,
  cz: number,
  tanV: number,
  aspect: number,
  out: EdgeMark,
  insetX = 0.88,
  insetY = 0.8,
): EdgeMark {
  if (cz < -1e-4) {
    const nx = cx / (-cz * tanV * aspect),
      ny = cy / (-cz * tanV);
    if (Math.abs(nx) < 0.92 && Math.abs(ny) < 0.92) {
      out.on = true;
      out.x = nx;
      out.y = ny;
      out.angle = 0;
      return out;
    }
  }
  // the direction toward the point as seen on the glass; behind the camera it sinks toward the bottom
  let dx = cx,
    dy = cy;
  if (cz >= 0) dy -= cz * 0.6 + 1e-3;
  const l = Math.hypot(dx, dy) || 1;
  dx /= l;
  dy /= l;
  // in units of half the screen's height the inset frame is (aspect * insetX) by insetY
  const k = Math.min(
    Math.abs(dx) > 1e-6 ? (aspect * insetX) / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-6 ? insetY / Math.abs(dy) : Infinity,
  );
  out.on = false;
  out.x = (dx * k) / aspect;
  out.y = dy * k;
  out.angle = Math.atan2(dy, dx);
  return out;
}

/**
 * Where on a ring round the middle of the screen to mark the direction of something on the
 * ground: ahead is the top of the ring, behind the bottom, right the right.
 * `rel`: the bearing relative to the view (radians, 0 = ahead, positive = to the right).
 */
export function ringMark(rel: number, radius: number, aspect: number, out: EdgeMark): EdgeMark {
  const dx = Math.sin(rel),
    dy = Math.cos(rel);
  out.on = false;
  out.x = (dx * radius) / aspect;
  out.y = dy * radius;
  out.angle = Math.atan2(dy, dx);
  return out;
}

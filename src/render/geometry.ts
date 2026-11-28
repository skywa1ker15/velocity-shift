/**
 * Geometry batching. Level solids and decoration are merged into a handful of big buffers
 * (one draw call each) carrying the custom attributes WorldMaterial needs.
 */
import * as THREE from 'three';
import type { RoleColor } from '../multiverse/uniforms';

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _q = new THREE.Quaternion();

// face table: normal, u axis, v axis (side faces keep v vertical so wall rails stay horizontal)
const FACES: [number[], number[], number[]][] = [
  [
    [1, 0, 0],
    [0, 0, -1],
    [0, 1, 0],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, -1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [-1, 0, 0],
    [0, 1, 0],
  ],
];

/** Material role of a colour (0 = base when the colour carries none). */
const roleOf = (c: THREE.Color) => (c as Partial<RoleColor>).role ?? 0;

export type Fx = [wallrun: number, glow: number, hazard: number];

export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private face: number[] = [];
  private fx: number[] = [];
  private role: number[] = [];
  private idx: number[] = [];
  private count = 0;

  get vertexCount() {
    return this.count;
  }

  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    quat: THREE.Quaternion | null,
    color: THREE.Color,
    fx: Fx,
  ) {
    const half = [sx / 2, sy / 2, sz / 2];
    for (const [n, u, v] of FACES) {
      const fw = Math.abs(u[0]) * sx + Math.abs(u[1]) * sy + Math.abs(u[2]) * sz;
      const fh = Math.abs(v[0]) * sx + Math.abs(v[1]) * sy + Math.abs(v[2]) * sz;
      const base = this.count;
      for (let k = 0; k < 4; k++) {
        const su = k === 0 || k === 3 ? -1 : 1;
        const sv = k < 2 ? -1 : 1;
        _v.set(
          (n[0] + u[0] * su + v[0] * sv) * half[0],
          (n[1] + u[1] * su + v[1] * sv) * half[1],
          (n[2] + u[2] * su + v[2] * sv) * half[2],
        );
        _n.set(n[0], n[1], n[2]);
        if (quat) {
          _v.applyQuaternion(quat);
          _n.applyQuaternion(quat);
        }
        this.pos.push(_v.x + cx, _v.y + cy, _v.z + cz);
        this.nor.push(_n.x, _n.y, _n.z);
        this.col.push(color.r, color.g, color.b);
        this.face.push(su > 0 ? fw : 0, sv > 0 ? fh : 0, fw, fh);
        this.fx.push(fx[0], fx[1], fx[2]);
        this.role.push(roleOf(color));
        this.count++;
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  /**
   * One flat quad (p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left, counter-clockwise
   * seen from the front) with box-face detailing: ink on its four edges, seams, hatching. Trapezoids
   * and other non-rectangular quads are fine: u runs p0→p1, v runs p0→p3, both in metres.
   */
  addQuad(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    color: THREE.Color,
    fx: Fx,
  ) {
    const fw = (p0.distanceTo(p1) + p3.distanceTo(p2)) / 2;
    const fh = (p0.distanceTo(p3) + p1.distanceTo(p2)) / 2;
    if (fw < 1e-5 || fh < 1e-5) return;
    _n.subVectors(p1, p0).cross(_v.subVectors(p3, p0));
    if (_n.lengthSq() < 1e-12) _n.subVectors(p2, p1).cross(_v.subVectors(p0, p1));
    _n.normalize();
    const base = this.count;
    const role = roleOf(color);
    const pts = [p0, p1, p2, p3];
    for (let k = 0; k < 4; k++) {
      const p = pts[k];
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(color.r, color.g, color.b);
      this.face.push(k === 1 || k === 2 ? fw : 0, k >= 2 ? fh : 0, fw, fh);
      this.fx.push(fx[0], fx[1], fx[2]);
      this.role.push(role);
      this.count++;
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /**
   * A flat convex polygon (counter-clockwise seen from the front), fanned from its centroid. The face
   * coordinates encode the distance to the outline, so the polygon gets an ink line all round its
   * edge exactly like a box face.
   */
  addFan(ring: THREE.Vector3[], color: THREE.Color, fx: Fx) {
    const n = ring.length;
    if (n < 3) return;
    const c = new THREE.Vector3();
    for (const p of ring) c.add(p);
    c.multiplyScalar(1 / n);
    _n.subVectors(ring[1], ring[0]).cross(_v.subVectors(ring[2], ring[0]));
    if (_n.lengthSq() < 1e-12) return;
    _n.normalize();
    // the shortest centre-to-edge distance: the face's "half width" for the shader
    let a = Infinity;
    for (let i = 0; i < n; i++) {
      const p = ring[i],
        q = ring[(i + 1) % n];
      _v.subVectors(q, p);
      const len = _v.length();
      if (len < 1e-6) continue;
      const d = _v.clone().cross(new THREE.Vector3().subVectors(c, p)).length() / len;
      a = Math.min(a, d);
    }
    if (!isFinite(a) || a < 1e-5) return;
    const role = roleOf(color);
    const centre = this.count;
    const push = (p: THREE.Vector3, u: number) => {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(color.r, color.g, color.b);
      this.face.push(u, a, a * 2, a * 2);
      this.fx.push(fx[0], fx[1], fx[2]);
      this.role.push(role);
      this.count++;
    };
    push(c, a);
    for (const p of ring) push(p, 0);
    for (let i = 0; i < n; i++) this.idx.push(centre, centre + 1 + i, centre + 1 + ((i + 1) % n));
  }

  /** Append another builder's buffers unchanged (used to merge per-part output). */
  append(o: GeoBuilder) {
    const base = this.count;
    this.pos.push(...o.pos);
    this.nor.push(...o.nor);
    this.col.push(...o.col);
    this.face.push(...o.face);
    this.fx.push(...o.fx);
    this.role.push(...o.role);
    for (const i of o.idx) this.idx.push(i + base);
    this.count += o.count;
  }

  /** Triangles written so far. */
  get triangleCount() {
    return this.idx.length / 3;
  }

  /** Raw positions (read-only use: tests and bounds). */
  get positions(): readonly number[] {
    return this.pos;
  }

  /** Append any three.js geometry (transformed), without box-face detailing. */
  addGeometry(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color, fx: Fx) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const base = this.count;
    matrix.decompose(_v, _q, _n);
    const rot = _q.clone();
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      _n.fromBufferAttribute(nrm, i).applyQuaternion(rot).normalize();
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(color.r, color.g, color.b);
      this.face.push(50, 50, 100, 100); // far from any edge: no rim, no seams
      this.fx.push(fx[0], fx[1], fx[2]);
      this.role.push(roleOf(color));
      this.idx.push(base + i);
      this.count++;
    }
    if (g !== geo) g.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(this.face, 4));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 3));
    g.setAttribute('aRole', new THREE.Float32BufferAttribute(this.role, 1));
    g.setIndex(
      this.count > 65535
        ? new THREE.Uint32BufferAttribute(this.idx, 1)
        : new THREE.Uint16BufferAttribute(this.idx, 1),
    );
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** One-off box geometry with world-material attributes (dynamic entities). */
export function boxGeometry(
  sx: number,
  sy: number,
  sz: number,
  color: THREE.Color,
  fx: Fx,
): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.addBox(0, 0, 0, sx, sy, sz, null, color, fx);
  return b.build();
}

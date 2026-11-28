/**
 * Kit: the construction primitives every VELOCITY: SHIFT generator is built from.
 *
 * A Kit writes into GeoBuilder buffers (the world material's attributes, so every face gets the
 * game's ink edges, seams and hatching) through a local transform. It knows two layers:
 *   - `mass`: the silhouette (always drawn),
 *   - `detail`: fins, ribs, greebles (drawn near the camera only; see LevelView's LOD chunks).
 * Each primitive is built from flat quads and fans, never from smooth three.js meshes, so
 * chamfers, tapers and wedges are still inked like the course's boxes.
 *
 * Kits also record the world-space bounds of every named part, which tests use for clearance and
 * which breakable objects can use to split an assembly into separable pieces.
 */
import * as THREE from 'three';
import { GeoBuilder, type Fx } from '../render/geometry';

export interface Paint {
  color: THREE.Color;
  fx: Fx;
}

export interface Aabb {
  min: [number, number, number];
  max: [number, number, number];
}

export interface PartRecord {
  name: string;
  layer: 'mass' | 'detail';
  aabb: Aabb;
  /** First triangle of this part in its layer's builder, and how many it wrote. */
  start: number;
  count: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  readonly mass: GeoBuilder;
  readonly detail: GeoBuilder;
  readonly parts: PartRecord[] = [];
  /** Local → world transform applied to every point. */
  readonly matrix = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private layer: 'mass' | 'detail' = 'mass';
  private open: {
    name: string;
    mass: number;
    detail: number;
    min: THREE.Vector3;
    max: THREE.Vector3;
  } | null = null;

  constructor(mass = new GeoBuilder(), detail = new GeoBuilder()) {
    this.mass = mass;
    this.detail = detail;
  }

  // ----- transform and layer ---------------------------------------------------------------
  push(m: THREE.Matrix4) {
    this.stack.push(this.matrix.clone());
    this.matrix.multiply(m);
    return this;
  }
  pop() {
    const m = this.stack.pop();
    if (m) this.matrix.copy(m);
    return this;
  }
  /** Run `fn` with a translated / yawed / rotated local frame. */
  frame(at: THREE.Vector3Like, q: THREE.Quaternion | null, fn: () => void) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(at.x, at.y, at.z),
      q ?? new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 1),
    );
    this.push(m);
    try {
      fn();
    } finally {
      this.pop();
    }
  }
  use(layer: 'mass' | 'detail') {
    this.layer = layer;
    return this;
  }
  get out(): GeoBuilder {
    return this.layer === 'mass' ? this.mass : this.detail;
  }

  /** Start a named part: everything until `end()` is recorded as one separable piece. */
  begin(name: string) {
    this.end();
    this.open = {
      name,
      mass: this.mass.triangleCount,
      detail: this.detail.triangleCount,
      min: new THREE.Vector3(Infinity, Infinity, Infinity),
      max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
    };
    return this;
  }
  end() {
    const o = this.open;
    if (!o) return;
    this.open = null;
    const aabb: Aabb = { min: o.min.toArray() as Aabb['min'], max: o.max.toArray() as Aabb['max'] };
    // a part's triangles are contiguous in each layer (parts never nest); when both layers share
    // one builder, the whole range is recorded once, as mass
    const same = this.mass === this.detail;
    for (const layer of same ? (['mass'] as const) : (['mass', 'detail'] as const)) {
      const b = layer === 'mass' ? this.mass : this.detail;
      const start = layer === 'mass' ? o.mass : o.detail;
      const count = b.triangleCount - start;
      if (count > 0) this.parts.push({ name: o.name, layer, start, count, aabb });
    }
  }

  private w(p: THREE.Vector3): THREE.Vector3 {
    p.applyMatrix4(this.matrix);
    if (this.open) {
      this.open.min.min(p);
      this.open.max.max(p);
    }
    return p;
  }

  // ----- faces -----------------------------------------------------------------------------
  /** A quad given in local space (bottom-left, bottom-right, top-right, top-left). */
  quad(
    p0: THREE.Vector3Like,
    p1: THREE.Vector3Like,
    p2: THREE.Vector3Like,
    p3: THREE.Vector3Like,
    paint: Paint,
  ) {
    this.out.addQuad(
      this.w(_a.copy(p0)),
      this.w(_b.copy(p1)),
      this.w(_c.copy(p2)),
      this.w(_d.copy(p3)),
      paint.color,
      paint.fx,
    );
  }
  /** A flat convex polygon given in local space, counter-clockwise seen from the front. */
  fan(ring: THREE.Vector3Like[], paint: Paint) {
    this.out.addFan(
      ring.map((p) => this.w(new THREE.Vector3(p.x, p.y, p.z))),
      paint.color,
      paint.fx,
    );
  }

  // ----- solids ----------------------------------------------------------------------------
  /** Axis-aligned (in the local frame) box from its centre and full size. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, paint: Paint) {
    this.frustum(cx, cy - sy / 2, cz, sx, sz, sx, sz, sy, paint);
  }

  /**
   * A box standing on y0 with no bottom face: for posts, masts and props resting on a surface
   * (the hidden contact face would only be a coplanar duplicate of that surface).
   */
  post(cx: number, y0: number, cz: number, sx: number, h: number, sz: number, paint: Paint) {
    this.frustum(cx, y0, cz, sx, sz, sx, sz, h, paint, 0, 0, { bottom: false });
  }

  /** Box from min/max corners. */
  boxMinMax(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint) {
    this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, paint);
  }

  /**
   * A frustum: a bottom rectangle (bw × bd) at y0 and a top rectangle (tw × td) at y0 + h, both
   * centred on (cx, cz) unless the top is shifted by (ox, oz). Covers boxes, tapers, chamfered
   * keels, sloped plinths and leaning setbacks. Faces of zero width are skipped (pyramids).
   */
  frustum(
    cx: number,
    y0: number,
    cz: number,
    bw: number,
    bd: number,
    tw: number,
    td: number,
    h: number,
    paint: Paint,
    ox = 0,
    oz = 0,
    caps: { top?: boolean; bottom?: boolean } = {},
  ) {
    const y1 = y0 + h;
    const b = [
      new THREE.Vector3(cx - bw / 2, y0, cz + bd / 2),
      new THREE.Vector3(cx + bw / 2, y0, cz + bd / 2),
      new THREE.Vector3(cx + bw / 2, y0, cz - bd / 2),
      new THREE.Vector3(cx - bw / 2, y0, cz - bd / 2),
    ];
    const t = [
      new THREE.Vector3(cx + ox - tw / 2, y1, cz + oz + td / 2),
      new THREE.Vector3(cx + ox + tw / 2, y1, cz + oz + td / 2),
      new THREE.Vector3(cx + ox + tw / 2, y1, cz + oz - td / 2),
      new THREE.Vector3(cx + ox - tw / 2, y1, cz + oz - td / 2),
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(b[i], b[j], t[j], t[i], paint);
    }
    if (caps.top !== false && tw > 1e-4 && td > 1e-4) this.quad(t[0], t[1], t[2], t[3], paint);
    if (caps.bottom !== false && bw > 1e-4 && bd > 1e-4) this.quad(b[3], b[2], b[1], b[0], paint);
  }

  /**
   * A regular n-sided prism or taper standing on y0: radius r0 at the foot, r1 at the head
   * (r1 = 0 makes a spire). `flute` (0..1) alternates the radius of every other corner, which
   * turns a cylinder into a fluted column or a star-section tower.
   */
  prism(
    cx: number,
    y0: number,
    cz: number,
    n: number,
    r0: number,
    r1: number,
    h: number,
    paint: Paint,
    o: { flute?: number; twist?: number; phase?: number; caps?: boolean } = {},
  ) {
    const flute = o.flute ?? 0,
      twist = o.twist ?? 0,
      ph = o.phase ?? 0;
    const ring = (r: number, y: number, tw: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const a = ph + tw + (i / n) * Math.PI * 2;
        const rr = r * (i % 2 && flute ? 1 - flute : 1);
        pts.push(new THREE.Vector3(cx + Math.cos(a) * rr, y, cz - Math.sin(a) * rr));
      }
      return pts;
    };
    const lo = ring(r0, y0, 0),
      hi = ring(r1, y0 + h, twist);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (r1 < 1e-4) this.fan([lo[i], lo[j], hi[i]], paint);
      else this.quad(lo[i], lo[j], hi[j], hi[i], paint);
    }
    if (o.caps !== false) {
      if (r1 > 1e-4) this.fan(hi, paint);
      this.fan([...lo].reverse(), paint);
    }
  }

  /**
   * A beam of rectangular section (w across, t deep) from a to b, in local space. `up` picks the
   * beam's roll; it falls back to another axis when the beam runs along it.
   */
  beam(
    a: THREE.Vector3Like,
    b: THREE.Vector3Like,
    w: number,
    t: number,
    paint: Paint,
    up: THREE.Vector3 = UP,
  ) {
    _z.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = _z.length();
    if (len < 1e-4) return;
    _z.multiplyScalar(1 / len);
    _x.crossVectors(Math.abs(_z.dot(up)) > 0.98 ? new THREE.Vector3(1, 0, 0) : up, _z).normalize();
    _y.crossVectors(_z, _x).normalize();
    const m = new THREE.Matrix4().makeBasis(_x.clone(), _y.clone(), _z.clone());
    m.setPosition(a.x, a.y, a.z);
    this.push(m);
    this.box(0, 0, len / 2, w, t, len, paint);
    this.pop();
  }

  /**
   * An extruded right-angle wedge: the profile is the triangle (0,0) (w,0) (0,h) in the local XY
   * plane, extruded along Z by d (centred). Used for sloped roofs and buttresses.
   */
  wedge(x0: number, y0: number, z: number, w: number, h: number, d: number, paint: Paint) {
    const zf = z + d / 2,
      zb = z - d / 2;
    const A = (x: number, y: number, zz: number) => new THREE.Vector3(x0 + x, y0 + y, zz);
    // floor, back wall, slope
    this.quad(A(0, 0, zb), A(w, 0, zb), A(w, 0, zf), A(0, 0, zf), paint);
    this.quad(A(0, 0, zb), A(0, 0, zf), A(0, h, zf), A(0, h, zb), paint);
    this.quad(A(w, 0, zf), A(w, 0, zb), A(0, h, zb), A(0, h, zf), paint);
    this.fan([A(0, 0, zf), A(w, 0, zf), A(0, h, zf)], paint);
    this.fan([A(w, 0, zb), A(0, 0, zb), A(0, h, zb)], paint);
  }

  /** Total triangles in both layers. */
  get triangles() {
    return this.mass.triangleCount + this.detail.triangleCount;
  }
}

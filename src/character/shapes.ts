/**
 * Cheap hard-edged building blocks for the character, the sword and the guardian figures.
 *
 * The inked look gets its detail from many small, distinct, outlined forms, not from smooth
 * tessellation, so everything here is flat-shaded and counted in a handful of triangles: a box is
 * 12, a tapered plate 12, a lofted blade section a few dozen. (A rounded box, by comparison, is
 * 100 to 300.) All functions return plain geometry with `position` and `normal`, ready for
 * `PartBuilder.add`, and are pure: the same arguments always give the same triangles.
 */
import * as THREE from 'three';

export type P3 = [number, number, number];

/**
 * Flat-shaded geometry from polygons. With `centre`, every face is wound to face away from that
 * point, so callers do not have to think about winding for convex solids.
 */
export function polys(faces: P3[][], centre?: P3): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  for (const face of faces) {
    if (face.length < 3) continue;
    // Newell's method: a stable normal even for slightly non-planar quads
    let nx = 0,
      ny = 0,
      nz = 0,
      cx = 0,
      cy = 0,
      cz = 0;
    for (let i = 0; i < face.length; i++) {
      const a = face[i],
        b = face[(i + 1) % face.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
      cx += a[0];
      cy += a[1];
      cz += a[2];
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) continue; // degenerate (collapsed to a line or a point)
    nx /= l;
    ny /= l;
    nz /= l;
    let f = face;
    if (centre) {
      const n = face.length;
      if (nx * (cx / n - centre[0]) + ny * (cy / n - centre[1]) + nz * (cz / n - centre[2]) < 0) {
        f = face.slice().reverse();
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }
    for (let i = 1; i < f.length - 1; i++) {
      const a = f[0],
        b = f[i],
        c = f[i + 1];
      // skip slivers (two corners on the same spot)
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2],
        vx = c[0] - a[0],
        vy = c[1] - a[1],
        vz = c[2] - a[2];
      if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-12) continue;
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * A box whose top can be a different size from its bottom and shifted sideways: plates, wedges,
 * boots, armour lames. Centred on the origin in Y (bottom at -h/2, top at +h/2).
 * 12 triangles.
 */
export function taper(
  wb: number,
  db: number,
  wt: number,
  dt: number,
  h: number,
  ox = 0,
  oz = 0,
): THREE.BufferGeometry {
  const y0 = -h / 2,
    y1 = h / 2;
  const b: P3[] = [
    [-wb / 2, y0, -db / 2],
    [wb / 2, y0, -db / 2],
    [wb / 2, y0, db / 2],
    [-wb / 2, y0, db / 2],
  ];
  const t: P3[] = [
    [ox - wt / 2, y1, oz - dt / 2],
    [ox + wt / 2, y1, oz - dt / 2],
    [ox + wt / 2, y1, oz + dt / 2],
    [ox - wt / 2, y1, oz + dt / 2],
  ];
  const faces: P3[][] = [b, t];
  for (let i = 0; i < 4; i++) faces.push([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]]);
  return polys(faces, [ox / 2, 0, oz / 2]);
}

/** A plain box, centred. 12 triangles. */
export const box = (w: number, h: number, d: number) => taper(w, d, w, d, h);

/**
 * A polygon in the XY plane (it may be concave) given thickness along Z, centred on Z = 0.
 * Sides are flat. Blades, fins, crests, guard arms.
 */
export function slab(pts: [number, number][], depth: number): THREE.BufferGeometry {
  const contour = pts.map(([x, y]) => new THREE.Vector2(x, y));
  // work on a counter-clockwise copy so the caps and the sides agree about "outside"
  if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const z = depth / 2;
  const faces: P3[][] = [];
  for (const [a, b, c] of tris) {
    faces.push([
      [contour[a].x, contour[a].y, z],
      [contour[b].x, contour[b].y, z],
      [contour[c].x, contour[c].y, z],
    ]);
    faces.push([
      [contour[c].x, contour[c].y, -z],
      [contour[b].x, contour[b].y, -z],
      [contour[a].x, contour[a].y, -z],
    ]);
  }
  const n = contour.length;
  for (let i = 0; i < n; i++) {
    const a = contour[i],
      b = contour[(i + 1) % n];
    faces.push([
      [a.x, a.y, z],
      [a.x, a.y, -z],
      [b.x, b.y, -z],
      [b.x, b.y, z],
    ]);
  }
  return polys(faces);
}

/**
 * Skin between cross-sections: each section is a loop of the same number of points; the result
 * is the faces between consecutive loops, wound to face away from the loops' centres.
 *
 * `edges` picks which sides of the loop to build (edge i runs from point i to i + 1), so one
 * loft can be added to a PartBuilder in several colours (a blade's bevel, flat, fuller, spine).
 * `capStart` / `capEnd` close the ends with a fan around the loop's centre.
 */
export function loft(
  sections: P3[][],
  o: { edges?: number[]; capStart?: boolean; capEnd?: boolean; sides?: boolean } = {},
): THREE.BufferGeometry {
  const n = sections[0].length;
  const pos: number[] = [];
  const nor: number[] = [];
  const mid = (s: P3[]): P3 => {
    let x = 0,
      y = 0,
      z = 0;
    for (const p of s) {
      x += p[0];
      y += p[1];
      z += p[2];
    }
    return [x / s.length, y / s.length, z / s.length];
  };
  const tri = (a: P3, b: P3, c: P3, away: P3) => {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return;
    nx /= l;
    ny /= l;
    nz /= l;
    const gx = (a[0] + b[0] + c[0]) / 3 - away[0],
      gy = (a[1] + b[1] + c[1]) / 3 - away[1],
      gz = (a[2] + b[2] + c[2]) / 3 - away[2];
    if (nx * gx + ny * gy + nz * gz < 0) {
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
      nor.push(-nx, -ny, -nz, -nx, -ny, -nz, -nx, -ny, -nz);
    } else {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
  };
  if (o.sides !== false)
    for (let s = 0; s < sections.length - 1; s++) {
      const A = sections[s],
        B = sections[s + 1];
      const ca = mid(A),
        cb = mid(B);
      const c: P3 = [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2];
      for (const i of o.edges ?? Array.from({ length: n }, (_, k) => k)) {
        const j = (i + 1) % n;
        tri(A[i], A[j], B[j], c);
        tri(A[i], B[j], B[i], c);
      }
    }
  const cap = (S: P3[], inside: P3) => {
    const c = mid(S);
    for (let i = 0; i < n; i++) tri(c, S[i], S[(i + 1) % n], inside);
  };
  if (o.capStart) cap(sections[0], mid(sections[1]));
  if (o.capEnd) cap(sections[sections.length - 1], mid(sections[sections.length - 2]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** A regular n-sided loop in the XZ plane at height y (radius rx along X, rz along Z). */
export function ringLoop(n: number, rx: number, rz: number, y: number, turn = 0, cx = 0, cz = 0): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]);
  }
  return out;
}

/** An n-sided faceted column through the given [rx, rz, y] rings (closed top and bottom). */
export function column(n: number, rings: [number, number, number][], turn = 0): THREE.BufferGeometry {
  return loft(
    rings.map(([rx, rz, y]) => ringLoop(n, rx, rz, y, turn)),
    { capStart: true, capEnd: true },
  );
}

/** A double-ended faceted crystal along +Y: a point, a waist, a point. `n` sides. */
export function crystal(n: number, r: number, len: number, waist = 0.3): THREE.BufferGeometry {
  return loft([
    ringLoop(n, 1e-5, 1e-5, 0),
    ringLoop(n, r, r, len * waist),
    ringLoop(n, r * 0.72, r * 0.72, len * 0.78),
    ringLoop(n, 1e-5, 1e-5, len),
  ]);
}

/** Triangle count of a geometry (indexed or not). */
export function triangles(g: THREE.BufferGeometry): number {
  const i = g.getIndex();
  return (i ? i.count : g.getAttribute('position').count) / 3;
}

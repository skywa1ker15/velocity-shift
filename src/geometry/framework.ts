/**
 * Frameworks: trusses, sky-bridges and fluted columns. Exposed structure is the cheapest way to
 * make a silhouette read as engineered: lots of edges for the ink, very few triangles.
 */
import * as THREE from 'three';
import type { Kit, Paint } from './kit';
import type { ArchPaint } from './paint';

const _d = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * A box-section Warren truss from a to b (local space). `width` across, `depth` tall, measured
 * from the line a→b downwards (a and b are on the top chords' centre line).
 */
export function buildTruss(
  kit: Kit,
  a: THREE.Vector3Like,
  b: THREE.Vector3Like,
  width: number,
  depth: number,
  chord: Paint,
  web: Paint,
  member = Math.max(0.12, Math.min(width, depth) * 0.09),
) {
  _d.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const len = _d.length();
  if (len < 0.5) return;
  _d.normalize();
  _s.crossVectors(UP, _d);
  if (_s.lengthSq() < 1e-6) _s.set(1, 0, 0);
  _s.normalize();
  const down = new THREE.Vector3().crossVectors(_s, _d).normalize(); // ⟂ to the truss, mostly -Y
  if (down.y > 0) down.negate();
  const at = (t: number, side: number, low: number) =>
    new THREE.Vector3(a.x, a.y, a.z)
      .addScaledVector(_d, t * len)
      .addScaledVector(_s, (side * width) / 2)
      .addScaledVector(down, low * depth);
  // four chords
  for (const side of [-1, 1])
    for (const low of [0, 1]) kit.beam(at(0, side, low), at(1, side, low), member * 1.3, member * 1.3, chord);
  const bays = Math.max(1, Math.round(len / Math.max(depth, 1.2)));
  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    // verticals on both faces and a cross-frame below: every member type has its own section, so
    // no two members meeting at a node share a face plane (no z-fighting at the joints)
    for (const side of [-1, 1]) kit.beam(at(t, side, 0), at(t, side, 1), member, member, web);
    kit.beam(at(t, -1, 1), at(t, 1, 1), member * 0.78, member * 0.78, web);
    if (i < bays) {
      const t2 = (i + 1) / bays;
      // diagonals alternate direction: the zig-zag that makes it read as a truss
      for (const side of [-1, 1]) {
        // consecutive diagonals meet at a node: alternate their section so their faces never coincide
        const ds = member * (i % 2 ? 0.62 : 0.54);
        if (i % 2) kit.beam(at(t, side, 0), at(t2, side, 1), ds, ds, web);
        else kit.beam(at(t, side, 1), at(t2, side, 0), ds, ds, web);
      }
    }
  }
}

/** A covered sky-bridge from a to b (local; both points on the deck's centre line). */
export function buildSkyBridge(
  kit: Kit,
  a: THREE.Vector3Like,
  b: THREE.Vector3Like,
  width: number,
  p: ArchPaint,
) {
  const depth = Math.max(1.5, width * 0.55);
  kit.use('mass');
  buildTruss(
    kit,
    { x: a.x, y: a.y + depth, z: a.z },
    { x: b.x, y: b.y + depth, z: b.z },
    width,
    depth,
    p.trim,
    p.deep,
  );
  // deck and glazed tube inside the truss
  _d.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const len = _d.length();
  const yaw = Math.atan2(_d.x, _d.z);
  const pitch = -Math.atan2(_d.y, Math.hypot(_d.x, _d.z));
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  kit.frame({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, q, () => {
    kit.box(0, 0.15, 0, width * 0.86, 0.3, len, p.body);
    kit.box(0, depth * 0.5, 0, width * 0.7, depth * 0.55, len * 0.98, p.glass);
    kit.use('detail').box(0, 0.36, 0, width * 0.5, 0.06, len * 0.96, p.light);
    kit.use('mass');
  });
}

/** A fluted column shaft standing on y = 0 (local), radius r, height h. */
export function buildFlutedShaft(kit: Kit, r: number, h: number, paint: Paint) {
  kit.prism(0, 0, 0, 16, r, r * 0.94, h, paint, { flute: 0.1, phase: Math.PI / 16 });
}

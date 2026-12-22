/**
 * Models for the level's moving pieces: what a crusher, a laser, a moving platform, a collapsing
 * floor, a blinking panel and a rotor look like beyond their collision box.
 *
 * Everything is written into the entity's one mesh through the geometry kit (no extra draw
 * calls) in the entity's local frame (origin at its centre). Lethal pieces are modelled inside
 * their collider: what looks dangerous is exactly what kills. Walkable pieces keep the collider's
 * top surface; what is added hangs underneath or lies flat on the edges.
 */
import * as THREE from 'three';
import type { Kit, Paint } from '../geometry/kit';
import type { JumpPadDef, RailDef, SwingDef } from '../levels/types';

export interface EntityPaints {
  hazard: Paint;
  dark: Paint;
  /** Lit accent trim. */
  light: Paint;
  /** The piece's own surface colour, unlit. */
  body: Paint;
}

type Size = readonly [number, number, number];
type Axis = 0 | 1 | 2;

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const Y = new THREE.Vector3(0, 1, 0);

/** Run `fn` in a frame whose +Y points along `axis` (times `sgn`), placed `at` along that axis. */
function along(kit: Kit, axis: Axis, sgn: number, at: number, fn: () => void) {
  const dir = AXES[axis].clone().multiplyScalar(sgn);
  const q = new THREE.Quaternion().setFromUnitVectors(Y, dir);
  kit.frame(dir.clone().multiplyScalar(at), q, fn);
}

/** What kind of lethal shape a box is: a thin bar, a thin sheet, or a block. */
export function lethalShape(s: Size): 'beam' | 'curtain' | 'block' {
  const sorted = [...s].sort((a, b) => a - b);
  if (sorted[0] > 0.6) return 'block';
  return sorted[1] <= 0.6 ? 'beam' : 'curtain';
}

/** The axis a box is longest along. */
export function longAxis(s: Size): Axis {
  return (s[0] >= s[1] && s[0] >= s[2] ? 0 : s[1] >= s[2] ? 1 : 2) as Axis;
}

/**
 * A crusher: a block with rows of teeth on the two faces it travels toward, clamped by dark
 * bands carrying warning lights. `axis` is its direction of travel.
 */
export function crusher(kit: Kit, s: Size, axis: Axis, p: EntityPaints) {
  const L = s[axis];
  const tooth = Math.min(0.28, L * 0.2);
  const core: [number, number, number] = [s[0] - 0.05, s[1] - 0.05, s[2] - 0.05];
  core[axis] = L - 2 * tooth;
  kit.box(0, 0, 0, core[0], core[1], core[2], p.hazard);
  const [a, b] = ([0, 1, 2] as Axis[]).filter((k) => k !== axis);
  const U = s[a],
    V = s[b];
  const nu = Math.max(1, Math.min(10, Math.round(U / 0.6))),
    nv = Math.max(1, Math.min(6, Math.round(V / 0.6)));
  for (const sgn of [-1, 1])
    along(kit, axis, sgn, L / 2 - tooth, () => {
      // in this frame the face lies in the local XZ plane; which of U and V falls on X depends
      // on the rotation, so lay the grid by the frame's own axes
      const ex = new THREE.Vector3(1, 0, 0).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(Y, AXES[axis].clone().multiplyScalar(sgn)),
      );
      const xIsA = Math.abs(ex.getComponent(a)) > 0.5;
      const X = xIsA ? U : V,
        Z = xIsA ? V : U;
      const nx = xIsA ? nu : nv,
        nz = xIsA ? nv : nu;
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++)
          kit.frustum(
            ((i + 0.5) / nx - 0.5) * X,
            0,
            ((j + 0.5) / nz - 0.5) * Z,
            (X / nx) * 0.9,
            (Z / nz) * 0.9,
            0,
            0,
            tooth,
            p.hazard,
            0,
            0,
            { bottom: false },
          );
    });
  // two clamps round the body, a strip of light on each
  const band = Math.min(0.5, core[axis] * 0.16);
  for (const sgn of [-1, 1]) {
    const at = sgn * core[axis] * 0.27;
    const sz: [number, number, number] = [s[0] - 0.012, s[1] - 0.012, s[2] - 0.012];
    sz[axis] = band;
    const c: [number, number, number] = [0, 0, 0];
    c[axis] = at;
    kit.box(c[0], c[1], c[2], sz[0], sz[1], sz[2], p.dark);
    const lt: [number, number, number] = [s[0], s[1], s[2]];
    lt[axis] = band * 0.22;
    kit.box(c[0], c[1], c[2], lt[0], lt[1], lt[2], p.light);
  }
}

/** A laser bar: an emitter housing at each end and the beam between them. */
export function laserBeam(kit: Kit, s: Size, p: EntityPaints) {
  const axis = longAxis(s);
  const L = s[axis];
  const e = Math.min(0.32, L * 0.08);
  for (const sgn of [-1, 1]) {
    const c: [number, number, number] = [0, 0, 0];
    c[axis] = sgn * (L / 2 - e / 2);
    const sz: [number, number, number] = [s[0], s[1], s[2]];
    sz[axis] = e;
    kit.box(c[0], c[1], c[2], sz[0], sz[1], sz[2], p.dark);
    // the lens, facing down the beam
    const l: [number, number, number] = [s[0] * 0.7, s[1] * 0.7, s[2] * 0.7];
    l[axis] = e * 0.3;
    c[axis] = sgn * (L / 2 - e - l[axis] / 2);
    kit.box(c[0], c[1], c[2], l[0], l[1], l[2], p.light);
  }
  const beam: [number, number, number] = [s[0] * 0.55, s[1] * 0.55, s[2] * 0.55];
  beam[axis] = L - 2 * e;
  kit.box(0, 0, 0, beam[0], beam[1], beam[2], p.hazard);
}

/** A laser curtain: a dark frame, upright emitter bars, and the sheet of light they hold. */
export function laserCurtain(kit: Kit, s: Size, p: EntityPaints) {
  const order = ([0, 1, 2] as Axis[]).sort((a, b) => s[a] - s[b]);
  const [T, B, A] = order; // thin, across, along
  const e = Math.min(0.16, s[B] * 0.1);
  const box = (ca: number, cb: number, sa: number, sb: number, st: number, paint: Paint) => {
    const c: [number, number, number] = [0, 0, 0],
      z: [number, number, number] = [0, 0, 0];
    c[A] = ca;
    c[B] = cb;
    z[A] = sa;
    z[B] = sb;
    z[T] = st;
    kit.box(c[0], c[1], c[2], z[0], z[1], z[2], paint);
  };
  for (const sgn of [-1, 1]) {
    box(sgn * (s[A] / 2 - e / 2), 0, e, s[B], s[T], p.dark);
    box(0, sgn * (s[B] / 2 - e / 2), s[A] - 2 * e, e, s[T], p.dark);
  }
  const n = Math.max(2, Math.min(14, Math.round(s[A] / 0.8)));
  const inner = s[A] - 2 * e;
  for (let i = 0; i < n; i++) box(((i + 0.5) / n - 0.5) * inner, 0, 0.07, s[B] - 2 * e, s[T] * 0.7, p.hazard);
  box(0, 0, inner, s[B] - 2 * e, s[T] * 0.22, p.hazard);
}

/**
 * Under a moving platform: a keel, a lift pod under each corner with a lit nozzle, light rails
 * beside the keel, and flat corner plates on the deck.
 */
export function platformUnder(kit: Kit, s: Size, p: EntityPaints) {
  const [w, h, d] = s;
  const y = -h / 2;
  const small = Math.min(w, d) < 2.6;
  // keel: a chamfered box hanging from the middle
  kit.frustum(0, y - 0.26, 0, w * 0.34, d * 0.34, w * 0.56, d * 0.56, 0.26, p.dark, 0, 0, { top: false });
  const longZ = d >= w;
  for (const sgn of [-1, 1]) {
    if (longZ) kit.box(sgn * w * 0.33, y - 0.03, 0, 0.1, 0.05, d * 0.7, p.light);
    else kit.box(0, y - 0.03, sgn * d * 0.33, w * 0.7, 0.05, 0.1, p.light);
  }
  const pods: [number, number][] = small
    ? longZ
      ? [
          [0, -1],
          [0, 1],
        ]
      : [
          [-1, 0],
          [1, 0],
        ]
    : [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];
  const r = Math.min(0.5, Math.min(w, d) * 0.16);
  for (const [sx, sz] of pods) {
    const x = sx * (w / 2 - r * 1.25),
      z = sz * (d / 2 - r * 1.25);
    kit.prism(x, y - 0.3, z, 6, r * 0.62, r, 0.3, p.dark, { caps: false });
    kit.prism(x, y - 0.34, z, 6, r * 0.4, r * 0.6, 0.05, p.light);
  }
  // corner plates on the deck: thin enough to run over
  if (!small)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        kit.box(sx * (w / 2 - 0.3), h / 2 + 0.006, sz * (d / 2 - 0.09), 0.6, 0.012, 0.14, p.dark);
        kit.box(sx * (w / 2 - 0.09), h / 2 + 0.006, sz * (d / 2 - 0.3), 0.14, 0.012, 0.6, p.dark);
      }
}

/**
 * A floor that will give way: hairline fractures across the deck, a dashed warning line inside
 * its rim, and underneath the straps and bent bars that are all that holds it.
 */
export function collapseDetail(kit: Kit, s: Size, p: EntityPaints, seed: number) {
  const [w, h, d] = s;
  const top = h / 2 + 0.006;
  let a = seed >>> 0 || 7;
  const rnd = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
  // dashed rim
  const dash = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.floor(len / 0.9));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = x0 + (x1 - x0) * t,
        z = z0 + (z1 - z0) * t;
      if (x1 !== x0) kit.box(x, top, z, (len / n) * 0.5, 0.012, 0.07, p.light);
      else kit.box(x, top, z, 0.07, 0.012, (len / n) * 0.5, p.light);
    }
  };
  const ix = w / 2 - 0.2,
    iz = d / 2 - 0.2;
  dash(-ix, -iz, ix, -iz);
  dash(-ix, iz, ix, iz);
  dash(-ix, -iz, -ix, iz);
  dash(ix, -iz, ix, iz);
  // fractures: three broken lines from one flaw off-centre
  const fx = (rnd() - 0.5) * w * 0.3,
    fz = (rnd() - 0.5) * d * 0.3;
  for (let k = 0; k < 3; k++) {
    let x = fx,
      z = fz;
    let ang = (k / 3) * Math.PI * 2 + rnd();
    for (let i = 0; i < 3; i++) {
      const len = Math.min(w, d) * (0.14 + rnd() * 0.1);
      const nx = x + Math.cos(ang) * len,
        nz = z + Math.sin(ang) * len;
      if (Math.abs(nx) > ix || Math.abs(nz) > iz) break;
      kit.beam({ x, y: top, z }, { x: nx, y: top, z: nz }, 0.045, 0.012, p.dark);
      x = nx;
      z = nz;
      ang += (rnd() - 0.5) * 1.2;
    }
  }
  // underneath: two straps crossing, and bars hanging loose
  const y = -h / 2 - 0.05;
  kit.beam({ x: -w * 0.42, y, z: -d * 0.42 }, { x: w * 0.42, y, z: d * 0.42 }, 0.16, 0.07, p.dark);
  kit.beam({ x: w * 0.42, y, z: -d * 0.42 }, { x: -w * 0.42, y, z: d * 0.42 }, 0.16, 0.07, p.dark);
  for (let i = 0; i < 5; i++) {
    const x = (rnd() - 0.5) * w * 0.8,
      z = (rnd() - 0.5) * d * 0.8;
    kit.beam(
      { x, y: -h / 2, z },
      { x: x + (rnd() - 0.5) * 0.4, y: -h / 2 - 0.3 - rnd() * 0.45, z: z + (rnd() - 0.5) * 0.4 },
      0.045,
      0.045,
      p.dark,
    );
  }
}

/** A blinking panel: a dark frame round the sheet (corner blocks and a rim underneath). */
export function blinkFrame(kit: Kit, s: Size, p: EntityPaints) {
  const [w, h, d] = s;
  const c = Math.min(0.35, Math.min(w, d) * 0.08);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      kit.box(sx * (w / 2 - c / 2), 0, sz * (d / 2 - c / 2), c + 0.01, h + 0.012, c + 0.01, p.dark);
  for (const sgn of [-1, 1]) {
    kit.box(0, -h / 2 + 0.05, sgn * (d / 2 - 0.05), w - 2 * c, 0.1, 0.1, p.dark);
    kit.box(sgn * (w / 2 - 0.05), -h / 2 + 0.05, 0, 0.1, 0.1, d - 2 * c, p.dark);
  }
  kit.prism(0, -h / 2 - 0.12, 0, 6, c * 0.9, c * 1.4, 0.12, p.light);
}

/** A rotor: a hub where the arms meet, and a lit cap on the end of every long arm. */
export function rotorHub(kit: Kit, parts: readonly { p: Size; s: Size }[], p: EntityPaints) {
  const arms = parts.filter((q) => Math.max(q.s[0], q.s[2]) >= 8 && Math.min(q.s[0], q.s[2]) <= 1);
  if (!arms.length) return;
  const t = Math.max(...arms.map((q) => q.s[1]));
  const y = arms[0].p[1];
  kit.prism(arms[0].p[0], y - t / 2 - 0.2, arms[0].p[2], 8, 1.0, 0.8, t + 0.5, p.dark);
  kit.prism(arms[0].p[0], y + t / 2 + 0.3, arms[0].p[2], 8, 0.5, 0.35, 0.08, p.light);
  for (const q of arms) {
    const ax = q.s[0] >= q.s[2] ? 0 : 2;
    for (const sgn of [-1, 1]) {
      const c: [number, number, number] = [q.p[0], q.p[1], q.p[2]];
      c[ax] += sgn * (q.s[ax] / 2 - 0.15);
      const sz: [number, number, number] = [q.s[0] + 0.02, q.s[1] + 0.02, q.s[2] + 0.02];
      sz[ax] = 0.3;
      kit.box(c[0], c[1], c[2], sz[0], sz[1], sz[2], p.light);
    }
  }
}

/**
 * A grind rail: a lit bar on a dark spine, with clamps along it, a flared lip where it is caught
 * and a lit stop at the far end. The lit bar's top is the line the runner's feet follow.
 */
export function railArt(kit: Kit, d: RailDef, p: EntityPaints) {
  const v = d.pts.map((q) => new THREE.Vector3(q[0] - d.p[0], q[1] - d.p[1], q[2] - d.p[2]));
  const top = (a: THREE.Vector3, dy: number) => new THREE.Vector3(a.x, a.y + dy, a.z);
  for (let i = 1; i < v.length; i++) {
    kit.beam(top(v[i - 1], -0.05), top(v[i], -0.05), 0.2, 0.1, p.light);
    kit.beam(top(v[i - 1], -0.2), top(v[i], -0.2), 0.34, 0.2, p.dark);
    if (i % 3 === 0)
      kit.beam(top(v[i], -0.24), top(v[i].clone().lerp(v[i - 1], 0.25), -0.24), 0.62, 0.16, p.body);
  }
  // the lip: two arms opening toward the runner, to be seen from the floor
  const a = v[0],
    f = v[1].clone().sub(a).setY(0).normalize();
  const side = new THREE.Vector3(f.z, 0, -f.x);
  for (const s of [-1, 1])
    kit.beam(
      top(a, -0.06),
      top(
        a
          .clone()
          .addScaledVector(f, -1.1)
          .addScaledVector(side, s * 0.9),
        -0.1,
      ),
      0.16,
      0.08,
      p.light,
    );
  const e = v[v.length - 1];
  const g = e
    .clone()
    .sub(v[v.length - 2])
    .normalize();
  kit.beam(top(e, -0.12), top(e.clone().addScaledVector(g, 0.22), -0.12), 0.7, 0.34, p.light);
}

/** A bounce pad: a sprung plate in a dark frame, with a chevron pointing where it throws. */
export function bouncePad(kit: Kit, d: JumpPadDef, p: EntityPaints) {
  const [w, h, l] = d.s;
  const y = -h / 2;
  kit.box(0, y + 0.02, 0, w, 0.1, l, p.dark);
  kit.box(0, y + 0.09, 0, w - 0.5, 0.06, l - 0.5, p.light);
  kit.box(0, y + 0.13, 0, w - 0.95, 0.04, l - 0.95, p.body);
  const dir = new THREE.Vector3(d.to![0] - d.p[0], 0, d.to![2] - d.p[2]).normalize();
  const r = Math.min(w, l) * 0.26;
  const side = new THREE.Vector3(dir.z, 0, -dir.x);
  for (const at of [-0.5, 0.5]) {
    const tip = dir
      .clone()
      .multiplyScalar(r * (at + 0.6))
      .setY(y + 0.17);
    for (const s of [-1, 1])
      kit.beam(
        tip,
        tip
          .clone()
          .addScaledVector(dir, -r * 0.8)
          .addScaledVector(side, s * r),
        0.22,
        0.05,
        p.light,
      );
  }
}

/** A swinging bar in its beam's frame: a hub, two ropes, and the lit bar with dark grips. */
export function swingArt(kit: Kit, d: SwingDef, p: EntityPaints) {
  const side = new THREE.Vector3(d.dir[2], 0, -d.dir[0]);
  const at = (s: number, y: number) => side.clone().multiplyScalar(s).setY(y);
  const w = d.width / 2,
    y = -d.rope;
  for (const s of [-1, 1]) {
    kit.beam(at(s * w * 0.86, 0.1), at(s * w * 0.86, y), 0.07, 0.07, p.dark);
    kit.beam(at(s * w * 0.86 - 0.12, -0.05), at(s * w * 0.86 + 0.12, -0.05), 0.26, 0.26, p.body);
    // the grips, a hand's width either side of the middle, and the lit ends
    kit.beam(at(s * 0.12, y), at(s * 0.46, y), 0.15, 0.15, p.dark);
    kit.beam(at(s * 0.5, y), at(s * w, y), 0.13, 0.13, p.light);
    kit.beam(at(s * w, y), at(s * (w + 0.14), y), 0.24, 0.24, p.body);
  }
  kit.beam(at(-0.5, y), at(0.5, y), 0.09, 0.09, p.light);
}

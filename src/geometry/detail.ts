/**
 * Environment detail built with the kit: the geometry of what levels/world/details.ts places
 * along a course's edges.
 *
 * Each builder works in the detail's own frame: the origin is a point on the floor's rim at the
 * height of its top, +X points outward off the rim, +Y up, +Z along the rim. Anything taller than
 * grass stands on a ledge hung just outside the rim (x > 0), never on the walkable floor (x < 0),
 * where only grit and grass go. All of it is written to the detail layer of the chunk it stands
 * in, so it costs no draw calls and is drawn only near the camera.
 */
import * as THREE from 'three';
import type { DetailDef } from '../levels/world/details';
import type { Kit, Paint } from './kit';
import { Rng } from './rng';

export interface DetailPaints {
  /** Dressed stone: the colour of the course's own architecture. */
  stone: Paint;
  /** The same stone in shadow (broken faces, the ledge). */
  shade: Paint;
  dark: Paint;
  /** Pipework and posts. */
  metal: Paint;
  /** Lit trim: indicator lights, lamps. */
  light: Paint;
  /** Leaves, and the darker green under them. */
  flora: Paint;
  floraDeep: Paint;
}

const X_AXIS = new THREE.Quaternion().setFromUnitVectors(
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(1, 0, 0),
);

/** The ledge hung outside the rim that tall detail stands on: a shelf on two corbels. */
function ledge(kit: Kit, z0: number, z1: number, p: DetailPaints, depth = 0.5) {
  const len = z1 - z0,
    zc = (z0 + z1) / 2;
  kit.box(depth / 2, -0.24, zc, depth, 0.2, len, p.shade);
  for (const z of [z0 + len * 0.2, z1 - len * 0.2])
    kit.frustum(0.08, -0.62, z, 0.1, 0.16, depth * 0.8, 0.16, 0.28, p.dark, depth * 0.3, 0, { top: false });
}

function rubble(kit: Kit, d: DetailDef, p: DetailPaints, r: Rng) {
  const L = d.len;
  ledge(kit, -L / 2, L / 2, p);
  // broken stone heaped on the ledge
  const n = 4 + r.int(0, 2);
  for (let i = 0; i < n; i++) {
    const z = (-0.5 + (i + 0.5) / n) * L * 0.9 + r.range(-0.15, 0.15);
    const w = r.range(0.2, 0.42),
      dd = r.range(0.22, 0.5),
      h = r.range(0.14, 0.42);
    kit.frustum(
      r.range(0.16, 0.32),
      -0.14,
      z,
      w,
      dd,
      w * r.range(0.45, 0.85),
      dd * r.range(0.45, 0.85),
      h,
      i % 2 ? p.stone : p.shade,
      r.range(-0.06, 0.06),
      r.range(-0.08, 0.08),
      { bottom: false },
    );
  }
  // a slab that slid and caught on the ledge
  kit.frustum(0.42, -0.4, r.range(-L * 0.3, L * 0.3), 0.1, 0.7, 0.1, 0.55, 0.62, p.stone, -0.22, 0.05);
  // grit on the floor beside the rim: low enough to run through
  for (let i = 0; i < 5; i++) {
    const s = r.range(0.06, 0.15);
    kit.frustum(
      -r.range(0.12, 1.0),
      0,
      r.range(-L / 2, L / 2),
      s * 1.5,
      s,
      s,
      s * 0.6,
      s * 0.6,
      i % 2 ? p.shade : p.stone,
      0,
      0,
      { bottom: false },
    );
  }
}

function pipes(kit: Kit, d: DetailDef, p: DetailPaints, r: Rng) {
  const L = d.len,
    a = -L / 2,
    b = L / 2;
  // two runs along the side face
  kit.box(0.13, -0.32, 0, 0.15, 0.15, L, p.metal);
  kit.box(0.1, -0.6, (a + b) / 2 + 0.3, 0.1, 0.1, L - 0.6, p.dark);
  // clamps
  const n = Math.max(2, Math.round(L / 1.9));
  for (let i = 0; i < n; i++) {
    const z = a + ((i + 0.5) / n) * L;
    kit.box(0.11, -0.45, z, 0.24, 0.46, 0.07, p.dark);
  }
  // the big run turns down at one end, through a flange
  const end = r.sign() > 0 ? b - 0.08 : a + 0.08;
  kit.box(0.13, -0.32 - 0.9, end, 0.15, 1.8, 0.15, p.metal);
  kit.box(0.13, -0.5, end, 0.24, 0.07, 0.24, p.dark);
  kit.box(0.13, -1.9, end, 0.24, 0.07, 0.24, p.dark);
  // a valve wheel on the run, and a junction box with a status light
  const vz = r.range(a + L * 0.25, b - L * 0.25);
  kit.frame({ x: 0.2, y: -0.32, z: vz }, X_AXIS, () => {
    kit.prism(0, 0, 0, 8, 0.05, 0.05, 0.14, p.dark);
    kit.prism(0, 0.14, 0, 8, 0.17, 0.17, 0.035, p.light);
  });
  const jz = -end * 0.6;
  kit.box(0.14, -0.82, jz, 0.2, 0.3, 0.36, p.dark);
  kit.box(0.245, -0.76, jz, 0.012, 0.06, 0.2, p.light);
  // above the rim, where the runner sees it: the run comes up into a hooded vent, and a
  // thinner riser carries a gauge
  kit.box(0.13, 0.3, end, 0.15, 1.1, 0.15, p.metal);
  kit.box(0.13, 0.52, end, 0.24, 0.07, 0.24, p.dark);
  kit.frustum(0.13, 0.85, end, 0.2, 0.2, 0.36, 0.36, 0.14, p.dark);
  kit.box(0.13, 1.02, end, 0.4, 0.06, 0.4, p.metal);
  const gz = -end * 0.82;
  kit.box(0.1, 0.05, gz, 0.08, 1.2, 0.08, p.dark);
  kit.frame({ x: 0.15, y: 0.62, z: gz }, X_AXIS, () => {
    kit.prism(0, 0, 0, 8, 0.13, 0.13, 0.05, p.metal);
    kit.prism(0, 0.05, 0, 8, 0.09, 0.09, 0.012, p.light);
  });
}

function cables(kit: Kit, d: DetailDef, p: DetailPaints, r: Rng) {
  const L = d.len,
    top = 1.7;
  for (const z of [-L / 2, L / 2]) {
    // a post on a foot bolted to the side face, a cross-arm, two insulators
    kit.box(0.13, -0.3, z, 0.26, 0.14, 0.22, p.dark);
    kit.post(0.14, -0.3, z, 0.09, top + 0.3, 0.09, p.metal);
    kit.box(0.14, top - 0.12, z, 0.56, 0.06, 0.07, p.metal);
    for (const x of [-0.08, 0.36]) kit.box(x, top - 0.04, z, 0.06, 0.1, 0.06, p.light);
  }
  // two cables sagging between the arms
  const seg = 5;
  for (const [x, sag] of [
    [-0.08, r.range(0.3, 0.5)],
    [0.36, r.range(0.45, 0.7)],
  ] as const) {
    let prev = { x, y: top, z: -L / 2 };
    for (let i = 1; i <= seg; i++) {
      const t = i / seg;
      const next = { x, y: top - sag * 4 * t * (1 - t), z: -L / 2 + t * L };
      kit.beam(prev, next, 0.035, 0.035, p.dark);
      prev = next;
    }
  }
  // a lamp hung from the outer cable
  const t = r.range(0.35, 0.65);
  const ly = top - 0.6 * 4 * t * (1 - t);
  kit.box(0.36, ly - 0.12, -L / 2 + t * L, 0.03, 0.2, 0.03, p.dark);
  kit.frustum(0.36, ly - 0.4, -L / 2 + t * L, 0.2, 0.2, 0.1, 0.1, 0.18, p.light);
}

function supports(kit: Kit, d: DetailDef, p: DetailPaints) {
  const L = d.len,
    y = -d.h;
  // buttress fins down the side face, a stringer through their feet, a lit rail under the rim
  const n = Math.max(2, Math.round(L / 1.7));
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + ((i + 0.5) / n) * L;
    kit.frustum(0.06, y - 1.3, z, 0.1, 0.14, 0.62, 0.14, 1.3 + d.h * 0.55, p.metal, 0.26, 0);
    kit.box(0.32, y - 0.02, z, 0.5, 0.06, 0.26, p.dark);
  }
  kit.box(0.08, y - 1.22, 0, 0.12, 0.12, L, p.dark);
  kit.box(0.02, -0.14, 0, 0.03, 0.05, L * 0.9, p.light);
  // a diagonal between the first two fins
  const z0 = -L / 2 + (0.5 / n) * L,
    z1 = -L / 2 + (1.5 / n) * L;
  kit.beam({ x: 0.09, y: y - 1.2, z: z0 }, { x: 0.09, y: y - 0.1, z: z1 }, 0.07, 0.07, p.dark);
  // each fin carries a stanchion up past the rim, and the stanchions a rail: the outrigger the
  // structure was built from, left in place
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + ((i + 0.5) / n) * L;
    kit.post(0.34, -0.05, z, 0.07, 0.75, 0.07, p.metal);
    kit.box(0.34, 0.02, z, 0.16, 0.05, 0.16, p.dark);
  }
  kit.box(0.34, 0.68, 0, 0.06, 0.06, z1 - z0 + (n - 2) * (L / n) + 0.3, p.metal);
  kit.box(0.34, 0.36, 0, 0.04, 0.04, z1 - z0 + (n - 2) * (L / n) + 0.3, p.dark);
}

function ruin(kit: Kit, d: DetailDef, p: DetailPaints, r: Rng) {
  const L = d.len;
  ledge(kit, -L / 2, L / 2, p, 0.56);
  // what is left of a parapet: courses stepping down from one end, each top broken at a slant
  const n = 3 + r.int(0, 1);
  const dir = r.sign();
  const wEach = (L * 0.72) / n;
  let h = r.range(1.05, 1.45);
  for (let i = 0; i < n; i++) {
    const z = dir * (-L * 0.36 + (i + 0.5) * wEach);
    const w = wEach * r.range(0.86, 0.98);
    kit.box(0.27, -0.14 + h / 2, z, 0.4, h, w, i % 2 ? p.stone : p.shade);
    // the broken top: a wedge of what was the next course
    kit.frustum(0.27, -0.14 + h, z, 0.4, w, 0.3, w * 0.35, r.range(0.12, 0.26), p.stone, 0, -dir * w * 0.28, {
      bottom: false,
    });
    // a course line
    if (h > 0.7) kit.box(0.27, -0.14 + h * 0.5, z, 0.42, 0.035, w + 0.01, p.dark);
    h *= r.range(0.5, 0.72);
  }
  // a column stump where the wall ended
  const cz = dir * (L * 0.36 + 0.1);
  kit.prism(0.28, -0.14, cz, 8, 0.3, 0.3, 0.12, p.shade);
  const ch = r.range(0.45, 0.85);
  kit.prism(0.28, -0.02, cz, 8, 0.23, 0.21, ch, p.stone, { flute: 0.12 });
  kit.prism(0.3, -0.02 + ch, cz, 8, 0.21, 0.09, 0.16, p.shade, { caps: true });
  // pieces fallen onto the floor: flat, underfoot
  for (let i = 0; i < 3; i++) {
    const s = r.range(0.1, 0.2);
    kit.frustum(
      -r.range(0.15, 0.9),
      0,
      r.range(-L / 2, L / 2),
      s * 2,
      s * 1.3,
      s * 1.5,
      s,
      0.07,
      p.stone,
      0,
      0,
      {
        bottom: false,
      },
    );
  }
}

function plants(kit: Kit, d: DetailDef, p: DetailPaints, r: Rng) {
  const L = d.len;
  // vines over the rim and down the side face, leaves along them
  const n = 3 + r.int(0, 2);
  for (let i = 0; i < n; i++) {
    const z = (-0.5 + (i + 0.5) / n) * L * 0.92 + r.range(-0.2, 0.2);
    const len = r.range(0.6, Math.max(0.9, Math.min(2.6, d.h + 1.6)));
    kit.box(-0.12, 0.012, z, 0.3, 0.024, 0.09, p.floraDeep);
    kit.box(0.03, -len / 2, z, 0.05, len, 0.09, p.floraDeep);
    for (let k = 0; k < 2; k++) {
      const ly = -len * (0.3 + 0.45 * k) + r.range(-0.1, 0.1);
      kit.frustum(0.05, ly - 0.09, z + (k ? 0.1 : -0.1), 0.02, 0.2, 0.02, 0.02, 0.18, p.flora, 0.08, 0);
    }
  }
  // grass along the rim: two blades a tuft, leaning
  for (let i = 0; i < 5; i++) {
    const x = -r.range(0.06, 0.8),
      z = r.range(-L / 2, L / 2);
    for (let k = 0; k < 2; k++)
      kit.frustum(
        x + k * 0.07,
        0,
        z + k * 0.05,
        0.08,
        0.03,
        0.012,
        0.012,
        r.range(0.16, 0.32),
        k ? p.flora : p.floraDeep,
        r.range(-0.08, 0.08),
        r.range(-0.08, 0.08),
        { bottom: false },
      );
  }
  // a shrub rooted in a pocket of the ledge, a few flowers lit in it
  const sz = r.range(-L * 0.3, L * 0.3);
  kit.box(0.26, -0.24, sz, 0.5, 0.2, 0.9, p.shade);
  kit.prism(0.26, -0.14, sz, 6, 0.3, 0.42, 0.26, p.floraDeep, { caps: false });
  kit.prism(0.26, 0.12, sz, 6, 0.42, 0.3, 0.26, p.flora, { caps: false });
  kit.prism(0.26, 0.38, sz, 6, 0.3, 0.06, 0.24, p.flora);
  for (let i = 0; i < 3; i++) {
    const a = r.range(0, Math.PI * 2);
    kit.box(0.26 + Math.cos(a) * 0.3, r.range(0.1, 0.45), sz + Math.sin(a) * 0.3, 0.06, 0.06, 0.06, p.light);
  }
}

/** Build one detail in the kit's current frame (see the file comment for the axes). */
export function buildDetail(kit: Kit, d: DetailDef, p: DetailPaints) {
  const r = new Rng(d.seed);
  switch (d.kind) {
    case 'rubble':
      return rubble(kit, d, p, r);
    case 'pipes':
      return pipes(kit, d, p, r);
    case 'cables':
      return cables(kit, d, p, r);
    case 'supports':
      return supports(kit, d, p);
    case 'ruin':
      return ruin(kit, d, p, r);
    case 'plants':
      return plants(kit, d, p, r);
  }
}

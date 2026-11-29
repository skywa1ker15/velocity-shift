/**
 * The Gatekeeper's model: the Warden of the Signal Tower, a thirty-metre siege engine of the
 * guardians' kind. Drawn after the owner's reference sheet (a hunched armoured colossus):
 *
 *   head       a small domed helm set low and forward between the shoulders, a V of orange visor
 *              light with a blue sensor bar beneath, ear ports, a chin guard and a ridged crest
 *   torso      a barrel chest of overlapping plates, the blue power core in the sternum with an
 *              orange Y-shaped fracture running out of it, banded abdominal segments, shoulder
 *              humps that rise round the helm, a dorsal carapace with a serrated ridge
 *   back       four exhaust stacks rising from the shoulders (orange vent slots, glowing throats),
 *              and the spine: stepped vertebral vents lit blue (the way up when it kneels)
 *   arms       round pauldrons with an orange port ring, thin armoured upper arms, then enormous
 *              forearm gauntlets with twin canister packs whose ends glow at the wrist
 *   hands      armoured palms with three long hooked talons and a thumb talon, each on a bone of
 *              its own so the view can curl and spread them
 *   legs       short, thick armoured legs, round knee guards with an orange core, hydraulic rams
 *              behind the calves, and tread-plated sabatons with blunt toes
 *   surface    gunmetal plate, worn steel trim, dark underlayer and red-brown cable runs; molten
 *              orange fractures across the plates (the light the Stall puts out), blue light only
 *              at the core, the sensor bar and the spine
 *
 * Constraints kept from the simulation (combat/bosses/gatekeeperRig.ts): the bones are the rig's
 * fifteen, every one a child of the root and posed in model space straight from the rig's solve;
 * every plate the runner can stand, run or climb on lies inside its bone's collider box (only the
 * stacks, the talons, the pauldron rims and thin trim stand proud of them, and none of those is on
 * a route the runner takes); the seals sit exactly where the rig puts them.
 *
 * Bones: 0 root; 1..15 the rig's (GK_BONES order); then one per seal; then the view's own:
 * four stacks (following the chest) and four talons per hand (following the hand). The view poses
 * the last two kinds itself (BossViews.GatekeeperView); they never reach the simulation.
 *
 * Paint: the enemy material's three tones (plate, trim, dark), explicit colours where a tone
 * would not do (cables, bare metal, the canister caps), and two lights: the palette's light
 * (orange, `lit`) and the material's second light (blue, `lit2`).
 *
 * Model space: origin on the terrace between the feet, +Y up, facing -Z; rest pose with every limb
 * hanging straight down (the rig's rest). Pure and deterministic.
 */
import type * as THREE from 'three';
import { boxPart, clipPart, prismPart, transformPart, type ConvexPart, type P3 } from '../../render/convex';
import type { PartOpts } from '../../render/ink';
import { barPart, taperPart } from '../figures';
import { triangles } from '../shapes';
import { B, GK_BONES, GK_BOXES, GK_REST, GK_SEALS } from '../../combat/bosses/gatekeeperRig';
import { at, DARK, flat, ink, lit, PLATE, Sculpt, TRIM } from '../enemies/rig';
import { lit2 } from '../enemies/enemyMaterial';

type M = ReturnType<typeof at>;
const C = 0xffffff;
/** Hot light colours (the diffuse under the glow): molten orange, and the core's blue-white. */
const HOT = 0xffb35a;
const ICE = 0xbfe6ff;
/** Explicit paints: cable rubber, bare worn metal, canister caps. */
const CABLE = 0x7a2a1c;
const METAL = 0x9098a4;
const SOOT = 0x17181d;

// ----- part helpers -------------------------------------------------------------------------------
const taper = (wb: number, db: number, wt: number, dt: number, h: number, m: M, ox = 0, oz = 0) =>
  taperPart(wb, db, wt, dt, h, C, m, undefined, undefined, ox, oz);
const box = (hx: number, hy: number, hz: number, m: M): ConvexPart => boxPart(hx, hy, hz, C, m);
const bar = (a: P3, b: P3, w: number, d: number, w1 = w, d1 = d, side?: P3, color = C): ConvexPart =>
  barPart(a, b, w, d, color, undefined, undefined, w1, d1, side);
const prism = (n: number, r: number, h: number, m: M, rTop = r, phase = 0, color = C): ConvexPart =>
  prismPart(n, r, h, color, m, undefined, undefined, rTop, phase);

/** Directions on a sphere, by rings of latitude (the box's own six faces are kept). */
function ringDirs(rings: number, around: number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < rings; i++) {
    const el = -Math.PI / 2 + (Math.PI * (i + 1)) / (rings + 1);
    const ce = Math.cos(el),
      se = Math.sin(el);
    const off = i % 2 ? Math.PI / around : 0;
    for (let k = 0; k < around; k++) {
      const az = off + (Math.PI * 2 * k) / around;
      out.push([ce * Math.cos(az), se, ce * Math.sin(az)]);
    }
  }
  return out;
}
const DIRS_HI = ringDirs(6, 12);
const DIRS_MID = ringDirs(4, 9);
const DIRS_LO = ringDirs(3, 6);

/**
 * A rounded box: the box grown by a sphere of radius r (cut by planes, so it stays convex and
 * faceted like the rest of the toon figures). Big forms are rolled well round, as forged and
 * cast plate is, not cut as blocks; `c` is the old edge cut, the rounding grows from it.
 */
function chamfer(hx: number, hy: number, hz: number, c: number, m: M, color = C): ConvexPart {
  const h: P3 = [hx, hy, hz];
  const small = Math.min(hx, hy, hz);
  const r = Math.min(c * 2.2, small * 0.95);
  let p: ConvexPart = boxPart(hx, hy, hz, color);
  const big = Math.max(hx, hy, hz);
  const dirs = r < 0.12 ? [] : big > 2.5 && r > 0.6 ? DIRS_HI : big > 1.2 && r > 0.25 ? DIRS_MID : DIRS_LO;
  if (!dirs.length) {
    // tiny trim: the twelve edges cut back, as before
    const S2 = Math.SQRT1_2;
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const)
      for (const sa of [1, -1])
        for (const sb of [1, -1]) {
          const n: P3 = [0, 0, 0];
          n[a] = sa * S2;
          n[b] = sb * S2;
          const back = clipPart(p, n, (h[a] + h[b] - c * 2) * S2)[1];
          if (back) p = back;
        }
    return transformPart(p, m);
  }
  for (const n of dirs) {
    const d = (h[0] - r) * Math.abs(n[0]) + (h[1] - r) * Math.abs(n[1]) + (h[2] - r) * Math.abs(n[2]) + r;
    const back = clipPart(p, n, d)[1];
    if (back) p = back;
  }
  return transformPart(p, m);
}

/** Deterministic random numbers (mulberry32). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const add3 = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross3 = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * A molten fracture across a plate: a jagged line from `o` running along `u` (in the plate's
 * plane, whose normal is `n`), with short forks. Thin lit bars standing a hair proud of the plate.
 */
function crack(s: Sculpt, o: P3, u: P3, n: P3, len: number, seed: number, width = 0.16, glow = 1.6) {
  const r = rng(seed);
  const v = unit(cross3(n, u));
  const lift = add3(o, n, 0.05);
  const walk = (from: P3, dir: P3, length: number, w: number, depth: number) => {
    let p = from;
    let along = 0;
    while (along < length) {
      const step = 0.55 + r() * 0.6;
      const side = (r() - 0.5) * 0.9;
      const q = add3(add3(p, dir, step), v, side);
      s.add(bar(p, q, w, 0.08, w * 0.85, 0.08, cross3(n, unit(add3(q, p, -1))), HOT), lit(glow));
      if (depth < 1 && r() < 0.32) {
        const fork = unit(add3(dir, v, (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.6)));
        walk(q, fork, length * 0.35, w * 0.7, depth + 1);
      }
      p = q;
      along += step;
      w *= 0.94;
    }
  };
  walk(lift, unit(u), len, width, 0);
}

export interface GatekeeperModel {
  geometry: THREE.BufferGeometry;
  /** Bone defs: 0 root; 1..15 the rig's bones in GK_BONES order; then the seals; then the view's. */
  bones: { name: string; parent: number; p: P3 }[];
  /** First seal bone's index (seal i is at sealBone + i). */
  sealBone: number;
  /** The view's own bones: the stacks (on the chest) and the talons (on the hands). */
  stacks: { bone: number; follow: number; mouth: P3; axis: P3 }[];
  talons: { bone: number; follow: number; side: 1 | -1; thumb: boolean }[];
  /** Where the core, the visor and each wrist's canister glow sit (rest model space, and their bone). */
  lights: { core: P3; visor: P3; wrists: [P3, P3] };
  triangles: number;
}

export const GK_INK = 0.07;
/** Triangle budget for the whole figure, outline hull included (one draw call). */
export const GK_TRIANGLE_BUDGET = 40000;

export function buildGatekeeper(): GatekeeperModel {
  const s = new Sculpt();
  s.bone('root', null, [0, 0, 0]);
  GK_BONES.forEach((n, i) => s.bone(n, 'root', [GK_REST[i].x, GK_REST[i].y, GK_REST[i].z]));
  GK_SEALS.forEach((sl) => {
    const j = GK_REST[sl.bone];
    s.bone('seal_' + sl.tag, 'root', [j.x + sl.c[0], j.y + sl.c[1], j.z + sl.c[2]]);
  });
  const J = (i: number) => GK_REST[i];
  const boxOf = (bone: number) => GK_BOXES.find((b) => b.bone === bone)!;

  // ===== the pelvis: an armoured girdle, a belt of vents, faulds before and behind ==================
  {
    const j = J(B.pelvis),
      bx = boxOf(B.pelvis);
    const cy = j.y + bx.c[1];
    s.on('pelvis')
      .add(chamfer(4.4, 2.6, 2.85, 1.0, at(0, cy - 0.2, 0.1)), PLATE)
      .add(chamfer(4.6, 0.55, 3.0, 0.2, at(0, cy + 2.25, 0.1)), DARK)
      // the belt's vents, lit through
      .add(box(0.55, 0.22, 0.08, at(-2.2, cy + 2.25, -3.05)), lit(1.3))
      .add(box(0.55, 0.22, 0.08, at(2.2, cy + 2.25, -3.05)), lit(1.3))
      .add(box(0.9, 0.3, 0.12, at(0, cy + 2.25, -3.08)), flat(TRIM));
    // faulds: a fan of plates at front and back, a hip plate each side
    for (let k = -1; k <= 1; k++)
      s.add(
        chamfer(
          1.15,
          1.55,
          0.32,
          0.3,
          at(k * 2.45, cy - 2.4 - Math.abs(k) * 0.3, -2.85, 0.14, k * 0.18, k * -0.08),
        ),
        ink(TRIM, 0.8),
      );
    s.add(chamfer(3.4, 1.5, 0.35, 0.32, at(0, cy - 2.3, 2.95, -0.12)), ink(DARK, 0.8));
    for (const sx of [1, -1])
      s.add(chamfer(0.35, 2.0, 2.2, 0.15, at(sx * 4.55, cy - 0.4, 0.1, 0, 0, sx * -0.06)), TRIM);
    crack(s, [-2.8, cy + 0.6, -2.95], [1, -0.4, 0], [0, 0, -1], 2.6, 11);
  }

  // ===== the torso ==================================================================================
  const chestJ = J(B.chest);
  const coreP: P3 = [0, chestJ.y + 3.3, -3.0];
  {
    const y = chestJ.y;
    s.on('chest')
      // the barrel: a broad body under everything
      .add(chamfer(5.7, 3.6, 3.0, 1.3, at(0, y + 3.1, 0.2)), DARK)
      // the breastplates, left and right, angled out from the sternum
      .add(chamfer(2.55, 2.0, 0.55, 0.3, at(-2.75, y + 4.4, -2.45, -0.1, 0.22, 0.05)), PLATE)
      .add(chamfer(2.55, 2.0, 0.55, 0.3, at(2.75, y + 4.4, -2.45, -0.1, -0.22, -0.05)), PLATE)
      // the sternum: the frame round the core
      .add(chamfer(1.25, 2.3, 0.5, 0.25, at(0, y + 3.6, -2.55, -0.06)), TRIM)
      .add(prism(6, 1.0, 0.25, at(coreP[0], coreP[1], coreP[2] + 0.05, Math.PI / 2), 0.85), flat(DARK))
      .add(prism(6, 0.72, 0.3, at(coreP[0], coreP[1], coreP[2] - 0.05, Math.PI / 2), 0.55, 0, ICE), lit2(2.4))
      .add(
        prism(6, 0.3, 0.35, at(coreP[0], coreP[1], coreP[2] - 0.12, Math.PI / 2), 0.2, Math.PI / 6, C),
        lit2(3),
      );
    // the core's Y fracture: two arms up to the breastplates, one stem down the abdomen
    for (const [dx, dy, seed] of [
      [-1, 0.55, 21],
      [1, 0.55, 22],
    ] as const)
      crack(
        s,
        [coreP[0] + dx * 0.7, coreP[1] - 0.6, -3.0],
        [dx, dy, -0.02],
        [0, 0.1, -1],
        2.4,
        seed,
        0.2,
        1.8,
      );
    crack(s, [0, coreP[1] - 0.9, -2.95], [0.05, -1, 0], [0, 0, -1], 2.2, 23, 0.24, 1.8);
    // the abdomen: banded segments down to the belt, each a little narrower
    for (let k = 0; k < 3; k++)
      s.add(
        chamfer(3.3 - k * 0.35, 0.42, 0.5, 0.18, at(0, y + 1.35 - k * 0.95, -2.35 + k * 0.08, -0.05)),
        k % 2 ? TRIM : PLATE,
      );
    // flanks: ribbed side plates
    for (const sx of [1, -1])
      for (let k = 0; k < 3; k++)
        s.add(chamfer(0.4, 0.55, 2.2, 0.15, at(sx * 5.4, y + 1.2 + k * 1.3, 0.4)), k === 1 ? TRIM : PLATE);
    // the shoulder humps: great armoured masses rising round the helm
    for (const sx of [1, -1]) {
      s.add(chamfer(1.75, 1.6, 2.7, 0.75, at(sx * 3.95, y + 5.15, 0.45, 0, 0, sx * -0.18)), PLATE);
      s.add(chamfer(1.5, 0.35, 2.4, 0.2, at(sx * 4.0, y + 6.55, 0.4, 0, 0, sx * -0.22)), TRIM);
      crack(
        s,
        [sx * 3.0, y + 6.0, -2.25],
        [sx, -0.5, 0.2],
        [sx * 0.2, 0.3, -1],
        2.2,
        30 + (sx > 0 ? 1 : 0),
        0.14,
      );
    }
    // the collar: a deep gorget the helm sits in
    s.add(taper(5.2, 4.2, 4.0, 3.4, 1.0, at(0, y + 6.3, 0.2)), DARK);
    // the back: a carapace with a serrated ridge, the spine's lit vents between its halves
    for (const sx of [1, -1])
      s.add(chamfer(2.4, 3.2, 0.45, 0.3, at(sx * 2.95, y + 3.6, 2.85, 0.08, sx * 0.25)), PLATE);
    for (let k = 0; k < 5; k++) {
      // the steps up the spine (the climb when it kneels): vertebral plates with a blue vent
      const vy = y + 0.6 + k * 1.45;
      s.add(chamfer(1.7 - k * 0.12, 0.42, 0.3, 0.12, at(0, vy, 3.0)), k % 2 ? DARK : TRIM);
      s.add(box(0.9 - k * 0.08, 0.1, 0.08, at(0, vy + 0.18, 3.3)), lit2(1.6));
    }
    for (let k = 0; k < 6; k++) {
      // the ridge: spines along each carapace half, the tallest over the shoulders
      const ry = y + 1.4 + k * 1.05;
      for (const sx of [1, -1])
        s.add(
          taper(0.7, 0.35, 0.05, 0.05, 0.9 + (k > 3 ? 0.5 : 0.2), at(sx * 1.6, ry, 3.25, 0.9, 0, sx * 0.4)),
          ink(TRIM, 0.6),
        );
    }
    crack(s, [2.0, y + 4.8, 3.3], [0.3, -1, 0], [0.3, 0, 1], 2.6, 41);
    // cable runs from the back to the arms
    for (const sx of [1, -1]) {
      s.add(
        bar([sx * 2.0, y + 1.5, 3.1], [sx * 5.0, y + 3.2, 2.2], 0.35, 0.35, 0.35, 0.35, [0, 0, 1], CABLE),
        flat({}),
      );
      s.add(
        bar([sx * 2.6, y + 0.9, 2.9], [sx * 5.4, y + 2.4, 1.6], 0.28, 0.28, 0.28, 0.28, [0, 0, 1], CABLE),
        flat({}),
      );
    }
  }

  // ----- the exhaust stacks: view bones following the chest ----------------------------------------
  const stacks: GatekeeperModel['stacks'] = [];
  {
    const y = chestJ.y;
    // [x, y, z, tilt out, tilt back, radius, length]
    const defs: [number, number, number, number, number, number, number][] = [
      [3.1, y + 6.4, 2.2, 0.32, 0.35, 0.95, 3.8],
      [-3.1, y + 6.4, 2.2, -0.32, 0.35, 0.95, 3.8],
      [4.9, y + 5.2, 2.0, 0.75, 0.5, 0.8, 3.0],
      [-4.9, y + 5.2, 2.0, -0.75, 0.5, 0.8, 3.0],
    ];
    defs.forEach(([x, by, z, out, back, r, len], i) => {
      const name = 'stack' + i;
      const bi = s.bone(name, 'root', [x, by, z]);
      // the stack's axis: up, leaning out and back
      const ax = unit([Math.sin(out), Math.cos(out) * Math.cos(back), Math.sin(back)]);
      const tip = add3([x, by, z], ax, len);
      const mid = add3([x, by, z], ax, len * 0.5);
      // orientation of a Y-axis prism along `ax`: rotate about X then Z
      const rx = Math.atan2(ax[2], ax[1]),
        rz = -Math.asin(Math.max(-1, Math.min(1, ax[0])));
      s.on(name)
        .add(prism(16, r, len * 0.5, at(mid[0], mid[1], mid[2], rx, 0, rz), r * 0.92), PLATE)
        .add(prism(16, r * 1.12, 0.22, at(...add3([x, by, z], ax, len * 0.88), rx, 0, rz), r * 1.12), TRIM)
        .add(prism(16, r * 1.08, 0.25, at(...add3([x, by, z], ax, 0.35), rx, 0, rz), r * 1.15), DARK)
        // the throat: dark rim, glowing inside
        .add(prism(16, r * 0.72, 0.12, at(...add3(tip, ax, 0.02), rx, 0, rz), r * 0.72, 0, SOOT), flat({}))
        .add(prism(12, r * 0.55, 0.1, at(...add3(tip, ax, -0.06), rx, 0, rz), r * 0.5, 0, HOT), lit(1.4));
      // the vent slots down its side (the reference's orange bars), facing out and back
      for (let k = 0; k < 2; k++) {
        const sp = add3(
          add3([x, by, z], ax, len * (0.38 + k * 0.22)),
          unit([Math.sign(x) * 0.6, 0, 0.8]),
          r * 0.98,
        );
        s.add(box(0.12, len * 0.08, 0.08, at(sp[0], sp[1], sp[2], rx, Math.sign(x) * 0.6, rz)), lit(1.5));
      }
      stacks.push({ bone: bi, follow: 1 + B.chest, mouth: add3(tip, ax, 0.1), axis: ax });
    });
  }

  // ===== the head: a domed helm set low, the V visor, ears, chin, crest ============================
  const headJ = J(B.head);
  const visorP: P3 = [0, headJ.y + 1.75, -2.25];
  {
    const y = headJ.y;
    s.on('head')
      // the skull and the dome over it
      .add(chamfer(1.85, 1.35, 2.0, 0.62, at(0, y + 1.55, -0.35)), PLATE)
      .add(taper(3.2, 3.6, 1.6, 2.2, 1.4, at(0, y + 3.3, -0.2)), PLATE)
      // the brow: a heavy ridge over the visor
      .add(chamfer(1.7, 0.32, 0.6, 0.12, at(0, y + 2.45, -2.0, -0.25)), TRIM)
      // the V visor: two lit wings meeting at a point
      .add(box(0.85, 0.2, 0.1, at(-0.6, y + 1.85, -2.3, 0, 0, -0.42)), lit(2.2))
      .add(box(0.85, 0.2, 0.1, at(0.6, y + 1.85, -2.3, 0, 0, 0.42)), lit(2.2))
      .add(box(0.22, 0.22, 0.12, at(0, y + 1.5, -2.32, 0, 0, Math.PI / 4)), lit(2.6))
      // the sensor bar below it, blue
      .add(box(0.7, 0.07, 0.08, at(0, y + 1.05, -2.3)), lit2(2))
      // the face plate and the chin guard
      .add(taper(2.6, 0.5, 2.0, 0.45, 1.3, at(0, y + 0.55, -2.0, 0.15)), ink(DARK, 0.8))
      .add(chamfer(0.95, 0.35, 0.55, 0.15, at(0, y + 0.1, -1.95)), TRIM)
      // the crest: a ridge fin over the dome and two swept horns back
      .add(taper(0.35, 2.6, 0.12, 1.6, 0.9, at(0, y + 4.25, 0)), TRIM);
    for (const sx of [1, -1]) {
      // the ear ports: a round housing with an orange ring
      s.add(prism(16, 0.75, 0.3, at(sx * 1.95, y + 1.6, -0.3, 0, 0, Math.PI / 2)), TRIM);
      s.add(prism(16, 0.48, 0.34, at(sx * 1.98, y + 1.6, -0.3, 0, 0, Math.PI / 2), 0.42, 0, HOT), lit(1.4));
      s.add(taper(0.4, 0.5, 0.1, 0.15, 1.6, at(sx * 1.3, y + 3.9, 1.3, -1.0, 0, sx * 0.35)), ink(TRIM, 0.6));
    }
    // the nape: armour sweeping back to the crown seal
    s.add(chamfer(1.5, 1.2, 0.8, 0.3, at(0, y + 2.0, 1.75, 0.2)), DARK);
  }

  // ===== the arms ====================================================================================
  const wrists: P3[] = [];
  const talons: GatekeeperModel['talons'] = [];
  for (const side of [1, -1] as const) {
    const R = side > 0;
    const up = R ? B.upR : B.upL,
      fore = R ? B.foreR : B.foreL,
      hand = R ? B.handR : B.handL;
    const ju = J(up),
      jf = J(fore),
      jh = J(hand);
    const x = ju.x;
    const o = side; // outward

    // the pauldron: a round shell over the shoulder with an orange port ring on its face
    s.on(GK_BONES[up])
      .add(prism(16, 2.05, 1.3, at(x + o * 0.35, ju.y + 1.05, 0, 0, 0, Math.PI / 2), 1.7), PLATE)
      .add(prism(16, 2.15, 0.25, at(x + o * 0.35, ju.y + 0.05, 0, 0, 0, 0), 2.1), TRIM)
      .add(prism(18, 0.95, 0.18, at(x + o * 1.65, ju.y + 1.15, -0.2, 0, 0, Math.PI / 2), 0.95), DARK)
      .add(
        prism(18, 0.7, 0.22, at(x + o * 1.7, ju.y + 1.15, -0.2, 0, 0, Math.PI / 2), 0.62, 0, HOT),
        lit(1.5),
      )
      .add(
        prism(18, 0.38, 0.26, at(x + o * 1.74, ju.y + 1.15, -0.2, 0, 0, Math.PI / 2), 0.38, 0, SOOT),
        flat({}),
      )
      // the upper arm: plated, narrower than the forearm below it
      .add(chamfer(1.25, 4.4, 1.25, 0.6, at(x, ju.y - 5.3, 0)), PLATE)
      .add(chamfer(1.35, 0.4, 1.35, 0.12, at(x, ju.y - 3.0, 0)), TRIM)
      .add(chamfer(1.35, 0.4, 1.35, 0.12, at(x, ju.y - 7.6, 0)), TRIM)
      // the cable down the back of the arm
      .add(bar([x, ju.y - 1.4, 1.35], [x, ju.y - 9.2, 1.4], 0.3, 0.3, 0.3, 0.3, [1, 0, 0], CABLE), flat({}));
    crack(s, [x - o * 1.28, ju.y - 3.6, -0.4], [0, -1, 0.15], [-o, 0, 0], 3.2, 50 + (R ? 0 : 1), 0.14);

    // the forearm gauntlet: the arm's mass, plated to the wrist, an elbow cop above
    s.on(GK_BONES[fore])
      .add(prism(12, 1.45, 0.7, at(x, jf.y - 0.1, 0, 0, 0, Math.PI / 2), 1.45, Math.PI / 8), DARK)
      .add(chamfer(1.4, 0.7, 1.55, 0.3, at(x, jf.y + 0.2, 0.9, 0.5)), TRIM)
      .add(chamfer(1.4, 4.6, 1.4, 0.65, at(x, jf.y - 5.0, 0)), PLATE)
      .add(chamfer(1.55, 0.5, 1.55, 0.15, at(x, jf.y - 1.4, 0)), TRIM)
      .add(chamfer(1.55, 0.5, 1.55, 0.15, at(x, jf.y - 8.9, 0)), TRIM)
      .add(chamfer(1.5, 1.0, 1.5, 0.5, at(x, jf.y - 6.2, 0)), DARK)
      .add(chamfer(0.5, 2.8, 0.12, 0.08, at(x, jf.y - 4.4, -1.48)), flat(TRIM));
    // the canister pack on the outer face: two cylinders, banded, lit at the wrist end
    for (const dz of [-0.75, 0.75]) {
      const cx = x + o * 1.65;
      s.add(prism(16, 0.62, 3.6, at(cx, jf.y - 5.3, dz)), PLATE)
        .add(prism(16, 0.68, 0.18, at(cx, jf.y - 3.0, dz)), DARK)
        .add(prism(16, 0.68, 0.18, at(cx, jf.y - 6.4, dz)), DARK)
        .add(prism(16, 0.55, 0.2, at(cx, jf.y - 9.05, dz), 0.5, 0, METAL), flat({}))
        .add(prism(16, 0.4, 0.12, at(cx, jf.y - 9.28, dz), 0.36, 0, HOT), lit(2));
    }
    // the inner face: a vent grille
    for (let k = 0; k < 4; k++)
      s.add(box(0.06, 0.08, 0.7, at(x - o * 1.42, jf.y - 3.5 - k * 0.45, 0)), lit(1.1));
    crack(s, [x, jf.y - 2.2, -1.45], [0.25, -1, 0], [0, 0, -1], 3.6, 60 + (R ? 0 : 1), 0.16);
    wrists.push([x + o * 1.65, jf.y - 9.3, 0]);

    // the hand: an armoured palm and knuckle bar; the talons on bones of their own
    s.on(GK_BONES[hand])
      .add(chamfer(1.5, 1.15, 0.9, 0.4, at(x, jh.y - 1.05, 0)), DARK)
      .add(chamfer(1.55, 0.35, 0.95, 0.12, at(x, jh.y - 2.25, 0)), TRIM)
      .add(chamfer(1.3, 0.8, 0.25, 0.15, at(x, jh.y - 0.95, -0.85)), PLATE);
    // three talons along the knuckles and a thumb talon on the inside
    const roots: [number, number, boolean][] = [
      [-1.0, 0, false],
      [0, 0, false],
      [1.0, 0, false],
      [-o * 1.45, 0.4, true],
    ];
    roots.forEach(([dx, dz, thumb], k) => {
      const kx = thumb ? x + dx : x + dx * o;
      const root: P3 = thumb ? [kx, jh.y - 1.2, -0.55] : [kx, jh.y - 2.45, dz];
      const name = `talon${R ? 'R' : 'L'}${k}`;
      const bi = s.bone(name, 'root', root);
      // a hooked talon: three segments curling forward (-Z), each thinner
      const len = thumb ? 2.0 : 3.2;
      const segs: P3[] = [root];
      let dir: P3 = thumb ? [-o * 0.45, -0.75, -0.5] : [0, -1, -0.12];
      let p = root;
      for (let q = 0; q < 3; q++) {
        dir = unit(add3(dir, [0, 0.12, -0.42]));
        p = add3(p, dir, len / 3);
        segs.push(p);
      }
      s.on(name);
      const w0 = thumb ? 0.55 : 0.7;
      for (let q = 0; q < 3; q++) {
        const a = segs[q],
          b = segs[q + 1];
        const w = w0 * (1 - q * 0.3),
          w1 = q === 2 ? 0.04 : w0 * (1 - (q + 1) * 0.3);
        s.add(bar(a, b, w, w * 1.25, w1, w1 * 1.3, [1, 0, 0]), q === 0 ? DARK : ink(TRIM, 0.7));
      }
      // a knuckle housing
      s.add(prism(12, w0 * 0.75, w0 * 0.55, at(root[0], root[1], root[2], 0, 0, Math.PI / 2)), DARK);
      talons.push({ bone: bi, follow: 1 + hand, side, thumb });
    });
  }

  // ===== the legs ======================================================================================
  for (const side of [1, -1] as const) {
    const R = side > 0;
    const th = R ? B.thighR : B.thighL,
      sh = R ? B.shinR : B.shinL,
      ft = R ? B.footR : B.footL;
    const jt = J(th),
      js = J(sh),
      jf = J(ft);
    const x = jt.x;
    // the thigh: a heavy cuisse, a hip ring above it
    s.on(GK_BONES[th])
      .add(prism(12, 1.45, 0.45, at(x, jt.y - 0.05, 0), 1.45, Math.PI / 8), DARK)
      .add(chamfer(1.45, 3.0, 1.45, 0.66, at(x, jt.y - 3.3, 0)), PLATE)
      .add(chamfer(1.5, 0.35, 1.5, 0.12, at(x, jt.y - 1.0, 0)), TRIM);
    crack(
      s,
      [x - side * 0.4, jt.y - 1.6, -1.47],
      [0.2 * side, -1, 0],
      [0, 0, -1],
      4.0,
      70 + (R ? 0 : 1),
      0.18,
    );
    crack(s, [x + side * 1.47, jt.y - 2.0, 0.3], [0, -1, -0.2], [side, 0, 0], 3.0, 72 + (R ? 0 : 1), 0.14);
    // the knee: a round guard with an orange core
    s.on(GK_BONES[sh])
      .add(prism(16, 1.2, 0.35, at(x, js.y + 0.1, -1.0, Math.PI / 2), 1.0), TRIM)
      .add(prism(16, 0.55, 0.42, at(x, js.y + 0.1, -1.1, Math.PI / 2), 0.45, 0, HOT), lit(1.6))
      // the greave, plated, and the rams behind the calf
      .add(chamfer(1.25, 2.85, 1.2, 0.55, at(x, js.y - 3.0, -0.05)), PLATE)
      .add(chamfer(1.3, 0.3, 1.3, 0.1, at(x, js.y - 5.4, 0)), TRIM);
    for (const dx of [-0.5, 0.5]) {
      s.add(
        bar([x + dx, js.y - 0.6, 1.1], [x + dx, js.y - 4.6, 1.15], 0.38, 0.38, 0.38, 0.38, [1, 0, 0], METAL),
        flat({}),
      );
      s.add(
        bar([x + dx, js.y - 3.6, 1.15], [x + dx, js.y - 5.6, 1.15], 0.55, 0.55, 0.55, 0.55, [1, 0, 0]),
        DARK,
      );
    }
    crack(s, [x, js.y - 1.5, -1.27], [-0.3 * side, -1, 0], [0, 0, -1], 3.4, 80 + (R ? 0 : 1), 0.16);
    // the sabaton: a tread-plated block with blunt toes
    s.on(GK_BONES[ft])
      .add(chamfer(1.6, 0.48, 2.6, 0.18, at(x, jf.y - 0.5, -1.2)), DARK)
      .add(chamfer(1.35, 0.45, 1.6, 0.3, at(x, jf.y + 0.15, -0.4)), PLATE)
      .add(chamfer(0.95, 0.55, 0.9, 0.2, at(x, jf.y + 0.35, 0.6)), TRIM);
    for (let k = 0; k < 7; k++)
      for (const sx of [1, -1])
        s.add(box(0.1, 0.32, 0.26, at(x + sx * 1.62, jf.y - 0.55, -3.5 + k * 0.72)), flat(TRIM));
    for (let k = -1; k <= 1; k++)
      s.add(chamfer(0.42, 0.35, 0.45, 0.12, at(x + k * 1.0, jf.y - 0.6, -3.55)), PLATE);
  }

  // ===== the seals: a dim ring on the limb, the bright plate on its own bone ========================
  GK_SEALS.forEach((sl) => {
    const j = J(sl.bone);
    const p: P3 = [j.x + sl.c[0], j.y + sl.c[1], j.z + sl.c[2]];
    const ax = Math.abs(sl.c[0]) >= Math.abs(sl.c[2]) && Math.abs(sl.c[0]) > 0.5 ? 'x' : 'z';
    const rx = ax === 'z' ? Math.PI / 2 : 0,
      rz = ax === 'x' ? Math.PI / 2 : 0;
    s.on(GK_BONES[sl.bone]).add(prism(6, sl.r * 0.95, 0.3, at(p[0], p[1], p[2], rx, 0, rz)), DARK);
    s.on('seal_' + sl.tag)
      .add(prism(6, sl.r * 0.72, 0.36, at(p[0], p[1], p[2], rx, 0, rz), sl.r * 0.55, 0, HOT), lit(1.9))
      .add(prism(4, sl.r * 0.35, 0.5, at(p[0], p[1], p[2], rx, 0, rz), sl.r * 0.2, Math.PI / 4), flat(TRIM));
  });

  const geometry = s.build(GK_INK);
  return {
    geometry,
    bones: s.bones,
    sealBone: 1 + GK_BONES.length,
    stacks,
    talons,
    lights: { core: coreP, visor: visorP, wrists: [wrists[0], wrists[1]] },
    triangles: triangles(geometry),
  };
}

export type { PartOpts };

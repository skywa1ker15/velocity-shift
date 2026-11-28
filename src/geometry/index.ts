/**
 * Public geometry API for VELOCITY: SHIFT architecture (owner: geometry & architecture).
 *
 * Deterministic: every generator takes a numeric seed and never reads an unseeded random source, the clock or
 * render state, so the same arguments always produce the same triangles. Output uses the world
 * material's vertex attributes (see render/geometry.ts) and can be drawn with
 * `createWorldMaterial()` directly, merged into a level mesh, or split into separable parts.
 *
 * Quick use (world generation / placement code):
 *
 *   const g = generate({ kind: 'tower', seed, w: 14, h: 120, d: 12 }, paintsFor(palette));
 *   const mesh = new THREE.Mesh(g.mass, createWorldMaterial());   // + g.detail for close range
 *   mesh.position.set(x, baseY, z);                                 // origin = base centre
 *   ...later: g.dispose()
 *
 * See docs/parallel-development/changes/geometry-architecture.md for the full contract.
 */
import * as THREE from 'three';
import { GeoBuilder } from '../render/geometry';
import { buildTower, type RoofStyle, type TowerStyle } from './building';
import { buildSkyBridge, buildTruss } from './framework';
import { Kit, type PartRecord, type Paint } from './kit';
import { buildLandmark, type LandmarkKind } from './landmark';
import type { ArchPaint } from './paint';
import { buildPylon, buildSlab, buildUnderside, type UndersideKind } from './platform';

export { Kit } from './kit';
export type { Paint, PartRecord, Aabb } from './kit';
export type { ArchPaint } from './paint';
export { Rng, seedOf } from './rng';
export {
  buildTower,
  styleFor,
  TOWER_STYLES,
  type TowerSpec,
  type TowerStyle,
  type RoofStyle,
} from './building';
export { buildLandmark, LANDMARK_KINDS, type LandmarkKind, type LandmarkSpec } from './landmark';
export { buildSlab, buildUnderside, buildPylon, buildRampStringers, UNDER_MARGIN } from './platform';
export { buildTruss, buildSkyBridge, buildFlutedShaft } from './framework';
export {
  dressLevel,
  isSlab,
  isMonolith,
  type DressPaints,
  type DressResult,
  type DressTargets,
} from './dress';
export { Clearance, levelClearance } from './clearance';

/** One request to the generator. Sizes in metres; the local origin is the base centre. */
export type GenSpec =
  | { kind: 'tower'; seed: number; w: number; h: number; d: number; style?: TowerStyle; roof?: RoofStyle }
  | { kind: 'landmark'; seed: number; w: number; h: number; d: number; landmark?: LandmarkKind }
  /** A walkable slab whose TOP is at the origin (y = 0); `under` adds a keel/girder/ribs below. */
  | {
      kind: 'platform';
      seed: number;
      w: number;
      h: number;
      d: number;
      under?: number;
      underKind?: UndersideKind;
    }
  /** A support pylon whose top is at the origin, hanging `h` metres down, radius `w / 2`. */
  | { kind: 'pylon'; seed: number; w: number; h: number }
  /** A truss or covered bridge from the origin along +Z for `d` metres. */
  | { kind: 'truss' | 'bridge'; seed: number; w: number; h: number; d: number };

export interface Generated {
  /** Silhouette: always draw. */
  mass: THREE.BufferGeometry;
  /** Close-range detail (may be empty): hide it beyond ~250 m (THREE.LOD) on modest hardware. */
  detail: THREE.BufferGeometry;
  /** Named separable parts (tiers, roof, cantilever, bridge...), with their triangle ranges. */
  parts: PartRecord[];
  triangles: number;
  dispose(): void;
}

/** Build one structure as standalone geometry. Same spec, same seed → identical buffers. */
export function generate(spec: GenSpec, paint: ArchPaint, surface: Paint = paint.body): Generated {
  const kit = new Kit(new GeoBuilder(), new GeoBuilder());
  switch (spec.kind) {
    case 'tower':
      buildTower(kit, spec, paint);
      break;
    case 'landmark':
      buildLandmark(kit, { ...spec, kind: spec.landmark }, paint);
      break;
    case 'platform':
      kit.begin('envelope');
      buildSlab(kit, spec, surface, paint.deep);
      kit.end();
      if (spec.under) {
        kit.begin('underside');
        buildUnderside(kit, { ...spec, depth: spec.under, kind: spec.underKind }, paint);
        kit.end();
      }
      break;
    case 'pylon':
      kit.begin('pylon');
      buildPylon(kit, spec.w / 2, spec.h, paint, spec.seed);
      kit.end();
      break;
    case 'truss':
      kit.begin('truss');
      buildTruss(
        kit,
        { x: 0, y: spec.h, z: 0 },
        { x: 0, y: spec.h, z: spec.d },
        spec.w,
        spec.h,
        paint.trim,
        paint.deep,
      );
      kit.end();
      break;
    case 'bridge':
      kit.begin('bridge');
      buildSkyBridge(kit, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: spec.d }, spec.w, paint);
      kit.end();
      break;
  }
  const mass = kit.mass.build(),
    detail = kit.detail.build();
  return {
    mass,
    detail,
    parts: kit.parts,
    triangles: kit.triangles,
    dispose() {
      mass.dispose();
      detail.dispose();
    },
  };
}

/**
 * Split one layer of a Generated result into a geometry per named part, e.g. so a breakable
 * structure can drop its roof, cantilever or bridge as separate pieces. Parts written while
 * another part was open are not double counted (parts never nest).
 */
export function splitParts(
  g: Generated,
  layer: 'mass' | 'detail' = 'mass',
): Map<string, THREE.BufferGeometry> {
  const src = layer === 'mass' ? g.mass : g.detail;
  const index = src.getIndex();
  const out = new Map<string, THREE.BufferGeometry>();
  if (!index) return out;
  for (const p of g.parts) {
    if (p.layer !== layer) continue;
    const part = new THREE.BufferGeometry();
    for (const name of Object.keys(src.attributes)) part.setAttribute(name, src.getAttribute(name));
    const idx = index.array as ArrayLike<number> as Uint16Array | Uint32Array;
    part.setIndex(new THREE.BufferAttribute(idx.slice(p.start * 3, (p.start + p.count) * 3), 1));
    part.computeBoundingBox();
    part.computeBoundingSphere();
    const key = out.has(p.name) ? `${p.name}#${p.start}` : p.name;
    out.set(key, part);
  }
  return out;
}

/** Architecture paints from a level palette (the same colour roles LevelView uses). */
export function paintsFromColors(c: {
  body: THREE.Color;
  trim: THREE.Color;
  deep: THREE.Color;
  glass: THREE.Color;
  light: THREE.Color;
}): ArchPaint {
  return {
    body: { color: c.body, fx: [0, 0, 0] },
    trim: { color: c.trim, fx: [0, 0, 0] },
    deep: { color: c.deep, fx: [0, 0, 0] },
    glass: { color: c.glass, fx: [0, 0.12, 0] },
    light: { color: c.light, fx: [0, 0.9, 0] },
  };
}

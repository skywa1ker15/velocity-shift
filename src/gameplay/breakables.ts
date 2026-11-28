/**
 * Destructible objects: what they are, how big, and how they are hit.
 *
 * Breakables never collide with the player and never block a route: a sword cut splits them
 * cleanly along the blade's path, running into one smashes it crudely. Either way the run
 * carries on untouched. Shapes and destruction looks live in render/BreakableView.ts.
 */
import type { BreakableDef, BreakableKind } from '../levels/types';

export interface BreakableSpec {
  /** Half extents of the hit box in the object's local frame (x = width, z = depth). */
  hx: number;
  hy: number;
  hz: number;
  /** Height of the hit-box centre above the placement point (0 for hanging objects). */
  cy: number;
  /** Material family, for sound and effects. */
  mat: 'wood' | 'stone' | 'metal' | 'glass' | 'energy';
  /** Round in plan (a barrel, a post): crack marks wrap it rather than sit on box faces. */
  round?: boolean;
  /** Radius the crack marks wrap at, when the body is slimmer than the hit box (a lamp post). */
  crackR?: number;
}

export const BREAKABLE_SPECS: Record<BreakableKind, BreakableSpec> = {
  target: { hx: 0.48, hy: 0.48, hz: 0.07, cy: 1.45, mat: 'wood' },
  barrier: { hx: 0.95, hy: 0.42, hz: 0.06, cy: 0.78, mat: 'wood' },
  crate: { hx: 0.45, hy: 0.45, hz: 0.45, cy: 0.45, mat: 'wood' },
  column: { hx: 0.3, hy: 1.15, hz: 0.3, cy: 1.15, mat: 'stone', round: true },
  relic: { hx: 0.3, hy: 0.75, hz: 0.3, cy: 1.75, mat: 'stone' },
  panel: { hx: 0.8, hy: 0.6, hz: 0.04, cy: 0, mat: 'glass' },
  sign: { hx: 0.75, hy: 0.32, hz: 0.07, cy: 0, mat: 'metal' },
  energy: { hx: 1.2, hy: 1.1, hz: 0.05, cy: 1.15, mat: 'energy' },
  pylon: { hx: 0.32, hy: 0.85, hz: 0.32, cy: 0.95, mat: 'glass', round: true },
  // the slashable world (gameplay/slashables.ts)
  prism: { hx: 0.34, hy: 0.55, hz: 0.34, cy: 1.35, mat: 'glass' },
  lantern: { hx: 0.4, hy: 0.45, hz: 0.4, cy: 0, mat: 'energy' },
  bloom: { hx: 0.42, hy: 0.4, hz: 0.42, cy: 0.62, mat: 'energy' },
  spindle: { hx: 0.16, hy: 1.0, hz: 0.16, cy: 1.15, mat: 'metal' },
  sentinel: { hx: 0.42, hy: 1.05, hz: 0.3, cy: 1.1, mat: 'stone' },
  seal: { hx: 0.75, hy: 0.75, hz: 0.12, cy: 1.45, mat: 'energy' },
  // Phase 3
  glass: { hx: 1.4, hy: 1.4, hz: 0.05, cy: 1.45, mat: 'glass' },
  core: { hx: 0.45, hy: 0.45, hz: 0.45, cy: 1.35, mat: 'energy' },
  conduit: { hx: 0.32, hy: 0.55, hz: 0.22, cy: 1.15, mat: 'metal' },
  chain: { hx: 0.14, hy: 1.6, hz: 0.14, cy: 0, mat: 'metal' },
  mote: { hx: 0.22, hy: 0.22, hz: 0.22, cy: 1.4, mat: 'energy' },
  // Phase 5: the destructible world
  wall: { hx: 2.0, hy: 1.6, hz: 0.18, cy: 1.6, mat: 'stone' },
  pillar: { hx: 0.42, hy: 2.0, hz: 0.42, cy: 2.0, mat: 'stone', round: true },
  container: { hx: 0.8, hy: 0.6, hz: 0.6, cy: 0.6, mat: 'metal' },
  // everyday destructibles: barrels, street furniture, ceramics, joinery
  barrel: { hx: 0.36, hy: 0.52, hz: 0.36, cy: 0.52, mat: 'wood', round: true },
  blastBarrel: { hx: 0.36, hy: 0.52, hz: 0.36, cy: 0.52, mat: 'metal', round: true },
  bench: { hx: 0.85, hy: 0.42, hz: 0.28, cy: 0.42, mat: 'wood' },
  lamp: { hx: 0.2, hy: 1.75, hz: 0.2, cy: 1.75, mat: 'metal', round: true, crackR: 0.08 },
  fence: { hx: 1.05, hy: 0.6, hz: 0.07, cy: 0.6, mat: 'wood' },
  urn: { hx: 0.3, hy: 0.52, hz: 0.3, cy: 0.52, mat: 'stone', round: true },
  window: { hx: 0.72, hy: 0.95, hz: 0.07, cy: 1.2, mat: 'glass' },
  door: { hx: 0.56, hy: 1.08, hz: 0.07, cy: 1.08, mat: 'wood' },
  hangSign: { hx: 0.62, hy: 0.36, hz: 0.06, cy: 0, mat: 'wood' },
};

/** World-space hit-box centre and a bounding radius for the sword sweep. */
export function breakableCentre(d: BreakableDef): { x: number; y: number; z: number; r: number } {
  const s = BREAKABLE_SPECS[d.kind];
  const k = d.scale ?? 1;
  return {
    x: d.p[0],
    y: d.p[1] + s.cy * k,
    z: d.p[2],
    r: Math.hypot(s.hx, s.hy, s.hz) * k * 0.8,
  };
}

/** Does the player's body (capsule approximated as a box) overlap the object? */
export function bodyTouches(
  d: BreakableDef,
  px: number,
  py: number,
  pz: number,
  height: number,
  radius = 0.36,
): boolean {
  const s = BREAKABLE_SPECS[d.kind];
  const k = d.scale ?? 1;
  const yaw = d.yaw ?? 0;
  const dx = px - d.p[0],
    dz = pz - d.p[2];
  const c = Math.cos(yaw),
    sn = Math.sin(yaw);
  // into the object's frame (inverse yaw rotation)
  const lx = dx * c - dz * sn,
    lz = dx * sn + dz * c;
  const cy = d.p[1] + s.cy * k;
  return (
    Math.abs(lx) < s.hx * k + radius &&
    Math.abs(lz) < s.hz * k + radius &&
    py < cy + s.hy * k &&
    py + height > cy - s.hy * k
  );
}

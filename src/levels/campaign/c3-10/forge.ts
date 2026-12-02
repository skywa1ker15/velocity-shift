/**
 * 3-10 REGENT ANVIL — the forge and the overseer on it.
 *
 * The forge floor is laid along the line: the ring the runner runs goes along +Z with the Regent's
 * forge platform on its left (−X), a great slowly turning disc over the molten pit. He stands on it
 * facing the ring, so his shockwaves cross the line side-on.
 */
import type { EnemySpawn } from '../../../campaign/contract';
import type { Vec3Tuple } from '../../../core/math';
import type { Zone } from '../../kit/zone';

/** Where his forge platform stands, off the ring's left edge. */
export const FORGE_X = -24;

/** The pit and his platform beside the run from z0 to z1 at height y (the platform's top). */
export function forgePit(zn: Zone, z0: number, z1: number, y: number) {
  const b = zn.b;
  const cz = (z0 + z1) / 2,
    len = z1 - z0;
  b.decor('box', [FORGE_X, y - 6, cz], [34, 0.1, len + 20], 'hazard', { glow: 0.35 });
  b.decor('ring', [FORGE_X, y - 0.2, cz], [18, 18, 0.6], 'alt', { r: [Math.PI / 2, 0, 0], glow: 0.15 });
  b.decor('box', [FORGE_X, y - 3.2, cz], [6, 6, 6], 'dark');
  // his deck: a long iron causeway over the pit, lit along its edges, that he strides along
  b.decor('box', [FORGE_X, y - 0.5, cz], [12, 1, len + 16], 'dark');
  for (const sx of [-1, 1])
    b.decor('box', [FORGE_X + sx * 6, y - 0.05, cz], [0.3, 0.12, len + 16], 'accent', { glow: 0.8 });
  for (let k = -2; k <= 2; k++) b.decor('box', [FORGE_X, y - 3, cz + k * (len / 4)], [2, 5, 2], 'base');
  // the ring's inner kerb, down to the pit
  b.decor('box', [-6.3, y - 2, cz], [0.6, 4, len], 'dark');
}

/** His spawn and his fight's floor (a pad on the platform at (x, y, z)). */
export function anvilSpawn(
  x: number,
  y: number,
  z: number,
  role: 'p1' | 'p2' | 'p3',
  targets: { p: Vec3Tuple; ev: string }[],
  kind: 'anvil' | 'chorus' | 'prime' | 'curator' = 'anvil',
): { spawn: EnemySpawn; floor: { id: string; y: number; poly: [number, number][] } } {
  return {
    spawn: {
      kind,
      p: [x, y, z],
      yaw: -Math.PI / 2,
      role,
      tally: role === 'p3' ? undefined : false,
      line: targets.map((t): [number, number, number, string] => [t.p[0], t.p[1], t.p[2], `target:${t.ev}`]),
    },
    // the whole length of his forge deck: he strides along it to keep level with the runner
    floor: {
      id: 'forge',
      y,
      poly: [
        [x - 6, Math.min(z, ...targets.map((t) => t.p[2])) - 8],
        [x + 6, Math.min(z, ...targets.map((t) => t.p[2])) - 8],
        [x + 6, Math.max(z, ...targets.map((t) => t.p[2])) + 8],
        [x - 6, Math.max(z, ...targets.map((t) => t.p[2])) + 8],
      ],
    },
  };
}

/**
 * A target on the ring at (x, y, z): a lock or chain to cut, its frame and lit seam. Cutting it
 * fires `ev`. The bot runs up, swings until it parts, and goes on.
 */
export function cutPoint(zn: Zone, x: number, y: number, z: number, ev: string, hang = 1.6) {
  const b = zn.b;
  // overhaul phase 6: an open frame (two slim posts and a lit lintel), not a solid block: the
  // runner cutting the chain looks through it at the boss across the pit
  for (const dz of [-0.8, 0.8]) b.decor('box', [x, y + 1.6, z + dz], [0.3, 3.2, 0.3], 'alt');
  b.decor('box', [x, y + 3.25, z], [0.4, 0.3, 1.9], 'alt');
  b.decor('box', [x, y + 3.05, z], [0.45, 0.1, 1.7], 'accent', { glow: 1 });
  b.decor('box', [x, y + 0.08, z], [1.2, 0.16, 2], 'accent', { glow: 0.5 });
  b.breakable('chain', x, y + 1.8, z, { hang, fires: ev });
}

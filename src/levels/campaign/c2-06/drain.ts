/**
 * 2-6 BLACKWATER DESCENT — the drain's pieces: water columns and the landings between the falls.
 */
import type { Zone } from '../../kit/zone';
import { weed } from '../../kit/maren';

/**
 * A water column: water falling through the shaft from a broken pipe. Inside it gravity is weak
 * (the water carries you down slowly): step into it to slow a fall. Decoration plus a gravity
 * volume, from `top` down to `foot`.
 */
export function waterColumn(zn: Zone, x: number, z: number, foot: number, top: number, r = 1.6) {
  const b = zn.b;
  const h = top - foot;
  b.decor('box', [x, foot + h / 2, z], [r * 2, h, r * 2], 'glass', { glow: 0.18 });
  b.decor('box', [x, foot + h / 2, z], [r * 1.2, h, r * 1.2], 'glass', { glow: 0.3 });
  // the broken pipe it pours from
  b.decor('box', [x, top + 0.6, z], [r * 2.4, 1.2, r * 2.4], 'dark');
  b.entity({ type: 'gravity', p: [x, foot + h / 2, z], s: [r * 2, h, r * 2], scale: 0.25 });
  // the splash where it lands (a ring of pale water)
  b.decor('ring', [x, foot + 0.1, z], [r * 3, 0.1, r * 3], 'glass', { glow: 0.3, r: [Math.PI / 2, 0, 0] });
}

/** Weed hung down a shaft wall at x (a run of strands) from y, over `n` metres along z. */
export function weedWall(zn: Zone, x: number, y: number, z0: number, n: number) {
  for (let k = 0; k < n; k += 2.4) weed(zn, x, y - (k % 3), z0 + k, 2.4, 3);
}

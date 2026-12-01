/**
 * 2-4 FROZEN WAVE — the plated zone's pieces.
 *
 * Lower Maren is a flood stopped in the instant before it broke: the water hangs in the air as a
 * glass wall, and everything it carried hangs in it where it was. Hanging debris is solid and
 * still (a mover that never moves, so it stands in the air without supports), drawn as what it is:
 * a cart, a crate, a door, a boat. Suspended water is decoration (glass), never solid.
 */
import type { Vec3Tuple } from '../../../core/math';
import type { MatId } from '../../types';
import type { Zone } from '../../kit/zone';

/** A piece of debris hanging in the stopped water: solid, never moving. */
export function debris(
  zn: Zone,
  p: Vec3Tuple,
  s: Vec3Tuple,
  mat: MatId = 'alt',
  kind: 'crate' | 'cart' | 'boat' | 'door' | 'slab' = 'slab',
) {
  const b = zn.b;
  zn.noSupport.add(b.entity({ type: 'mover', s, path: [p], speed: 1, mat }));
  const [x, y, z] = p;
  // what it is, drawn round the block (decoration)
  if (kind === 'crate') {
    for (const e of [-1, 1])
      b.decor('box', [x, y, z + e * (s[2] / 2 + 0.02)], [s[0] * 0.9, 0.12, 0.04], 'dark');
  } else if (kind === 'cart') {
    for (const e of [-1, 1])
      b.decor('ring', [x + e * (s[0] / 2 + 0.05), y - s[1] / 2, z], [0.9, 0.9, 0.12], 'dark', {
        r: [0, Math.PI / 2, 0],
      });
  } else if (kind === 'boat') {
    b.decor('box', [x, y + s[1] / 2 + 0.2, z - s[2] / 2 + 0.6], [s[0] - 0.4, 0.4, 0.3], 'dark');
    b.decor('box', [x, y - s[1] / 2 - 0.15, z], [s[0] * 0.5, 0.3, s[2] * 0.9], 'dark');
  } else if (kind === 'door') {
    b.decor('box', [x, y + s[1] / 2 + 0.03, z], [s[0] * 0.3, 0.04, s[2] * 0.6], 'accent', { glow: 0.2 });
  }
  // the water's skin round it: a thin glass shell
  b.decor('box', [x, y + 0.1, z], [s[0] + 0.5, s[1] + 0.4, s[2] + 0.5], 'glass', { glow: 0.06 });
}

/**
 * The frozen wave's face: a tall leaning wall of stopped water from x0 to x1 at depth z, `h` high
 * from y, curling over at the top (decoration only).
 */
export function waveFace(zn: Zone, x0: number, x1: number, y: number, z: number, h: number, lean = 0.25) {
  const b = zn.b;
  const w = x1 - x0,
    xc = (x0 + x1) / 2;
  for (let k = 0; k < 5; k++) {
    const t = k / 5;
    const hh = h / 5;
    b.decor(
      'box',
      [xc, y + hh * (k + 0.5), z - Math.sin(t * lean * 4) * h * 0.18],
      [w, hh + 0.2, 3 + k * 0.6],
      'glass',
      {
        r: [-lean * (0.4 + t), 0, 0],
        glow: 0.08 + t * 0.06,
      },
    );
  }
  // the curl at the crest, and the spray stopped over it
  b.decor('box', [xc, y + h + 1, z - h * 0.28], [w, 2.4, 6], 'glass', { r: [-0.9, 0, 0], glow: 0.16 });
  for (let i = 0; i < Math.floor(w / 3); i++)
    b.decor(
      'orb',
      [x0 + 1.5 + i * 3, y + h + 2.6 + ((i * 7) % 3) * 0.6, z - h * 0.32 - ((i * 5) % 4)],
      [0.5, 0.5, 0.5],
      'glass',
      { glow: 0.3 },
    );
}

/** A frozen scene: a still moment to find (people's things where they were left), and its page. */
export function scene(
  zn: Zone,
  id: string,
  x: number,
  y: number,
  z: number,
  what: 'table' | 'pram' | 'cart' | 'umbrellas' | 'tram',
) {
  const b = zn.b;
  if (what === 'table') {
    b.decor('box', [x, y + 0.75, z], [1.6, 0.08, 1], 'alt');
    for (const sx of [-0.7, 0.7]) b.decor('box', [x + sx, y + 0.37, z], [0.08, 0.74, 0.08], 'dark');
    b.decor('box', [x + 0.3, y + 0.86, z], [0.2, 0.14, 0.2], 'base');
    b.decor('orb', [x - 0.3, y + 1.4, z], [0.3, 0.3, 0.3], 'glass', { glow: 0.3 });
  } else if (what === 'pram') {
    b.decor('box', [x, y + 0.7, z], [0.7, 0.5, 1.1], 'alt');
    b.decor('ring', [x - 0.38, y + 0.25, z], [0.45, 0.45, 0.06], 'dark', { r: [0, Math.PI / 2, 0] });
    b.decor('ring', [x + 0.38, y + 0.25, z], [0.45, 0.45, 0.06], 'dark', { r: [0, Math.PI / 2, 0] });
  } else if (what === 'umbrellas') {
    for (let k = 0; k < 3; k++) {
      b.decor('box', [x + k * 1.1 - 1.1, y + 1.1, z + (k % 2) * 0.5], [0.04, 2.2, 0.04], 'dark');
      b.decor(
        'orb',
        [x + k * 1.1 - 1.1, y + 2.25, z + (k % 2) * 0.5],
        [1.4, 0.35, 1.4],
        k === 1 ? 'hazard' : 'alt',
      );
    }
  } else if (what === 'cart') {
    b.decor('box', [x, y + 0.8, z], [1.4, 0.7, 2.2], 'alt');
    for (const e of [-1, 1])
      b.decor('ring', [x + e * 0.75, y + 0.45, z], [0.9, 0.9, 0.1], 'dark', { r: [0, Math.PI / 2, 0] });
    for (let k = 0; k < 4; k++)
      b.decor('orb', [x - 0.4 + (k % 2) * 0.8, y + 1.35, z - 0.6 + k * 0.4], [0.35, 0.35, 0.35], 'accent', {
        glow: 0.2,
      });
  }
  zn.page(id, x, y + 1, z + 1.2);
}

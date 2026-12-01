/**
 * 3-1 SLAG COAST — zone 1: the glass flats.
 *
 * Kite comes down on Emberlock's coast, where the foundry's slag runs into the sea and sets as
 * black glass. The crust over the hotter pools breaks if you stand on it; the vents throw you up
 * on their heat; the foundry wall stands on the horizon, its stacks lit. The zone teaches crust
 * (keep moving), vents (ride them up) and long leaps between glass shelves.
 */
import { densify } from '../../kit/density';
import { furnace, slagField, stack, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -20;

export function build(): LevelData {
  const zn = new Zone({ id: 'c3-01-a', seed: 3101, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  zn.comms({
    id: 'c3-01-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Emberlock. The Wardens are built somewhere in there. The supply line ends on this beach.',
  });

  // ===== A. The shore ================================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 12, 12, 24, { mat: 'dark' });
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    // the foundry far ahead: its wall and stacks
    b.decor('box', [0, 20, z0 + 520], [260, 60, 10], 'dark');
    for (const x of [-60, -20, 25, 70]) stack(zn, x, 40, z0 + 515, 50, 4);
    furnace(zn, 9, 0, z0 + 12, 5, 4, -1);
  }
  slagField(zn, zn.z - 20, zn.z + 300, 0, 1);

  // ===== B. Crust: keep moving ======================================================================
  b.prompt(
    [zn.x, 1.5, zn.z - 3],
    [10, 3, 4],
    'look',
    'Crust over the hot slag breaks if you stand on it. Keep moving',
  );
  c.collapseRun(5);
  c.gaps(2, 3.4);

  // ===== C. The vents: up on the heat ================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 5, 10, 10, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    vent(zn, x, y, z0 + 8, 7);
    b.plat(x, y + 7, z0 + 20, 8, 8, { mat: 'base' });
    zn.pt(0, 0, z0 + 7);
    zn.pt(0, 0, z0 + 8, undefined, 0.8);
    zn.pt(0, 7, z0 + 20, undefined, 1.2);
    zn.y = y + 7;
    zn.z = z0 + 24;
    zn.comms({
      id: 'c3-01-vents',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 3], s: [10, 4, 3] },
      text: 'The vents breathe out hard enough to throw you. Use them.',
    });
  }
  c.gaps(3, 3.6);
  c.stairs(3, -0.8);
  c.collapseRun(4);
  // chapter 3 (emberlock): a longer run of shelves to the wreck line, down a slag chute and along
  // the face of a cooling wall
  c.chute(5, 24);
  c.wallChain();
  c.gaps(3, 3.8);
  c.collapseRun(4);
  c.gaps(2, 3.4);

  {
    const z0 = zn.z;
    lane(zn, 12, 10, { cp: true });
    furnace(zn, zn.x - 9, zn.y, z0 + 6, 5, 4, 1);
  }

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [] };
  return zn.close({ w: 8 });
}

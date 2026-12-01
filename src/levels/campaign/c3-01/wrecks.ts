/**
 * 3-1 SLAG COAST — zone 2: the barge wrecks.
 *
 * Ore barges that came in too close lie beached and half sunk in the glass. Across their decks and
 * along the crane booms between them; one barge's hold still has its manifest pinned up. The
 * half-sunk barge's deck is crust over a hot hold: the shard is down there.
 */
import { densify } from '../../kit/density';
import { girder, ingots, slagField } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { wireRun } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -20;

/** A beached ore barge from the cursor: a long deck with raised gunwales and a wheelhouse. */
function barge(zn: Zone, len: number, tilt = 0) {
  const b = zn.b;
  const x = zn.x,
    y = zn.y,
    z0 = zn.z;
  b.plat(x, y, z0 + len / 2, 10, len, { mat: 'alt' });
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * 5.3, y + 0.5, z0 + len / 2], [0.6, 1, len], 'dark', { r: [0, 0, tilt * sx] });
  b.decor('box', [x, y - 2, z0 + len / 2], [11, 4, len + 2], 'dark');
  b.decor('box', [x + 3, y + 2, z0 + len - 5], [3, 4, 4], 'base');
  ingots(zn, x - 2.5, y, z0 + 6);
  zn.pt(0, 0, z0 + len - 1);
  zn.z = z0 + len;
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c3-01-b', seed: 3102, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16, { mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  slagField(zn, zn.z - 20, zn.z + 260, 0, 2);
  c.gaps(2, 3.2);

  // ===== A. The first barge, and its manifest ======================================================
  {
    const z0 = zn.z;
    barge(zn, 30);
    zn.checkpoint(z0 + 3);
    zn.page('c3-01-manifest', zn.x + 3, zn.y + 1, z0 + 25);
    zn.goal({
      id: 'manifest',
      kind: 'pages',
      ids: ['c3-01-manifest'],
      optional: true,
      label: 'Find the barge manifest',
    });
  }

  // ===== B. Along a crane boom to the next ===========================================================
  wireRun(zn, 26, { drop: 0, width: 0.9 });
  girder(zn, [zn.x - 3, zn.y - 8, zn.z - 20], [zn.x - 1, zn.y + 6, zn.z - 8]);

  // ===== C. The half-sunk barge: its deck is crust, the shard is in the hold ==============================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 4, 10, 8, { mat: 'alt' });
    // the crust deck on the right, over the hold
    const hx = x + 8.6,
      hz = z0 + 12;
    for (let k = 0; k < 2; k++)
      b.entity({
        type: 'collapse',
        p: [hx, y - 0.3, hz - 4.5 + k * 4],
        s: [5, 0.6, 3.8],
        delay: 0.9,
        mat: 'alt',
      });
    // the hold under it: a shallow step down, wet with slag light
    b.plat(hx, y - 1.2, hz + 1, 5, 14, { mat: 'dark' });
    b.decor('box', [hx, y - 0.2, hz + 8.2], [5, 2, 0.4], 'dark');
    b.decor('box', [hx, y - 1.15, hz + 4], [3, 0.04, 6], 'accent', { glow: 0.5 });
    zn.shard(hx, y, hz + 2.5);
    b.plat(x, y, z0 + 16, 10, 16, { mat: 'alt' });
    zn.detour(
      [x + 4, y, z0 + 6, undefined, 1],
      [hx, y, hz - 3, undefined, 0.8],
      [hx, y - 1.2, hz + 2.5, undefined, 0.8],
      [hx - 1.6, y - 1.2, hz + 3.2, 'j', 0.6],
      [x + 3, y, hz + 4, undefined, 1.2],
    );
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    zn.comms({
      id: 'c3-01-hold',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 3], s: [10, 4, 3] },
      text: "That barge's deck is crust. Something in its hold is glowing.",
    });
  }
  c.gaps(2, 3.4);
  c.collapseRun(4);
  {
    const z0 = zn.z;
    barge(zn, 26, 0.08);
    zn.checkpoint(z0 + 3);
  }
  lane(zn, 10, 10, { cp: true });

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [] };
  return zn.close({ w: 8 });
}

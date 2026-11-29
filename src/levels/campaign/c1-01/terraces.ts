/**
 * 1-1 LAST DELIVERY — zone 1: the laundry terraces.
 *
 * Kite's dawn parcel run starts on the depot roof and crosses the washing-hung terraces of the
 * old town. The zone teaches the fundamentals in order and in the open: sprint, the first jumps,
 * sliding under the washing, a vault, a wall-run between two houses, a slide down a tiled roof,
 * a fork, and the air jump. Under the first terrace, behind cracked brick in the bakery yard, is
 * the level's shard: the first cracked wall, and the lesson that cracked walls hide rooms.
 */
import { CRACK, crackedWall, steps, wallZ } from '../../kit/parts';
import { awning, gardenBed, postbox, stall, town, wallLantern, washing } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { densify } from '../../kit/density';

const GROUND = -22;

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-01-a', seed: 1101, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The depot roof ===================================================================
  zn.comms({
    id: 'c1-01-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Morning, Kite. One parcel, Relay office, before the bells. Mind the washing.',
  });
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 16, 14, 32);
    zn.pt(0, 0, z0 + 30);
    zn.z = z0 + 32;
    // the depot: parcels, a stall of crates, washing either side, the first lanterns
    stall(zn, -5.2, 0, z0 + 8, 3.4, 'glass');
    b.breakable('crate', 4.6, 0, z0 + 6, { yaw: 0.3 });
    b.breakable('crate', 5.3, 0, z0 + 7.1, { yaw: -0.2, scale: 0.8 });
    b.breakable('barrel', 4.9, 0, z0 + 9.2);
    washing(zn, -6.6, z0 + 14, -6.6, z0 + 26, 2.6, 1);
    washing(zn, 6.6, z0 + 16, 6.6, z0 + 29, 2.8, 4);
    for (const zz of [z0 + 13.5, z0 + 26.5]) b.decor('box', [-6.6, 1.4, zz], [0.14, 2.8, 0.14], 'dark');
    for (const zz of [z0 + 15.5, z0 + 29.5]) b.decor('box', [6.6, 1.5, zz], [0.14, 3, 0.14], 'dark');
    b.prompt([0, 1.5, z0 + 12], [14, 4, 10], 'sprint', 'Hold to sprint');
  }

  // ===== B. The bakery terrace: the first cracked wall =========================================
  bakery(zn);

  // ===== C. The first jumps: chimney stacks between two roofs ===================================
  c.gaps(2);

  // ===== D. Under the washing: slide, vault ======================================================
  {
    const z0 = zn.z;
    hurdleRun(zn, {
      pattern: 'sjsj',
      dress: (kind, z, y) => {
        if (kind === 's') {
          // the beam is a drying rack: washing hangs from it either side of the lane
          washing(zn, zn.x - 4.3, z - 0.95, zn.x + 4.3, z - 0.95, y + 2.35, Math.round(z));
          washing(zn, zn.x - 4.3, z + 0.95, zn.x + 4.3, z + 0.95, y + 2.4, Math.round(z) + 2);
        } else {
          // the low wall is a planter
          for (const sx of [-2.4, 0, 2.4]) b.decor('orb', [zn.x + sx, y + 0.95, z], [1.5, 0.7, 0.8], 'glass');
        }
      },
    });
    b.prompt([zn.x, zn.y + 1.5, z0 + 5], [9, 4, 5], 'slide', 'Slide under the washing');
    b.prompt([zn.x, zn.y + 1.5, z0 + 16], [9, 4, 5], 'jump', 'Jump the planter, or run at it and vault');
  }

  // ===== E. Up the terraces ======================================================================
  c.stairs(3);
  zn.corner(1, 12);

  // ===== F. Between two houses: the first wall-run ==============================================
  {
    const z0 = zn.z;
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 6],
      [10, 4, 8],
      'jump',
      'Jump at a wall and run along it. Jump again to kick off',
    );
    c.wallChain();
  }

  // ===== F2. The granary steps: catch the lip, climb =============================================
  {
    const z0 = zn.z;
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 4],
      [10, 4, 8],
      'jump',
      'Run at a tall ledge and jump: you catch the lip and climb',
    );
    giantSteps(zn, 3);
  }

  // ===== G. The postbox terrace =================================================================
  {
    const z0 = zn.z;
    b.plat(zn.x, zn.y, z0 + 13, 16, 26);
    zn.checkpoint(z0 + 3);
    postbox(zn, zn.x + 6.2, zn.y, z0 + 13);
    zn.page('c1-01-page-1', zn.x + 6.2, zn.y + 1, z0 + 12.1);
    zn.detour([zn.x + 5.6, zn.y, z0 + 11.6, undefined, 0.8]);
    gardenBed(zn, zn.x - 5.6, zn.y, z0 + 9, 3, 6, 3);
    gardenBed(zn, zn.x - 5.6, zn.y, z0 + 19, 3, 5, 6);
    awning(zn, zn.x + 8, zn.y, z0 + 21, 4.5, 2.6, -1, 'alt');
    b.breakable('bench', zn.x + 6.4, zn.y, z0 + 21, { yaw: Math.PI / 2 });
    b.breakable('urn', zn.x - 3.4, zn.y, z0 + 14, {});
    zn.pt(0, 0, z0 + 24);
    zn.z = z0 + 26;
  }

  // ===== H. Down a tiled roof ====================================================================
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 5], [9, 4, 6], 'slide', 'Slide down the roof: stay low under the beams');
    c.chute(6, 26);
  }
  zn.corner(-1, 12);

  // ===== I. A fork: low road over the gaps, high road up the ramp ================================
  c.splitRoute();

  // ===== J. Roof to roof, then the long one =======================================================
  c.gaps(3);
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 8], [10, 4, 8], 'jump', 'Too far for one jump: jump again in the air');
    c.doubleGap();
  }

  // ===== J2. Down the last terraces, under the last of the washing ================================
  c.stairs(3, -0.6);
  hurdleRun(zn, {
    pattern: 'sj',
    dress: (kind, z, y) => {
      if (kind === 's') {
        washing(zn, zn.x - 4.3, z - 0.95, zn.x + 4.3, z - 0.95, y + 2.35, Math.round(z) + 5);
        washing(zn, zn.x - 4.3, z + 0.95, zn.x + 4.3, z + 0.95, y + 2.4, Math.round(z) + 1);
      } else
        for (const sx of [-2.4, 0, 2.4]) b.decor('orb', [zn.x + sx, y + 0.95, z], [1.5, 0.7, 0.8], 'glass');
    },
  });

  // ===== K. The tram stop's roof: the way on ======================================================
  {
    const z0 = zn.z;
    lane(zn, 18, 12, { cp: true });
    washing(zn, zn.x - 5.6, z0 + 4, zn.x - 5.6, z0 + 14, zn.y + 2.6, 9);
    for (const zz of [z0 + 3.5, z0 + 14.5])
      b.decor('box', [zn.x - 5.6, zn.y + 1.4, zz], [0.14, 2.8, 0.14], 'dark');
    wallLantern(zn, zn.x + 5.9, zn.y + 3, z0 + 9, -1);
    b.decor('box', [zn.x + 5.9, zn.y + 1.6, z0 + 9], [0.16, 3.2, 0.16], 'dark');
  }
  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1, rooftops: 0.5 },
    only: { colonnade: ['arcade', 'obelisk'], rooftops: ['mast'] },
    density: 0.55,
    details: ['metropolis', 'expanse'],
    flora: 1.5,
  };
  town(zn, { eaves: [-3.5, 4.5] });
  return zn.close({ w: 8 });
}

/**
 * The bakery: the first terrace crosses its roof. On the left a flight of steps drops into the
 * bakery yard, where the terrace's retaining wall is cracked; behind it, under the terrace, is the
 * cellar with the ovens and the shard. A second flight climbs back to the terrace further on.
 */
function bakery(zn: Zone) {
  const b = zn.b,
    y = zn.y,
    x = zn.x,
    z0 = zn.z;
  const LEN = 42,
    DROP = 4.6,
    yard = y - DROP;
  // the terrace itself (the line runs straight along it)
  b.plat(x, y, z0 + LEN / 2, 10, LEN);
  zn.checkpoint(z0 + 3);
  // landings at the head of each flight, level with the terrace on its left
  b.plat(x + 9.75, y, z0 + 2.5, 9.5, 5);
  b.plat(x + 9.75, y, z0 + LEN - 2.5, 9.5, 5);
  // down, the yard, and up again (16 treads of 0.2875 m each way)
  const sx = x + 9.75;
  const keep = [zn.x, zn.y, zn.z];
  zn.x = sx;
  zn.z = z0 + 5;
  steps(zn, 16, -DROP / 16, 4, 0.6);
  const yz0 = zn.z; // z0 + 14.6
  const yz1 = z0 + LEN - 5 - 9.6; // where the second flight starts
  b.plat(x + 9.75, yard, (yz0 + yz1) / 2, 10.5, yz1 - yz0);
  zn.y = yard;
  zn.z = yz1;
  steps(zn, 16, DROP / 16, 4, 0.6);
  [zn.x, zn.y, zn.z] = keep;
  // the yard's outer wall (the next house), and its lamp
  wallZ(zn, x + 15.25, yz0, yz1, yard, 7.5, 0.5, [], { mat: 'base' });
  wallLantern(zn, x + 15, yard + 3.4, (yz0 + yz1) / 2, -1);

  // the cellar under the terrace: floor at yard level, its roof under the terrace's slab
  const cz = (yz0 + yz1) / 2,
    cd = Math.min(9, yz1 - yz0 - 1.2),
    H = DROP - 1 - 0.4; // ceiling slab meets the terrace slab's underside
  const cx0 = x - 4,
    cx1 = x + 4;
  b.plat(x, yard, cz, 8 + 1, cd + 1, { h: 0.5 });
  b.solid({ p: [x, yard + H + 0.2, cz], s: [9, 0.4, cd + 1], mat: 'dark' });
  // walls: back (right), the two ends, and the front (left) with the cracked opening
  wallZ(zn, cx0 - 0.25, cz - cd / 2, cz + cd / 2, yard, H, 0.5, [], { mat: 'dark' });
  for (const e of [-1, 1])
    b.solid({ p: [x, yard + H / 2, cz + e * (cd / 2 + 0.25)], s: [9, H, 0.5], mat: 'dark' });
  wallZ(zn, cx1 + 0.25, cz - cd / 2, cz + cd / 2, yard, H, 0.5, [{ c: cz, w: CRACK.w, h: CRACK.h }], {
    mat: 'base',
  });
  // (the runner cuts it from the yard, heading -X)
  crackedWall(zn, cx1 + 0.25, yard, cz, 'x', -1);
  for (const e of [-1, 1])
    b.decor(
      'box',
      [cx1 + 0.56, yard + CRACK.h / 2, cz + e * (CRACK.w / 2 + 0.12)],
      [0.1, CRACK.h, 0.14],
      'accent',
      {
        glow: 0.6,
      },
    );
  b.decor('box', [cx1 + 0.56, yard + CRACK.h + 0.08, cz], [0.1, 0.14, CRACK.w + 0.4], 'accent', {
    glow: 0.6,
  });
  // the yard between the cellar wall and the flights is one floor (4.5 .. 15)
  // ovens along the back wall, shelves, sacks; the shard on a block in the middle
  for (const e of [-1, 1]) {
    b.decor('box', [cx0 + 0.9, yard + 1.1, cz + e * 2.3], [1.6, 2.2, 2.4], 'dark');
    b.decor('box', [cx0 + 1.72, yard + 0.9, cz + e * 2.3], [0.06, 0.8, 1.3], 'accent', { glow: 1 });
    b.decor('box', [cx0 + 0.9, yard + 2.5, cz + e * 2.3], [0.7, 0.6, 0.7], 'dark');
  }
  b.decor('box', [x + 1.2, yard + 0.45, cz], [1.1, 0.9, 1.1], 'base');
  b.decor('box', [x + 1.2, yard + 0.93, cz], [1.3, 0.06, 1.3], 'accent', { glow: 0.8 });
  zn.shard(x + 1.2, yard + 1.9, cz);
  b.breakable('urn', x + 2.9, yard, cz - cd / 2 + 1, {});
  b.breakable('urn', x + 2.2, yard, cz + cd / 2 - 0.9, { scale: 0.85 });
  b.breakable('crate', x - 0.6, yard, cz + cd / 2 - 1, { yaw: 0.4 });
  b.breakable('barrel', x - 0.9, yard, cz - cd / 2 + 1, {});
  // the yard: sacks and a hand cart, the bakery's sign, a prompt at the wall
  b.breakable('crate', x + 13.6, yard, cz - 3.2, { yaw: 0.2 });
  b.breakable('barrel', x + 13.9, yard, cz + 2.6, {});
  b.breakable('hangSign', x + 6.4, yard + 3.7, cz - 3.4, { yaw: Math.PI / 2, hang: 0.5 });
  b.decor('box', [x + 5.6, yard + 4.2, cz - 3.4], [1.6, 0.08, 0.08], 'dark');
  b.prompt([x + 8, yard + 1.5, cz], [6, 4, 7], 'attack', 'Cracked brick. Cut it open');
  zn.comms({
    id: 'c1-01-crack',
    who: 'dess',
    at: { p: [x + 9.75, yard + 1.5, cz], s: [10, 4, yz1 - yz0] },
    text: 'That brick is cracked through, Kite. Old towns hide rooms behind walls like that.',
  });
  zn.comms({
    id: 'c1-01-shard',
    who: 'dess',
    on: 'shard',
    text: 'What is that? Bring it along. I want a look at it.',
  });
  // an awning and a rail along the terrace's edge over the yard
  awning(zn, x - 5, y, z0 + 12, 6, 2.4, -1);

  // the shard route: down the first flight, cut the wall, in, out, up the second flight
  zn.detour(
    [sx, y, z0 + 3.2, undefined, 1.2],
    [sx, yard, yz0 + 1, undefined, 1.2],
    [x + 8, yard, cz, 'x', 1],
    [x + 2.6, yard, cz, 'nx', 0.9],
    [x + 1.2, yard, cz + 0.9, undefined, 0.7],
    [x + 2.6, yard, cz, undefined, 0.9],
    [x + 8, yard, cz + 1, undefined, 1.2],
    [sx, yard, yz1 - 0.8, undefined, 1.1],
    [sx, y, z0 + LEN - 3.6, undefined, 1.2],
  );
  // the line: straight along the terrace
  zn.pt(0, 0, z0 + LEN - 2);
  zn.z = z0 + LEN;
}

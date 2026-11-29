/**
 * 1-9 THE LONG STAIR — zone 3: the reading rooms (length pass).
 *
 * Above the stacks the Tower's floor is given over to its readers: the long reading gallery, the
 * map room, the catalogue hall and the quiet room, where the Relay's clerks sat over a century of
 * ledgers. The Stall caught them at it: readers frozen over their pages, a clerk on a ladder, ink
 * hanging in the air from a spilt pot. No guardians up here: the Stall took the readers first.
 *
 *  - the reading gallery: down the aisle between the desks, over the ledgers fallen into it;
 *  - the map room: its floor is a great map of the city laid in tiles, a stairwell cut across it;
 *    its long map tables run out over the well on rails and back (time the crossing, as in the
 *    stacks below, but here the table is the bridge: cross while it holds);
 *  - the catalogue hall: up the catalogue cabinets, along their tops under the ceiling, the
 *    cracked plaster into the quiet room;
 *  - the quiet room: down from the clerks' gallery, past the readers, up the warden's balcony;
 *  - the bindery: its stacks close across the aisle faster than the ones below, eight rows of them;
 *  - the copyists' loft: along the tops of their tall desks, and down the paper chute;
 *  - the book hoist and its stair up to the next floor, and the bridge to the buttresses.
 */
import { ledgerBlock, lectern, readingDesk, slidingStack } from '../../kit/archive';
import { crackedWall } from '../../kit/parts';
import { lane } from '../../kit/joins';
import { shaft } from '../../kit/shaft';
import { giantSteps, hurdleRun, roofRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { dressTower, GROUND } from './common';

/** A reader frozen at a desk (decoration): seated, bent over the page, a hand raised to turn it. */
function reader(zn: Zone, x: number, y: number, z: number, face: 1 | -1, k: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.25, z - face * 0.7], [0.5, 0.5, 0.5], 'dark');
  b.decor('box', [x, y + 0.95, z - face * 0.6], [0.5, 0.8, 0.32], k % 2 ? 'alt' : 'base', {
    r: [face * 0.35, 0, 0],
  });
  b.decor('orb', [x, y + 1.5, z - face * 0.35], [0.32, 0.36, 0.32], 'base');
  b.decor('box', [x + 0.25, y + 1.2, z - face * 0.1], [0.1, 0.1, 0.5], 'base', { r: [face * -0.6, 0, 0] });
}

/** A room's shell along the cursor: floor, side walls, a ceiling, ledger shelving on both walls. */
function room(zn: Zone, len: number, w: number, h: number, o: { shelves?: boolean; ceiling?: boolean } = {}) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z0 = zn.z;
  b.plat(x, y, z0 + len / 2, w + 2, len);
  for (const e of [-1, 1])
    b.solid({ p: [x + e * (w / 2 + 0.5), y + h / 2, z0 + len / 2], s: [1, h, len], mat: 'base' });
  if (o.ceiling !== false)
    zn.noSupport.add(b.solid({ p: [x, y + h + 0.2, z0 + len / 2], s: [w + 2, 0.4, len], mat: 'dark' }));
  if (o.shelves !== false)
    for (const e of [-1, 1])
      for (let z = z0 + 3; z < z0 + len - 2.5; z += 5.2)
        ledgerBlock(zn, x + e * (w / 2 - 0.45), y, z, 0.9, Math.min(h - 0.6, 3.6), 4);
  for (let z = z0 + 4; z < z0 + len - 2; z += 8) b.decor('box', [x, y + h - 0.3, z], [w, 0.3, 0.5], 'alt');
  zn.z = z0 + len;
  return { x, y, z0, z1: z0 + len, w };
}

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-09-e', seed: 1905, ground: GROUND.stacks });
  const b = zn.b,
    c = zn.course;

  // ===== A. The landing in, the reading gallery ======================================================
  zn.z -= 6;
  lane(zn, 8, 4.4, { cp: true });
  {
    const g = room(zn, 44, 12, 5.2);
    zn.checkpoint(g.z0 + 2, 0, g.y, [8, 4, 3]);
    // the desks down both sides of the aisle, a frozen reader at every other one
    for (let k = 0; k < 6; k++) {
      const z = g.z0 + 6 + k * 6.4;
      for (const e of [-1, 1]) {
        readingDesk(zn, g.x + e * 3.4, g.y, z, 'x', k % 2 === 0);
        if ((k + (e > 0 ? 1 : 0)) % 2) reader(zn, g.x + e * 3.4, g.y, z, 1, k);
      }
    }
    // a clerk frozen on a ladder against the shelves, the ledger he was reaching for in the air
    b.decor('box', [g.x - 5.2, g.y + 2, g.z0 + 21], [0.1, 4, 0.8], 'dark', { r: [0, 0, 0.2] });
    reader(zn, g.x - 4.9, g.y + 2.2, g.z0 + 21, -1, 3);
    b.decor('box', [g.x - 4.6, g.y + 3.8, g.z0 + 20.6], [0.4, 0.5, 0.12], 'alt', { r: [0.4, 0.3, 0.2] });
    // ledgers fallen from the shelves into the aisle in heaps: over them
    zn.pt(0, 0, g.z0 + 12, undefined, 1.2);
    for (const dz of [19, 27, 35]) {
      b.solid({ p: [g.x, g.y + 0.4, g.z0 + dz], s: [3.2, 0.8, 0.9], mat: 'alt' });
      for (const e of [-1, 0, 1])
        b.decor('box', [g.x + e * 1, g.y + 0.95, g.z0 + dz + e * 0.1], [0.9, 0.3, 0.6], e ? 'base' : 'dark', {
          r: [0, e * 0.3, 0],
        });
      zn.pt(0, 0, g.z0 + dz - 1.8, 'j', 0.6);
    }
    zn.pt(0, 0, g.z1 - 1.5, undefined, 1.2);
  }

  // ===== B. The map room: the map tables run out across its wells ===========================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    const L = 34,
      W = 14;
    // the floor in two halves either side of the stairwell cut across it, the walls, the ceiling
    b.plat(x, y, z0 + 6, W + 2, 12);
    b.plat(x, y, z0 + L - 6, W + 2, 12);
    for (const e of [-1, 1])
      b.solid({ p: [x + e * (W / 2 + 0.5), y + 3, z0 + L / 2], s: [1, 6, L], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [x, y + 6.2, z0 + L / 2], s: [W + 2, 0.4, L], mat: 'dark' }));
    zn.checkpoint(z0 + 2, 0, y, [8, 4, 3]);
    // the map: tiles of the city's districts on the floor, the Tower marked in gold
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const zz = j ? z0 + L - 6 : z0 + 6;
        b.decor(
          'box',
          [x - 4.5 + i * 3, y + 0.015, zz + (i % 2 ? 1.5 : -1.5)],
          [2.6, 0.03, 2.6],
          (i + j) % 2 ? 'alt' : 'base',
        );
      }
    b.decor('box', [x + 1.5, y + 0.03, z0 + 6], [0.6, 0.06, 0.6], 'accent', { glow: 0.7 });
    // the stairwell: ten metres across, the floor below dark (the stacks' gallery)
    b.decor('box', [x, y - 9, z0 + L / 2], [W, 0.1, 10], 'dark');
    // the map cases: long tables of maps on rails that run out across the well and back. When one is
    // across, it is the bridge: wait for it at the edge, and cross while it holds
    const ride = slidingStack(zn, {
      p: [x + 3.2, y - 0.6, z0 + L / 2],
      s: [3, 0.6, 10.2],
      slide: [-5.2, 0, 0],
      move: 1.2,
      hold: 3,
      rest: 2.6,
      faces: 'x',
    });
    // (its cycle: across 0-1.2 s, held as the bridge to 4.2, back to 5.4, parked to 8)
    slidingStack(zn, {
      p: [x - 4.4, y - 0.6, z0 + L / 2 + 0.2],
      s: [2.4, 0.6, 9.6],
      slide: [2.2, 0, 0],
      move: 1.6,
      hold: 1,
      rest: 3,
      delay: 2.4,
      faces: 'x',
    });
    zn.at(x - 2, y, z0 + 9.5, undefined, 1);
    zn.at(x - 2, y, z0 + 10.6, `phase:${ride.id}:1.3:2.2`, 0.6);
    zn.at(x - 2, y, z0 + 17, undefined, 1);
    zn.at(x - 2, y, z0 + 23.6, undefined, 1);
    zn.at(x, y, z0 + L - 1, undefined, 1.2);
    zn.z = z0 + L;
    // the map room's second bay: the old harbour charts, a second well, its table out of step
    const z1 = zn.z;
    b.plat(x, y, z1 + 16, W + 2, 12);
    for (const e of [-1, 1])
      b.solid({ p: [x + e * (W / 2 + 0.5), y + 3, z1 + 11], s: [1, 6, 22], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [x, y + 6.2, z1 + 11], s: [W + 2, 0.4, 22], mat: 'dark' }));
    b.decor('box', [x, y - 9, z1 + 5], [W, 0.1, 10], 'dark');
    const ride2 = slidingStack(zn, {
      p: [x - 3.2, y - 0.6, z1 + 5],
      s: [3, 0.6, 10.2],
      slide: [5.2, 0, 0],
      move: 1.2,
      hold: 2.6,
      rest: 3.2,
      delay: 0.8,
      faces: 'x',
    });
    zn.at(x + 2, y, z1 - 2.5, undefined, 1);
    zn.at(x + 2, y, z1 - 1.4, `phase:${ride2.id}:1.3:2`, 0.6);
    zn.at(x + 2, y, z1 + 5, undefined, 1);
    zn.at(x + 2, y, z1 + 11.6, undefined, 1);
    zn.at(x, y, z1 + 21, undefined, 1.2);
    zn.checkpoint(z1 + 13, 0, y, [8, 4, 3]);
    // the third bay: the sea charts, a third well, and two tables that must both be across
    const z2 = z1 + 22;
    b.plat(x, y, z2 + 16, W + 2, 12);
    for (const e of [-1, 1])
      b.solid({ p: [x + e * (W / 2 + 0.5), y + 3, z2 + 11], s: [1, 6, 22], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [x, y + 6.2, z2 + 11], s: [W + 2, 0.4, 22], mat: 'dark' }));
    b.decor('box', [x, y - 9, z2 + 5], [W, 0.1, 10], 'dark');
    const ta = slidingStack(zn, {
      p: [x + 3.2, y - 0.6, z2 + 2.5],
      s: [3, 0.6, 5.1],
      slide: [-5.2, 0, 0],
      move: 1.2,
      hold: 2.6,
      rest: 3.2,
      faces: 'x',
    });
    slidingStack(zn, {
      p: [x - 7.2, y - 0.6, z2 + 7.55],
      s: [3, 0.6, 5.1],
      slide: [5.2, 0, 0],
      move: 1.2,
      hold: 2.6,
      rest: 3.2,
      delay: 0.4,
      faces: 'x',
    });
    zn.at(x - 2, y, z2 - 2.5, undefined, 1);
    zn.at(x - 2, y, z2 - 1.4, `phase:${ta.id}:1.7:2.3`, 0.6);
    zn.at(x - 2, y, z2 + 5, undefined, 1);
    zn.at(x - 2, y, z2 + 11.6, undefined, 1);
    zn.at(x, y, z2 + 21, undefined, 1.2);
    zn.checkpoint(z2 + 13, 0, y, [8, 4, 3]);
    for (const [dx, dz] of [
      [5.5, 4],
      [-5.6, L - 4],
      [5.5, L + 18],
      [-5.5, L + 40],
    ])
      lectern(zn, x + dx, y, z0 + dz);
    zn.z = z1 + 44;
  }

  // ===== C. The catalogue hall: up the cabinets, along under the ceiling ======================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    giantSteps(zn, 2, { w: 10, depth: 5, mat: 'dark' });
    // the cabinets' drawer fronts on each step's riser
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 5; i++)
        b.decor('box', [x - 4 + i * 2, y + 1 + k * 2, z0 + 8 + k * 5 - 0.04], [1.6, 1.6, 0.06], 'alt');
    lane(zn, 6, 10);
    // the hall's walls up to the ceiling over the cabinet tops
    for (const e of [-1, 1])
      b.solid({ p: [x + e * 5.5, y + 4, (z0 + zn.z) / 2], s: [1, 8, zn.z - z0], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [x, y + 8.4, (z0 + zn.z) / 2], s: [12, 0.4, zn.z - z0], mat: 'dark' }));
    // the cracked plaster at the end of the cabinet tops: through it to the quiet room's gallery
    const wz = zn.z + 0.5;
    b.solid({ p: [x - 3.5, zn.y + 2.5, wz], s: [3, 5, 1], mat: 'base' });
    b.solid({ p: [x + 3.5, zn.y + 2.5, wz], s: [3, 5, 1], mat: 'base' });
    zn.noSupport.add(b.solid({ p: [x, zn.y + 4.1, wz], s: [4, 1.8, 1], mat: 'base' }));
    crackedWall(zn, x, zn.y, wz - 0.5, 'z', 1);
    zn.pt(0, 0, wz - 4, 'x', 1);
    zn.pt(0, 0, wz + 2, 'nx', 1);
    zn.z = wz + 0.5;
  }

  // ===== D. The quiet room: down from the clerks' gallery, past the frozen readers ===============================
  {
    lane(zn, 6, 6, { cp: true });
    // the clerks' gallery steps down into the room
    hurdleRun(zn, { pattern: 'j', w: 6, mat: 'dark' });
    zn.course.chute(4, 14);
    const z0 = zn.z;
    const q = room(zn, 30, 16, 6);
    zn.checkpoint(z0 + 2, 0, q.y, [8, 4, 3]);
    for (let k = 0; k < 3; k++) {
      readingDesk(zn, q.x - 4.5, q.y, z0 + 8 + k * 7, 'x');
      reader(zn, q.x - 4.5, q.y, z0 + 8 + k * 7, 1, k);
    }
    // the spilt inkpot, its ink hanging in the air in drops
    for (let k = 0; k < 6; k++)
      b.decor(
        'orb',
        [q.x - 3.8 + k * 0.12, q.y + 0.95 + k * 0.18, z0 + 15 + k * 0.08],
        [0.1, 0.12, 0.1],
        'dark',
      );
    zn.pt(1.5, 0, z0 + 10, undefined, 1.2);
    zn.pt(1.5, 0, z0 + 28.5, undefined, 1.2);
  }
  // the warden's balcony over the quiet room's door: up its shelves, along it, its rotten boards
  giantSteps(zn, 2, { w: 8, depth: 5, mat: 'dark' });
  zn.course.collapseRun(3);
  zn.course.chute(4, 14);

  // ===== D2. The bindery: its stacks close across the aisle faster than the ones below ==========
  {
    lane(zn, 6, 6);
    // (the checkpoint stands before the room: a runner back from a fall waits at the first row again)
    zn.checkpoint(zn.z - 3, 0, zn.y, [6, 4, 3]);
    const z0 = zn.z;
    const r = room(zn, 54, 14, 5, { shelves: false });
    const CYCLE = { move: 0.9, hold: 1.2, rest: 3.4 };
    const ids: string[] = [];
    for (const [k, dz] of [7, 12, 17, 22, 27, 32, 37, 42].entries()) {
      let first = '';
      for (const sx of [-1, 1]) {
        const st = slidingStack(zn, {
          p: [r.x + sx * 4.1, r.y, z0 + dz],
          s: [5.8, 3.2, 2.2],
          slide: [-sx * 1.2, 0, 0],
          ...CYCLE,
          delay: k * 1.1,
        });
        if (!first) first = st.id;
      }
      ids.push(first);
      for (const sx of [-1, 1])
        b.decor('box', [r.x + sx * 7.05, r.y + 0.02, z0 + dz], [0.1, 0.04, 2.2], 'dark');
    }
    // (open from 3.0 s of the cycle, after it has closed and parted again; go while it is fresh)
    for (const [k, dz] of [7, 12, 17, 22, 27, 32, 37, 42].entries())
      zn.pt(0, 0, z0 + dz - 2.1, `phase:${ids[k]}:3.0:3.35`, 0.6);
    // the presses and the hides hung to dry at the far end
    for (const sx of [-1, 1]) {
      b.decor('box', [r.x + sx * 5.6, r.y + 1.1, z0 + 48], [1.6, 2.2, 1.6], 'dark');
      b.decor('box', [r.x + sx * 5.6, r.y + 2.5, z0 + 48], [0.3, 0.8, 0.3], 'dark');
      for (let k = 0; k < 3; k++)
        b.decor('box', [r.x + sx * 3, r.y + 3.2, z0 + 45 + k * 2], [1.4, 1.6, 0.05], 'alt');
    }
    zn.pt(0, 0, z0 + 46, undefined, 1.2);
    zn.pt(0, 0, z0 + 53, undefined, 1.2);
  }

  // ===== D3. The copyists' loft: up onto their tall desks, along the desk tops, down the paper chute ==========
  {
    lane(zn, 6, 8, { cp: true });
    giantSteps(zn, 1, { w: 8, depth: 5, mat: 'dark' });
    const tops = roofRun(zn, 4, { w: 2.4, h: 1.6, len: 6, gap: 2.2, floorW: 10 });
    for (const tz of tops) {
      readingDesk(zn, zn.x, zn.y + 1.6, tz - 1.5, 'x', false);
      b.decor('box', [zn.x + 0.6, zn.y + 1.65, tz + 1.6], [0.8, 0.1, 1.1], 'base');
    }
    zn.course.chute(2, 12);
  }

  // ===== E. The book hoist and its stair up a floor, and the bridge out to the buttresses ==========================
  lane(zn, 6, 8);
  shaft(zn, { mode: 'lift', height: 12, w: 9 });
  lane(zn, 6, 8);
  {
    const z0 = zn.z;
    lane(zn, 12, 7, { cp: true });
    for (const sx of [-1, 1])
      b.solid({ p: [zn.x + sx * 3.2, zn.y + 0.55, z0 + 6], s: [0.6, 1.1, 12], mat: 'base' });
  }
  void c;
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.2,
    flora: 0.2,
  };
  dressTower(zn, 40);
  return zn.close({ w: 4 });
}

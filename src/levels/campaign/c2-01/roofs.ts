/**
 * 2-1 RAINFALL DISTRICT — zone 1: the slate roofs.
 *
 * Kite comes over the top of Maren in the rain. The high district is steep slate roofs between
 * tall tenements standing in black water. The zone teaches what is new here in order: wet slate
 * (slides run long), a zinc gutter to slide down, a tram girder over a canal, and lightning rods
 * that draw the strikes. Up on a side roof stands a water tank held by two chains: cut both and it
 * tips, and the level's shard is in it.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, gutterSlide, lightningRod, marenTown, weed, wireRun, waterTank } from '../../kit/maren';
import { hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -30;

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-01-a', seed: 2101, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  zn.comms({
    id: 'c2-01-start',
    who: 'dess',
    on: 'zone:start',
    text: "Maren. It's rained here for a year, Kite. Sable's trail goes down toward the ferries.",
  });

  // ===== A. The first roof: wet slate ==========================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 15, 12, 30);
    zn.pt(0, 0, z0 + 28);
    zn.z = z0 + 30;
    gaslamp(zn, -5.2, 0, z0 + 8, 3.6, 1);
    gaslamp(zn, 5.2, 0, z0 + 20, 3.6, -1);
    b.breakable('barrel', 4.4, 0, z0 + 6);
    b.breakable('crate', -4.3, 0, z0 + 14, { yaw: 0.4 });
    b.prompt([0, 1.5, z0 + 12], [12, 4, 10], 'slide', 'Wet slate: a slide runs further here');
  }
  hurdleRun(zn, {
    pattern: 'sjs',
    dress: (kind, z, y) => {
      if (kind === 's') weed(zn, zn.x - 2, y + 2.2, z, 0.9, 4);
    },
  });

  // ===== B. Roof to roof across the lanes ======================================================
  c.gaps(3);
  zn.checkpoint(zn.z - 2);

  // ===== C. Down a gutter =========================================================================
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 5], [9, 4, 6], 'slide', 'Slide the gutter down to the next roofs');
    gutterSlide(zn, 7, 28);
  }

  // ===== D. The rod roof: the first lightning rods ===============================================
  {
    const z0 = zn.z;
    const LEN = 40;
    b.plat(zn.x, zn.y, z0 + LEN / 2, 16, LEN);
    zn.checkpoint(z0 + 3);
    b.prompt(
      [zn.x, zn.y + 1.5, z0 + 7],
      [16, 4, 6],
      'look',
      'Rods draw the lightning. When the plate round one glows, get off it',
    );
    lightningRod(zn, { id: 'c2-01-rod-1', x: zn.x - 3.4, y: zn.y, z: z0 + 13, rest: 3.6, phase: 0.4 });
    lightningRod(zn, { id: 'c2-01-rod-2', x: zn.x + 3.4, y: zn.y, z: z0 + 23, rest: 3.6, phase: 2.2 });
    lightningRod(zn, { id: 'c2-01-rod-3', x: zn.x - 3.2, y: zn.y, z: z0 + 32, rest: 3.6, phase: 1.3 });
    // the line weaves between the plates
    zn.pt(3.6, 0, z0 + 13);
    zn.pt(-3.6, 0, z0 + 23);
    zn.pt(3.6, 0, z0 + 32);
    zn.pt(0, 0, z0 + LEN - 1);
    gaslamp(zn, zn.x + 7.2, zn.y, z0 + 4, 3.6, -1);
    gaslamp(zn, zn.x - 7.2, zn.y, z0 + 36, 3.6, 1);
    zn.z = z0 + LEN;
    zn.comms({
      id: 'c2-01-rods',
      who: 'dess',
      at: { p: [zn.x, zn.y + 2, z0 + 10], s: [16, 6, 6] },
      text: 'Those rods are the only thing on these roofs the storm likes. Give them room.',
    });

    // the side roof and the tank: a step up on the right, the tank on its legs
    const sx = zn.x + 12.9,
      sy = zn.y + 1.1,
      sz = z0 + 20;
    b.plat(sx + 2, sy, sz, 13, 15);
    waterTank(zn, 'c2-01-tank', sx + 1.2, sy, sz + 1.5, -1);
    // the shard, inside the tank: reachable once it has tipped away
    zn.shard(sx + 1.2, sy + 1.4, sz + 1.5);
    zn.detour(
      [zn.x + 6, zn.y, sz - 4],
      [sx - 3.2, sy, sz - 4, 'j', 1],
      [sx + 3.2, sy, sz - 1.2, 'x', 0.9],
      [sx + 3.2, sy, sz + 4.2, 'until:c2-01-tank-tip', 0.9],
      [sx + 3.4, sy, sz + 4.6, 'nx', 0.8],
      [sx + 4.2, sy, sz - 4.5, undefined, 0.8],
      [sx + 1.2, sy, sz + 1.5, undefined, 0.8],
      [sx - 2, sy, sz + 5],
      [zn.x + 2, zn.y, sz + 8],
    );
    weed(zn, sx - 4.4, sy - 0.2, sz + 5.8, 2.4, 5);
  }

  // ===== E. The tram girder over the canal ======================================================
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 2], [8, 4, 4], 'look', 'The tram girder: keep to the beam');
    wireRun(zn, 30, { drop: 3 });
  }
  zn.corner(1, 12);

  // ===== F. Between two tenements: a wall-run ===================================================
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 6], [10, 4, 8], 'jump', 'Run the wall between the houses');
    c.wallChain();
  }

  // ===== G. The last roofs, stepping down ===========================================================
  c.stairs(3, -0.8);
  {
    const z0 = zn.z;
    lane(zn, 16, 12, { cp: true });
    gaslamp(zn, zn.x - 5.4, zn.y, z0 + 8, 3.6, 1);
    weed(zn, zn.x + 5.6, zn.y + 3, z0 + 10, 1.4);
  }
  zn.comms({
    id: 'c2-01-down',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 8], s: [12, 6, 6] },
    text: 'Wire quarter next. If anything up there is pointing at you, it is not a weathervane.',
  });

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 1 },
    only: { rooftops: ['mast'] },
    density: 0.35,
    details: ['metropolis'],
    flora: 0.4,
  };
  marenTown(zn, { eaves: [-1, 8], stilts: true });
  return zn.close({ w: 8 });
}

/**
 * 2-5 PUMP WORKS — zone 1: the turbine hall.
 *
 * The Still pump stasis into Maren's water from here. Kite comes in over the turbine hall's roof
 * and down into it. The great turbine is stopped; its blades are a way through to the hall's far
 * end, and inside its drum, the shard. Restart the turbine (its valve, on the gallery) and the
 * blades spin: take the shard first. The first pump heart stands in the hall's yard, with the
 * first Skimmers circling over it and a Bulwark at its cage.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { cageLamp, pipe, turbine } from '../../kit/machinery';
import { gaslamp } from '../../kit/maren';
import { wallZ } from '../../kit/parts';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { airOver, engineRow, heart } from './works';

const GROUND = -18;
const FIGHT = 'c2-05-yard';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-05-a', seed: 2501, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.5;

  zn.comms({
    id: 'c2-05-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Pump works. Three hearts push stasis into the water. Break all three and Maren can breathe.',
  });

  // ===== A. Over the roof and down the coal chute ====================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, 5, 0, z0 + 6, 3.4, -1);
    pipe(zn, [-5.5, 1, z0], [-5.5, 1, z0 + 20], 0.4, 'alt');
  }
  c.gaps(2, 3.2);
  c.wallChain();
  c.chute(6, 24);
  c.gaps(2, 3.2);

  // ===== B. The turbine hall: through the stopped blades, the shard in the drum =====================
  const RESTART = 'c2-05-restart';
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    const LEN = 46,
      W = 16;
    b.plat(x, y, z0 + LEN / 2, W, LEN, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const tz0 = z0 + 24;
    b.solid({ p: [x + W / 2 + 0.5, y + 5, z0 + LEN / 2], s: [1, 10, LEN], mat: 'base' });
    // the near wall has the drum's inspection door in it
    wallZ(zn, x - W / 2 - 0.5, z0, z0 + LEN, y, 10, 1, [{ c: tz0, w: 3.4, h: 3.6 }], { mat: 'base' });
    engineRow(zn, x - W / 2 + 2, y, z0, z0 + 18, -1);
    // the turbine: its drum across the hall, the blades a gate of slabs you slip between while it
    // is stopped; restarted, they turn (and the drum is no place to be)
    const tz = z0 + 24;
    turbine(zn, x, y, tz, W - 2, 3, 'x');
    b.entity({
      type: 'rotator',
      on: RESTART,
      p: [x, y + 3.3, tz],
      axis: [1, 0, 0],
      speed: 2.4,
      parts: [
        { p: [-3.5, 0, 0], s: [0.5, 6, 0.8], lethal: true },
        { p: [3.5, 0, 0], s: [0.5, 6, 0.8], lethal: true },
      ],
    });
    // inside the drum (a bay off the hall's right side): the shard
    b.plat(x - W / 2 - 3, y + 0.6, tz, 4, 4, { mat: 'dark' });
    zn.shard(x - W / 2 - 3, y + 1.8, tz);
    zn.detour(
      [x - 2, y, tz - 5],
      [x - 6.5, y, tz - 5],
      [x - 6.8, y, tz, 'j', 0.6],
      [x - W / 2 - 2.6, y + 0.6, tz, undefined, 1],
      [x - 6.8, y, tz, undefined, 0.8],
      [x - 6.5, y, tz + 5],
      [x - 1, y, tz + 5],
    );
    // the restart valve on the gallery: cut its chain (the line does, once through)
    const vx = x + 5,
      vz = z0 + 36;
    b.decor('box', [vx, y + 1.2, vz], [0.6, 2.4, 0.6], 'dark');
    b.breakable('chain', vx, y + 1.6, vz, { id: 'c2-05-valve', fires: RESTART });
    b.prompt(
      [x, y + 1.5, z0 + 6],
      [W, 4, 4],
      'look',
      "The turbine's stopped. The way on is between its blades",
    );
    zn.comms({
      id: 'c2-05-turbine',
      who: 'dess',
      at: { p: [x, y + 2, tz - 6], s: [W, 4, 4] },
      text: 'Something glowing in the turbine drum. Get it before that turbine starts again.',
    });
    for (const sx of [-1, 1]) cageLamp(zn, x + sx * (W / 2 - 0.4), y + 4, z0 + 12);
    zn.pt(0, 0, tz - 3);
    zn.pt(0, 0, tz + 3);
    zn.at(vx - 1.6, y, vz - 1.4, 'x', 0.8);
    zn.at(vx - 1.6, y, vz + 1.4, `until:${RESTART}`, 0.8);
    zn.at(x, y, z0 + LEN - 1, 'nx', 1.2);
    zn.z = z0 + LEN;
  }

  // ===== C. The yard: the first heart, the first Skimmers ==============================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 34,
    wallH: 7,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -8, z: -6, w: 3, d: 3, h: 2, mat: 'alt' },
      { x: 9, z: 7, w: 2, d: 6, h: 2, mat: 'alt' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'skimmer', x: -6, z: 4, asleep: true, wake: 16 },
          { kind: 'skimmer', x: 6, z: 9, asleep: true, wake: 16 },
          { kind: 'bulwark', x: 2, z: 10, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: 0, z: 14 },
          { kind: 'stalker', x: -6, z: 12, from: 'hard' },
        ],
      },
    ],
    line: [
      [-4, -10],
      [-5, 2, undefined, 1.4],
      [3, 12, undefined, 1.4],
    ],
  });
  a.fight.air = airOver(a.x, a.y, a.z, 30, 34);
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the yard' });
  // the heart's chamber beyond the yard: break it and the works' outer gate opens
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 11, 16, 22, { mat: 'dark' });
    zn.checkpoint(z0 + 2.5);
    heart(zn, 'heart-1', x, y, z0 + 12);
    zn.goal({
      id: 'heart-1',
      kind: 'destroy',
      tag: 'heart-1',
      count: 1,
      label: 'Destroy the first pump heart',
    });
    zn.at(x - 2.6, y, z0 + 8.6, 'x', 0.8);
    zn.at(x - 3.2, y, z0 + 10.4, 'until:goal:heart-1', 0.8);
    zn.at(x - 4, y, z0 + 18, 'nx', 1.2);
    zn.at(x, y, z0 + 21, undefined, 1.2);
    zn.z = z0 + 22;
  }
  zn.comms({
    id: 'c2-05-skimmers',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Flyers. They dive when they stop dead in the air. Step off the line and cut.',
  });
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { cp: true, mat: 'dark' });
    gaslamp(zn, zn.x + 3.6, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.4 },
    only: { rooftops: ['mast'] },
    density: 0.2,
    kerbs: true,
    details: ['metropolis'],
  };
  return zn.close({ w: 8 });
}

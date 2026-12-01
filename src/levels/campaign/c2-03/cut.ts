/**
 * 2-3 FERRYMAN'S RUN — zone 1: the quay cut.
 *
 * Bram's convoy leaves from the old ferry quay. Run the jetties to the lead barge, step aboard and
 * it casts off: ride it down the cut under the footbridges. Halfway the Still have taken a landing
 * stage and are waiting to board: clear them, then take the second barge on to the blockade.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, marenTown, piles, weed } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { barge, canalCourse, footbridge } from './barge';

const GROUND = -2.2;
const FIGHT = 'c2-03-stage';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-03-a', seed: 2301, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.8;
  zn.campaign.water = true;

  zn.comms({
    id: 'c2-03-start',
    who: 'bram',
    on: 'zone:start',
    text: 'Four barges, one blockade. Keep the Still off my decks and I will get you to the lock.',
  });

  // ===== A. The ferry quay and its jetties ========================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 10, 12, 20, { mat: 'dark' });
    piles(zn, 0, -0.5, z0 + 10, 11, 19);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
    gaslamp(zn, -5, 0, z0 + 6, 3.4, 1);
    gaslamp(zn, 5, 0, z0 + 14, 3.4, -1);
    b.breakable('crate', 4, 0, z0 + 4, { yaw: 0.3 });
    b.breakable('barrel', -4.2, 0, z0 + 12);
  }
  c.gaps(3, 3);
  {
    const z0 = zn.z;
    lane(zn, 10, 8, { cp: true, mat: 'dark' });
    piles(zn, zn.x, -0.5, z0 + 5, 7, 9);
  }

  // ===== B. The lead barge down the cut ============================================================
  const RIDE1 = 68;
  {
    const z0 = zn.z;
    const x = zn.x;
    const moor = z0 + 6.05;
    const go = barge(zn, {
      id: 'c2-03-b1',
      path: [
        [x, 0, moor],
        [x, 0, moor + RIDE1],
      ],
      speed: 5.5,
    });
    b.prompt(
      [x, 1.5, moor - 4],
      [6, 3, 3],
      'look',
      "Step aboard: the barge casts off. Ride it, don't fall in",
    );
    const arrive = 'c2-03-arrive-1';
    b.trigger([x - 1, 1.5, moor + RIDE1 + 0.6], [4, 3, 1], arrive);
    canalCourse(zn, x, z0, moor + RIDE1 + 8, 8);
    for (const k of [1, 2]) footbridge(zn, x, moor + k * 24, 8, 0, 3.4);
    // the towpath walls either side (decoration over the water)
    for (const e of [-1, 1])
      b.decor('box', [x + e * 6.5, 0.2, moor + RIDE1 / 2], [1.4, 4.8, RIDE1 + 10], 'base');
    zn.at(x - 1, 0, moor - 2);
    zn.at(x - 1, 0, moor, `until:${go}`, 1.2);
    zn.at(x - 1, 0, moor + 0.5, `until:${arrive}`, 1.5);
    zn.comms({
      id: 'c2-03-cast',
      who: 'bram',
      at: { p: [x - 1, 1.5, moor], s: [6, 3, 3] },
      text: 'Casting off. Low bridges ahead. Mind your head, mind my paint.',
    });
    zn.z = moor + RIDE1 + 6;
    // the landing the barge comes in to
    lane(zn, 10, 10, { cp: true, mat: 'dark' });
    piles(zn, zn.x, -0.5, zn.z - 5, 9, 9);
  }

  // ===== C. The landing stage: boarders ===========================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 22,
    d: 26,
    wallH: 1.2,
    floorMat: 'dark',
    exitGate: `goal:${FIGHT}`,
    noCheckpoint: true,
    cover: [
      { x: -5, z: 2, w: 2.6, d: 2.6, h: 1.4, mat: 'alt' },
      { x: 5, z: -4, w: 3, d: 1.6, h: 1.2, mat: 'alt' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -4, z: 6, asleep: true, wake: 12 },
          { kind: 'stalker', x: 4, z: 8, asleep: true, wake: 12 },
          { kind: 'lancer', x: 0, z: 11 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'stalker', x: 6, z: 10 },
          { kind: 'stalker', x: -6, z: 10, from: 'hard' },
        ],
      },
    ],
    line: [
      [-3, -6],
      [3, 4, undefined, 1.4],
      [0, 10, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the landing stage' });
  piles(zn, a.x, a.y - 0.5, a.z, a.w + 2, a.d + 2);
  for (const sx of [-10.4, 10.4]) gaslamp(zn, a.x + sx, a.y, a.z, 3.2, sx > 0 ? -1 : 1);
  b.checkpoint(a.x, a.y, a.z - 10);

  // ===== D. The second barge on to the blockade ================================================
  const RIDE2 = 72;
  {
    const z0 = zn.z;
    const x = zn.x;
    lane(zn, 6, 8, { cp: true, mat: 'dark' });
    const moor = zn.z + 6.05;
    const go = barge(zn, {
      id: 'c2-03-b2',
      path: [
        [x, 0, moor],
        [x, 0, moor + RIDE2],
      ],
      speed: 5.5,
    });
    const arrive = 'c2-03-arrive-2';
    b.trigger([x - 1, 1.5, moor + RIDE2 + 0.6], [4, 3, 1], arrive);
    canalCourse(zn, x, z0, moor + RIDE2 + 8, 8);
    for (const k of [1, 2]) footbridge(zn, x, moor + k * 26, 8, 0, 3.4);
    for (const e of [-1, 1])
      b.decor('box', [x + e * 6.5, 0.2, moor + RIDE2 / 2], [1.4, 4.8, RIDE2 + 10], 'base');
    weed(zn, x - 5.6, 1.2, moor + 30, 1.2, 4);
    zn.at(x - 1, 0, moor - 2);
    zn.at(x - 1, 0, moor, `until:${go}`, 1.2);
    zn.at(x - 1, 0, moor + 0.5, `until:${arrive}`, 1.5);
    zn.z = moor + RIDE2 + 6;
  }
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true, mat: 'dark' });
    piles(zn, zn.x, -0.5, z0 + 7, 9, 13);
  }
  // along the towpath to the bend: stepping stones over a breach in it
  zn.course.gaps(2, 3.2);
  zn.course.stairs(3, 0.5);
  lane(zn, 8, 8, { mat: 'dark' });
  zn.comms({
    id: 'c2-03-blockade',
    who: 'dess',
    at: { p: [zn.x, 2, zn.z - 6], s: [10, 4, 6] },
    text: 'The blockade is round the bend. Boarding lines on the bridges. Cut them and the barges get through.',
  });

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.5 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: false,
    details: [],
  };
  marenTown(zn, { eaves: [6, 14], stilts: true, setback: 10 });
  return zn.close({ w: 8 });
}

/**
 * 2-2 THE STACKS — zone 1: the reading halls.
 *
 * Maren's great library, half under water. Kite comes in on the upper gallery of the first reading
 * hall: the water stands nearly to it, a black floor between the bookcases. The way on is the low
 * door at the far end, under the water. Wade the hall to the sluice on the far gallery and cut its
 * chain: the water goes down, the door is clear, and something was waiting on the floor.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp, weed } from '../../kit/maren';
import { doorWall } from '../../kit/cistern';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { bookcases, floodedHall, sluice } from './hall';

const GROUND = -20;
const HIGH = 4.6;
const FIGHT = 'c2-02-waders';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-02-a', seed: 2201, ground: GROUND, start: [0, HIGH, 0] });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 0.6;

  zn.comms({
    id: 'c2-02-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The great library. Bram says the catalogue names everyone who ever ran the First Line.',
  });

  // ===== A. The upper gallery ====================================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, HIGH, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
    bookcases(zn, -5.6, HIGH, z0 + 1, z0 + 15, 5, 1, 1);
    bookcases(zn, 5.6, HIGH, z0 + 1, z0 + 15, 5, -1, 2);
    gaslamp(zn, 0, HIGH, z0 + 2, 3, 1);
    zn.page('c2-02-card-1', -4.4, HIGH + 1, z0 + 10);
  }

  // ===== A2. The card-index stacks: rows of cabinets, a run over and under them =====================
  {
    const z0 = zn.z;
    hurdleRun(zn, {
      pattern: 'jsjs',
      dress: (kind, z, y) => {
        if (kind === 'j') bookcases(zn, zn.x, y, z - 0.4, z + 0.4, 0.9, 1, Math.round(z));
      },
    });
    for (const e of [-1, 1]) bookcases(zn, zn.x + e * 5.4, HIGH, z0, zn.z, 5, -e as 1 | -1, 4 + e);
    c.gaps(2, 3);
    c.wallChain();
    zn.page('c2-02-card-6', zn.x + 3.6, HIGH + 1, zn.z - 3);
  }
  zn.checkpoint(zn.z - 2);

  // ===== B. The first reading hall: wade it, cut the sluice, drop to the floor ====================
  const DRAIN = 'c2-02-sluice-1';
  {
    // the hall's floor is HIGH below the gallery
    zn.y = 0;
    const z0 = zn.z;
    b.prompt(
      [0, HIGH + 1.5, z0 - 2],
      [10, 4, 4],
      'look',
      'The way on is the low door, under the water. Find the sluice',
    );
    const hall = floodedHall(zn, { len: 52, w: 16, high: HIGH, drain: DRAIN, h: 11, seed: 3 });
    // the far gallery, the sluice on it (cut while the water is high), the low door under it
    const gz = hall.z1 - 2.5;
    b.plat(hall.x, HIGH, gz, 16, 5, { mat: 'dark' });
    const at = sluice(zn, hall.x + 4.5, HIGH, gz + 0.8, DRAIN);
    doorWall(
      zn,
      'x',
      hall.z1 + 0.5,
      hall.x - 9,
      hall.x + 9,
      0,
      11,
      1,
      [{ c: hall.x, w: 4, sill: 0, h: 4 }],
      'base',
    );
    zn.page('c2-02-card-2', hall.x - 6, HIGH + 1, gz);
    // the line: in on the water, along to the sluice, cut, wait for the drain, down and out
    zn.at(hall.x, HIGH, hall.z0 + 2);
    zn.at(hall.x + 2, HIGH, gz - 6);
    zn.at(at[0] - 1.2, HIGH, at[2] - 1.4, 'x', 0.9);
    zn.at(at[0] + 1.6, HIGH, at[2] - 1.4, `until:${DRAIN}`, 0.9);
    zn.at(at[0] + 1.6, HIGH, at[2] - 1.6, 'nx', 0.9);
    zn.at(hall.x + 2, 0, gz - 7, 'w', 1.2);
    zn.comms({
      id: 'c2-02-drain',
      who: 'kite',
      on: `fight:${FIGHT}:start`,
      text: 'Water is going down. Something on the floor is getting up.',
    });
    // waders: they stand on the hall floor under the water and come up as it drains
    zn.fight({
      id: FIGHT,
      floors: [
        {
          id: 'hall',
          y: 0,
          poly: [
            [hall.x - 7.4, hall.z0 + 1],
            [hall.x + 7.4, hall.z0 + 1],
            [hall.x + 7.4, gz - 3],
            [hall.x - 7.4, gz - 3],
          ],
        },
      ],
      // the whole floor from mid-hall to the far gallery, under the gallery's height: a runner who
      // drops off the gallery right by the low door still starts it (the exit waits on its clear)
      trigger: { p: [hall.x, 1.5, gz - 7], s: [16, 3, 14] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [hall.x - 4, 0, gz - 16], yaw: Math.PI },
            { kind: 'stalker', p: [hall.x + 4, 0, gz - 20], yaw: Math.PI },
          ],
        },
        { when: 0, delay: 1, spawns: [{ kind: 'stalker', p: [hall.x, 0, hall.z0 + 8], hardElite: true }] },
      ],
    });
    zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Deal with the waders' });
    zn.at(hall.x, 0, gz - 10, undefined, 1.4);
    zn.at(hall.x, 0, hall.z1 + 1.5);
    zn.x = hall.x;
    zn.y = 0;
    zn.z = hall.z1 + 1;
  }

  // ===== C. The stair to the map room ===============================================================
  {
    const z0 = zn.z;
    lane(zn, 10, 6, { cp: true, mat: 'dark' });
    weed(zn, zn.x + 2.6, 3, z0 + 4, 1.2);
  }
  c.stairs(4, 0.6);
  // ===== D. The fallen stacks: bookcases toppled into a bridge, a gap, up the giant shelves ===========
  c.gaps(3, 3.2);
  giantSteps(zn, 3, { w: 8, mat: 'dark' });
  c.chute(5, 22);
  {
    const z0 = zn.z;
    lane(zn, 12, 8, { mat: 'dark' });
    bookcases(zn, zn.x - 3.6, zn.y, z0 + 1, z0 + 11, 4, 1, 5);
    gaslamp(zn, zn.x + 3.2, zn.y, z0 + 6, 3, -1);
  }

  densify(zn);
  zn.dressing = { districts: { rooftops: 0.2 }, density: 0.1, kerbs: false, details: [] };
  return zn.close({ w: 6 });
}

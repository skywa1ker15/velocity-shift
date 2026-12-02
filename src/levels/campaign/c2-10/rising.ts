/**
 * 2-10 TIDEMOTHER — zone 3: the rising (phase two).
 *
 * The water is over the lower tiers: what is left to stand on is the wreckage floating on it, and
 * the Lancers have taken it. Break them, then turn the lighthouse's beam on the Tidemother's
 * casing: the old mirror on the amphitheatre's rim still turns, if its chain is cut.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { beamRay, mirrorTower } from '../c2-07/beam';
import { pool, tideSpawn } from './pool';

const GROUND = -14;
const WATER = -1.2;
const FIGHT = 'c2-10-rising';
const CASING = 'c2-10-casing';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-10-c', seed: 21003, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;
  const zStart = zn.z - 6;

  {
    const z0 = zStart;
    b.plat(0, 0, z0 + 8, 12, 16);
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.gaps(2, 3.2);
  c.stairs(3, 0.5);
  lane(zn, 10, 10, { cp: true });
  c.gaps(2, 3.2);

  // ===== The wreckage: Lancers on the floating debris =================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 30,
    wallH: 1.2,
    floorMat: 'alt',
    cover: [
      { x: -5, z: -4, w: 3.4, d: 1.4, h: 1.4, mat: 'dark' },
      { x: 6, z: 3, w: 1.4, d: 3.4, h: 1.4, mat: 'dark' },
    ],
    raised: [
      { id: 'wreck-l', x: -9, z: 9, w: 5, d: 6, h: 1.5, steps: 'l', mat: 'dark' },
      { id: 'wreck-r', x: 9, z: 11, w: 5, d: 6, h: 1.5, steps: 'r', mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -9, z: 9, on: 'wreck-l', asleep: true, wake: 24 },
          { kind: 'lancer', x: 9, z: 11, on: 'wreck-r', asleep: true, wake: 24 },
          { kind: 'stalker', x: 0, z: 6, asleep: true, wake: 12 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'lancer', x: 0, z: 13, elite: true },
          { kind: 'skimmer', x: 4, z: 12 },
        ],
      },
    ],
    line: [
      [-3, -10],
      [4, 2, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 12, a.y + 2.6, a.z - 14],
    [a.x + 12, a.y + 10, a.z + 14],
  ];
  zn.comms({
    id: 'c2-10-wreck',
    who: 'kite',
    at: { p: [a.x, a.y + 2, a.z - a.d / 2 + 2], s: [a.w, 4, 3] },
    text: 'Lancers on the wreckage. And it is watching from the water.',
  });

  // ===== The rim mirror: the lighthouse beam on its casing ===========================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 14, 20);
    zn.checkpoint(z0 + 3);
    const cut = mirrorTower(zn, CASING, x - 4, y, z0 + 8, 8);
    // the lighthouse far out on the harbour, its beam caught and thrown down onto the pool
    b.decor('box', [x + 90, 14, z0 - 60], [8, 40, 8], 'base');
    b.decor('box', [x + 90, 36, z0 - 60], [6, 4, 6], 'accent', { glow: 1 });
    beamRay(zn, [x + 90, y + 9.6, z0 + 8], [x - 4, y + 9.6, z0 + 8], CASING);
    beamRay(zn, [x - 4, y + 9.6, z0 + 8], [-30, WATER + 8, a.z], CASING);
    zn.at(cut[0] + 1.4, y, cut[2] - 1.2, 'x', 0.8);
    zn.at(cut[0] + 1.4, y, cut[2] + 1.2, `until:${CASING}`, 0.8);
    zn.at(x, y, z0 + 15, 'nx', 1.2);
    zn.at(x, y, z0 + 19, undefined, 1.2);
    zn.comms({
      id: 'c2-10-mirror',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 3], s: [14, 4, 3] },
      text: "The rim mirror. Cut it loose and it'll throw the lighthouse beam onto her.",
    });
    gaslamp(zn, x + 6, y, z0 + 6, 3.4, -1);
    zn.z = z0 + 20;
  }

  // the pool and the engine, beside the wreckage
  const zEnd = zn.z;
  pool(zn, zStart, zEnd + 10, WATER);
  const t = tideSpawn(-30, WATER, a.z, 'p2', [{ p: [-30, WATER + 8, a.z], ev: CASING }]);
  zn.fight({
    id: 'c2-10-casing-fight',
    floors: [t.floor],
    // she rises beside the wreckage as the runner reaches it (in view), not back at the zone's start
    trigger: { p: [a.x, a.y + 2, a.z - a.d / 2 - 6], s: [16, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Break the Lancers on the wreckage' });
  zn.goal({
    id: 'c2-10-casing-fight',
    kind: 'clear',
    fight: 'c2-10-casing-fight',
    label: 'Turn the lighthouse beam on its casing',
  });
  zn.comms({
    id: 'c2-10-vortex',
    who: 'bram',
    on: 'boss:c2-10-casing-fight:phase3',
    text: "The casing's split. It's draining the pool to save itself. It's going down!",
  });

  c.stairs(3, 0.6);
  c.gaps(2, 3.2);
  lane(zn, 12, 10, { cp: true });
  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: true, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}

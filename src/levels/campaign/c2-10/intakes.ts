/**
 * 2-10 TIDEMOTHER — zone 2: the intakes (phase one).
 *
 * Along the lower tiers with the Tidemother in the pool beside them, sweeping its intake beam over
 * the seating. Its three intake hoses come up out of the water onto the tiers: cut all three. The
 * third hose's pipe is wide enough to run into, and the shard is caught in it.
 */
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { hose, pool, tideSpawn } from './pool';

const GROUND = -14;
const WATER = -6;
const FIGHT = 'c2-10-intakes';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-10-b', seed: 21002, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;
  const zStart = zn.z - 6;

  {
    const z0 = zStart;
    b.plat(0, 0, z0 + 10, 14, 20);
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }
  const hoses: { p: [number, number, number]; ev: string }[] = [];
  const cutAt = (i: number) => {
    // a tier with a hose on it: run up to the clamp, cut it, wait for it to part, go on
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 14, 16);
    zn.checkpoint(z0 + 2);
    const ev = `c2-10-hose-${i}`;
    hose(zn, x - 4, y, z0 + 9, ev, WATER);
    hoses.push({ p: [x - 4, y + 1.8, z0 + 9], ev });
    zn.at(x - 2.6, y, z0 + 7.8, 'x', 0.8);
    zn.at(x - 2.6, y, z0 + 10.4, `until:${ev}`, 0.8);
    zn.at(x + 2, y, z0 + 13, 'nx', 1.2);
    zn.at(x, y, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
    gaslamp(zn, x + 6, y, z0 + 4, 3.4, -1);
  };

  zn.comms({
    id: 'c2-10-hoses',
    who: 'dess',
    at: { p: [0, 2, zStart + 14], s: [14, 4, 3] },
    text: 'Three intake hoses feed it. Cut them and it chokes. Mind the beam.',
  });
  c.gaps(2, 3.2);
  cutAt(1);
  c.stairs(3, 0.8);
  c.gaps(2, 3.4);
  cutAt(2);
  c.wallChain();
  c.stairs(3, 0.8);
  // the third hose: its pipe runs back under the tier, and the shard is caught inside it
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    cutAt(3);
    // a side pipe on the right: run in, take the shard, run out
    const px = x + 9.4;
    b.plat(px, y, z0 + 8, 4, 10, { mat: 'dark' });
    b.decor('box', [px, y + 2.2, z0 + 8], [4, 0.4, 10], 'dark');
    b.decor('box', [px + 2.1, y + 1.1, z0 + 8], [0.4, 2.2, 10], 'dark');
    b.decor('orb', [px, y + 1.9, z0 + 11], [0.3, 0.3, 0.3], 'accent', { glow: 1 });
    zn.shard(px, y + 1.2, z0 + 11);
    zn.detour(
      [x + 4, y, z0 + 4, undefined, 1],
      [px, y, z0 + 5, undefined, 0.8],
      [px, y, z0 + 11, undefined, 0.6],
      [x + 4, y, z0 + 7, undefined, 1],
    );
  }

  // the pool and the engine in it, beside the whole run of tiers
  const zEnd = zn.z;
  pool(zn, zStart, zEnd + 10, WATER);
  const tx = -30,
    tz = Math.min((zStart + zEnd) / 2, zStart + 24); // in view at the intro
  const t = tideSpawn(tx, WATER, tz, 'p1', hoses);
  zn.fight({
    id: FIGHT,
    floors: [t.floor],
    trigger: { p: [0, 2, zStart + 10], s: [14, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Cut the three intake hoses' });
  zn.goal({ id: 'hoses', kind: 'custom', optional: true, label: 'Cut all three hoses in one cycle' });
  zn.comms({
    id: 'c2-10-choke',
    who: 'bram',
    on: `boss:${FIGHT}:phase2`,
    text: "It's choking. It's pulling the whole harbour in to make up for it. The water's rising!",
  });

  lane(zn, 12, 10, { cp: true });
  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: true, details: [], groundPlane: false };
  return zn.close({ w: 8 });
}

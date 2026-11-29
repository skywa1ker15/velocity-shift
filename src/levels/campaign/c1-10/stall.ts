/**
 * 1-10 GATEKEEPER — zone 3: the Stall.
 *
 * The colossus froze mid-fall, and so did Halcyon. Colour and motion have drained out of the
 * evening: the masonry that broke away from the crown hangs in the air where it was falling, a
 * flock of birds stopped in a wheel over the roofs. Kite runs down across the hanging stones to
 * the shift point while there is still a way out. Sable answers the call for help; the Curator
 * speaks for the first time.
 */
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND } from './tower';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-10-c', seed: 11003, ground: GROUND });
  const b = zn.b;

  zn.comms({
    id: 'c1-10-sable',
    who: 'sable',
    on: 'zone:start',
    text: 'Stop running. Every step you take tears it further.',
  });

  // ===== A. The north walk, the colossus frozen behind ===================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 18, 10, 36);
    b.solid({ p: [0, 0.55, z0 + 0.4], s: [10, 1.1, 0.8], mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.pt(0, 0, z0 + 34);
    zn.z = z0 + 36;
    // the walk's parapet, broken where the crown's edge fell away
    for (const sx of [-1, 1]) {
      b.solid({ p: [sx * 4.6, 0.55, z0 + 5], s: [0.8, 1.1, 8], mat: 'dark' });
      b.solid({ p: [sx * 4.6, 0.55, z0 + 16.5], s: [0.8, 1.1, 5], mat: 'dark' });
      b.solid({ p: [sx * 4.6, 0.55, z0 + 29], s: [0.8, 1.1, 10], mat: 'dark' });
    }
    b.breakable('crate', -3, 0, z0 + 9, { yaw: 0.3 });
    // behind, over a low parapet: the colossus frozen in its fall, the crown it was falling over
    // (solid up to the parapet, so a runner who climbs back stands on it) and the Tower under it
    const cz = z0 - 34;
    (zn.campaign.still ??= []).push({ kind: 'gatekeeper', p: [0, 0, cz], yaw: Math.PI, pose: 'fallen' });
    b.plat(0, 0, z0 - 31.2, 56, 61.6, { mat: 'base' });
    b.decor('box', [0, (GROUND - 1) / 2, cz], [44, -GROUND - 1, 44], 'base');
    for (const sx of [-1, 1]) b.decor('box', [sx * 27.6, 0.55, z0 - 31.2], [0.8, 1.1, 61.6], 'dark');
  }

  // ===== B. Down across the hanging stones ================================================================
  // (frozen where they were falling: still bodies, not resting on anything)
  const stones: [number, number, number, number, number][] = [
    // x, y (top), z, w, d
    [0, -1.2, 7.5, 5.6, 5.4],
    [0.3, -2.4, 15.5, 5.4, 5],
    [-0.3, -3.6, 23.5, 5.6, 5],
    [0.3, -4.8, 31.5, 5.4, 5.4],
    [-0.3, -6, 39.5, 5.8, 5.6],
    [0.2, -7.2, 47.5, 5.6, 5.4],
  ];
  const z0 = zn.z;
  // (from the walk's end, z0, then from each stone's far edge)
  let prev = { x: 0, y: 0, edge: z0 - 1.2 };
  stones.forEach(([sx, sy, sz, sw, sd], i) => {
    b.entity({
      type: 'structure',
      p: [zn.x + sx, sy - 0.6, z0 + sz],
      r: [0.05 * (i % 2 ? 1 : -1), 0, 0.03 * (i % 3 ? 1 : -1)],
      parts: [{ p: [0, 0, 0], s: [sw, 1.2, sd], mat: i % 2 ? 'alt' : 'base' }],
      steps: [],
    });
    // the line: jump from the last stone's far edge to this one
    zn.at(zn.x, prev.y, prev.edge, 'j', 0.8);
    zn.at(zn.x, sy, z0 + sz, undefined, 1.2);
    prev = { x: sx, y: sy, edge: z0 + sz + sd / 2 - 0.9 };
  });
  // smaller stones and a stopped flock round the way down (decoration)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996,
      r = 9 + (i % 4) * 3;
    b.decor(
      'box',
      [zn.x + Math.cos(a) * r, -3 - (i % 5) * 1.8, z0 + 10 + i * 3.4],
      [0.9 + (i % 3) * 0.5, 0.7, 0.8],
      'base',
      {
        r: [0.4 * i, 0.7 * i, 0.2 * i],
      },
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 0.35;
    b.decor(
      'box',
      [zn.x - 10 + Math.cos(a) * 8, 6 + Math.sin(a * 2) * 1.5, z0 + 30 + Math.sin(a) * 8],
      [0.5, 0.06, 0.18],
      'dark',
      {
        r: [0, a, 0.3],
      },
    );
  }
  zn.comms({
    id: 'c1-10-curator',
    who: 'curator',
    at: { p: [zn.x, -4, z0 + 30], s: [14, 10, 10] },
    text: 'There. Hold still now, Halcyon. You will keep exactly as you are.',
  });
  zn.z = z0 + stones[stones.length - 1][2];
  zn.y = stones[stones.length - 1][1];

  // ===== C. The roof below, and the shift ====================================================================
  {
    const z1 = zn.z + 6;
    b.plat(zn.x, zn.y - 0.4, z1 + 14, 10, 28);
    // the roof's chimneys and its parapet, all stopped as they were
    for (const [cx, cz] of [
      [-3.4, z1 + 6],
      [3.6, z1 + 12],
    ])
      b.solid({ p: [zn.x + cx, zn.y - 0.4 + 1.3, cz], s: [1.2, 2.6, 1.2], mat: 'base' });
    for (const sx of [-1, 1])
      b.solid({ p: [zn.x + sx * 4.6, zn.y - 0.4 + 0.55, z1 + 14], s: [0.8, 1.1, 22], mat: 'dark' });
    zn.at(zn.x, prev.y, prev.edge, 'j', 0.8);
    zn.y -= 0.4;
    zn.z = z1;
    zn.checkpoint(z1 + 3);
    zn.pt(0, 0, z1 + 14);
    zn.pt(0, 0, z1 + 26);
    zn.z = z1 + 28;
  }
  zn.comms({
    id: 'c1-10-out',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 6], s: [10, 6, 6] },
    text: 'Kite, the signal went out. Shift, now, before it takes you too.',
  });
  lane(zn, 16, 10);
  zn.goal({ id: 'c1-10-no-falls', kind: 'level', rule: 'no-falls', optional: true, label: 'No falls' });
  zn.goal({
    id: 'c1-10-fast',
    kind: 'level',
    rule: 'under',
    seconds: 360,
    optional: true,
    label: 'Finish in under six minutes',
  });

  zn.dressing = { density: 0.35, details: ['expanse'], flora: 0.3 };
  return zn.close({ w: 8 });
}

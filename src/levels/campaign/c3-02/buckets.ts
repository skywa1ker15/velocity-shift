/**
 * 3-2 THE INTAKE — zone 2: the bucket line.
 *
 * Ore buckets run on an overhead track across the sorting floor: their rails are the way over.
 * Stalkers ride the belts below. Off the line, a sorting arm throws rejects into a bin: the shard
 * is in it.
 */
import { arena } from '../../kit/arena';
import { belt, girder, rail, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

const FIGHT = 'c3-02-floor';

export function build() {
  const zn = open('c3-02-b', 3202);
  const b = zn.b,
    c = zn.course;

  // ===== A. The bucket rails ======================================================================
  b.prompt([zn.x, 1.5, zn.z - 3], [10, 3, 4], 'look', 'Run the rails. They carry you at speed');
  zn.comms({
    id: 'c3-02-rails',
    who: 'dess',
    at: { p: [zn.x, 2, zn.z - 3], s: [10, 4, 3] },
    text: 'The bucket track is narrow. Keep your line and it carries you.',
  });
  rail(zn, 26, { drop: 2 });
  lane(zn, 6, 8, { cp: true });
  rail(zn, 30, { drop: 3 });
  girder(zn, [zn.x - 6, zn.y + 8, zn.z - 40], [zn.x - 6, zn.y + 8, zn.z]);

  // ===== B. The reject bin (the shard) ==============================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 10, 20, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const bx = x + 11;
    // the bin: a sunk box off the side, a vent in its floor to throw you back out
    b.plat(bx, y - 1.2, z0 + 10, 7, 12, { mat: 'dark' });
    b.decor('box', [bx + 3.7, y + 0.5, z0 + 10], [0.4, 3.4, 12], 'alt');
    b.decor('box', [bx, y + 4, z0 + 10], [1, 0.6, 8], 'alt', { r: [0, 0, 0.5] });
    zn.shard(bx, y, z0 + 8);
    vent(zn, bx, y - 1.2, z0 + 12.5, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    b.trigger([bx, y + 0.5, z0 + 8], [6, 3, 5], 'done:chutes');
    zn.goal({ id: 'chutes', kind: 'custom', optional: true, label: 'Find the reject bin' });
    zn.secret('c3-02-reject-bin', [bx, y + 0.5, z0 + 8], [6, 3, 5]);
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [bx, y - 1.2, z0 + 8, undefined, 0.8],
        [bx, y - 1.2, z0 + 12.5, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 12),
    );
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }

  c.collapseRun(4);

  // ===== C. The sorting floor: Stalkers off the belts ================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 26,
    d: 30,
    wallH: 1.4,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: 0, w: 2, d: 6, h: 1.2, mat: 'dark' },
      { x: 6, z: 4, w: 2, d: 6, h: 1.2, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -5, z: 8 },
          { kind: 'stalker', x: 5, z: 10 },
          { kind: 'stalker', x: 0, z: 12, from: 'hard' },
        ],
      },
      {
        when: 0,
        delay: 1,
        spawns: [
          { kind: 'tinker', x: -8, z: 12 },
          { kind: 'stalker', x: 8, z: 12 },
        ],
      },
    ],
    line: [
      [-3, -10],
      [3, 2, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the sorting floor' });
  zn.comms({
    id: 'c3-02-stalkers',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Stalkers off the belts. The little one mends them. Take it first.',
  });
  for (const sx of [-1, 1]) {
    const z0 = a.z - a.d / 2;
    b.decor('box', [a.x + sx * (a.w / 2 + 4), a.y + 0.6, z0 + a.d / 2], [4, 0.6, a.d], 'dark');
  }
  lane(zn, 8, 26, { cp: true });
  belt(zn, 30);
  c.collapseRun(4);
  c.gaps(2, 3.6);
  lane(zn, 8, 10);
  return done(zn);
}

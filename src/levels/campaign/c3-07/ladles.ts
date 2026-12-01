/**
 * 3-7 MELTDOWN — zone 2: the ladle run.
 *
 * Over the casting floor, where the ladles hang from their gantry. One swings out over the flow
 * with the shard on its lip: one jump there, one back.
 */
import { girder, rail, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, flow, open } from '../c3-common';

export function build() {
  const zn = open('c3-07-b', 3702);
  const b = zn.b,
    c = zn.course;
  const z0 = zn.z;
  rail(zn, 30, { drop: 1 });
  c.chute(5, 24);
  c.wallChain();
  c.gaps(3, 3.6);
  // ===== The ladle (the shard) =========================================================================
  {
    const zl = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, zl + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(zl + 3);
    const lx = x + 11;
    b.plat(lx, y - 1.2, zl + 9, 5, 12, { mat: 'alt' });
    b.decor('box', [lx, y - 3, zl + 9], [5, 3.4, 12], 'dark');
    b.decor('box', [lx, y + 8, zl + 9], [0.3, 16, 0.3], 'dark');
    zn.shard(lx, y, zl + 6);
    vent(zn, lx, y - 1.2, zl + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, zl + 4],
        [lx, y - 1.2, zl + 6, undefined, 0.8],
        [lx, y - 1.2, zl + 12, undefined, 0.6],
        [x + 2, y, zl + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, zl + 10),
    );
    zn.pt(0, 0, zl + 16);
    zn.z = zl + 18;
    zn.comms({
      id: 'c3-07-ladle',
      who: 'dess',
      at: { p: [x, y + 2, zl + 3], s: [10, 4, 3] },
      text: 'Do not stop. Whatever you do, do not stop.',
    });
  }
  c.collapseRun(4);
  rail(zn, 30, { drop: 2 });
  girder(zn, [zn.x + 7, zn.y + 8, zn.z - 30], [zn.x + 7, zn.y + 8, zn.z]);
  c.gaps(3, 3.6);
  lane(zn, 8, 10, { cp: true });
  flow(zn, 'c3-07-flow-b', z0 - 40, zn.z - 4, 0, 7, 50);
  return done(zn);
}

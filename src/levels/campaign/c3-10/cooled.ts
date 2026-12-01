/**
 * 3-10 REGENT ANVIL — zone 5: the forge cools.
 *
 * Across the cooling forge to the Keystone in the anvil's heart.
 */
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

export function build() {
  const zn = open('c3-10-e', 31005);
  const b = zn.b,
    c = zn.course;
  c.gaps(2, 3.4);
  c.collapseRun(4);
  c.stairs(3, 0.8);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    b.decor('box', [x, y + 0.8, z0 + 12], [4, 1.6, 2.4], 'dark');
    b.decor('shard', [x, y + 2.6, z0 + 12], [0.8, 1.4, 0.8], 'accent', { glow: 1 });
    zn.goal({
      id: 'keystone',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 10],
      s: [10, 3, 3],
      label: "Take Emberlock's Keystone",
    });
    zn.goal({
      id: 'fast',
      kind: 'level',
      rule: 'under',
      seconds: 420,
      optional: true,
      label: 'Beat the Regent in under seven minutes',
    });
    zn.comms({
      id: 'c3-10-keystone',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 10], s: [10, 4, 3] },
      text: 'The Keystone. It is warm, like it has been waiting for me.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  return done(zn);
}

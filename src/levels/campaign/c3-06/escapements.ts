/**
 * 3-6 CLOCKFACE — zone 2: the escapements.
 *
 * Three escapements meter the clock's going. Each one has a pallet lever on a platform above the
 * train: throw all three and the hour bridge comes round into line.
 */
import { press } from '../../kit/ember';
import { lane } from '../../kit/joins';
import type { Zone } from '../../kit/zone';
import { done, lift, open } from '../c3-common';
import { gear } from './gears';

/** An escapement platform at the cursor with its lever: reaching the lever sets it. */
function escapement(zn: Zone, n: number) {
  const b = zn.b;
  const z0 = zn.z,
    x = zn.x,
    y = zn.y;
  b.plat(x, y, z0 + 7, 12, 14, { mat: 'alt' });
  zn.checkpoint(z0 + 3);
  b.decor('box', [x + 4, y + 1.6, z0 + 8], [0.4, 3.2, 0.4], 'dark');
  b.decor('box', [x + 4, y + 3.2, z0 + 8], [3, 0.4, 0.4], 'accent', { glow: 0.7, r: [0, 0, 0.6] });
  gear(zn, x + 10, y + 3, z0 + 8, 6);
  zn.goal({
    id: `escapement-${n}`,
    kind: 'reach',
    p: [x + 2.5, y + 1.5, z0 + 8],
    s: [4, 3, 4],
    label: `Set escapement ${['one', 'two', 'three'][n - 1]}`,
  });
  zn.pt(2.5, 0, z0 + 8, undefined, 1);
  zn.pt(0, 0, z0 + 13);
  zn.z = z0 + 14;
}

export function build() {
  const zn = open('c3-06-b', 3602);
  const b = zn.b,
    c = zn.course;
  lift(zn, 6);
  escapement(zn, 1);
  zn.comms({
    id: 'c3-06-lever',
    who: 'dess',
    on: 'goal:escapement-1',
    text: 'One set. The hour bridge moved. Two more.',
  });
  c.gaps(3, 3.6);
  lift(zn, 7);
  escapement(zn, 2);
  c.collapseRun(4);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 8, 20, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2.2 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }
  lift(zn, 7);
  escapement(zn, 3);
  c.gaps(2, 3.4);
  c.collapseRun(4);
  c.gaps(3, 3.6);
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

/**
 * 3-5 THE BELLOWS — zone 3: the upper chambers.
 *
 * The last chambers under the clock level. A side draught runs up a flue to a ledge no one was
 * meant to reach; between two plates on the main line sits the shard.
 */
import { press, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

export function build() {
  const zn = open('c3-05-c', 3503);
  const b = zn.b,
    c = zn.course;
  lift(zn, 7);
  // ===== The side flue: a hidden updraft ===========================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const fx = x - 9;
    b.plat(fx, y, z0 + 8, 6, 6, { mat: 'dark' });
    vent(zn, fx, y, z0 + 8, 8, 2.4, 0);
    b.plat(fx, y + 8, z0 + 8, 5, 5, { mat: 'alt' });
    b.trigger([fx, y + 9.5, z0 + 8], [4, 3, 4], 'done:updrafts');
    zn.goal({ id: 'updrafts', kind: 'custom', optional: true, label: 'Ride the hidden flue' });
    zn.secret('c3-05-flue', [fx, y + 9.5, z0 + 8], [4, 3, 4]);
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  c.gaps(3, 3.6);
  // ===== The plates (the shard between them) =========================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 10, { w: 7, rest: 2.4 });
    press(zn, x, y, z0 + 20, { w: 7, rest: 2.4, phase: 0.5 });
    zn.shard(x + 3.4, y + 1, z0 + 15);
    zn.pt(0, 0, z0 + 3, 'g');
    zn.alternative(
      [
        [x + 2, y, z0 + 13.5, undefined, 1],
        [x + 3.4, y, z0 + 15, undefined, 0.8],
        [x + 2, y, z0 + 16.5, undefined, 1],
      ],
      () => zn.pt(0, 0, z0 + 15),
    );
    zn.pt(0, 0, z0 + 15.5, 'g');
    zn.pt(0, 0, z0 + 28);
    zn.z = z0 + 30;
  }
  lift(zn, 7);
  c.collapseRun(4);
  lift(zn, 6);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    b.decor('ring', [x, y + 8, z0 + 17], [10, 10, 1], 'alt', { glow: 0.2 });
    zn.goal({
      id: 'clock',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Rise to the clock level',
    });
    zn.comms({
      id: 'c3-05-clock',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 12], s: [12, 4, 3] },
      text: 'I can hear it ticking from here.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  return done(zn);
}

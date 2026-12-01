/**
 * 3-9 REGENT'S CAUSEWAY — zone 3: the maintenance rail.
 *
 * The last span, and the third engine at the forge gate. Under the bridge a maintenance rail runs
 * the length of it, and the shard sits on it.
 */
import { press, rail, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { station } from '../c3-04/stations';

export function build() {
  const zn = open('c3-09-c', 3903);
  const b = zn.b,
    c = zn.course;
  lift(zn, 6);
  // ===== The maintenance rail (the shard) ========================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const mx = x + 11;
    b.plat(mx, y - 1.2, z0 + 9, 4, 12, { mat: 'alt' });
    zn.shard(mx, y, z0 + 6);
    vent(zn, mx, y - 1.2, z0 + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [mx, y - 1.2, z0 + 6, undefined, 0.8],
        [mx, y - 1.2, z0 + 12, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 10),
    );
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  rail(zn, 32, { drop: 1 });
  lane(zn, 6, 10, { cp: true });
  c.gaps(3, 3.6);
  c.stairs(3, 0.8);
  rail(zn, 30, { drop: 2 });
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 10, 8, 20, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 18);
    zn.z = z0 + 20;
  }
  c.collapseRun(4);
  c.gaps(3, 3.6);
  station(zn, 'engine-3', zn.z);
  zn.goal({ id: 'engine-c', kind: 'destroy', tag: 'engine', count: 1, label: 'Break the third gate engine' });
  c.gaps(2, 3.4);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    b.decor('box', [x, y + 9, z0 + 17], [30, 18, 1.5], 'dark');
    b.decor('box', [x, y + 3, z0 + 16.2], [6, 6, 0.2], 'hazard', { glow: 0.5 });
    zn.goal({
      id: 'forge',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Reach the forge gate',
    });
    zn.comms({
      id: 'c3-09-relay',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 12], s: [12, 4, 3] },
      text: 'The Relay ordered them. Our own clocks signed for the Wardens.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  return done(zn);
}

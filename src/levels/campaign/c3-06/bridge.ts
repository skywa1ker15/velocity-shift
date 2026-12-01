/**
 * 3-6 CLOCKFACE — zone 4: the hour bridge.
 *
 * Behind the face, the bridge the escapements brought round into line. A hidden room behind the
 * numeral where the hands stopped; the shard at the tip of the hour hand.
 */
import { rail, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { gear } from './gears';

export function build() {
  const zn = open('c3-06-d', 3604);
  const b = zn.b,
    c = zn.course;
  lift(zn, 6);
  // ===== The stopped hour (a hidden room) ===========================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const rx = x - 9;
    b.plat(rx, y, z0 + 9, 8, 8, { mat: 'alt' });
    b.decor('box', [rx - 3.8, y + 2, z0 + 9], [0.4, 4, 8], 'dark');
    b.decor('ring', [rx - 3.5, y + 2.4, z0 + 9], [3, 3, 0.3], 'accent', {
      glow: 0.6,
      r: [0, Math.PI / 2, 0],
    });
    b.trigger([rx, y + 1.5, z0 + 9], [6, 3, 6], 'done:hour');
    zn.goal({ id: 'hour', kind: 'custom', optional: true, label: 'Find the room behind the stopped hour' });
    zn.secret('c3-06-stopped-hour', [rx, y + 1.5, z0 + 9], [6, 3, 6]);
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  // ===== The hour hand (the shard) ====================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const hx = x + 11;
    b.plat(hx, y - 1.2, z0 + 9, 5, 12, { mat: 'alt' });
    b.decor('box', [hx, y - 0.5, z0 + 3], [1.2, 0.3, 1.2], 'accent', { glow: 0.8 });
    zn.shard(hx, y, z0 + 6);
    vent(zn, hx, y - 1.2, z0 + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [hx, y - 1.2, z0 + 6, undefined, 0.8],
        [hx, y - 1.2, z0 + 12, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 10),
    );
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  c.collapseRun(4);
  lift(zn, 7);
  c.gaps(3, 3.6);
  lane(zn, 6, 10, { cp: true });
  rail(zn, 34, { drop: 0 });
  gear(zn, zn.x - 12, zn.y + 3, zn.z - 18, 10);
  c.gaps(3, 3.6);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    zn.goal({
      id: 'bridge',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Cross the hour bridge',
    });
    zn.comms({
      id: 'c3-06-past',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 12], s: [12, 4, 3] },
      text: 'Every hand in here stopped at the same minute.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);
  return done(zn);
}

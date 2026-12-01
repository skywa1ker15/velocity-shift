/**
 * 3-3 RAIL YARD — zone 3: the coupling.
 *
 * Along the train to the coupling between the engine and the frames. Cut the chain and the
 * shipment rolls back into the yard. A siding off the last rail holds the shard.
 */
import { ingots, rail, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';

export function build() {
  const zn = open('c3-03-c', 3303);
  const b = zn.b,
    c = zn.course;
  rail(zn, 30, { drop: -2 });
  lane(zn, 6, 10, { cp: true });
  c.collapseRun(4);

  // ===== The siding (the shard) ======================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const sx = x + 11;
    b.plat(sx, y - 2, z0 + 9, 5, 14, { mat: 'alt' });
    b.decor('box', [sx, y - 1.95, z0 + 9], [0.9, 0.06, 14], 'accent', { glow: 0.5 });
    zn.shard(sx, y - 0.8, z0 + 7);
    vent(zn, sx, y - 2, z0 + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [sx, y - 2, z0 + 7, undefined, 0.8],
        [sx, y - 2, z0 + 12, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 10),
    );
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  rail(zn, 26, { drop: 1 });
  c.gaps(3, 3.6);
  c.stairs(3, 0.8);

  // ===== The coupling =====================================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 12, 10, 24, { mat: 'alt' });
    zn.checkpoint(z0 + 3);
    // the engine's tail and the first frame car either side of the coupling
    b.decor('box', [x, y - 1, z0 + 4], [9, 2, 6], 'dark');
    b.decor('box', [x + 3.5, y + 3, z0 + 18], [3, 6, 8], 'base');
    b.breakable('chain', x - 1, y + 1.3, z0 + 12, { id: 'coupling-1', hang: 2.4 });
    b.breakable('chain', x + 1, y + 1.3, z0 + 12.4, { id: 'coupling-2', hang: 2.4 });
    zn.goal({ id: 'uncouple', kind: 'destroy', tag: 'coupling', count: 2, label: 'Cut the coupling' });
    zn.comms({
      id: 'c3-03-cut',
      who: 'dess',
      at: { p: [x, y + 2, z0 + 6], s: [10, 4, 3] },
      text: 'Both chains. Cut them and the whole train rolls back.',
    });
    zn.pt(-1, 0, z0 + 9, 'x', 1);
    zn.pt(0, 0, z0 + 15, 'nx', 1.2);
    zn.pt(0, 0, z0 + 22);
    zn.z = z0 + 24;
    ingots(zn, x - 3.5, y, z0 + 20);
  }
  c.gaps(2, 3.4);
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    zn.goal({ id: 'yard', kind: 'reach', p: [x, y + 1.5, z0 + 10], s: [10, 3, 3], label: 'Clear the yard' });
    zn.goal({
      id: 'airborne',
      kind: 'level',
      rule: 'no-falls',
      optional: true,
      label: 'Cross the yard without a fall',
    });
    zn.comms({
      id: 'c3-03-gone',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 10], s: [10, 4, 3] },
      text: 'That shipment is not going anywhere.',
    });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  lane(zn, 6, 8);
  return done(zn);
}

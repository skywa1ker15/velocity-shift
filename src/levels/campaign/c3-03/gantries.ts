/**
 * 3-3 RAIL YARD — zone 1: the signal gantries.
 *
 * A Warden shipment is leaving. The yard is a plain of crossing rails under signal gantries; the
 * way across is along the rails themselves, ridden at speed. The dispatcher's hut sits on a
 * gantry off the line.
 */
import { girder, ingots, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

/** A signal gantry across the line at z: two legs and a lit beam overhead. */
function gantry(zn: ReturnType<typeof open>, z: number, h = 9) {
  const b = zn.b;
  for (const sx of [-1, 1]) b.decor('box', [zn.x + sx * 8, zn.y + h / 2 - 4, z], [0.6, h + 8, 0.6], 'dark');
  b.decor('box', [zn.x, zn.y + h, z], [17, 0.7, 0.8], 'dark');
  for (const sx of [-3, 0, 3])
    b.decor('orb', [zn.x + sx, zn.y + h - 0.7, z], [0.3, 0.3, 0.3], sx ? 'accent' : 'hazard', { glow: 1 });
}

export function build() {
  const zn = open('c3-03-a', 3301);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-03-start',
    who: 'dess',
    on: 'zone:start',
    text: 'There. Flatcars of Warden frames, coupled up to leave. Cut them loose.',
  });
  b.prompt([zn.x, 1.5, zn.z - 3], [10, 3, 4], 'look', 'The rails carry you. Stay on the brass');
  rail(zn, 30, { drop: 1 });
  gantry(zn, zn.z - 18);
  lane(zn, 6, 8, { cp: true });
  rail(zn, 34, { drop: 2 });
  gantry(zn, zn.z - 20);
  c.gaps(3, 3.6);

  // ===== The dispatcher's gantry (the page) ====================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 10, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const hx = x - 8;
    b.plat(hx, y + 1.6, z0 + 8, 6, 8, { mat: 'alt' });
    b.decor('box', [hx - 1.5, y + 3.1, z0 + 8], [2, 3, 4], 'base');
    zn.page('c3-03-dispatch', hx + 0.5, y + 2.6, z0 + 8);
    zn.goal({
      id: 'page',
      kind: 'pages',
      ids: ['c3-03-dispatch'],
      optional: true,
      label: "Find the dispatcher's page",
    });
    zn.detour(
      [x - 2.5, y, z0 + 6, 'j', 0.8],
      [hx + 0.5, y + 1.6, z0 + 8, undefined, 0.8],
      [x - 2, y, z0 + 12, undefined, 1.2],
    );
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  lift(zn, 6);
  c.collapseRun(4);
  c.gaps(3, 3.6);
  rail(zn, 30, { drop: 1 });
  lane(zn, 6, 8, { cp: true });
  rail(zn, 28, { drop: 3 });
  girder(zn, [zn.x + 7, zn.y + 6, zn.z - 30], [zn.x + 7, zn.y + 6, zn.z]);
  lane(zn, 8, 10, { cp: true });
  ingots(zn, zn.x + 3, zn.y, zn.z - 4);
  return done(zn);
}

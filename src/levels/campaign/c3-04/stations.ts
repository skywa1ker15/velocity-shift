/**
 * 3-4 ASSEMBLY LINE NINE — zone 1: stations one and two.
 *
 * Half-built Wardens hang from the line like coats. Four stations put them together; break all
 * four and the line stops. The presses here stamp the plate; one of the hanging frames has its
 * chest open.
 */
import { belt, girder, press, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';
import type { Zone } from '../../kit/zone';

/** A Warden frame hanging from the overhead line at (x, y, z): a chain, a torso, dangling limbs. */
export function frame(zn: Zone, x: number, y: number, z: number) {
  const b = zn.b;
  b.decor('box', [x, y + 7.5, z], [0.15, 3, 0.15], 'dark');
  b.decor('box', [x, y + 5, z], [1.6, 2, 1], 'base');
  b.decor('box', [x, y + 5.9, z], [0.8, 0.6, 0.8], 'alt');
  for (const sx of [-1, 1]) b.decor('box', [x + sx * 0.5, y + 3.2, z], [0.3, 1.8, 0.3], 'dark');
  b.decor('orb', [x, y + 5.1, z - 0.52], [0.25, 0.25, 0.1], 'accent', { glow: 0.8 });
}

/** A station on the line: a machine block with a glowing core to break, swung at in passing. */
export function station(zn: Zone, id: string, z0: number) {
  const b = zn.b,
    x = zn.x,
    y = zn.y;
  b.plat(x, y, z0 + 8, 10, 16, { mat: 'base' });
  b.decor('box', [x + 4, y + 2, z0 + 8], [2, 4, 6], 'dark');
  girder(zn, [x - 5, y + 6, z0 + 8], [x + 5, y + 6, z0 + 8]);
  b.breakable('core', x - 1.2, y, z0 + 8, { id, ground: y });
  zn.pt(-1, 0, z0 + 4, 'x', 1);
  zn.pt(0, 0, z0 + 12, 'nx', 1.2);
  zn.pt(0, 0, z0 + 15);
  zn.z = z0 + 16;
}

export function build() {
  const zn = open('c3-04-a', 3401);
  const b = zn.b,
    c = zn.course;
  zn.comms({
    id: 'c3-04-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Line Nine. Four stations build the Wardens. Break the cores and it stops.',
  });
  for (let k = 0; k < 6; k++) frame(zn, zn.x + (k % 2 ? 7 : -7), zn.y, zn.z + 6 + k * 14);
  belt(zn, 30);
  lane(zn, 6, 10, { cp: true });
  station(zn, 'station-1', zn.z);
  zn.comms({
    id: 'c3-04-core',
    who: 'dess',
    at: { p: [zn.x, zn.y + 2, zn.z - 14], s: [10, 4, 3] },
    text: 'The core is the glowing part. Hit it on the way past.',
  });
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 15, 8, 30, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    press(zn, x, y, z0 + 12, { w: 7, rest: 2.2 });
    press(zn, x, y, z0 + 22, { w: 7, rest: 2.2, phase: 0.5 });
    zn.pt(0, 0, z0 + 5, 'g');
    zn.pt(0, 0, z0 + 16);
    zn.pt(0, 0, z0 + 17, 'g');
    zn.pt(0, 0, z0 + 28);
    zn.z = z0 + 30;
  }
  // ===== The open chest (the shard) ===============================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 10, 18, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    const fx = x + 11;
    b.plat(fx, y - 1.2, z0 + 9, 6, 12, { mat: 'dark' });
    frame(zn, fx, y - 1.2, z0 + 6);
    zn.shard(fx, y, z0 + 7);
    vent(zn, fx, y - 1.2, z0 + 12, 4, 2.4, 0);
    const pad = b.data.entities[b.data.entities.length - 1] as { v: [number, number, number] };
    pad.v[0] = -5;
    zn.alternative(
      [
        [x + 4, y, z0 + 4],
        [fx, y - 1.2, z0 + 7, undefined, 0.8],
        [fx, y - 1.2, z0 + 12, undefined, 0.6],
        [x + 2, y, z0 + 14, undefined, 1.2],
      ],
      () => zn.pt(0, 0, z0 + 10),
    );
    zn.pt(0, 0, z0 + 16);
    zn.z = z0 + 18;
  }
  c.gaps(3, 3.6);
  station(zn, 'station-2', zn.z);
  zn.goal({ id: 'line-a', kind: 'destroy', tag: 'station', count: 2, label: 'Break stations one and two' });
  c.collapseRun(4);
  belt(zn, 30);
  c.gaps(3, 3.6);
  lane(zn, 8, 10, { cp: true });
  return done(zn);
}

/**
 * 3-10 REGENT ANVIL — zone 2: the press ring (phase one).
 *
 * Round the ring past the press plates with the Regent on his forge beside it, slamming shockwaves
 * along the ring. Each plate is held up by a lock: break the three and the presses come down on his
 * forge. His hammer head rests in a rack off the ring: crack it open for the shard.
 */
import { press } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, open } from '../c3-common';
import { anvilSpawn, cutPoint, forgePit, FORGE_X } from './forge';

const FIGHT = 'c3-10-ring';

export function build() {
  const zn = open('c3-10-b', 31002, 20);
  const b = zn.b,
    c = zn.course;
  const zStart = zn.z - 20;
  const locks: { p: [number, number, number]; ev: string }[] = [];
  const lockAt = (i: number) => {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'base' });
    zn.checkpoint(z0 + 2);
    const ev = `c3-10-lock-${i}`;
    cutPoint(zn, x - 4, y, z0 + 9, ev);
    locks.push({ p: [x - 4, y + 1.8, z0 + 9], ev });
    zn.at(x - 2.6, y, z0 + 7.8, 'x', 0.8);
    zn.at(x - 2.6, y, z0 + 10.4, `until:${ev}`, 0.8);
    zn.at(x + 2, y, z0 + 13, 'nx', 1.2);
    zn.at(x, y, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
  };
  zn.comms({
    id: 'c3-10-plates',
    who: 'dess',
    at: { p: [0, 2, zStart + 14], s: [12, 4, 3] },
    text: 'Three locks hold the presses up. Break them and they drop on his forge. Jump the shockwaves.',
  });
  c.gaps(2, 3.4);
  lockAt(1);
  c.stairs(3, 0.8);
  // the hammer rack (the shard)
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'dark' });
    zn.checkpoint(z0 + 2);
    const hx = x + 9;
    b.plat(hx, y, z0 + 8, 5, 10, { mat: 'alt' });
    b.decor('box', [hx + 1.6, y + 1.2, z0 + 8], [1.2, 2.4, 3], 'dark');
    b.decor('box', [hx + 0.6, y + 1.2, z0 + 8], [0.1, 1.6, 2.6], 'accent', { glow: 0.8 });
    zn.shard(hx, y + 1.2, z0 + 10);
    zn.detour(
      [x + 4, y, z0 + 4, undefined, 1],
      [hx, y, z0 + 6, undefined, 0.8],
      [hx, y, z0 + 10, undefined, 0.6],
      [x + 4, y, z0 + 13, undefined, 1],
    );
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 16;
  }
  lockAt(2);
  c.gaps(2, 3.4);
  lockAt(3);
  const zEnd = zn.z;
  // the presses over his forge, stamping on their own cycle until the locks are broken
  for (let k = 0; k < 3; k++)
    press(zn, FORGE_X + (k - 1) * 6, 0, (zStart + zEnd) / 2 + (k - 1) * 4, { w: 4, d: 4, rise: 9, rest: 3 });
  forgePit(zn, zStart, zEnd + 10, 0);
  const t = anvilSpawn(FORGE_X, 0, Math.min((zStart + zEnd) / 2, zStart + 22), 'p1', locks);
  zn.fight({
    id: FIGHT,
    floors: [t.floor],
    trigger: { p: [0, 2, zStart + 10], s: [12, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Break the three press-plate locks' });
  zn.comms({
    id: 'c3-10-phase2',
    who: 'dess',
    on: `boss:${FIGHT}:phase2`,
    text: 'The presses hit him. He is flooding the forge to cool off. The metal is rising.',
  });
  lane(zn, 12, 10, { cp: true });
  return done(zn);
}

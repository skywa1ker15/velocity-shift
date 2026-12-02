/**
 * 3-10 REGENT ANVIL — zone 4: the crucible (phase three).
 *
 * He wades into the crucible's pit after the runner. The crucible hangs over him on two pour
 * gates: break both and it empties on him.
 */
import { rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';
import { anvilSpawn, cutPoint, forgePit, FORGE_X } from './forge';

const FIGHT = 'c3-10-crucible';

export function build() {
  const zn = open('c3-10-d', 31004, 20);
  const b = zn.b,
    c = zn.course;
  const zStart = zn.z - 20;
  const gates: { p: [number, number, number]; ev: string }[] = [];
  for (let i = 1; i <= 2; i++) {
    if (i === 2) {
      rail(zn, 30, { drop: 0 });
      c.gaps(3, 3.6);
    }
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 8, 12, 16, { mat: 'base' });
    zn.checkpoint(z0 + 2);
    const ev = `c3-10-gate-${i}`;
    cutPoint(zn, x - 4, y, z0 + 9, ev);
    gates.push({ p: [x - 4, y + 1.8, z0 + 9], ev });
    zn.at(x - 2.6, y, z0 + 7.8, 'x', 0.8);
    zn.at(x - 2.6, y, z0 + 10.4, `until:${ev}`, 0.8);
    zn.at(x + 2, y, z0 + 13, 'nx', 1.2);
    zn.at(x, y, z0 + 15, undefined, 1.2);
    zn.z = z0 + 16;
  }
  const zEnd = zn.z;
  b.decor('orb', [FORGE_X, 16, (zStart + zEnd) / 2], [9, 7, 9], 'dark');
  b.decor('box', [FORGE_X + 5, 12, (zStart + zEnd) / 2], [2, 1, 2], 'glass', { glow: 0.8 });
  forgePit(zn, zStart, zEnd + 10, 0);
  const t = anvilSpawn(FORGE_X, 0, Math.min((zStart + zEnd) / 2, zStart + 18), 'p3', gates);
  zn.fight({
    id: FIGHT,
    floors: [t.floor],
    trigger: { p: [0, 2, zStart + 6], s: [12, 4, 4] },
    waves: [{ spawns: [t.spawn] }],
  });
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: "Break the crucible's pour gates" });
  zn.goal({
    id: 'shockwaves',
    kind: 'custom',
    optional: true,
    label: 'Take the last phase without a shockwave hit',
  });
  zn.comms({
    id: 'c3-10-fall',
    who: 'dess',
    on: `boss:${FIGHT}:fall`,
    text: 'He is down. The whole forge is going quiet.',
  });
  lift(zn, 6);
  lane(zn, 10, 10, { cp: true });
  return done(zn);
}

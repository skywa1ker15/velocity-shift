/**
 * 1-2 STATUES DON'T BLINK — zone 1: the Fountain Court.
 *
 * The civic quarter. The route guardians (the statues that line every processional way) have
 * started to move. Kite comes in along the arcades (under a fallen beam, up the terraces, along
 * the arcade's own wall where its floor has gone, down a roof) to the first walled court: the
 * fountain in the middle, low walls for cover, two columns by the gate that can be brought down,
 * and two Stalkers. Clearing it raises the court's gate.
 */
import { arena, trapTopple } from '../../kit/arena';
import { fountainTop, planter, wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { rooms } from '../../kit/rooms';
import { giantSteps, hurdleRun } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { arcaded, dressCivic, GROUND } from './civic';
import { densify } from '../../kit/density';
import { nymphaeum, processional } from './setpieces';

const FIGHT = 'c1-02-fountain';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-02-a', seed: 1201, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  // ===== A. The long arcade =======================================================================
  zn.comms({
    id: 'c1-02-start',
    who: 'dess',
    on: 'zone:start',
    text: 'Kite, the route guardians are moving. All of them. I will talk you through it.',
  });
  arcaded(zn, () => {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 13, 12, 26);
    zn.pt(0, 0, z0 + 24);
    zn.z = z0 + 26;
    b.breakable('urn', -4.6, 0, z0 + 10, {});
    b.breakable('urn', 4.6, 0, z0 + 18, {});
    b.breakable('bench', 4.6, 0, z0 + 8, { yaw: Math.PI / 2 });
  });
  arcaded(zn, () =>
    hurdleRun(zn, {
      pattern: 'sjs',
      w: 10,
      dress: (kind, z, y) => {
        if (kind === 's') {
          // a fallen lintel across the arcade, propped on what is left of its columns
          b.decor('box', [zn.x - 4.2, y + 0.5, z], [0.9, 1, 0.9], 'base');
          b.decor('box', [zn.x + 4.2, y + 0.5, z], [0.9, 1, 0.9], 'base');
        } else b.decor('box', [zn.x, y + 0.84, z], [9.6, 0.08, 0.8], 'dark');
      },
    }),
  );
  arcaded(zn, () => c.stairs(3));
  zn.corner(1, 12);

  // ===== A2. Through the registry: a hall of ledgers, a clerk's room off it =========================
  {
    const z0 = zn.z;
    b.plat(zn.x, zn.y, z0 + 3, 10, 6);
    zn.z = z0 + 6;
    const rs = rooms(zn, {
      rooms: [
        { id: 'hall', x: 0, z: 12.5, w: 8, d: 24, h: 4.6 },
        { id: 'clerk', x: 9, z: 10.5, w: 8, d: 8, h: 4.6 },
      ],
      doors: [
        { room: 'hall', side: 's', w: 4, h: 3.6 },
        { room: 'hall', side: 'n', w: 4, h: 3.6 },
      ],
      connect: [{ a: 'hall', b: 'clerk', side: 'l', at: -2, w: 2, h: 3.4, kind: 'door' }],
    });
    const hall = rs.room('hall'),
      clerk = rs.room('clerk');
    // ledger shelves down the right wall, reading desks, lamps; the clerk's room has the urns
    for (let k = 0; k < 4; k++)
      b.decor('box', hall.at(-3.85, -9 + k * 6, 2), [0.24, 3.4, 4.6], k % 2 ? 'dark' : 'alt');
    for (let k = 0; k < 3; k++) {
      b.decor('box', hall.at(2.4, -7 + k * 7, 0.8), [1.6, 0.1, 2.6], 'dark');
      b.decor('box', hall.at(2.4, -7 + k * 7, 0.4), [1.2, 0.8, 0.14], 'dark');
      b.decor('box', hall.at(2.4, -7 + k * 7, 1.05), [0.3, 0.4, 0.3], 'accent', { glow: 0.8 });
    }
    b.breakable('urn', clerk.x + 2.6, clerk.y, clerk.z + 2.6, {});
    b.breakable('urn', clerk.x + 2.8, clerk.y, clerk.z - 2.4, { scale: 0.85 });
    b.breakable('crate', clerk.x - 0.4, clerk.y, clerk.z + 3, { yaw: 0.3 });
    b.breakable('bench', clerk.x + 3.3, clerk.y, clerk.z, { yaw: Math.PI / 2 });
    b.decor('box', clerk.at(0, 0, 4.4), [0.5, 0.3, 0.5], 'accent', { glow: 0.9 });
    for (const zz of [-8, 0, 8])
      b.decor('box', hall.at(0, zz, 4.4), [0.5, 0.3, 0.5], 'accent', { glow: 0.9 });
    zn.at(...hall.at(-0.8, -10));
    zn.at(...hall.at(-0.8, 10));
    zn.z = z0 + 6 + 0.5 + 24 + 0.5;
  }

  // ===== B. Up the terraces, across the stacks, along the arcade wall, down the roof ==============
  giantSteps(zn, 2, { w: 10 });
  c.gaps(3);
  c.wallChain();
  c.chute(6, 26);
  processional(zn); // length:
  arcaded(zn, () => lane(zn, 12, 12));

  // ===== C. The Fountain Court ====================================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 34,
    wallH: 7,
    exitGate: `goal:${FIGHT}`,
    cover: [
      // the fountain's basin, and four low walls round it
      { x: 0, z: 2, w: 6, d: 6, h: 0.9, mat: 'base' },
      { x: -9, z: -6, w: 5, d: 1.2, h: 1.3 },
      { x: 9, z: -6, w: 5, d: 1.2, h: 1.3 },
      { x: -9, z: 10, w: 1.2, d: 5, h: 1.3 },
      { x: 9, z: 10, w: 1.2, d: 5, h: 1.3 },
    ],
    waves: [
      {
        spawns: [
          { kind: 'stalker', x: -7, z: 9, asleep: true, wake: 11 },
          { kind: 'stalker', x: 7, z: 12, asleep: true, wake: 11 },
        ],
      },
    ],
    line: [
      [-5, -12],
      [-5, 2, undefined, 1.4],
      [-4, 13, undefined, 1.4],
    ],
  });
  fountainTop(zn, a.x, a.y + 0.4, a.z + 2, 2.6);
  // two columns by the far gate, each held by a prop: bring them down across the court
  trapTopple(zn, a, { id: 'fountain-col-l', x: 5.5, z: 14, fall: 's', h: 7 });
  trapTopple(zn, a, { id: 'fountain-col-r', x: -11, z: 3, fall: 'l', h: 7 });
  for (const sx of [-14.6, 14.6]) {
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z - 9, sx > 0 ? -1 : 1);
    wallLantern(zn, a.x + sx, a.y + 3.6, a.z + 9, sx > 0 ? -1 : 1);
    planter(zn, a.x + sx * 0.9, a.y, a.z - 13, 1.6, 4);
  }
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the Fountain Court' });
  zn.goal({
    id: 'c1-02-untouched',
    kind: 'clear',
    fight: FIGHT,
    untouched: true,
    optional: true,
    label: 'Clear a court without being hit',
  });
  zn.comms({
    id: 'c1-02-two',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'Two of them. Watch for the crouch: that is the lunge. Sidestep, then cut.',
  });
  zn.comms({
    id: 'c1-02-two-down',
    who: 'dess',
    on: `fight:${FIGHT}:clear`,
    text: 'Good. The gate is lifting. Breathe. There are more ahead.',
  });

  // ===== D. Out by the far arcade, up the nymphaeum that feeds the fountain ==========================
  arcaded(zn, () => lane(zn, 10, 12, { cp: true }));
  nymphaeum(zn); // length:
  arcaded(zn, () => lane(zn, 12, 12, { cp: true }));

  // levels-ch1a: the density pass (furniture, clutter and breakables along the line)
  densify(zn);
  zn.dressing = {
    districts: { colonnade: 1 },
    only: { colonnade: ['arcade', 'obelisk'] },
    density: 0.5,
    details: ['expanse', 'metropolis'],
    flora: 1.3,
  };
  dressCivic(zn);
  return zn.close({ w: 8 });
}

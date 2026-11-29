/**
 * 1-10 GATEKEEPER — length: the ascent to the crown, built into the crown stair's zone after the
 * fallen stair.
 *
 * The Tower's last forty metres, climbed from the outside and then through it:
 *  - the buttress cleft: a kick climb between a flying buttress and the Tower's flank;
 *  - the gargoyle walk: across what is left of the stair's outer edge, gargoyles on each stump;
 *  - the belfry: up the inside of the bell chamber under the crown, round its frames, the great
 *    bells hanging dead still on their beams;
 *  - the ringing floor: the Gatekeeper's watch is posted at the top. A bell hangs over the floor:
 *    cut its rope where it is tied off, and it drops on them (a taste of the crown's bells);
 *  - the louvres: out through the belfry's slatted windows onto its lead roof, which gives way,
 *    along the louvre walls, and up the last courses to the crown walk.
 */
import type { TrapDef } from '../../../campaign/contract';
import { arena, type Arena } from '../../kit/arena';
import { wallLantern } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { canyon, shaft } from '../../kit/shaft';
import { giantSteps } from '../../kit/traverse';
import type { Zone } from '../../kit/zone';

export const BELFRY = 'c1-10-belfry';
export const LEADS = 'c1-10-leads';

/** A gargoyle on a stump of the stair's edge (decoration), leaning out over the drop. */
function gargoyle(zn: Zone, x: number, y: number, z: number, side: 1 | -1) {
  const b = zn.b;
  b.decor('box', [x, y + 0.5, z], [1.2, 1, 1.4], 'base');
  b.decor('box', [x + side * 0.7, y + 1.3, z], [1.6, 0.9, 0.9], 'dark', { r: [0, 0, side * 0.35] });
  b.decor('box', [x + side * 1.5, y + 1.7, z], [0.8, 0.7, 0.7], 'dark');
  for (const e of [-0.22, 0.22])
    b.decor('box', [x + side * 1.85, y + 1.9, z + e], [0.1, 0.12, 0.12], 'accent', { glow: 0.6 });
}

/** A great bell hanging still from a beam (decoration). */
function bell(zn: Zone, x: number, y: number, z: number, r: number) {
  const b = zn.b;
  b.decor('box', [x, y + r * 1.9, z], [r * 0.5, r * 0.5, r * 0.5], 'dark');
  b.decor('orb', [x, y + r * 1.2, z], [r * 1.2, r * 1.4, r * 1.2], 'accent', { glow: 0.1 });
  b.decor('orb', [x, y + r * 0.45, z], [r * 2, r * 0.9, r * 2], 'accent', { glow: 0.1 });
  b.decor('box', [x, y + 0.05, z], [r * 2.1, 0.12, r * 2.1], 'dark');
  b.decor('orb', [x, y - 0.25, z], [0.5, 0.5, 0.5], 'dark');
}

/**
 * A bell over a fight's floor, rope tied off at a cleat: cut the rope and, after a beat, it drops on
 * whatever is under it, and lies there as cover (the crown's bells work the same way, bigger).
 */
function bellDrop(
  zn: Zone,
  a: Arena,
  o: { id: string; x: number; z: number; height: number; tie: [number, number] },
): TrapDef {
  const b = zn.b;
  const [x, , z] = a.at(o.x, o.z);
  const y = a.y;
  const ev = `trap-${o.id}`;
  const beamY = y + o.height + 3.4;
  b.decor('box', [a.x, beamY, z], [a.w, 0.6, 0.7], 'dark');
  b.decor(
    'box',
    [x, (beamY + y + o.height + 2.6) / 2, z],
    [0.12, beamY - (y + o.height + 2.6), 0.12],
    'dark',
  );
  b.entity({
    type: 'structure',
    id: ev,
    on: ev,
    p: [x, y + o.height, z],
    warn: 0.75,
    steps: [{ t: 0.55, move: [0, -(o.height - 0.3), 0], ease: 'in' }],
    parts: [
      { p: [0, 0, 0], s: [4.2, 0.6, 4.2], mat: 'accent' },
      { p: [0, 0.9, 0], s: [3.4, 1.2, 3.4], mat: 'accent' },
      { p: [0, 2, 0], s: [2.4, 1, 2.4], mat: 'accent' },
      { p: [0, 2.7, 0], s: [1, 0.5, 1], mat: 'dark' },
    ],
  });
  const [tx, , tz] = a.at(o.tie[0], o.tie[1]);
  b.decor('box', [tx, y + 0.5, tz], [0.5, 1, 0.5], 'dark');
  b.breakable('chain', tx, y + 2.4, tz, { id: `${ev}-rope`, fires: ev });
  b.decor('box', [tx, y + 0.02, tz], [1.6, 0.04, 1.6], 'accent', { glow: 0.7 });
  const trap: TrapDef = {
    id: o.id,
    kind: 'drop',
    event: ev,
    delay: 0.75 + 0.55,
    area: { p: [x, y + 1.2, z], s: [5.2, 2.4, 5.2] },
  };
  (a.fight.traps ??= []).push(trap);
  return trap;
}

/** The ascent, from the top of the fallen stair to the foot of the crown walk. */
export function ascent(zn: Zone) {
  const b = zn.b,
    c = zn.course;

  // ===== the buttress cleft ==========================================================================
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y;
    canyon(zn, 4, 'base');
    // the buttress's arch springing from the flank over the cleft, and its pinnacle
    b.decor('box', [x - 6, y + 14, z0 + 30], [6, 1.2, 30], 'base');
    b.decor('box', [x - 9, y + 4, z0 + 30], [2.4, 28, 2.4], 'base');
    b.decor('box', [x - 9, y + 19, z0 + 30], [1.4, 3, 1.4], 'dark');
  }

  // ===== the gargoyle walk: the stair's outer edge in stumps =================================================
  {
    const g0 = zn.z;
    c.gaps(4, 3.2);
    for (let k = 0; k < 3; k++) gargoyle(zn, zn.x - 4.2, zn.y, g0 + 14 + 3.2 + 3.5 + k * 10.2, -1);
    wallLantern(zn, zn.x + 5.1, zn.y + 2.6, g0 + 6, -1);
  }

  // ===== the belfry: up inside the bell chamber ================================================================
  lane(zn, 6, 8);
  const s = shaft(zn, { mode: 'ledges', ledges: 9, w: 12, crown: 6 });
  // the bells, hung dead still from their beams across the chamber, one above the other
  for (const [dx, dz, h, r] of [
    [0, 0, 5, 1.6],
    [0.4, -0.6, 11, 1.3],
    [-0.4, 0.5, 15.5, 1.1],
  ] as const) {
    bell(zn, s.x + dx, s.y0 + h, s.z + dz, r);
    b.decor('box', [s.x, s.y0 + h + r * 2.2, s.z + dz], [12, 0.5, 0.6], 'dark');
  }

  // ===== the ringing floor: the Gatekeeper's watch ==============================================================
  const a = arena(zn, {
    fight: BELFRY,
    w: 20,
    d: 22,
    wallH: 6,
    entryW: 4,
    exitW: 4,
    cover: [
      { x: -6, z: -4, w: 1.4, d: 1.4, h: 2.4, mat: 'base' },
      { x: 6, z: 3, w: 1.4, d: 1.4, h: 2.4, mat: 'base' },
      { x: -5, z: 7, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 6, asleep: true, wake: 9, hardElite: true },
          { kind: 'stalker', x: -6, z: 2, asleep: true, wake: 9 },
          { kind: 'stalker', x: 6, z: -2, asleep: true, wake: 9 },
        ],
      },
      {
        when: 1,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', x: -7, z: 9 },
          { kind: 'stalker', x: 7, z: 9 },
          { kind: 'stalker', x: 0, z: 10, from: 'hard' },
        ],
      },
      {
        // length: the watch's relief, up the bell ropes from below while the last of them stand
        when: 1,
        delay: 2,
        spawns: [
          { kind: 'bulwark', x: -6, z: 9 },
          { kind: 'stalker', x: 6, z: 9 },
          { kind: 'stalker', x: 0, z: -2, asleep: true, wake: 14 },
        ],
      },
    ],
    line: [
      [1.5, -8],
      [2, 0, undefined, 1.2],
      [1, 9.4, undefined, 0.8],
    ],
  });
  bellDrop(zn, a, { id: 'belfry-bell', x: 0, z: 4, height: 6.4, tie: [-9.2, -6] });
  for (const sx of [-1, 1]) wallLantern(zn, a.x + sx * 9.9, a.y + 3.2, a.z - 4, sx > 0 ? -1 : 1);
  // the bell-ringers' benches and ropes' worn floor (decoration against the walls)
  for (let k = 0; k < 3; k++) b.decor('box', [a.x + 9.2, a.y + 0.25, a.z - 6 + k * 5], [1, 0.5, 2.6], 'dark');

  // ===== the bell hoist: the platform the bells came up on, up the last of the chamber =====================
  {
    const h = shaft(zn, { mode: 'lift', height: 10, w: 9 });
    b.decor('box', [h.x, h.y1 + 4.4, h.z], [9.6, 0.6, 0.8], 'dark');
    b.decor('orb', [h.x, h.y1 + 3.6, h.z], [1.6, 1.6, 0.6], 'dark');
  }
  // ===== the louvres and the lead roof ===========================================================================
  c.collapseRun(4);
  c.wallChain();
  // the lead roof's walk under the crown's corbels: the watch's last post, on open ground
  {
    const z0 = zn.z,
      x = zn.x,
      y = zn.y,
      L = 34,
      W = 11;
    b.plat(x, y, z0 + L / 2, W, L, { mat: 'alt' });
    zn.checkpoint(z0 + 2.5);
    for (const sx of [-1, 1]) {
      // the parapet, and the corbels of the crown overhead
      b.solid({ p: [x + sx * (W / 2 - 0.4), y + 0.55, z0 + L / 2], s: [0.8, 1.1, L - 1], mat: 'dark' });
      for (let k = 0; k < 5; k++)
        b.decor('box', [x + sx * (W / 2 + 0.6), y + 7.5, z0 + 4 + k * 6.5], [1.2, 1.6, 1.2], 'base');
    }
    b.decor('box', [x, y + 8.6, z0 + L / 2], [W + 3, 0.6, L], 'base');
    const fl: [number, number][] = [
      [x - W / 2 + 1, z0 + 1],
      [x + W / 2 - 1, z0 + 1],
      [x + W / 2 - 1, z0 + L - 1],
      [x - W / 2 + 1, z0 + L - 1],
    ];
    zn.fight({
      id: LEADS,
      floors: [{ id: 'leads', y, poly: fl }],
      trigger: { p: [x, y + 2, z0 + 6], s: [W - 1, 4, 4] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [x - 2, y, z0 + 14], yaw: 0, asleep: true, wake: 12 },
            { kind: 'stalker', p: [x + 2.5, y, z0 + 19], yaw: 0, asleep: true, wake: 14 },
            { kind: 'bulwark', p: [x, y, z0 + 22], yaw: 0, asleep: true, wake: 16 },
          ],
        },
        {
          when: 0,
          delay: 1.5,
          spawns: [
            { kind: 'stalker', p: [x - 3, y, z0 + 28], yaw: 0 },
            { kind: 'bulwark', p: [x + 1, y, z0 + 30], yaw: 0 },
            { kind: 'stalker', p: [x - 1, y, z0 + 31], yaw: 0 },
          ],
        },
      ],
    });
    for (const zz of [10, 20]) b.breakable('crate', x + 3.8, y, z0 + zz, { yaw: 0.4 });
    zn.pt(0, 0, z0 + 8, undefined, 1.2);
    zn.pt(0, 0, z0 + L - 1.5, undefined, 1.2);
    zn.z = z0 + L;
  }
  // the crown's service hoist, up past the corbels, and its rotten catwalk
  lane(zn, 6, 8);
  shaft(zn, { mode: 'lift', height: 10, w: 9 });
  c.collapseRun(3);
  // the pinnacle stair: round the inside of the last pinnacle to the crown walk
  lane(zn, 6, 8);
  shaft(zn, { mode: 'ledges', ledges: 5, w: 9 });
  giantSteps(zn, 2, { w: 9 });
}

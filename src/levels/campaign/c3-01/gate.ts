/**
 * 3-1 SLAG COAST — zone 3: the intake gate.
 *
 * The foundry wall, and the gate where the ore goes in. A Forgehand stands at it: the first one.
 * Cinder Skimmers come off the stacks. Its front turns a blade; get round it, or jump its slam and
 * hit its back.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { furnace, stack, vent } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';

const GROUND = -20;
const FIGHT = 'c3-01-gate';

export function build(): LevelData {
  const zn = new Zone({ id: 'c3-01-c', seed: 3103, ground: GROUND });
  const b = zn.b,
    c = zn.course;

  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 8, 12, 16, { mat: 'dark' });
    zn.pt(0, 0, z0 + 14);
    zn.z = z0 + 16;
  }
  c.stairs(4, 0.8);
  c.gaps(2, 3.4);
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 5, 10, 10, { mat: 'dark' });
    zn.checkpoint(z0 + 3);
    vent(zn, x, y, z0 + 8, 7);
    b.plat(x, y + 7, z0 + 20, 10, 8, { mat: 'base' });
    zn.pt(0, 0, z0 + 7);
    zn.pt(0, 0, z0 + 8, undefined, 0.8);
    zn.pt(0, 7, z0 + 20, undefined, 1.2);
    zn.y = y + 7;
    zn.z = z0 + 24;
  }
  c.gaps(2, 3.2);

  // ===== The gate yard: the first Forgehand ===========================================================
  const a = arena(zn, {
    fight: FIGHT,
    w: 28,
    d: 30,
    wallH: 1.4,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -7, z: -2, w: 3, d: 2, h: 1.6, mat: 'dark' },
      { x: 7, z: 4, w: 2, d: 3, h: 1.6, mat: 'dark' },
    ],
    waves: [
      { spawns: [{ kind: 'forgehand', x: 0, z: 8, asleep: true, wake: 12 }] },
      {
        when: 0,
        delay: 1.2,
        spawns: [
          { kind: 'skimmer', x: -6, z: 10 },
          { kind: 'skimmer', x: 6, z: 12, from: 'hard' },
          { kind: 'stalker', x: 0, z: 12 },
        ],
      },
    ],
    line: [
      [-4, -10],
      [5, 2, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 13, a.y + 2.6, a.z - 14],
    [a.x + 13, a.y + 10, a.z + 14],
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Break through at the intake gate' });
  zn.comms({
    id: 'c3-01-forgehand',
    who: 'dess',
    on: `fight:${FIGHT}:start`,
    text: 'That one is iron all down the front. Jump its slam and hit it from behind.',
  });
  furnace(zn, a.x - a.w / 2 - 5, a.y, a.z, 6, 5, 1);
  stack(zn, a.x + a.w / 2 + 6, a.y, a.z + 6, 26, 2);

  // ===== The intake gate ==================================================================================
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(z0 + 3);
    b.decor('box', [x, y + 9, z0 + 17], [30, 18, 1.5], 'dark');
    b.decor('box', [x, y + 3, z0 + 16.2], [6, 6, 0.2], 'accent', { glow: 0.5 });
    zn.goal({
      id: 'gate',
      kind: 'reach',
      p: [x, y + 1.5, z0 + 12],
      s: [12, 3, 3],
      label: 'Reach the intake gate',
    });
    zn.goal({
      id: 'crust',
      kind: 'level',
      rule: 'no-falls',
      optional: true,
      label: 'Cross the coast without a fall',
    });
    zn.comms({
      id: 'c3-01-in',
      who: 'kite',
      at: { p: [x, y + 2, z0 + 12], s: [12, 4, 3] },
      text: 'The ore goes in here. So do I.',
    });
    zn.pt(0, 0, z0 + 15);
    zn.z = z0 + 18;
  }
  lane(zn, 8, 8);

  densify(zn);
  zn.dressing = { districts: {}, density: 0, kerbs: false, details: [] };
  return zn.close({ w: 8 });
}

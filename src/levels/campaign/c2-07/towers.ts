/**
 * 2-7 LIGHTHOUSE PROTOCOL — zone 3: the mirror towers.
 *
 * Down on the island's rocks, the last barrier shuts the way to the causeway. The third mirror
 * tower stands on the point, and the Still hold the rocks round it. A side mirror swings the beam
 * across the Lancers' nest on the cliff (the beam as a weapon: cut it to burn the nest). Under the
 * keeper's cottage is his flooded cellar, and in it, the shard.
 */
import { arena } from '../../kit/arena';
import { densify } from '../../kit/density';
import { lane } from '../../kit/joins';
import { gaslamp } from '../../kit/maren';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { barrier, beamRay, mirrorTower } from './beam';

const GROUND = -4;
const FIGHT = 'c2-07-rocks';

export function build(): LevelData {
  const zn = new Zone({ id: 'c2-07-c', seed: 2703, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.wet = 1;
  zn.campaign.water = true;

  // ===== A. The keeper's cottage, and his cellar ================================================
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 14, 14, 28);
    zn.pt(0, 0, z0 + 26);
    zn.z = z0 + 28;
    // the cottage: walls on the right, a hatch in its floor to the cellar below
    const hx = 9.6,
      hz = z0 + 12;
    b.decor('box', [hx + 2.6, 2, hz], [0.6, 4, 8], 'base');
    b.decor('box', [hx, 4.2, hz], [6, 0.4, 8], 'alt');
    b.plat(hx, -1.6, hz + 0.5, 4, 5, { mat: 'dark' });
    b.decor('box', [hx, -1.5, hz + 0.5], [3.4, 0.1, 4.4], 'glass', { glow: 0.12 });
    // the skylight over the cellar: the beam's light falls through it onto the shard
    b.decor('box', [hx, 4.45, hz + 0.5], [1.6, 0.1, 1.6], 'glass', { glow: 0.6 });
    zn.shard(hx, -0.4, hz + 0.5);
    b.entity({ type: 'jumppad', p: [hx, -1.15, hz + 2.4], s: [1.6, 0.9, 1], v: [-4, 13, 0] });
    zn.detour(
      [5.5, 0, hz - 2],
      [6.4, 0, hz + 0.5, undefined, 0.6],
      [hx, -1.6, hz + 0.5, undefined, 1],
      [hx, -1.6, hz + 2.4, undefined, 0.6],
      [hx - 5, 0, hz + 3, 'w', 1.6],
      [0, 0, hz + 7],
    );
    zn.comms({
      id: 'c2-07-cellar',
      who: 'dess',
      at: { p: [0, 2, z0 + 8], s: [14, 4, 6] },
      text: "There's light coming up through the cottage floor. Something down there catches the beam.",
    });
  }
  c.gaps(2, 3.2);
  c.collapseRun(4);
  c.stairs(3, 0.6);

  // ===== B. The rocks: the Still round the third tower, the nest on the cliff ======================
  const NEST = 'c2-07-mirror-nest';
  const a = arena(zn, {
    fight: FIGHT,
    w: 30,
    d: 32,
    wallH: 1.4,
    floorMat: 'base',
    exitGate: `goal:${FIGHT}`,
    cover: [
      { x: -6, z: 0, w: 3, d: 3, h: 1.8, mat: 'dark' },
      { x: 7, z: 6, w: 2.4, d: 4, h: 1.8, mat: 'dark' },
    ],
    raised: [{ id: 'nest', x: -10, z: 11, w: 6, d: 6, h: 1.5, steps: 'l', mat: 'dark' }],
    waves: [
      {
        spawns: [
          { kind: 'lancer', x: -10, z: 11, on: 'nest', asleep: true, wake: 22 },
          { kind: 'stalker', x: 2, z: 4, asleep: true, wake: 11 },
          { kind: 'stalker', x: -3, z: 9, asleep: true, wake: 11 },
          { kind: 'skimmer', x: 4, z: 10, asleep: true, wake: 16 },
        ],
      },
      {
        when: 1,
        delay: 1.2,
        spawns: [
          { kind: 'lancer', x: 10, z: 12 },
          { kind: 'stalker', x: 0, z: 13, hardElite: true },
        ],
      },
    ],
    line: [
      [-3, -10],
      [4, 2, undefined, 1.4],
      [0, 13, undefined, 1.4],
    ],
  });
  a.fight.air = [
    [a.x - 13, a.y + 2.6, a.z - 14],
    [a.x + 13, a.y + 10, a.z + 14],
  ];
  // the side mirror at the court's edge: cut it and the beam sweeps the Lancers' nest
  const side = mirrorTower(zn, NEST, a.x + 12.5, a.y, a.z - 12, 5);
  beamRay(zn, [a.x + 12.5, a.y + 6.6, a.z - 12], [a.x + 12.5, a.y + 6.6, a.z + 11], NEST);
  beamRay(zn, [a.x - 13, a.y + 2.4, a.z + 11], [a.x + 12.5, a.y + 2.4, a.z + 11], NEST);
  a.fight.traps = [
    {
      id: 'beam-nest',
      kind: 'blast',
      event: NEST,
      delay: 0.8,
      area: { p: [a.x - 10, a.y + 2.5, a.z + 11], s: [7, 5, 7] },
      damage: 6,
    },
  ];
  zn.goal({ id: FIGHT, kind: 'clear', fight: FIGHT, label: 'Clear the rocks' });
  zn.goal({ id: 'burn', kind: 'custom', optional: true, label: 'Burn the Lancer nest with the beam' });
  zn.campaign.relays ??= [];
  zn.campaign.relays.push({ all: [NEST], fires: 'done:burn' });
  void side;

  // ===== C. The third mirror and the last barrier ====================================================
  const M3 = 'c2-07-mirror-3';
  {
    const z0 = zn.z;
    const x = zn.x,
      y = zn.y;
    b.plat(x, y, z0 + 12, 14, 24);
    zn.checkpoint(z0 + 3);
    const cut = mirrorTower(zn, M3, x - 5, y, z0 + 7, 7);
    barrier(zn, x - 7, x + 7, y, z0 + 19, 6, M3);
    beamRay(zn, [x - 60, y + 8.6, z0 + 7], [x - 5, y + 8.6, z0 + 7], M3);
    beamRay(zn, [x - 5, y + 8.6, z0 + 7], [x - 5, y + 8.6, z0 + 19], M3);
    zn.goal({ id: 'barrier-3', kind: 'custom', label: 'Turn the last mirror' });
    zn.campaign.relays.push({ all: [M3], fires: 'done:barrier-3' });
    zn.at(cut[0] + 1.4, y, cut[2] - 1.2, 'x', 0.8);
    zn.at(cut[0] + 1.4, y, cut[2] + 1.2, `until:${M3}`, 0.8);
    zn.at(x, y, z0 + 15, 'nx', 1.2);
    zn.at(x, y, z0 + 23, undefined, 1.2);
    zn.comms({
      id: 'c2-07-done',
      who: 'bram',
      on: 'goal:barrier-3',
      text: 'That is all three barriers down. And Kite, the sea wall is groaning. Run.',
    });
    zn.z = z0 + 24;
  }
  {
    const z0 = zn.z;
    lane(zn, 14, 10, { cp: true });
    gaslamp(zn, zn.x + 4.8, zn.y, z0 + 6, 3.4, -1);
  }

  densify(zn);
  zn.dressing = {
    districts: { rooftops: 0.3 },
    only: { rooftops: ['mast'] },
    density: 0.15,
    kerbs: true,
    details: [],
  };
  return zn.close({ w: 8 });
}

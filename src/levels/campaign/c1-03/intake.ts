/**
 * 1-3 AQUEDUCT RUN — zone 1: the intake.
 *
 * Out of the aqueduct gate's yard (the gate 1-2 raised), up the intake tower's stair and onto the
 * old aqueduct where it leaves the city's hill: the open channel seventy metres over the valley.
 * The zone teaches the aqueduct in order: running the water, the channel wall where the floor has
 * fallen, the first water slide with its leap, the first sluice surge (a long, readable rest), the
 * channel choked by a fallen sluice house (down to the maintenance gantry, where two statues wait,
 * and back up a pier), a span that crumbles behind you, a pair of surges, and the slide down to the
 * first pier house.
 */
import { awning, stall, wallLantern, washing } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { giantSteps } from '../../kit/traverse';
import {
  AQ,
  aqueductPiers,
  cascade,
  channel,
  crumbling,
  DECK_W,
  gantry,
  GANTRY,
  pierSteps,
} from '../../kit/water';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND, hillTown, houseOn, valley } from './valley';

const FIGHT = 'c1-03-gantry-1';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-03-a', seed: 1301, ground: GROUND });
  const b = zn.b,
    c = zn.course;
  zn.campaign.killY = -16;

  // ===== A. The aqueduct gate's yard: a narrow street of stores =================================
  zn.comms({
    id: 'c1-03-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The aqueduct is the only line still open to the upper city. It is old. Keep moving.',
  });
  {
    const z0 = zn.z - 6;
    b.plat(0, 0, z0 + 18, 9, 36);
    zn.pt(0, 0, z0 + 33);
    zn.z = z0 + 36;
    // stores close either side: their fronts are the street's walls
    for (const [side, zz, d] of [
      [1, z0 - 2, 12],
      [1, z0 + 12, 10],
      [1, z0 + 24, 12],
      [-1, z0, 14],
      [-1, z0 + 16, 9],
      [-1, z0 + 27, 10],
    ] as const)
      houseOn(zn, -1.4, {
        x: side * 9.6,
        z0: zz,
        z1: zz + d,
        w: 10,
        top: 7 + ((zz * 7) % 3) * 1.4,
        faces: side > 0 ? 'r' : 'l',
        rows: 2,
        chimney: zz % 2 === 0,
      });
    stall(zn, -3.4, 0, z0 + 9, 2.6, 'glass');
    awning(zn, 4.6, 0, z0 + 18, 4, 1.6, -1, 'alt');
    for (const [k, zz] of [z0 + 5, z0 + 13, z0 + 21, z0 + 30].entries()) {
      b.breakable(k % 2 ? 'barrel' : 'crate', 3.5 - (k % 2) * 7, 0, zz, { yaw: k * 0.4 });
      b.breakable('crate', 3.1 - (k % 2) * 6.2, 0, zz + 1.1, { yaw: -k * 0.3, scale: 0.8 });
    }
    b.breakable('urn', -3.6, 0, z0 + 25, {});
    b.breakable('hangSign', 4.1, 3.2, z0 + 15, { yaw: Math.PI / 2, hang: 0.5 });
    washing(zn, -4.6, z0 + 22, 4.6, z0 + 23, 4.2, 3);
    washing(zn, -4.6, z0 + 31, 4.6, z0 + 30, 4.4, 6);
    wallLantern(zn, 4.6, 3.4, z0 + 8, -1);
    wallLantern(zn, -4.6, 3.4, z0 + 20, 1);
    // the gate behind (raised), the hill the city stands on, the valley beyond
    for (const sx of [-4.2, 4.2]) b.decor('box', [sx, 3.2, z0 - 0.5], [1.2, 6.4, 1.6], 'base');
    b.decor('box', [0, 7, z0 - 0.5], [9.6, 1.2, 1.8], 'base');
    b.decor('box', [0, 8.2, z0 - 0.5], [3, 1.2, 0.6], 'dark');
  }

  // ===== B. The intake tower's stair =============================================================
  c.stairs(3, 0.6);
  {
    const z0 = zn.z;
    b.prompt([zn.x, zn.y + 1.5, z0 + 4], [9, 4, 6], 'jump', 'Up the intake stair: run at each step and jump');
    giantSteps(zn, 3, { w: 8 });
    // the tower: its body beside the stair, the cistern tank above, a lantern on each stage
    houseOn(zn, -1, {
      x: zn.x - 9,
      z0: z0 - 4,
      z1: zn.z + 2,
      w: 9,
      top: zn.y + 9,
      faces: 'l',
      rows: 3,
      roof: 'flat',
    });
    b.decor('box', [zn.x - 9, zn.y + 11.4, (z0 + zn.z) / 2], [7, 3.6, 10], 'alt');
    b.decor('box', [zn.x - 9, zn.y + 13.4, (z0 + zn.z) / 2], [7.6, 0.4, 10.6], 'dark');
    for (let k = 0; k < 3; k++) wallLantern(zn, zn.x - 4.45, zn.y - 4 + k * 2.4, z0 + 9 + k * 6, 1);
  }
  lane(zn, 6, 8);

  // ===== C. Onto the aqueduct ====================================================================
  const aq0 = zn.z;
  aqueductPiers(zn, () => {
    // the channel: run the water
    {
      const z0 = zn.z;
      channel(zn, 30, {
        cp: true,
        debris: [
          { at: 15, kind: 'j' },
          { at: 24, kind: 's' },
        ],
      });
      b.prompt([zn.x, zn.y + 1.5, z0 + 8], [AQ.iw, 4, 8], 'sprint', 'The channel is shallow: run it');
      lamps(zn, z0, 30);
    }
    // the floor has gone: run the wall across
    {
      const z0 = zn.z;
      b.prompt(
        [zn.x, zn.y + 1.5, z0 + 6],
        [AQ.iw, 4, 6],
        'jump',
        'The floor is gone: jump at the wall and run it',
      );
      channel(zn, 36, { cp: true, gone: { at: 14, len: 11, side: 1 } });
    }
    // the first slide, and the broken span below it
    b.prompt(
      [zn.x, zn.y + 1.5, zn.z + 6],
      [AQ.iw, 4, 6],
      'slide',
      'Slide the water down: the current carries you',
    );
    cascade(zn, 6, 24, { leap: { gap: 7, drop: 2.5 } });
    // the first sluice: a long rest between bursts
    {
      const z0 = zn.z;
      channel(zn, 34, { cp: true, surges: [{ at: 19, from: 1, rest: 3.4 }], line: false });
      zn.pt(0, 0, z0 + 11, 'g', 1.2);
      zn.pt(0, 0, z0 + 33);
      zn.comms({
        id: 'c1-03-surge',
        who: 'dess',
        at: { p: [zn.x, zn.y + 1.5, z0 + 5], s: [AQ.iw, 4, 4] },
        text: 'The sluices are failing. When one glows, it is about to burst. Wait, then run.',
      });
    }
  });

  // ===== D. The fallen sluice house: down to the gantry, past the statues, back up a pier ===========
  const deck = zn.y;
  {
    const z0 = zn.z;
    aqueductPiers(zn, () => {
      channel(zn, 14, { cp: true, breaches: [{ side: -1, at: 10, w: 4 }], line: false });
      channel(zn, 58, { breaches: [{ side: -1, at: 52, w: 4.4 }], line: false });
    });
    // the sluice house fell across the channel: a heap of its stones too high to climb
    for (const [zz, h, w] of [
      [z0 + 26, 4.6, AQ.iw - 0.1],
      [z0 + 31, 5.2, AQ.iw - 0.3],
      [z0 + 36, 4.2, AQ.iw - 0.2],
    ] as const)
      zn.noSupport.add(b.solid({ p: [zn.x, deck + h / 2, zz], s: [w, h, 4.6], mat: 'base' }));
    b.decor('box', [zn.x + 1, deck + 5.5, z0 + 30], [4.5, 1.2, 3], 'alt', { r: [0.2, 0.4, 0.1] });
    b.decor('box', [zn.x - 1.4, deck + 4.9, z0 + 35], [3, 0.4, 5], 'dark', { r: [0.1, 0, 0.3] });
    // the gantry along the right side, a work platform on it, the steps up the far pier
    const gz0 = z0 + 6,
      gz1 = z0 + 52;
    const g = gantry(zn, { side: -1, z0: gz0, z1: gz1, deckTop: deck, wide: 3 });
    pierSteps(zn, -1, gz1, deck);
    // crates and tools on the platform, a winch, lamps
    for (const [dx, dz, k] of [
      [-1.2, 14, 'crate'],
      [-2.4, 15.2, 'crate'],
      [-3, 26, 'barrel'],
      [-0.6, 33, 'crate'],
      [-2.6, 40, 'barrel'],
    ] as const)
      b.breakable(k, g.x + dx + 1.5, g.y, z0 + dz, { yaw: dz * 0.2 });
    b.decor('box', [g.x - 2.2, g.y + 0.6, z0 + 21], [1.4, 1.2, 1.8], 'dark');
    b.decor('pillar', [g.x - 2.2, g.y + 1.4, z0 + 21], [0.9, 0.5, 0.9], 'alt', { r: [Math.PI / 2, 0, 0] });
    // the fight: two statues on the platform, asleep until the runner is close
    const fx = g.x;
    zn.fight({
      id: FIGHT,
      floors: [g.floor],
      trigger: { p: [fx, g.y + 1.5, z0 + 13], s: [g.w, 4, 3] },
      waves: [
        {
          spawns: [
            { kind: 'stalker', p: [fx - 1.2, g.y, z0 + 24], yaw: 0, asleep: true, wake: 9 },
            { kind: 'stalker', p: [fx + 1.4, g.y, z0 + 31], yaw: 0, asleep: true, wake: 9 },
            { kind: 'stalker', p: [fx + 0.4, g.y, z0 + 41], yaw: 0, asleep: true, wake: 12 },
          ],
        },
      ],
      obstacles: [{ p: [g.x - 2.2, g.y + 0.6, z0 + 21], s: [1.4, 1.2, 1.8] }],
    });
    zn.comms({
      id: 'c1-03-gantry',
      who: 'dess',
      on: `fight:${FIGHT}:start`,
      text: 'Statues on the gantry, three of them. Mind the edge: it is a long way down.',
    });
    // the line: through the breach, down onto the gantry, along it, up the pier, in by the far breach
    zn.at(zn.x - 1.6, deck, z0 + 8, undefined, 1.2);
    zn.at(zn.x - 2.6, deck, z0 + 10, undefined, 0.9);
    zn.at(zn.x - DECK_W / 2 - 1.4, deck, z0 + 10.2, undefined, 0.9);
    zn.at(g.x, g.y, z0 + 12, undefined, 1.4);
    zn.checkpoint(z0 + 14, g.x - zn.x, g.y, [g.w, 5, 3]);
    zn.at(g.x, g.y, z0 + 30, undefined, 1.6);
    const sx = zn.x - GANTRY.off;
    zn.at(sx, g.y, gz1 - 8, undefined, 1.2);
    for (let k = 0; k < 3; k++) {
      zn.at(sx, g.y + k * 2, gz1 + k * 5 - 2.7, 'j', 0.6);
      zn.at(sx, g.y + (k + 1) * 2, gz1 + k * 5 + 2.2, undefined, 1.1);
    }
    zn.at(sx + 1.4, deck, z0 + 66, undefined, 1);
    zn.at(zn.x - 1.2, deck, z0 + 66.4, undefined, 1);
    zn.z = z0 + 72;
    zn.y = deck;
    zn.pt(0, 0, z0 + 71);
  }

  // ===== E. A span that crumbles behind you, a pair of surges, the slide to the pier house ===========
  aqueductPiers(zn, () => {
    crumbling(zn, 5);
    {
      const z0 = zn.z;
      channel(zn, 40, {
        cp: true,
        surges: [
          { at: 14, from: -1, rest: 2.6 },
          { at: 29, from: 1, rest: 2.6, phase: 1.3 },
        ],
        line: false,
      });
      zn.pt(0, 0, z0 + 6, 'g', 1.2);
      zn.pt(0, 0, z0 + 21, 'g', 1.2);
      zn.pt(0, 0, z0 + 39);
    }
    cascade(zn, 4, 18);
    {
      const z0 = zn.z;
      channel(zn, 16, { cp: true });
      lamps(zn, z0, 16);
    }
  });
  zn.goal({
    id: 'c1-03-a-span',
    kind: 'reach',
    label: 'Reach the upper sluice before the spans fall',
    p: [zn.x, zn.y + 1.5, zn.z - 4],
    s: [AQ.iw, 4, 4],
  });
  pierHouse(zn);

  // ===== the valley, the city's hill behind, the first pier houses ahead ===========================
  hillTown(zn, -60, 60, -110, -8, -1.4, { tower: true });
  hillTown(zn, -70, -14, -8, aq0 - 4, -1.4);
  hillTown(zn, 14, 80, -8, aq0 - 10, -1.4);
  valley(zn, aq0, zn.z + 60, { river: aq0 + 200 });
  zn.dressing = { density: 0, kerbs: true, flora: 0.6 };
  return zn.close({ w: 5.4 });
}

/** Lamps on the channel's copings every few metres (the tram's masts' cousins), and their posts. */
export function lamps(zn: Zone, z0: number, len: number) {
  const b = zn.b,
    y = zn.y;
  for (let z = z0 + 4, k = 0; z < z0 + len - 2; z += 12, k++) {
    const side = k % 2 ? 1 : -1;
    const wx = zn.x + side * (AQ.iw / 2 + AQ.wt / 2);
    b.decor('box', [wx, y + AQ.wh + 1.3, z], [0.16, 2.4, 0.16], 'dark');
    b.decor('box', [wx - side * 0.45, y + AQ.wh + 2.5, z], [1, 0.08, 0.08], 'dark');
    b.decor('box', [wx - side * 0.85, y + AQ.wh + 2.15, z], [0.3, 0.45, 0.3], 'accent', { glow: 0.85 });
  }
}

/** The pier house at the zone's end: a stone lodge astride the channel, its arch the way on. */
export function pierHouse(zn: Zone) {
  const b = zn.b,
    x = zn.x,
    y = zn.y,
    z = zn.z;
  for (const side of [-1, 1]) {
    b.decor('box', [x + side * (DECK_W / 2 + 1.2), y + 4, z - 2], [2.4, 8, 6], 'base');
    b.decor('box', [x + side * (DECK_W / 2 + 1.2), y + 8.4, z - 2], [2.8, 0.8, 6.4], 'dark');
  }
  b.decor('box', [x, y + 9.2, z - 2], [DECK_W + 5.4, 1.6, 6.4], 'base');
  b.decor('shard', [x, y + 10, z - 2], [7, 3.2, 5], 'alt', { r: [0, Math.PI / 4, 0] });
}

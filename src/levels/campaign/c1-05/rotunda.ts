/**
 * 1-5 MARKET OF ECHOES — zone 3: the rotunda.
 *
 * The bazaar's crossing: the domed rotunda in the middle of the Lantern Square, its colonnade round
 * it, its glass lantern on top. The fifth anchor stands before the square's far gate; the Still
 * hold the square with everything they have left, and keep sending more. The level's shard is in
 * the rotunda's lantern: up an awning onto the rotunda's roof, up its tiers to the lantern.
 */
import { arena } from '../../kit/arena';
import {
  anchor,
  bazaarLane,
  blastBarrel,
  bounceAwning,
  frozenHolder,
  prop,
  propGroups,
} from '../../kit/bazaar';
import { arcadeFront, tileRoof } from '../../kit/halcyon';
import { lane } from '../../kit/joins';
import { descent } from '../../kit/shaft';
import { giantSteps } from '../../kit/traverse';
import { Zone } from '../../kit/zone';
import type { LevelData } from '../../types';
import { GROUND, marketWalls } from './lanes';

const SQ = 'c1-05-lantern';

export function build(): LevelData {
  const zn = new Zone({ id: 'c1-05-c', seed: 1503, ground: GROUND });
  const b = zn.b;

  zn.comms({
    id: 'c1-05-last',
    who: 'dess',
    on: 'zone:start',
    text: 'One anchor left, in the Lantern Square. Then this whole hill can breathe again.',
  });
  zn.z -= 6;
  lanternRow(zn); // length:
  {
    // up over the awnings first: the Lantern Square is walled; the roofs are the way round to its gate
    const z0 = zn.z;
    const lane = bazaarLane(zn, 44, {
      cp: true,
      stalls: [
        [5, -1],
        [18, 1],
        [30, -1],
        [39, 1],
      ],
      bounces: [[9, 1]],
      planks: [26],
      washing: [14, 34],
      line: false,
    });
    const L = lane.L,
      R = lane.R;
    zn.at(zn.x + 1.2, zn.y, z0 + 5, undefined, 1);
    zn.at(zn.x + 1.8, zn.y, z0 + 7.2, 'j', 0.6);
    zn.at(L.roofX, L.roofTop, z0 + 12, undefined, 1.6);
    zn.at(L.roofX, L.roofTop, z0 + 24, undefined, 1.2);
    zn.at(L.roofX - 2, L.roofTop, z0 + 26, undefined, 1);
    zn.at(R.roofX + 2, R.roofTop, z0 + 26, undefined, 1);
    zn.at(R.roofX, R.roofTop, z0 + 30, undefined, 1.2);
    zn.at(R.roofX, R.roofTop, z0 + 41, undefined, 1.2);
    // the shard route stays up: along the square's wall, over the plank to the rotunda's roof
    const az = z0 + 44 + 1 + 21;
    zn.alternative(
      [
        [-3.6, R.roofTop, z0 + 43.4, undefined, 1],
        [-3.6, R.roofTop, z0 + 44.5, undefined, 0.8],
        [-3.6, R.roofTop, az - 9, undefined, 1],
        [-2.5, R.roofTop, az - 3.5, undefined, 1],
        [1.5, R.roofTop, az + 2, undefined, 0.8],
        [3.2, R.roofTop, az - 2, undefined, 1],
        [4, zn.y, az - 9, undefined, 1.6],
      ],
      () => zn.at(zn.x - 1, zn.y, z0 + 46.5, undefined, 1.6),
    );
  }

  // ===== the Lantern Square, the rotunda in its middle =============================================
  const RW = 10, // the rotunda's drum (a solid block: the square's cover, the shard's climb)
    RH = 6;
  const door = zn.course.bot.length;
  const a = arena(zn, {
    fight: SQ,
    w: 40,
    d: 42,
    wallH: 6,
    exitW: 3.4,
    cover: [
      { x: 0, z: 0, w: RW, d: RW, h: RH, mat: 'base' },
      { x: -13, z: -10, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
      { x: 13, z: -6, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
      { x: -12, z: 11, w: 1.2, d: 3, h: 1.1, mat: 'dark' },
      { x: 12, z: 12, w: 3, d: 1.2, h: 1.1, mat: 'dark' },
    ],
    waves: [
      {
        spawns: [
          { kind: 'bulwark', x: 0, z: 12, asleep: true, wake: 8 },
          { kind: 'stalker', x: -10, z: 4, asleep: true, wake: 7 },
          { kind: 'stalker', x: 10, z: 4, asleep: true, wake: 7 },
          { kind: 'stalker', x: -7, z: 15, asleep: true, wake: 7 },
        ],
      },
      {
        when: 1,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', x: -15, z: 15 },
          { kind: 'stalker', x: 15, z: 15 },
          { kind: 'bulwark', x: 8, z: 15 },
        ],
      },
      {
        when: 1,
        delay: 3,
        spawns: [
          { kind: 'stalker', x: -14, z: -2 },
          { kind: 'stalker', x: 14, z: -2 },
        ],
      },
      {
        // length: and still they come, off the colonnade's roof
        when: 0,
        delay: 3,
        spawns: [
          { kind: 'bulwark', x: -8, z: -14 },
          { kind: 'stalker', x: 9, z: -14 },
          { kind: 'stalker', x: 0, z: 17 },
        ],
      },
    ],
    line: [
      [-9, -15],
      [-10, 0, undefined, 1.4],
      [-5, 13, undefined, 1.2],
      [0, 19.8, undefined, 0.6],
    ],
  });
  // both routes come into the square over its wall, not by its door: the arena's waypoint in the
  // door would send the runner back out into the lane and then diagonally through the doorway,
  // where a faster runner (Evolve's speed carried from earlier zones) catches the door jamb
  zn.course.bot.splice(door, 1);
  // the anchor stands in the mouth of the way out, its pocket of still air reaching back into the square
  anchor(zn, 'c1-05-anchor-5', a.x, a.y, a.z + 42 / 2 + 1 + 2.6, [12, 4, 12]);
  (a.fight.traps ??= []).push(
    blastBarrel(zn, a.x - 17, a.y, a.z - 4),
    blastBarrel(zn, a.x + 17, a.y, a.z + 6),
    blastBarrel(zn, a.x + 6, a.y, a.z + 15),
  );
  marketWalls(zn, a.x, a.y, a.z, 40, 42);
  zn.comms({
    id: 'c1-05-lantern-fight',
    who: 'dess',
    on: `fight:${SQ}:start`,
    text: 'That is all of them. And they keep coming. Break that anchor, Kite.',
  });

  // the plank from the square's near wall to the rotunda's roof (the roofs' way to the lantern)
  zn.noSupport.add(
    b.solid({
      p: [a.x - 3.6, a.y + RH - 0.15, (a.z0 + a.z - RW / 2) / 2],
      s: [1.4, 0.3, a.z - RW / 2 - a.z0],
      mat: 'dark',
    }),
  );
  // the rotunda: a colonnade round its drum, the dome, and the glass lantern on top (the shard)
  const top = a.y + RH;
  for (const e of [-1, 1]) {
    arcadeFront(zn, a.x + e * (RW / 2 + 1.6), a.z - RW / 2 - 1.6, a.z + RW / 2 + 1.6, a.y, RH - 0.4, 3.2);
    zn.b.decor('box', [a.x, a.y + RH - 0.2, a.z + e * (RW / 2 + 1.6)], [RW + 4, 0.4, 0.8], 'dark');
  }
  // the lantern: glass panes on slim posts on the drum's roof, its little dome, the shard inside
  const ly = top;
  b.decor('box', [a.x + 1.5, ly + 0.15, a.z + 2], [4.2, 0.3, 4.2], 'base');
  for (const [dx, dz] of [
    [-1.9, -1.9],
    [1.9, -1.9],
    [-1.9, 1.9],
    [1.9, 1.9],
  ])
    b.decor('box', [a.x + 1.5 + dx, ly + 1.4, a.z + 2 + dz], [0.16, 2.8, 0.16], 'dark');
  for (const [dx, dz, w, d] of [
    [0, -1.95, 3.6, 0.05],
    [0, 1.95, 3.6, 0.05],
    [-1.95, 0, 0.05, 3.6],
  ])
    b.decor('box', [a.x + 1.5 + dx, ly + 1.4, a.z + 2 + dz], [w, 2.4, d], 'glass', { glow: 0.3 });
  b.decor('orb', [a.x + 1.5, ly + 3, a.z + 2], [4.6, 2, 4.6], 'glass', { glow: 0.2 });
  b.decor('box', [a.x + 1.5, ly + 4.3, a.z + 2], [0.2, 1, 0.2], 'accent', { glow: 0.9 });
  zn.shard(a.x + 1.5, ly + 1.2, a.z + 2);
  zn.secret('c1-05-lantern', [a.x + 1.5, ly + 1.4, a.z + 2], [3.4, 2.6, 3.4]);
  tileRoof(zn, a.x - 2.6, top, a.z - 2.6, 4.6, 4.6, 'x');
  // the awning on the drum's west face that throws you up onto its roof
  bounceAwning(zn, a.x - RW / 2, a.y, a.z + 1, 1, top);
  zn.comms({
    id: 'c1-05-shard',
    who: 'dess',
    on: 'shard',
    text: 'In the lantern, of all places. They are always somewhere high or hidden. Like someone chose.',
  });

  for (let k = 0; k < 10; k++)
    prop(zn, k % 3 ? 'urn' : 'barrel', a.x + (k % 2 ? 18.6 : -18.6), a.y, a.z - 16 + k * 3.6, { scale: 0.9 });

  // ===== out of the square: the gate to the upper market ================================================
  bazaarLane(zn, 18, {
    cp: true,
    stalls: [
      [8, -1],
      [14, 1],
    ],
    washing: [11],
  });
  // length: the gate to the upper market is still shut: up the gatehouse's buttress steps, along the
  // top of the gate (the whole market below, breathing again), and down the far tower
  giantSteps(zn, 3, { w: 8, depth: 5 });
  {
    const z0 = zn.z;
    lane(zn, 16, 6, { mat: 'alt' });
    for (const sx of [-1, 1]) {
      b.decor('box', [zn.x + sx * 2.8, zn.y + 0.55, z0 + 8], [0.4, 1.1, 16], 'base');
      for (let k = 0; k < 4; k++)
        b.decor('box', [zn.x + sx * 2.8, zn.y + 1.4, z0 + 2 + k * 4], [0.5, 0.6, 1.2], 'base');
    }
    b.decor('box', [zn.x, zn.y - 3.4, z0 + 8], [5.6, 6, 0.4], 'dark');
  }
  descent(zn, { ledges: 2, w: 10 });
  bazaarLane(zn, 10, { stalls: [[5, 1]] });
  zn.goal({
    id: 'c1-05-c-anchors',
    kind: 'destroy',
    tag: 'c1-05-anchor',
    count: 1,
    label: 'Destroy the last stasis anchor',
  });

  zn.dressing = { density: 0, kerbs: true };
  const d = zn.close({ w: 5 });
  propGroups(zn, d);
  return d;
}

/**
 * length: the Lantern Makers' Row, the way into the square: the last street the anchor holds. Its
 * air is stopped in pockets, its lantern makers frozen at their benches (free them if you like),
 * and the Still posted in it wake as Kite comes through, more of them dropping from the roofs.
 */
function lanternRow(zn: Zone) {
  const b = zn.b;
  const z0 = zn.z;
  const lane = bazaarLane(zn, 40, {
    cp: true,
    stalls: [
      [6, 1],
      [17, -1],
      [29, 1],
    ],
    washing: [10, 24, 35],
  });
  const y = lane.y;
  for (const dz of [12, 30])
    b.entity({
      type: 'gravity',
      p: [zn.x, y + 2, z0 + dz],
      s: [6, 4, 6],
      scale: 0.75,
      slow: 3.6,
      until: 'c1-05-anchor-5',
    });
  frozenHolder(zn, 'c1-05-c-frozen-1', zn.x + 1.8, y, z0 + 13, 1.2);
  frozenHolder(zn, 'c1-05-c-frozen-2', zn.x - 1.9, y, z0 + 31, -2.1);
  // lanterns hung in rows over the lane, unlit, stopped mid-swing
  for (let k = 0; k < 6; k++) {
    const zz = z0 + 5 + k * 6;
    b.decor('box', [zn.x, y + 4.9, zz], [6, 0.05, 0.05], 'dark');
    for (const dx of [-1.5, 0, 1.5])
      b.decor('orb', [zn.x + dx, y + 4.3, zz + 0.2], [0.5, 0.7, 0.5], 'glass', {
        glow: 0.15,
        r: [0.3, 0, 0.2],
      });
  }
  zn.fight({
    id: 'c1-05-row',
    floors: [
      {
        id: 'row',
        y,
        poly: [
          [zn.x - 2.6, z0 + 1],
          [zn.x + 2.6, z0 + 1],
          [zn.x + 2.6, z0 + 39],
          [zn.x - 2.6, z0 + 39],
        ],
      },
    ],
    trigger: { p: [zn.x, y + 2, z0 + 15], s: [6, 4, 3] },
    waves: [
      {
        spawns: [
          { kind: 'stalker', p: [zn.x - 1, y, z0 + 21], yaw: 0, asleep: true, wake: 8 },
          { kind: 'bulwark', p: [zn.x + 1, y, z0 + 26], yaw: 0, asleep: true, wake: 9 },
        ],
      },
      {
        when: 1,
        delay: 2.5,
        spawns: [
          { kind: 'stalker', p: [zn.x - 1.5, y, z0 + 34], yaw: 0 },
          { kind: 'stalker', p: [zn.x + 1.5, y, z0 + 36], yaw: 0 },
          { kind: 'stalker', p: [zn.x, y, z0 + 8], yaw: Math.PI, from: 'hard' },
        ],
      },
    ],
  });
}

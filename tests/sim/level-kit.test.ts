/**
 * The level kit (src/levels/kit): every piece builds standing, non-overlapping geometry, is
 * deterministic, and can be played through by the campaign autopilot.
 */
import { describe, expect, test } from 'vitest';
import { arena, trapDrop, trapTopple } from '../../src/levels/kit/arena';
import { hop, lane, flight, shift } from '../../src/levels/kit/joins';
import { rooms } from '../../src/levels/kit/rooms';
import { canyon, descent, shaft } from '../../src/levels/kit/shaft';
import { floating, overlapping } from '../../src/levels/kit/supports';
import { Zone } from '../../src/levels/kit/zone';
import type { LevelData } from '../../src/levels/types';
import { runZoneData } from './campaign-run';

const GROUND = -18;
const zone = (id: string) => new Zone({ id, seed: 5, ground: GROUND });

function standing(d: LevelData) {
  const fl = floating(d, GROUND);
  expect(
    fl.map((f) => `solid ${f.index} at [${f.solid.p.map((v) => v.toFixed(1))}] size [${f.solid.s}]`),
  ).toEqual([]);
  const ov = overlapping(d);
  expect(
    ov.map(
      (o) =>
        `${o.why}: [${d.solids[o.a].p.map((v) => v.toFixed(2))}] [${d.solids[o.a].s}] / [${d.solids[o.b].p.map((v) => v.toFixed(2))}] [${d.solids[o.b].s}]`,
    ),
  ).toEqual([]);
}

async function plays(d: LevelData, route: 'main' | 'shard' = 'main') {
  const r = await runZoneData(d, route, 120, true);
  if (!r.finished || r.deaths) console.log(r.log.join('\n'));
  expect(r.finished).toBe(true);
  expect(r.deaths).toBe(0);
  return r;
}

const builders: Record<string, () => LevelData> = {
  arena: () => {
    const zn = zone('k-arena');
    lane(zn, 14);
    const a = arena(zn, {
      fight: 'k-fight',
      w: 26,
      d: 30,
      exitGate: 'goals-done',
      cover: [
        { x: -6, z: -4, w: 4, d: 1.2, h: 1.4 },
        { x: 6, z: 5, w: 1.6, d: 1.6, h: 2.2 },
      ],
      raised: [{ id: 'dais', x: -8, z: 9, w: 7, d: 6, h: 1.5, steps: 's' }],
      waves: [
        {
          spawns: [
            { kind: 'stalker', x: -4, z: 6 },
            { kind: 'stalker', x: 5, z: 8 },
          ],
        },
        { spawns: [{ kind: 'stalker', x: -8, z: 9, on: 'dais' }], when: 0, delay: 1 },
      ],
      line: [
        [1.5, -8],
        [1.5, 9],
      ],
    });
    trapDrop(zn, a, { id: 'lamp', x: 0, z: 2, tie: [11.5, -2] });
    trapTopple(zn, a, { id: 'col', x: 7, z: -8, fall: 'r' });
    zn.goal({ id: 'k-clear', kind: 'clear', fight: 'k-fight', label: 'Clear the court' });
    lane(zn, 12);
    return zn.close();
  },
  rooms: () => {
    const zn = zone('k-rooms');
    lane(zn, 10);
    const z0 = zn.z;
    const rs = rooms(zn, {
      rooms: [
        { id: 'hall', x: 0, z: 10.5, w: 8, d: 20, roof: false },
        { id: 'side', x: 10, z: 8.5, w: 10, d: 8 },
        { id: 'loft', x: 0, z: 10.5, w: 8, d: 20, y: 4.5, roof: false, hole: { x: 2, z: -5, w: 3, d: 7 } },
      ],
      doors: [
        { room: 'hall', side: 's', w: 4, h: 3.4 },
        { room: 'hall', side: 'n', w: 4, h: 3.4 },
      ],
      connect: [{ a: 'hall', b: 'side', side: 'l', at: -2, kind: 'cracked' }],
    });
    const hall = rs.room('hall'),
      side = rs.room('side');
    zn.at(...hall.at(0, -8));
    zn.detour(
      [...hall.at(1.5, -2), 'x', 1],
      [...side.at(-2, 0), 'nx', 1.4],
      [...side.at(2, 0)],
      [...side.at(-2, 0), undefined, 1.4],
      [...hall.at(0, 0), undefined, 1.4],
    );
    zn.shard(...side.at(2, 0, 1));
    zn.at(...hall.at(0, 8));
    zn.z = z0 + 0.5 + 20 + 0.5;
    lane(zn, 10);
    return zn.close();
  },
  shaft: () => {
    const zn = zone('k-shaft');
    lane(zn, 12);
    shaft(zn, { ledges: 5 });
    lane(zn, 8);
    descent(zn, { ledges: 4 });
    lane(zn, 8);
    return zn.close();
  },
  lift: () => {
    const zn = zone('k-lift');
    lane(zn, 12);
    shaft(zn, { mode: 'lift', height: 10 });
    lane(zn, 8);
    return zn.close();
  },
  canyon: () => {
    const zn = zone('k-canyon');
    lane(zn, 14);
    canyon(zn, 4);
    lane(zn, 8);
    return zn.close();
  },
  corners: () => {
    const zn = zone('k-corners');
    lane(zn, 16);
    zn.corner(1);
    lane(zn, 14);
    hop(zn);
    zn.corner(-1);
    flight(zn, 1.8);
    shift(zn, 4);
    zn.course.gaps(3);
    zn.course.stairs(3);
    lane(zn, 8);
    return zn.close();
  },
};

describe.each(Object.keys(builders))('kit piece: %s', (name) => {
  test('stands on the ground with no overlapping colliders', () => standing(builders[name]()));
  test('is deterministic', () => {
    expect(JSON.stringify(builders[name]())).toBe(JSON.stringify(builders[name]()));
  });
  test('the autopilot plays through it', async () => {
    await plays(builders[name]());
  });
});

test('arena: the fight, its floors and traps are written to the contract, and the gate waits for the goal', async () => {
  const d = builders.arena();
  const f = d.campaign!.fights![0];
  expect(f.id).toBe('k-fight');
  expect(f.floors.map((x) => x.id)).toEqual(['court', 'dais']);
  expect(f.links).toHaveLength(2);
  expect(f.waves.map((w) => w.spawns.length)).toEqual([2, 1]);
  expect(f.waves[1].spawns[0].p[1]).toBeCloseTo(1.5);
  expect(f.barriers).toHaveLength(2);
  expect(f.traps!.map((t) => t.kind)).toEqual(['drop', 'topple']);
  expect(f.obstacles!.length).toBe(3);
  // every floor is convex and wound the same way (counter-clockwise seen from above)
  for (const fl of f.floors) {
    let area = 0;
    for (let i = 0; i < fl.poly.length; i++) {
      const a = fl.poly[i],
        b = fl.poly[(i + 1) % fl.poly.length];
      area += a[0] * b[1] - b[0] * a[1];
    }
    expect(area).toBeLessThan(0);
  }
  const r = await plays(d);
  expect(r.zone.goalsDone).toBe(true);
  expect(r.zone.signalled).toContain('goals-done');
});

test('rooms: the shard route cuts the cracked wall, takes the shard and still reaches the exit', async () => {
  const d = builders.rooms();
  expect(d.campaign!.shardRoute!.length).toBeGreaterThan(d.bot.length);
  const main = await plays(d);
  expect(main.zone.shard).toBe(false);
  const r = await plays(d, 'shard');
  expect(r.zone.shard).toBe(true);
});

test('corners turn the line: what follows lies along the new heading', () => {
  const d = builders.corners();
  const xs = d.bot.map((p) => p.p[0]),
    zs = d.bot.map((p) => p.p[2]);
  // a left corner then a right one: the line ends well to the left (+X) and further along +Z
  expect(Math.max(...xs)).toBeGreaterThan(20);
  expect(zs[zs.length - 1]).toBeGreaterThan(60);
  expect(d.turns).toBeUndefined();
  expect(d.finish.p[0]).toBeGreaterThan(20);
});

/**
 * A fight's floors: convex polygons enemies are confined to, portals between floors that meet,
 * jump links, routes across them, and the flyers' box.
 */
import { describe, expect, it } from 'vitest';
import type { FightDef } from '../../src/campaign/contract';
import { Arena } from '../../src/combat/Arena';

const rect = (x0: number, z0: number, x1: number, z1: number): [number, number][] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
const fight = (floors: FightDef['floors'], more: Partial<FightDef> = {}): FightDef => ({
  id: 'f',
  floors,
  waves: [],
  ...more,
});
const out = { x: 0, z: 0, hit: false };

describe('Arena floors', () => {
  it('measures depth inside a polygon whichever way it is wound', () => {
    for (const poly of [rect(0, 0, 10, 6), rect(0, 0, 10, 6).reverse()]) {
      const a = new Arena(fight([{ id: 'a', y: 0, poly }]));
      expect(a.depth(0, 5, 3)).toBeCloseTo(3);
      expect(a.depth(0, 1, 3)).toBeCloseTo(1);
      expect(a.depth(0, -2, 3)).toBeCloseTo(-2);
      expect(a.depth(0, 5, 7)).toBeCloseTo(-1);
    }
  });

  it('clamps a point to the nearest place inside, a margin from the edges', () => {
    const a = new Arena(fight([{ id: 'a', y: 0, poly: rect(0, 0, 10, 6) }]));
    a.clamp(0, 14, 3, 0.5, out);
    expect(out.x).toBeCloseTo(9.5);
    expect(out.z).toBeCloseTo(3);
    a.clamp(0, -3, -3, 0.5, out);
    expect(out.x).toBeCloseTo(0.5);
    expect(out.z).toBeCloseTo(0.5);
    a.clamp(0, 4, 2, 0.5, out);
    expect([out.x, out.z]).toEqual([4, 2]);
    // a triangle: the result is inside by the margin on every edge
    const t = new Arena(
      fight([
        {
          id: 't',
          y: 0,
          poly: [
            [0, 0],
            [8, 0],
            [4, 7],
          ],
        },
      ]),
    );
    t.clamp(0, 4, 20, 0.4, out);
    expect(t.depth(0, out.x, out.z)).toBeGreaterThan(0.38);
    expect(out.z).toBeGreaterThan(5);
  });

  it('locates the floor under a point, preferring the one at its height', () => {
    const a = new Arena(
      fight([
        { id: 'low', y: 0, poly: rect(0, 0, 10, 10) },
        { id: 'high', y: 4, poly: rect(2, 2, 8, 8) },
        { id: 'far', y: 0, poly: rect(30, 0, 40, 10) },
      ]),
    );
    expect(a.locate(5, 0.1, 5)).toBe(0);
    expect(a.locate(5, 4.1, 5)).toBe(1);
    expect(a.locate(5, 5.5, 5)).toBe(1); // jumping above the upper floor
    expect(a.locate(1, 2, 1)).toBe(0); // only the lower floor is under this point
    expect(a.locate(35, 0, 5)).toBe(2);
    expect(a.locate(27, 0, 5)).toBe(2); // outside all: the nearest
    expect(new Arena(fight([])).locate(0, 0, 0)).toBe(-1);
  });

  it('joins floors that overlap or merely touch at one height, and not floors apart or at other heights', () => {
    const a = new Arena(
      fight([
        { id: 'a', y: 0, poly: rect(0, 0, 10, 10) },
        { id: 'b', y: 0, poly: rect(8, 0, 20, 10) }, // overlaps a
        { id: 'c', y: 0.3, poly: rect(20, 0, 30, 10) }, // shares an edge with b, a small step up
        { id: 'd', y: 0, poly: rect(34, 0, 40, 10) }, // a gap
        { id: 'e', y: 3, poly: rect(0, 0, 10, 10) }, // over a
      ]),
    );
    const walks = (i: number) => a.edges[i].filter((e) => !e.jump).map((e) => e.to);
    expect(walks(0)).toEqual([1]);
    expect(walks(1).sort()).toEqual([0, 2]);
    expect(walks(2)).toEqual([1]);
    expect(walks(3)).toEqual([]);
    expect(walks(4)).toEqual([]);
    // the portal between a and b lies in their overlap
    const p = a.edges[0][0];
    expect(p.ax).toBeGreaterThan(8);
    expect(p.ax).toBeLessThan(10.4);
    expect(p.r).toBeGreaterThanOrEqual(0.7);
  });

  it('routes across portals and jump links, and knows when there is no way', () => {
    const a = new Arena(
      fight(
        [
          { id: 'a', y: 0, poly: rect(0, 0, 10, 10) },
          { id: 'b', y: 0, poly: rect(10, 0, 20, 10) },
          { id: 'c', y: 3, poly: rect(24, 0, 34, 10) },
          { id: 'island', y: 0, poly: rect(60, 0, 70, 10) },
        ],
        { links: [{ from: 'b', to: 'c', a: [19, 0, 5], b: [25, 3, 5] }] },
      ),
    );
    expect(a.route(0, 0)).toBeNull();
    expect(a.route(0, 1)!.to).toBe(1);
    // a to c: first through the portal to b, then the jump
    const first = a.route(0, 2)!;
    expect(first.to).toBe(1);
    expect(first.jump).toBe(false);
    const second = a.route(1, 2)!;
    expect(second.jump).toBe(true);
    expect([second.ax, second.ay, second.az, second.bx, second.by, second.bz]).toEqual([19, 0, 5, 25, 3, 5]);
    // links are one way, and the island cannot be reached at all
    expect(a.route(2, 0)).toBeNull();
    expect(a.route(0, 3)).toBeNull();
  });

  it('confines a body to its floor, lets it through a portal, and hands it to the next floor', () => {
    const a = new Arena(
      fight([
        { id: 'a', y: 0, poly: rect(0, 0, 10, 10) },
        { id: 'b', y: 0, poly: rect(10, 0, 20, 10) },
      ]),
    );
    // inside: untouched
    expect(a.confine(0, 5, 5, 0.4, out)).toBe(0);
    expect(out.hit).toBe(false);
    // over an outer edge: pushed back in
    expect(a.confine(0, 5, -1, 0.4, out)).toBe(0);
    expect(out.hit).toBe(true);
    expect(out.z).toBeCloseTo(0.4);
    // at the shared edge, inside the portal: free, still on a
    const p = a.edges[0][0];
    expect(a.confine(0, p.ax + 0.3, p.az, 0.4, out)).toBe(0);
    expect(out.hit).toBe(false);
    // well onto b: b is its floor now
    expect(a.confine(0, 11, 5, 0.4, out)).toBe(1);
    expect(out.hit).toBe(false);
    // at the shared edge but far from the portal: held on its own floor
    expect(a.confine(0, 9.9, 0.5, 0.4, out)).toBe(0);
    expect(out.x).toBeCloseTo(9.6);
  });

  it('keeps flyers inside the air box', () => {
    const a = new Arena(
      fight([], {
        air: [
          [0, 2, 0],
          [10, 8, 10],
        ],
      }),
    );
    const p = { x: 12, y: 1, z: 5 };
    expect(a.confineAir(p, 0.5)).toBe(true);
    expect(p).toEqual({ x: 9.5, y: 2.5, z: 5 });
    expect(a.confineAir(p, 0.5)).toBe(false);
    expect(new Arena(fight([])).confineAir(p, 0.5)).toBe(false);
  });
});

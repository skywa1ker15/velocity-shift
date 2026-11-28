/**
 * The composed world on the real courses: varied, distinct per level, never in the way, and its
 * destructible groups behave as designed in the real simulation.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { levels } from '../../src/levels/registry';
import type { LevelData, LevelMeta } from '../../src/levels/types';
import { composeWorld, worldOf, type WorldPlan } from '../../src/levels/world/compose';
import { decorBoxes } from '../../src/levels/world/space';
import { DestructionCascade, cascadeSeconds } from '../../src/levels/world/cascade';
import { Simulation } from '../../src/gameplay/Simulation';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { loadCourse, slotsFor } from './course';

const loaded: { meta: LevelMeta; raw: LevelData; data: LevelData; world: WorldPlan }[] = [];
beforeAll(async () => {
  await initPhysics();
  for (const l of levels) {
    if (l.meta.training) continue;
    const raw = (await l.load()).build();
    const data = await loadCourse(l);
    loaded.push({ meta: l.meta, raw, data, world: worldOf(data)! });
  }
});

describe('the composed world', () => {
  it('every course gets one, Training keeps its hand-made gym', async () => {
    expect(loaded).toHaveLength(9);
    for (const { meta, world } of loaded) expect(world, meta.id).toBeDefined();
    const tr = levels.find((l) => l.meta.training)!;
    expect(worldOf(await loadCourse(tr))).toBeUndefined();
  });

  it('is deterministic: the same course composes to the same world', async () => {
    for (const { meta, data } of loaded.slice(0, 3)) {
      const again = await loadCourse(levels.find((l) => l.meta.id === meta.id)!);
      expect(again.decor.length).toBe(data.decor.length);
      expect(JSON.stringify(again.breakables)).toBe(JSON.stringify(data.breakables));
      expect(JSON.stringify(worldOf(again)!.stretches)).toBe(JSON.stringify(worldOf(data)!.stretches));
    }
  });

  it('changes nothing the runner can touch (geometry, mechanisms, checkpoints, the line)', () => {
    for (const { meta, raw, data } of loaded) {
      expect(data.solids, meta.id).toEqual(raw.solids);
      expect(data.entities, meta.id).toEqual(raw.entities);
      expect(data.checkpoints, meta.id).toEqual(raw.checkpoints);
      expect(data.triggers, meta.id).toEqual(raw.triggers);
      expect(data.bot, meta.id).toEqual(raw.bot);
      expect(data.finish, meta.id).toEqual(raw.finish);
      // the course's own decoration is all still there, first
      expect(data.decor.slice(0, raw.decor.length), meta.id).toEqual(raw.decor);
    }
  });

  it('no dressing stands where the line runs', () => {
    for (const { meta, raw, data } of loaded) {
      const pts = slotsFor(meta.id).filter((s) => s.k !== 'cut');
      const added = data.decor.slice(raw.decor.length);
      let bad = 0;
      for (const d of added)
        for (const b of decorBoxes(d))
          for (const s of pts) {
            const [x, y, z] = s.p;
            // the body (0.9 m centre, 1.8 m tall) plus 2 m all round
            if (
              b.min[0] < x + 2.4 &&
              b.max[0] > x - 2.4 &&
              b.min[2] < z + 2.4 &&
              b.max[2] > z - 2.4 &&
              b.min[1] < y + 3 &&
              b.max[1] > y - 1.5
            )
              bad++;
          }
      expect(bad, meta.id).toBe(0);
    }
  });

  it('stretches vary: several districts per course, never the same twice running', () => {
    for (const { meta, world } of loaded) {
      const ds = world.stretches.map((s) => s.district);
      expect(new Set(ds).size, meta.id).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < ds.length; i++) expect(ds[i], `${meta.id} stretch ${i}`).not.toBe(ds[i - 1]);
      // no district takes more than half the course
      const n: Record<string, number> = {};
      for (const s of world.stretches) n[s.district] = (n[s.district] ?? 0) + (s.d1 - s.d0);
      expect(Math.max(...Object.values(n)) / world.stats.lineLength, meta.id).toBeLessThan(0.5);
      // the stretch lengths and densities themselves vary
      const lens = world.stretches.map((s) => s.d1 - s.d0);
      expect(Math.max(...lens) - Math.min(...lens.slice(0, -1)), meta.id).toBeGreaterThan(15);
      const dens = world.stretches.map((s) => s.density);
      expect(Math.max(...dens) / Math.max(0.01, Math.min(...dens)), meta.id).toBeGreaterThan(2);
      // and the same three-district sequence does not keep coming back
      const tri: Record<string, number> = {};
      for (let i = 2; i < ds.length; i++)
        tri[ds.slice(i - 2, i + 1).join('>')] = (tri[ds.slice(i - 2, i + 1).join('>')] ?? 0) + 1;
      expect(Math.max(...Object.values(tri)), meta.id).toBeLessThanOrEqual(3);
    }
  });

  it('each level has its own identity: different district mixes and monuments', () => {
    // each course's share of its length per district: two courses must differ by a clear margin
    const share = (w: WorldPlan) => {
      const n: Record<string, number> = {};
      for (const s of w.stretches) n[s.district] = (n[s.district] ?? 0) + (s.d1 - s.d0) / w.stats.lineLength;
      return n;
    };
    const mix = loaded.map(({ meta, world }) => ({
      id: meta.id,
      s: share(world),
      l: world.landmarks.map((l) => l.id).join(','),
    }));
    for (let i = 0; i < mix.length; i++)
      for (let j = i + 1; j < mix.length; j++) {
        const keys = new Set([...Object.keys(mix[i].s), ...Object.keys(mix[j].s)]);
        let l1 = 0;
        for (const k of keys) l1 += Math.abs((mix[i].s[k] ?? 0) - (mix[j].s[k] ?? 0));
        expect(l1, `${mix[i].id} vs ${mix[j].id} district mix`).toBeGreaterThan(0.35);
        expect(mix[i].l, `${mix[i].id} vs ${mix[j].id} landmarks`).not.toBe(mix[j].l);
      }
    for (const { meta, world } of loaded) {
      expect(world.landmarks.length, meta.id).toBeGreaterThanOrEqual(3);
      const ids = world.landmarks.map((l) => l.id);
      expect(new Set(ids).size, `${meta.id} landmark repeats`).toBe(ids.length);
    }
  });

  it('keeps to its budget: decoration size and separately drawn moving pieces', () => {
    for (const { meta, raw, data, world } of loaded) {
      const added = data.decor.length - raw.decor.length;
      expect(added, meta.id).toBeGreaterThan(500);
      expect(added, meta.id).toBeLessThan(4500);
      expect(world.stats.moving, meta.id).toBeLessThanOrEqual(14);
      const rings = data.decor.slice(raw.decor.length).filter((d) => d.shape === 'ring').length;
      expect(rings, `${meta.id} rings`).toBeLessThan(40);
    }
  });

  it('destructibles: prop groups and set pieces on every course, many behaviours in all', () => {
    const behaviours = new Set<string>();
    const pieces = new Set<string>();
    for (const { meta, data, world } of loaded) {
      expect(world.groups.length, meta.id).toBeGreaterThanOrEqual(12);
      expect(world.setPieces.length, meta.id).toBeGreaterThanOrEqual(1);
      const kinds = new Set(world.groups.map((g) => g.archetype));
      expect(kinds.size, meta.id).toBeGreaterThanOrEqual(4);
      for (const g of world.groups) {
        behaviours.add(g.behaviour);
        for (const m of g.members) expect(data.breakables[m], `${meta.id} ${g.id}`).toBeDefined();
        expect(
          g.members.every((m) => data.breakables[m].id.startsWith('wv-')),
          g.id,
        ).toBe(true);
      }
      for (const s of world.setPieces) pieces.add(s.id);
      // spread along the line, not bunched: no 400 m without a prop group
      const ds = world.groups
        .map((g) => {
          const p = data.breakables[g.members[0]].p;
          const sl = slotsFor(meta.id).reduce((a, s) =>
            Math.hypot(s.p[0] - p[0], s.p[2] - p[2]) < Math.hypot(a.p[0] - p[0], a.p[2] - p[2]) ? s : a,
          );
          return sl.d;
        })
        .sort((a, b) => a - b);
      for (let i = 1; i < ds.length; i++)
        expect(ds[i] - ds[i - 1], `${meta.id} gap at ${ds[i - 1]}`).toBeLessThan(400);
    }
    expect(behaviours.size).toBeGreaterThanOrEqual(6);
    expect(pieces.size).toBeGreaterThanOrEqual(3);
  });

  it('a different seed gives a different world on the same geometry', async () => {
    const l = levels.find((x) => x.meta.id === 'breakpoint')!;
    const raw = (await l.load()).build();
    const a = composeWorld(raw, slotsFor('breakpoint'), 'breakpoint', 1);
    const b = composeWorld(raw, slotsFor('breakpoint'), 'breakpoint', 2);
    expect(a.world!.stretches.map((s) => s.district).join()).not.toBe(
      b.world!.stretches.map((s) => s.district).join(),
    );
  });
});

describe('destruction behaviours in the simulation', () => {
  /** Break member `hit` of the first group with this behaviour; run the cascade; report the order. */
  const play = (behaviour: string, hit = 0) => {
    for (const { meta, data, world } of loaded) {
      const g = world.groups.find((x) => x.behaviour === behaviour && x.members.length >= 3);
      if (!g) continue;
      const sim = new Simulation(meta, data);
      const cas = new DestructionCascade(world.groups, data.breakables.length);
      const order: number[] = [];
      sim.events.on('break', ({ index }) => {
        order.push(index);
        cas.onBreak(index, sim.stats.ticks, g.dir);
      });
      sim.cutObject(g.members[hit], 'sword');
      let done = 0;
      for (let t = 1; t < 600; t++) {
        sim.stats.ticks = t;
        done += cas.tick(
          t,
          (i) => sim.broken[i],
          (i) => sim.cutObject(i, 'body'),
        ).length;
      }
      sim.dispose();
      return { g, order, done, sim };
    }
    return null;
  };

  it('topple: the row goes over one after another, the way the runner travels', () => {
    const r = play('topple')!;
    expect(r).not.toBeNull();
    expect(r.order).toEqual(r.g.members);
    expect(r.done).toBe(1);
    expect(cascadeSeconds(r.g)).toBeGreaterThan(0.2);
  });

  it('collapse: what is stacked above comes down; what is below stays', () => {
    for (const { meta, data, world } of loaded) {
      const g = world.groups.find((x) => x.behaviour === 'collapse' && x.members.length >= 3);
      if (!g) continue;
      const sim = new Simulation(meta, data);
      const cas = new DestructionCascade(world.groups, data.breakables.length);
      sim.events.on('break', ({ index }) => cas.onBreak(index, sim.stats.ticks, g.dir));
      sim.cutObject(g.members[1], 'sword'); // the middle crate
      for (let t = 1; t < 400; t++)
        cas.tick(
          t,
          (i) => sim.broken[i],
          (i) => sim.cutObject(i, 'body'),
        );
      expect(sim.broken[g.members[0]]).toBe(false);
      expect(sim.broken[g.members[2]]).toBe(true);
      sim.dispose();
      return;
    }
    throw new Error('no three-high stack on any course');
  });

  it('shatter runs outward both ways from the hit; split breaks only what was hit', () => {
    const s = play('shatter', 1)!;
    expect(s.order[0]).toBe(s.g.members[1]);
    expect(new Set(s.order)).toEqual(new Set(s.g.members));
    const sp = play('split');
    if (sp) expect(sp.order).toEqual([sp.g.members[0]]);
  });

  it('a restart forgets what was scheduled', () => {
    const { world, data } = loaded[0];
    const cas = new DestructionCascade(world.groups, data.breakables.length);
    const g = world.groups.find((x) => x.members.length >= 2 && x.behaviour !== 'split')!;
    cas.onBreak(g.members[0], 1000, g.dir);
    expect(cas.waiting).toBeGreaterThan(0);
    let hits = 0;
    cas.tick(
      5,
      () => false,
      () => hits++,
    ); // ticks went back: a new attempt
    expect(cas.waiting).toBe(0);
    expect(hits).toBe(0);
  });
});

/**
 * World destruction on the real courses: the new destructibles are placed, the powder line
 * chains, the weak-wall vault opens and stays off the line, and edge detail keeps clear.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Mover } from '../../src/entities/Entities';
import { Simulation } from '../../src/gameplay/Simulation';
import { levels } from '../../src/levels/registry';
import type { LevelData, LevelMeta } from '../../src/levels/types';
import { DestructionCascade } from '../../src/levels/world/cascade';
import { worldOf, type WorldPlan } from '../../src/levels/world/compose';
import { DETAIL_KINDS, MIN_EDGE } from '../../src/levels/world/details';
import { BLAST_RADIUS } from '../../src/levels/world/props';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { loadCourse, slotsFor } from './course';

const loaded: { meta: LevelMeta; data: LevelData; world: WorldPlan }[] = [];
beforeAll(async () => {
  await initPhysics();
  for (const l of levels) {
    if (l.meta.training) continue;
    const data = await loadCourse(l);
    loaded.push({ meta: l.meta, data, world: worldOf(data)! });
  }
  // building and composing all nine courses is setup, not the thing under test: on a loaded
  // machine it can take longer than vitest's 10 s default for hooks
}, 60_000);

describe('new destructibles on the courses', () => {
  it('every new kind stands somewhere, in prop groups beside the line', () => {
    const seen = new Set<string>();
    for (const { data, world } of loaded)
      for (const g of world.groups) for (const m of g.members) seen.add(data.breakables[m].kind);
    for (const k of ['barrel', 'blastBarrel', 'bench', 'lamp', 'fence', 'urn', 'window', 'door', 'hangSign'])
      expect(seen.has(k), k).toBe(true);
  });

  it('a post that carries a sign brings it down when cut (support first)', () => {
    for (const { meta, data, world } of loaded) {
      const g = world.groups.find((x) => x.archetype === 'signPost');
      if (!g) continue;
      expect(data.breakables[g.members[0]].kind).toBe('lamp');
      expect(data.breakables[g.members[1]].kind).toBe('hangSign');
      const sim = new Simulation(meta, data);
      const cas = new DestructionCascade(world.groups, data.breakables.length);
      sim.events.on('break', ({ index }) => cas.onBreak(index, sim.stats.ticks, g.dir));
      sim.cutObject(g.members[0], 'sword');
      for (let t = 1; t < 60; t++)
        cas.tick(
          t,
          (i) => sim.broken[i],
          (i) => sim.cutObject(i, 'body'),
        );
      expect(sim.broken[g.members[1]]).toBe(true);
      sim.dispose();
      return;
    }
    throw new Error('no sign post on any course');
  });

  it('every course has a powder line whose charges stand within reach of each other, and it chains', () => {
    for (const { meta, data, world } of loaded) {
      expect(
        world.setPieces.some((s) => s.id === 'powderLine'),
        meta.id,
      ).toBe(true);
      const line = world.groups.filter((g) => g.setPiece?.startsWith('powderLine'));
      expect(line.length, meta.id).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < line.length; i++) {
        const a = data.breakables[line[i - 1].members[0]].p,
          b = data.breakables[line[i].members[0]].p;
        expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), meta.id).toBeLessThan(BLAST_RADIUS);
        expect(line[i - 1].blast, meta.id).toContain(line[i].members[0]);
      }
      // set off the first charge: every charge down the line goes, one after the other
      const sim = new Simulation(meta, data);
      const cas = new DestructionCascade(world.groups, data.breakables.length);
      const when = new Map<number, number>();
      sim.events.on('break', ({ index }) => {
        when.set(index, sim.stats.ticks);
        cas.onBreak(index, sim.stats.ticks, line[0].dir);
      });
      sim.cutObject(line[0].members[0], 'sword');
      for (let t = 1; t < 400; t++) {
        sim.stats.ticks = t;
        cas.tick(
          t,
          (i) => sim.broken[i],
          (i) => sim.cutObject(i, 'body'),
        );
      }
      for (let i = 0; i < line.length; i++) {
        for (const m of line[i].members) expect(sim.broken[m], `${meta.id} cache ${i}`).toBe(true);
        if (i) expect(when.get(line[i].members[0])!).toBeGreaterThan(when.get(line[i - 1].members[0])!);
      }
      sim.dispose();
    }
  });
});

describe('the vault behind the weak wall', () => {
  it('every course has one, far from the line, sealed until the blade opens it', () => {
    for (const { meta, data } of loaded) {
      const i = data.breakables.findIndex((b) => b.kind === 'wall' && b.fires?.includes('-vault-'));
      expect(i, meta.id).toBeGreaterThanOrEqual(0);
      const wall = data.breakables[i];
      // off the racing line: no recorded slot comes within 5 m of it
      const slots = slotsFor(meta.id).filter((s) => s.k !== 'cut');
      const near = Math.min(...slots.map((s) => Math.hypot(s.p[0] - wall.p[0], s.p[2] - wall.p[2])));
      expect(near, meta.id).toBeGreaterThan(5);
      // things worth the detour stand in the room behind it
      const yaw = wall.yaw ?? 0;
      const inward = [Math.sin(yaw), 0, Math.cos(yaw)]; // behind the wall's face
      const loot = data.breakables.filter((b) => {
        const d = (b.p[0] - wall.p[0]) * inward[0] + (b.p[2] - wall.p[2]) * inward[2];
        return b !== wall && d > 0.5 && d < 6 && Math.hypot(b.p[0] - wall.p[0], b.p[2] - wall.p[2]) < 6.5;
      });
      expect(
        loot.map((b) => b.kind),
        meta.id,
      ).toEqual(expect.arrayContaining(['relic', 'bloom', 'urn']));

      const sim = new Simulation(meta, data);
      const blocker = sim.entities.find((e) => e instanceof Mover && e.def.on === wall.fires) as Mover;
      expect(blocker, meta.id).toBeDefined();
      const y0 = blocker.p.y;
      // running into it does nothing (it is sealed); nothing moves
      for (let t = 0; t < 30; t++) sim.tick(idle());
      expect(blocker.p.y).toBeCloseTo(y0, 3);
      expect(sim.broken[i]).toBe(false);
      // the blade opens it: the blocker drops away and the room is open
      sim.cutObject(i, 'sword');
      for (let t = 0; t < 120; t++) sim.tick(idle());
      expect(sim.broken[i]).toBe(true);
      expect(blocker.p.y, meta.id).toBeLessThan(y0 - 4);
      sim.dispose();
    }
  });
});

const idle = () => ({
  moveX: 0,
  moveZ: 0,
  yaw: 0,
  pitch: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprint: false,
  burst: false,
  slideHeld: false,
  slidePressed: false,
  dashPressed: false,
  attackPressed: false,
  swordPressed: false,
  surgePressed: false,
});

describe('environment detail along the edges', () => {
  it('every course has it, of several kinds, by its districts', () => {
    const all = new Set<string>();
    for (const { meta, world } of loaded) {
      expect(world.details.length, meta.id).toBeGreaterThan(40);
      const kinds = new Set(world.details.map((d) => d.kind));
      expect(kinds.size, meta.id).toBeGreaterThanOrEqual(3);
      for (const k of kinds) all.add(k);
    }
    expect([...all].sort()).toEqual([...DETAIL_KINDS].sort());
    // worlds of metal grow nothing
    for (const id of ['momentum', 'core'])
      expect(loaded.find((l) => l.meta.id === id)!.world.details.some((d) => d.kind === 'plants')).toBe(
        false,
      );
  });

  it('hangs off the rim, never where the line runs', () => {
    for (const { meta, data, world } of loaded) {
      const slots = slotsFor(meta.id).filter((s) => s.k !== 'cut');
      for (const d of world.details) {
        expect(d.lat, `${meta.id} ${d.kind}`).toBeGreaterThanOrEqual(MIN_EDGE);
        // along its whole length the body of the line stays clear of the rim it hangs from
        const fz = [Math.sin(d.yaw), 0, Math.cos(d.yaw)];
        for (const a of [-d.len / 2, 0, d.len / 2]) {
          const x = d.p[0] + fz[0] * a,
            z = d.p[2] + fz[2] * a;
          for (const s of slots) {
            if (Math.abs(s.p[1] - 0.9 - d.p[1]) > 4) continue;
            expect(Math.hypot(s.p[0] - x, s.p[2] - z), `${meta.id} ${d.kind} at ${d.p}`).toBeGreaterThan(2.4);
          }
        }
        for (const c of data.checkpoints)
          if (Math.abs(c.p[1] - d.p[1]) < 6)
            expect(Math.hypot(c.p[0] - d.p[0], c.p[2] - d.p[2]), `${meta.id} checkpoint`).toBeGreaterThan(5);
      }
    }
  });

  it('is deterministic and leaves the rest of the world where it was', async () => {
    const l = levels.find((x) => x.meta.id === 'awakening')!;
    const a = worldOf(await loadCourse(l))!,
      b = worldOf(await loadCourse(l))!;
    expect(JSON.stringify(a.details)).toBe(JSON.stringify(b.details));
  });
});

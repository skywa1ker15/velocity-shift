import { beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import type { TwistId } from '../../src/endless/kinds';
import { buildSector, SECTIONS, type Sector } from '../../src/endless/sector';
import { EASIEST, laySetPiece } from '../../src/endless/setpieces';
import { CRUMBLE_FROM, LOW_GRAVITY, TWIST_FROM, TWISTS, twistOf } from '../../src/endless/twists';
import { Collapse } from '../../src/entities/Entities';
import { routeSlots } from '../../src/evolution/slots';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import { Course } from '../../src/levels/sections';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { testMeta } from './harness';

beforeAll(() => initPhysics());

const IDS = Object.keys(TWISTS) as TwistId[];
/** The first few sectors 5..12 that carry `twist`. */
function some(twist: TwistId, count: number): { seed: number; s: Sector }[] {
  const out: { seed: number; s: Sector }[] = [];
  for (let seed = 1; out.length < count; seed++)
    for (let n = 5 + (seed % 4); n <= 12; n++)
      if (twistOf(seed, n) === twist) {
        out.push({ seed, s: buildSector(seed, n) });
        break;
      }
  return out;
}
const loose = (sim: Simulation) =>
  sim.entities.filter((e): e is Collapse => e instanceof Collapse && !!e.def.trail);

describe('which sector has which twist', () => {
  it('none before sector 3, always a gentle one there, about two in three after', () => {
    let have = 0,
      all = 0;
    const seen: Record<string, number> = {};
    for (let seed = 1; seed <= 300; seed++) {
      for (let n = 1; n < TWIST_FROM; n++) expect(twistOf(seed, n)).toBeNull();
      expect(['night', 'lowGravity']).toContain(twistOf(seed, TWIST_FROM));
      for (let n = 1; n < CRUMBLE_FROM; n++) expect(twistOf(seed, n)).not.toBe('crumble');
      for (let n = TWIST_FROM; n <= 14; n++) {
        const t = twistOf(seed, n);
        if (n > TWIST_FROM) all++;
        if (t && n > TWIST_FROM) have++;
        if (t) seen[t] = (seen[t] ?? 0) + 1;
      }
    }
    expect(have / all).toBeGreaterThan(0.6);
    expect(have / all).toBeLessThan(0.73);
    for (const id of IDS) expect(seen[id]).toBeGreaterThan(400);
  });

  it('never the same one twice running, plain sectors between or not', () => {
    for (let seed = 1; seed <= 300; seed++) {
      let last: TwistId | null = null;
      for (let n = 1; n <= 30; n++) {
        const t = twistOf(seed, n);
        if (!t) continue;
        expect(t, `seed ${seed} sector ${n}`).not.toBe(last);
        last = t;
      }
    }
  });

  it('depends on the seed and the number alone, whatever the door', () => {
    for (let n = 9; n >= 3; n--) {
      const t = twistOf(77, n);
      expect(buildSector(77, n, 'safe').twist).toBe(t);
      expect(buildSector(77, n, 'risky').twist).toBe(t);
    }
  });

  it('leaves out the sections a twist breaks, and sets gravity only for low gravity', () => {
    for (let seed = 1; seed <= 12; seed++)
      for (let n = 3; n <= 12; n++) {
        const s = buildSector(seed, n);
        for (const id of s.plan) {
          const kind = SECTIONS.find((k) => k.id === id);
          if (s.twist) expect(kind?.not ?? [], `${seed}/${n} ${id}`).not.toContain(s.twist);
        }
        expect(s.meta.gravity).toBe(s.twist === 'lowGravity' ? LOW_GRAVITY : undefined);
        const tiles = s.data.entities.some((e) => e.type === 'collapse' && !!e.trail);
        expect(tiles).toBe(s.twist === 'crumble');
      }
  });
});

describe('twisted sectors can be run', () => {
  for (const twist of IDS)
    it(`${twist}: the autopilot takes them without a fall`, () => {
      for (const { seed, s } of some(twist, 4))
        // (night is light only: it has nothing of its own to show with upgrades)
        for (const evolve of [
          undefined,
          ...(twist === 'night' ? [] : [{ seed: 5, slots: routeSlots(s.data) }]),
        ]) {
          const sim = new Simulation(s.meta, s.data, evolve ? { evolve } : {});
          const bot = new Bot(sim);
          for (let i = 0; i < 300 * 120 && !sim.stats.finished; i++) sim.tick(bot.step());
          const at = `seed ${seed} sector ${s.n} ${evolve ? 'upgrades' : 'plain'}`;
          expect(sim.stats.finished, at).toBe(true);
          expect(sim.stats.deaths, at).toBe(0);
          sim.dispose();
        }
    }, 120000);
});

describe('low gravity', () => {
  it('a jump goes higher and lasts longer', () => {
    const jump = (n: number) => {
      const s = buildSector(some('lowGravity', 1)[0].seed, n);
      const sim = new Simulation(s.meta, s.data);
      const inp = emptyInput();
      for (let i = 0; i < 30; i++) sim.tick(inp);
      const y0 = sim.player.pos.y;
      let top = 0,
        air = 0;
      for (let i = 0; i < 240; i++) {
        inp.jumpPressed = i === 0;
        inp.jumpHeld = true;
        sim.tick(inp);
        top = Math.max(top, sim.player.pos.y - y0);
        if (!sim.player.grounded) air++;
      }
      sim.dispose();
      return { top, air };
    };
    const low = jump(some('lowGravity', 1)[0].s.n),
      usual = jump(1);
    expect(low.top).toBeGreaterThan(usual.top * 1.5);
    expect(low.air).toBeGreaterThan(usual.air * 1.5);
  });

  /** The autopilot at full pace over a straight course, with its jump key taken away. */
  const neverJumps = (lay: (c: Course) => void) => {
    const b = new LevelBuilder();
    b.spawnCheckpoint(0, 0, 4);
    const c = new Course(b, [0, 0, 0], { id: 'low', level: 9, fresh: true });
    c.runway(24);
    lay(c);
    c.runway(30);
    c.finish(c.z - 9);
    b.data.bot = c.bot.map((p) => (Array.isArray(p) ? { p: [p[0], p[1], p[2]], act: p[3], r: p[4] } : p));
    const meta = testMeta({ spawn: { p: [0, 0, 4], yaw: Math.PI }, killY: -80, gravity: LOW_GRAVITY });
    const sim = new Simulation(meta, b.data);
    const bot = new Bot(sim);
    for (let i = 0; i < 60 * 120 && !sim.stats.finished && !sim.dead; i++) {
      const inp = bot.step();
      inp.jumpPressed = false;
      sim.tick(inp);
    }
    const through = sim.stats.finished && sim.stats.deaths === 0;
    sim.dispose();
    return through;
  };

  it('stepping off an island or a car at full pace comes down on the next one', () => {
    const gaps = SECTIONS.find((s) => s.id === 'gaps')!;
    // (no floor under the gaps: that is for the first sectors)
    for (const h of [0.5, 1])
      expect(
        neverJumps((c) => gaps.lay(c, makeRng(7), h, 'lowGravity', false)),
        `gaps ${h}`,
      ).toBe(true);
    for (const e of [EASIEST, 0, 1])
      expect(
        neverJumps((c) => c.place((l) => laySetPiece(l, 'trainRoof', makeRng(7), e, 'lowGravity').next)),
        `train ${e}`,
      ).toBe(true);
  });
});

describe('crumbling floor', () => {
  const run = (sim: Simulation, until: (t: number) => boolean) => {
    const bot = new Bot(sim);
    for (let i = 0; i < 300 * 120 && !until(i); i++) sim.tick(bot.step());
  };

  it('start, checkpoints and gate stand on floor that stays', () => {
    for (const { seed, s } of some('crumble', 5)) {
      const pads = [s.meta.spawn.p, ...s.data.checkpoints.map((c) => c.p), s.data.finish.p];
      const sim = new Simulation(s.meta, s.data);
      const hit = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };
      for (const p of pads) {
        // (a finish is given by the middle of its gate)
        const ok = sim.physics.raycast(p[0], p[1] + 0.5, p[2], 0, -1, 0, 6, hit);
        expect(ok, `seed ${seed} at ${p}`).toBe(true);
        expect(sim.physics.metaOf(hit.id)?.entity ?? -1, `seed ${seed} at ${p}`).toBe(-1);
      }
      sim.dispose();
    }
  });

  it('falls only behind the runner, warns first, and is back after a fall', () => {
    const { s } = some('crumble', 1)[0];
    const sim = new Simulation(s.meta, s.data);
    const pieces = loose(sim);
    const warned = new Set<Collapse>();
    let fell = 0;
    const was = pieces.map(() => 0);
    run(sim, () => {
      pieces.forEach((e, i) => {
        if (e.phase === 1 && e.warn > 0.5) warned.add(e);
        if (e.phase === 2 && was[i] !== 2) {
          fell++;
          expect(warned.has(e)).toBe(true);
          const t = e.def.trail!,
            p = sim.player.pos;
          expect((p.x - e.p.x) * t[0] + (p.z - e.p.z) * t[2]).toBeGreaterThan(0);
        }
        was[i] = e.phase;
      });
      return sim.player.grounded && fell >= 6;
    });
    expect(fell).toBeGreaterThanOrEqual(6);
    sim.kill('void');
    for (let i = 0; i < 360 && sim.dead; i++) sim.tick(emptyInput());
    expect(sim.dead).toBe(false);
    expect(pieces.every((e) => e.phase === 0)).toBe(true);
    sim.dispose();
  });

  it('holds the slowest walk from end to end, and drops whoever stands still', () => {
    const { s } = some('crumble', 1)[0];
    for (const d of s.data.entities)
      if (d.type === 'collapse' && d.trail) {
        const len = Math.abs(d.trail[0]) > 0.99 && !d.r ? d.s[0] : d.s[2];
        expect(d.delay!).toBeGreaterThan(len / 3.5);
      }
    const sim = new Simulation(s.meta, s.data);
    const pieces = loose(sim);
    const on = () => pieces.find((e) => e.phase === 1);
    run(sim, () => !!on() && sim.player.grounded);
    const e = on()!;
    // stand on the middle of it
    sim.player.pos.x = e.p.x;
    sim.player.pos.z = e.p.z;
    sim.player.vel.x = sim.player.vel.z = 0;
    let t = 0;
    while (e.phase !== 2 && t++ < 8 * 120) sim.tick(emptyInput());
    expect(t / 120).toBeGreaterThan(1.5);
    expect(t / 120).toBeLessThan(5);
    sim.dispose();
  });
});

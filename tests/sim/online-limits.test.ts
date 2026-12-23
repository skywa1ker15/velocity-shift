/** The leaderboard's limits against what the generator and the simulation really give. */
import { beforeAll, expect, it } from 'vitest';
import { LIMITS, refuse } from '../../supabase/functions/api/rules';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { buildSector } from '../../src/endless/sector';
import { routeSlots } from '../../src/evolution/slots';
import { WrongWay } from '../../src/endless/WrongWay';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { initPhysics } from '../../src/physics/PhysicsWorld';

beforeAll(() => initPhysics());

it('every sector is well within the shortest and longest the service allows for', () => {
  for (let seed = 1; seed <= 12; seed++)
    for (let n = 1; n <= 12; n++) {
      const d = buildSector(seed * 101, n, seed % 2 ? 'risky' : 'safe').data;
      const m = new WrongWay([d.checkpoints[0].p, ...d.bot.map((b) => b.p)]).length;
      expect(m, `seed ${seed * 101} sector ${n}`).toBeGreaterThan(LIMITS.sectorMin * 1.3);
      expect(m, `seed ${seed * 101} sector ${n}`).toBeLessThan(LIMITS.sectorMax / 1.3);
    }
});

it('what the upgraded autopilot runs is accepted, with room to spare', { timeout: 120_000 }, () => {
  for (const seed of [2, 3]) {
    const run = new EndlessRun(seed * 7919);
    for (let n = 1; n <= 4; n++) {
      const slots = routeSlots(run.sector.data);
      const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: { seed, slots } });
      run.enter(sim);
      const bot = new Bot(sim);
      bot.autoSlash = true;
      for (let t = 0; t < 200 * 120 && !sim.stats.finished && !run.over; t++) {
        sim.tick(bot.step());
        run.tick();
      }
      const s = run.snapshot();
      const falls = Math.max(LIMITS.lives, s.falls);
      expect(refuse({ ...s, falls, doors: run.doors }, s.seconds), `seed ${seed} sector ${n}`).toBeNull();
      // half as fast again would still pass
      expect(s.distance * 1.4).toBeLessThan(LIMITS.head + LIMITS.pace * s.seconds);
      expect(s.style * 2.5).toBeLessThan(LIMITS.styleHead + LIMITS.stylePerMetre * s.distance);
      if (!sim.stats.finished) break;
      run.next();
      sim.dispose();
    }
  }
});

/** The start of a run: the best of the game early, one move at a time, and a Fade that punishes a stop. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EASE,
  EndlessRun,
  FADE,
  fadePace,
  fadeRetry,
  huntPace,
  stalkPace,
  STALK,
} from '../../src/endless/EndlessRun';
import type { Risk } from '../../src/endless/kinds';
import { BRIGHT, buildSector, CONTRAST, hardness } from '../../src/endless/sector';
import { EASIEST } from '../../src/endless/setpieces';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { initPhysics } from '../../src/physics/PhysicsWorld';

beforeAll(() => initPhysics());

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** Sector `n` of a run, ready to play. */
function runAt(seed: number, n: number, risk: Risk = 'safe') {
  const run = new EndlessRun(seed);
  const own = run as unknown as { newRoute(): EndlessRun['route']; setMarks(): void };
  run.sector = buildSector(seed, n, risk);
  run.route = own.newRoute();
  own.setMarks();
  return run;
}
/** Metres to the doors. */
const length = (run: EndlessRun) => run.route.alongOf(run.sector.data.finish.p);

describe('the first sectors', () => {
  it('the first doors come by about 250 m, and the first set piece starts by about 450 m', () => {
    let doors = 0,
      piece = 0;
    for (const seed of SEEDS) {
      const one = length(runAt(seed, 1));
      expect(one).toBeLessThan(275);
      doors += one;
      let first = 0;
      for (const risk of ['safe', 'risky'] as const) {
        const two = runAt(seed, 2, risk);
        const at = two.route.alongOf(two.sector.piece!.origin);
        expect(one + at, `seed ${seed} ${risk}`).toBeLessThan(470);
        if (risk === 'safe') first = at;
      }
      piece += one + first;
      expect(buildSector(seed, 2).piece!.e).toBeLessThan(0);
      expect(buildSector(seed, 2).piece!.e).toBeGreaterThanOrEqual(EASIEST);
      expect(buildSector(seed, 3).twist).not.toBeNull();
    }
    expect(doors / SEEDS.length).toBeLessThan(255);
    expect(piece / SEEDS.length).toBeLessThan(400);
  });

  it('grow from short to full length over the first six, with no jump in difficulty', () => {
    const mean = (n: number) => SEEDS.slice(0, 16).reduce((t, s) => t + length(runAt(s, n)), 0) / 16;
    const all = [1, 2, 3, 4, 5, 6].map(mean);
    for (let i = 1; i < all.length; i++) expect(all[i]).toBeGreaterThan(all[i - 1] + 50);
    for (let n = 1; n < 20; n++) {
      expect(hardness(n + 1)).toBeGreaterThan(hardness(n));
      expect(hardness(n + 1) - hardness(n)).toBeLessThan(0.16);
    }
  });

  it('sector 1 asks for one move at a time, in an order of the seed’s', () => {
    const orders = new Set<string>();
    for (const seed of SEEDS) {
      const plan = buildSector(seed, 1).plan.filter((s) => s.startsWith('first'));
      expect([...plan].sort()).toEqual(['firstJump', 'firstSlide', 'firstWall']);
      expect(plan[0]).not.toBe('firstWall');
      orders.add(plan.join());
    }
    expect(orders.size).toBe(4);
  });

  it('nobody falls in the first moves, even with no move made', { timeout: 120_000 }, () => {
    for (const seed of SEEDS.slice(0, 16)) {
      const { data, meta, plan } = buildSector(seed, 1);
      const sim = new Simulation(meta, data);
      const bot = new Bot(sim);
      // (as far as the section after them)
      const end = data.bot
        .filter((p) => p.act)
        .slice(0, 4)
        .pop()!.p;
      let t = 0;
      for (; t < 60 * 120 && Math.hypot(end[0] - sim.player.pos.x, end[2] - sim.player.pos.z) > 9; t++) {
        const inp = bot.step();
        // (they can still get under an arch once stopped by it: it is the only way on)
        inp.jumpPressed = inp.jumpHeld = inp.slidePressed = false;
        if (sim.player.speed > 1) inp.slideHeld = false;
        sim.tick(inp);
      }
      expect(sim.stats.deaths, `seed ${seed} ${plan.join(' ')}`).toBe(0);
      expect(t / 120, `seed ${seed} ${plan.join(' ')}`).toBeLessThan(40);
      sim.dispose();
    }
  });

  it('open in a bright place and go on, by either door, into one that is nothing like it', () => {
    const first = new Set<string>(),
      second = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const look = buildSector(seed, 1).look;
      expect(BRIGHT).toContain(look);
      first.add(look);
      for (const risk of ['safe', 'risky'] as const) {
        const next = buildSector(seed, 2, risk).look;
        expect(CONTRAST).toContain(next);
        second.add(next);
      }
    }
    expect(first.size).toBe(BRIGHT.size);
    expect(second.size).toBe(CONTRAST.size);
  });
});

describe('the Fade and a runner who stops', () => {
  /** Run to `at` of the way along sector `n`, stop dead, and say how long the Fade takes. */
  function stopIn(n: number) {
    const run = runAt(2, n);
    run.marks = []; // (no surge: only its own pace)
    const sim = new Simulation(run.sector.meta, run.sector.data);
    run.enter(sim);
    const bot = new Bot(sim);
    const own = run as unknown as { gates: unknown[]; piece: unknown };
    own.gates = [];
    own.piece = null;
    while (run.route.progress.along < 60 || !sim.player.grounded || sim.player.speed < 9) {
      sim.tick(bot.step());
      run.tick();
    }
    const gap = run.snapshot().gap;
    let t = 0;
    for (; t < 20 * 120 && !run.falls; t++) {
      const inp = bot.step();
      inp.moveZ = inp.moveX = 0;
      inp.jumpPressed = inp.slidePressed = inp.slideHeld = false;
      sim.tick(inp);
      run.tick();
    }
    run.leave();
    sim.dispose();
    return { gap, seconds: t / 120, causes: run.causes };
  }

  it('comes on faster the further the run has got, and only waits close by in the first lessons', () => {
    expect(stalkPace(1)).toBe(fadePace(1));
    for (let n = 1; n < 20; n++) expect(stalkPace(n + 1)).toBeGreaterThanOrEqual(stalkPace(n));
    expect(stopIn(1).causes).toEqual([]);
    const early = stopIn(2),
      late = stopIn(8);
    expect(early.causes).toEqual(['fade']);
    expect(late.causes).toEqual(['fade']);
    // time to look round at first, and never less than a moment later
    expect(early.seconds).toBeGreaterThan(4);
    expect(late.seconds).toBeGreaterThan(1.8);
    expect(late.seconds).toBeLessThan(early.seconds - 1.5);
  });

  it('is never faster than a sprint after anyone who keeps moving', () => {
    for (let n = 1; n < 60; n++) {
      expect(Math.max(huntPace(n), fadePace(n))).toBeLessThan(10.5);
      expect(fadeRetry(n)).toBeLessThanOrEqual(FADE.max);
      // (out of breath they do 7 m/s: close behind them, between surges, it hardly gains)
      expect(fadePace(n) * EASE.by).toBeLessThan(7.6);
    }
    expect(STALK.under).toBeLessThan(5);
  });
});

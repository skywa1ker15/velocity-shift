/** Endless run: every generated sector can be finished, the run's rules hold, and a seed is a run. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  EndlessRun,
  FADE,
  fadePace,
  fadeRetry,
  LEARN,
  MAX_LIVES,
  SURGE,
  surgeClose,
  surgeCount,
} from '../../src/endless/EndlessRun';
import { buildSector, SECTIONS } from '../../src/endless/sector';
import { routeSlots } from '../../src/evolution/slots';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';

const evolve = (run: EndlessRun) => ({ seed: 5, slots: routeSlots(run.sector.data) });

/** Play the run's current sector with the reference autopilot. Returns seconds, or -1 if stuck. */
function play(run: EndlessRun, evo: boolean, limit = 400) {
  const sim = new Simulation(run.sector.meta, run.sector.data, evo ? { evolve: evolve(run) } : {});
  run.enter(sim);
  const bot = new Bot(sim);
  let ticks = 0,
    minGap = Infinity;
  while (!sim.stats.finished && !run.over && ticks++ < limit * 120) {
    sim.tick(bot.step());
    run.tick();
    if (!sim.dead) minGap = Math.min(minGap, run.snapshot().gap);
  }
  const done = sim.stats.finished;
  return { sim, done, seconds: sim.runTime, minGap };
}

beforeAll(() => initPhysics());

describe('sectors', () => {
  it('the same seed and number give the same sector; another seed does not', () => {
    const flat = (seed: number, n: number) => JSON.stringify(buildSector(seed, n).data);
    expect(flat(7, 4)).toBe(flat(7, 4));
    expect(flat(7, 4)).not.toBe(flat(8, 4));
    expect(flat(7, 4)).not.toBe(flat(7, 5));
  });

  it('later sectors draw on every kind of section, and early ones only on the first moves', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++)
      for (const n of [6, 9]) buildSector(seed, n).plan.forEach((s) => seen.add(s));
    for (const s of SECTIONS) expect(seen).toContain(s.id);
    const early = new Set(SECTIONS.filter((s) => s.from > 1).map((s) => s.id));
    for (let seed = 1; seed <= 20; seed++)
      for (const s of buildSector(seed, 1).plan) expect(early.has(s)).toBe(false);
  });

  it('gap islands stretch as the run goes on, so a faster runner still has room to land', () => {
    /** The widest island core among twelve runs' sector n (read from the keel under each). */
    const widest = (n: number) => {
      let m = 0;
      for (let seed = 1; seed <= 12; seed++)
        for (const d of buildSector(seed, n).data.decor)
          if (d.shape === 'shard' && d.mat === 'dark' && d.s[1] === 2.6) m = Math.max(m, d.s[0] / 0.42);
      return m;
    };
    expect(widest(1)).toBeGreaterThan(4.7); // (an authored island is 4 m wide)
    expect(widest(10)).toBeGreaterThan(widest(1) + 0.8);
  });

  it('neighbouring sectors are never set in the same place', () => {
    for (let seed = 1; seed <= 10; seed++)
      for (let n = 1; n < 24; n++) expect(buildSector(seed, n).look).not.toBe(buildSector(seed, n + 1).look);
  });

  // the reference autopilot, with no upgrades, finishes every one without falling
  for (const seed of [1, 2, 3, 4, 5, 6])
    it(`seed ${seed}: sectors 1 to 12 can all be finished on the main line`, { timeout: 300_000 }, () => {
      for (let n = 1; n <= 12; n++) {
        const s = buildSector(seed, n);
        const sim = new Simulation(s.meta, s.data);
        const bot = new Bot(sim);
        let t = 0;
        while (!sim.stats.finished && sim.stats.deaths < 3 && t++ < 400 * 120) sim.tick(bot.step());
        const at = `seed ${seed} sector ${n} [${s.plan.join(' ')}] at ${JSON.stringify(sim.player.pos)}`;
        expect(sim.stats.finished, at).toBe(true);
        expect(sim.stats.deaths, at).toBe(0);
        sim.dispose();
      }
    });
});

describe('the run', () => {
  it('goes on through the gate: distance, time, lives and upgrades carry', { timeout: 120_000 }, () => {
    const run = new EndlessRun(1);
    let last = 0;
    for (let n = 1; n <= 4; n++) {
      expect(run.sector.n).toBe(n);
      const { sim, done } = play(run, true);
      expect(done).toBe(true);
      const snap = run.snapshot();
      expect(snap.distance).toBeGreaterThan(last + 200);
      last = snap.distance;
      const pickups = sim.evo!.stats.pickups;
      run.next();
      expect(run.snapshot().distance).toBe(last);
      sim.dispose();
      if (n === 1) expect(pickups).toBeGreaterThan(0);
    }
    expect(run.lives).toBeGreaterThan(0);
  });

  it('standing still is caught by the Fade, each time costs a life, and three end the run', () => {
    const run = new EndlessRun(11);
    const sim = new Simulation(run.sector.meta, run.sector.data, {});
    run.enter(sim);
    const inp = emptyInput();
    inp.yaw = Math.PI;
    inp.moveZ = 1;
    for (let i = 0; i < 60; i++) {
      sim.tick(inp);
      run.tick();
    }
    inp.moveZ = 0;
    // (the lessons are behind them; no surge)
    Object.assign(run, { far: LEARN.until, marks: [] });
    const reasons: string[] = [];
    sim.events.on('death', (e) => reasons.push(e.reason));
    let t = 0;
    while (!run.over && t++ < 120 * 120) {
      sim.tick(inp);
      run.tick();
    }
    expect(reasons).toEqual(['fade', 'fade', 'fade']);
    expect(run.lives).toBe(0);
    // first the head start, then a full retry distance each time
    const least = (FADE.start + 2 * fadeRetry(1)) / fadePace(1);
    expect(t / 120).toBeGreaterThan(least - 4);
    sim.dispose();
  });

  it('in the first lessons the Fade comes close to a runner who is stuck, and waits', () => {
    const run = new EndlessRun(11);
    const sim = new Simulation(run.sector.meta, run.sector.data, {});
    run.enter(sim);
    const inp = emptyInput();
    inp.yaw = Math.PI;
    for (let i = 0; i < 40 * 120; i++) {
      inp.moveZ = i < 60 ? 1 : 0;
      sim.tick(inp);
      run.tick();
    }
    expect(run.falls).toBe(0);
    expect(run.snapshot().gap).toBeLessThanOrEqual(LEARN.gap);
    expect(run.snapshot().gap).toBeGreaterThan(LEARN.gap - 2);
    sim.dispose();
  });

  it('the Fade waits until the runner moves', () => {
    const run = new EndlessRun(11);
    const sim = new Simulation(run.sector.meta, run.sector.data, {});
    run.enter(sim);
    const gap = run.snapshot().gap;
    const inp = emptyInput();
    for (let i = 0; i < 1200; i++) {
      sim.tick(inp);
      run.tick();
    }
    expect(run.snapshot().gap).toBeCloseTo(gap, 0);
    sim.dispose();
  });

  it('upgrades never make the course harder: the Director leaves them out of an endless run', () => {
    const run = new EndlessRun(3);
    const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: evolve(run) });
    const before = sim.director.targets(0.8).precision;
    for (const id of ['stride', 'spring', 'phase'] as const) for (let i = 0; i < 3; i++) sim.evo!.grant(id);
    expect(sim.director.targets(0.8).precision).toBeGreaterThan(before); // (a course of its own answers them)
    run.enter(sim);
    expect(sim.director.targets(0.8).precision).toBe(before);
    run.leave();
    sim.dispose();
  });

  it('a fall Aegis catches costs no life, and the Fade stands back as it does after one', () => {
    const run = new EndlessRun(3);
    const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: evolve(run) });
    run.enter(sim);
    sim.evo!.grant('aegis');
    const bot = new Bot(sim);
    while (run.snapshot().distance < 90) {
      sim.tick(bot.step());
      run.tick();
    }
    sim.kill('void');
    run.tick();
    expect(sim.dead).toBe(false);
    expect(run.lives).toBe(MAX_LIVES);
    expect(run.snapshot().gap).toBeGreaterThanOrEqual(fadeRetry(1) - 2);
    sim.kill('void');
    expect(sim.dead).toBe(true);
    expect(run.lives).toBe(MAX_LIVES - 1);
    run.leave();
    sim.dispose();
  });

  it('Aegis takes the Fade once, then not again until it has recharged', () => {
    const run = new EndlessRun(11);
    const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: evolve(run) });
    run.enter(sim);
    sim.evo!.grant('aegis');
    const inp = { ...emptyInput(), yaw: Math.PI, moveZ: 1 };
    let shields = 0;
    sim.evo!.events.on('aegis', (e) => {
      if (e.kind === 'absorb') {
        shields++;
        expect(run.falls).toBe(0);
      }
    });
    // (a few steps, then standing still past the first lessons, where the Fade does not wait)
    const bot = new Bot(sim);
    while (run.snapshot().distance < LEARN.until + 10) {
      sim.tick(bot.step());
      run.tick();
    }
    inp.moveZ = 0;
    for (let i = 0; i < 120 * 60 && !run.falls; i++) {
      const was = shields;
      sim.tick(inp);
      run.tick();
      if (shields > was) expect(run.snapshot().gap).toBeGreaterThan(fadeRetry(1) - 3);
    }
    expect(shields).toBe(1);
    expect(run.causes).toEqual(['fade']);
    run.leave();
    sim.dispose();
  });

  it('slowing the world slows the Fade with it', () => {
    const closed = (scale: number) => {
      const run = new EndlessRun(3);
      const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: evolve(run) });
      run.enter(sim);
      const inp = { ...emptyInput(), yaw: Math.PI, moveZ: 1 };
      for (let i = 0; i < 12; i++) {
        sim.tick(inp);
        run.tick();
      }
      inp.moveZ = 0;
      const from = run.snapshot().gap;
      for (let i = 0; i < 120; i++) {
        sim.tick(inp);
        sim.evo!.worldScale = scale;
        run.tick();
      }
      const by = from - run.snapshot().gap;
      run.leave();
      sim.dispose();
      return by;
    };
    expect(closed(0.5)).toBeLessThan(closed(1) - 2);
  });

  it('a clean sector gives a life back, never past the most', () => {
    const run = new EndlessRun(1);
    run.lives = 1;
    const { sim, done } = play(run, false);
    expect(done).toBe(true);
    run.next();
    expect(run.lives).toBe(2);
    run.lives = MAX_LIVES;
    sim.dispose();
  });

  it(
    'the Fade surges at its marks: a warning, a lunge that stops short, a hunt, then calm',
    { timeout: 120_000 },
    () => {
      // (sector 3: long enough for its one surge to end before the doors)
      const run = new EndlessRun(1);
      run.sector = buildSector(1, 3);
      (run as any).route = (run as any).newRoute();
      (run as any).setMarks();
      const sim = new Simulation(run.sector.meta, run.sector.data, {});
      run.enter(sim);
      const bot = new Bot(sim);
      const seen: string[] = [];
      let warned = 0,
        closest = Infinity;
      while (!sim.stats.finished) {
        sim.tick(bot.step());
        run.tick();
        const { surge, gap } = run.snapshot();
        if (surge !== seen[seen.length - 1]) seen.push(surge);
        if (surge === 'warn') warned++;
        if (surge === 'lunge') closest = Math.min(closest, gap);
      }
      expect(seen).toEqual(['calm', 'warn', 'lunge', 'hunt', 'calm']);
      expect(warned / 120).toBeCloseTo(SURGE.warn, 1);
      expect(closest).toBeGreaterThanOrEqual(surgeClose(3) - 1);
      expect(closest).toBeLessThan(surgeClose(3) + 1);
      expect(sim.stats.deaths).toBe(0);
      sim.dispose();
    },
  );

  it('surge marks come from the seed, stay clear of the start and the gate, and grow in number', () => {
    const marks = (seed: number, n: number) => {
      const run = new EndlessRun(seed);
      run.sector = buildSector(seed, n);
      (run as any).route = (run as any).newRoute();
      (run as any).setMarks();
      return { marks: run.marks, length: run.route.length };
    };
    for (const n of [1, 3, 8]) {
      const a = marks(4, n);
      expect(a).toEqual(marks(4, n));
      expect(a.marks.length).toBe(surgeCount(n));
      expect(a.marks[0]).toBeGreaterThan(a.length * 0.2);
      expect(a.marks[a.marks.length - 1]).toBeLessThan(a.length * 0.9);
      expect([...a.marks].sort((x, y) => x - y)).toEqual(a.marks);
    }
  });

  it('the Fade never stops getting faster, yet stays under a sprint', () => {
    for (let n = 1; n < 40; n++) expect(fadePace(n + 1)).toBeGreaterThanOrEqual(fadePace(n));
    expect(fadePace(14)).toBeGreaterThan(fadePace(10));
    expect(fadePace(99)).toBeLessThan(11);
  });

  // seeds and sectors whose laser gates used to hand a waiting runner to a surge
  for (const [seed, n] of [
    [1, 8],
    [5, 6],
    [6, 9],
    [7, 6],
    [7, 10],
  ])
    it(
      `seed ${seed} sector ${n}: a clean line is never caught, laser gates included`,
      { timeout: 120_000 },
      () => {
        const run = new EndlessRun(seed);
        run.sector = buildSector(seed, n);
        (run as any).route = (run as any).newRoute();
        (run as any).setMarks();
        const { sim, done } = play(run, false);
        expect(done).toBe(true);
        expect(sim.stats.deaths).toBe(0);
        sim.dispose();
      },
    );
});

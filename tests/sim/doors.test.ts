/** The two doors at the end of a sector: what each leads to, and taking one by running through it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { DOOR_SIDE, doorAt, doorCentre, doorsAhead } from '../../src/endless/doors';
import type { Risk } from '../../src/endless/kinds';
import { buildSector, SECTIONS } from '../../src/endless/sector';
import { routeSlots } from '../../src/evolution/slots';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { levels } from '../../src/levels/registry';
import { initPhysics } from '../../src/physics/PhysicsWorld';

beforeAll(() => initPhysics());

/** Play the run's sector to its end, leaving by `door`. */
function play(run: EndlessRun, door: Risk | null, evo = false) {
  const slots = routeSlots(run.sector.data);
  const sim = new Simulation(run.sector.meta, run.sector.data, evo ? { evolve: { seed: 5, slots } } : {});
  run.enter(sim);
  const bot = new Bot(sim);
  if (door) bot.door = door;
  let t = 0,
    slowest = Infinity;
  const d = run.sector.data.doors!;
  while (!sim.stats.finished && !run.over && t++ < 400 * 120) {
    sim.tick(bot.step());
    run.tick();
    if (doorsAhead(d, sim.player.pos)) slowest = Math.min(slowest, sim.player.speed);
  }
  const { deaths, finished } = sim.stats;
  return { sim, finished, deaths, slowest };
}

describe('what the doors lead to', () => {
  it('come from the seed: the same for everyone, each side risky about half the time', () => {
    let right = 0;
    for (let seed = 1; seed <= 20; seed++)
      for (let n = 1; n <= 5; n++) {
        const a = buildSector(seed, n).data.doors!;
        expect(a).toEqual(buildSector(seed, n).data.doors);
        // the side does not depend on the door taken before, and neither do the places behind them
        const b = buildSector(seed, n, 'risky').data.doors!;
        expect([b.risky, b.to]).toEqual([a.risky, a.to]);
        if (a.risky === 1) right++;
      }
    expect(right).toBeGreaterThan(30);
    expect(right).toBeLessThan(70);
  });

  it('each shows the place its sector is really set in, and no two places running are the same', () => {
    for (let seed = 1; seed <= 10; seed++)
      for (let n = 1; n < 24; n++) {
        const here = (['safe', 'risky'] as const).map((r) => buildSector(seed, n, r).look);
        const { to } = buildSector(seed, n).data.doors!;
        expect(to.safe.look).not.toBe(to.risky.look);
        for (const r of ['safe', 'risky'] as const) {
          const next = buildSector(seed, n + 1, r);
          expect([next.look, next.meta.env]).toEqual([to[r].look, to[r].env]);
          expect(here).not.toContain(next.look);
        }
      }
  });

  it('a risky sector is another, harder one: later sections early, and no breather', () => {
    const late = new Set(SECTIONS.filter((s) => s.from > 3).map((s) => s.id));
    let safe = 0,
      risky = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const a = buildSector(seed, 3),
        b = buildSector(seed, 3, 'risky');
      safe += a.plan.filter((s) => late.has(s)).length;
      risky += b.plan.filter((s) => late.has(s)).length;
      // (the breather comes once sectors are long enough to need one)
      const runways = (risk: Risk) => buildSector(seed, 5, risk).plan.filter((s) => s === 'runway');
      expect(runways('safe')).toHaveLength(3);
      expect(runways('risky')).toHaveLength(2);
      expect(JSON.stringify(b.data)).toBe(JSON.stringify(buildSector(seed, 3, 'risky').data));
    }
    expect(safe).toBe(0);
    expect(risky).toBeGreaterThan(2);
  });

  it('no authored course has them', async () => {
    for (const l of levels) expect((await l.load()).build().doors, l.meta.id).toBeUndefined();
  });
});

describe('which door a place belongs to', () => {
  it('is its side of the way, whichever way the course has turned; the post is safe', () => {
    const facing = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const { doors: d, finish } = buildSector(seed, 3).data;
      facing.add(d!.f.map(Math.round).join());
      const p = (v: number[]) => ({ x: v[0], y: v[1], z: v[2] });
      for (const r of ['safe', 'risky'] as const) {
        const c = doorCentre(d!, r);
        expect(doorAt(d!, p(c))).toBe(r);
        expect(Math.hypot(c[0] - d!.p[0], c[2] - d!.p[2])).toBeCloseTo(DOOR_SIDE);
        // inside the one finish volume
        c.forEach((v, i) => i !== 1 && expect(Math.abs(v - finish.p[i])).toBeLessThan(finish.s[i] / 2));
      }
      expect(doorAt(d!, p(d!.p))).toBe('safe');
      // facing +z, right is -x
      const right = { x: d!.p[0] - d!.f[1], y: 0, z: d!.p[2] + d!.f[0] };
      expect(doorAt(d!, right)).toBe(d!.risky === 1 ? 'risky' : 'safe');
      const back = (m: number) => ({ x: d!.p[0] - d!.f[0] * m, y: d!.p[1], z: d!.p[2] - d!.f[1] * m });
      expect(doorsAhead(d!, back(40))).toMatchObject({
        left: d!.risky === 1 ? 'safe' : 'risky',
        aim: 'safe',
      });
      expect(doorsAhead(d!, back(60))).toBeNull();
      expect(doorsAhead(d!, back(-2))).toBeNull();
    }
    expect(facing.size).toBeGreaterThan(1);
    expect(doorAt(undefined, { x: 0, y: 0, z: 0 })).toBe('safe');
  });
});

describe('taking a door', () => {
  it('running through one at full pace decides the next sector; safe is the default', () => {
    for (const [ask, got] of [
      ['risky', 'risky'],
      ['safe', 'safe'],
      [null, 'safe'],
    ] as const) {
      const run = new EndlessRun(1);
      const { sim, finished, slowest } = play(run, ask);
      expect(finished).toBe(true);
      expect(slowest).toBeGreaterThan(9);
      expect(run.door).toBe(got);
      run.next();
      sim.dispose();
      expect(run.sector.n).toBe(2);
      expect(run.sector.risk).toBe(got);
      expect(run.snapshot().risk).toBe(got);
      expect(run.doors).toEqual(['safe', got]);
      expect(JSON.stringify(run.sector.data)).toBe(JSON.stringify(buildSector(1, 2, got).data));
    }
  });

  it('a risky sector gives a life back even after a fall; a safe one only without', () => {
    for (const [risk, falls, after] of [
      ['risky', 1, 2],
      ['safe', 1, 1],
      ['safe', 0, 3],
    ] as const) {
      const run = new EndlessRun(1);
      run.sector = buildSector(1, 1, risk);
      run.lives = 2;
      const sim = new Simulation(run.sector.meta, run.sector.data, {});
      run.enter(sim);
      if (falls) sim.kill('fall');
      run.next();
      expect(run.lives, `${risk}, ${falls} falls`).toBe(after);
      sim.dispose();
    }
    const full = new EndlessRun(1);
    full.sector = buildSector(1, 1, 'risky');
    const sim = new Simulation(full.sector.meta, full.sector.data, {});
    full.enter(sim);
    full.next();
    expect(full.lives).toBe(3);
    sim.dispose();
  });
});

describe('risky sectors can all be finished', () => {
  for (const seed of [1, 2, 3, 4, 5, 6])
    it(
      `seed ${seed}: sectors 2 to 12, by the plain autopilot, leaving by the risky door`,
      { timeout: 300_000 },
      () => {
        for (let n = 2; n <= 12; n++) {
          const run = new EndlessRun(seed);
          run.sector = buildSector(seed, n, 'risky');
          (run as any).route = (run as any).newRoute();
          (run as any).setMarks();
          const { sim, finished, deaths } = play(run, 'risky');
          const at = `seed ${seed} sector ${n} [${run.sector.plan.join(' ')}] at ${JSON.stringify(sim.player.pos)} ${run.causes}`;
          expect(finished, at).toBe(true);
          expect(deaths, at).toBe(0);
          expect(run.door, at).toBe('risky');
          sim.dispose();
        }
      },
    );
});

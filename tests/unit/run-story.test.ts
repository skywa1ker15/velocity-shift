/** The end screen of an endless run: what it records, how it is laid out, and what it says. */
import { beforeAll, describe, expect, it } from 'vitest';
import { causeText, causeTip, tallyFalls } from '../../src/endless/causes';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { layStrip, RunStory } from '../../src/endless/RunStory';
import { buildSector } from '../../src/endless/sector';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { lethalShape } from '../../src/render/entityArt';

describe('the story of a run', () => {
  const told = () => {
    const s = new RunStory();
    s.enter({ n: 1, look: 'awakening', risk: 'safe' }, 400);
    for (const m of [100, 250, 180, 398]) s.reach(m);
    s.outran(200);
    s.fall(180, 'void');
    s.enter({ n: 2, look: 'momentum', risk: 'risky' }, 600);
    s.reach(302);
    s.fall(299, 'fade');
    return s;
  };

  it('keeps the furthest metres of each sector, however far the runner went back', () => {
    const s = told();
    expect(s.sectors.map((x) => x.ran)).toEqual([398, 302]);
    s.reach(612);
    expect(s.sectors[1]).toMatchObject({ ran: 612, length: 612 });
  });

  it('lays out to scale: sectors end to end, marks inside their own, the unrun part last', () => {
    const p = layStrip(told());
    expect(p.segments.map((g) => [g.from, g.to].map((k) => Math.round(k * 998)))).toEqual([
      [0, 398],
      [398, 998],
    ]);
    expect(p.end * 998).toBeCloseTo(700);
    expect(p.falls.map((k) => Math.round(k * 998))).toEqual([180, 697]);
    expect(p.outrun.map((k) => Math.round(k * 998))).toEqual([200]);
    expect(p.risky.map((k) => Math.round(k * 998))).toEqual([398]);
    expect(p.at(5000)).toBe(1);
    expect(layStrip(new RunStory())).toMatchObject({ segments: [], end: 0 });
  });
});

describe('what cost a life', () => {
  it('every reason has words of its own; one nobody has named yet is still a sentence', () => {
    expect(['fade', 'void', 'lethal', 'hazard', 'crushed'].map(causeText)).toEqual([
      'Caught by the Fade',
      'Fell',
      'Hit a laser',
      'Hit a laser',
      'Crushed',
    ]);
    expect(causeText('new thing')).toBe('Lost a life');
    expect(causeTip('new thing')).toBeUndefined();
  });

  it('falls are gathered by cause, in the order each first came', () => {
    const f = (sector: number, cause: string) => ({ sector, cause });
    expect(tallyFalls([f(1, 'void'), f(2, 'hazard'), f(2, 'void'), f(2, 'lethal'), f(4, 'void')])).toEqual([
      { text: 'Fell', count: 3, sectors: [1, 2, 4] },
      { text: 'Hit a laser', count: 2, sectors: [2] },
    ]);
  });

  it('"Hit a laser" is true: every lethal box in an endless sector is one', () => {
    let lasers = 0;
    for (let seed = 1; seed <= 12; seed++)
      for (const n of [3, 6, 10])
        for (const e of buildSector(seed, n).data.entities) {
          if (e.type === 'rotator') expect(e.parts.some((p) => p.lethal)).toBe(false);
          if (e.type !== 'hazard' && !(e.type === 'mover' && e.lethal)) continue;
          lasers++;
          expect(lethalShape(e.s)).not.toBe('block');
        }
    expect(lasers).toBeGreaterThan(20);
  });
});

describe('a run tells its own', () => {
  beforeAll(() => initPhysics());
  it('distance, falls and surges in the story are the run’s own', { timeout: 60_000 }, () => {
    const run = new EndlessRun(1);
    const play = (until: () => boolean) => {
      const sim = new Simulation(run.sector.meta, run.sector.data, {});
      run.enter(sim);
      const bot = new Bot(sim);
      for (let t = 0; !sim.stats.finished && !until() && t < 120 * 120; t++) {
        sim.tick(bot.step());
        run.tick();
      }
      return sim;
    };
    const first = play(() => false);
    expect(first.stats.finished).toBe(true);
    run.next('risky');
    const sim = play(() => run.snapshot().distance > run.story.sectors[0].ran + 150);
    const at = run.route.progress.along;
    sim.kill('void');

    const { sectors, falls, outrun } = run.story;
    expect(sectors.map((s) => [s.n, s.risk])).toEqual([
      [1, 'safe'],
      [2, 'risky'],
    ]);
    expect(sectors.map((s) => s.look)).toEqual([buildSector(1, 1).look, buildSector(1, 2, 'risky').look]);
    expect(Math.floor(sectors[0].ran + sectors[1].ran)).toBe(run.snapshot().distance);
    // the first sector was run to its gate, the second was not
    expect(sectors[0].length - sectors[0].ran).toBeLessThan(6);
    expect(sectors[1].length - sectors[1].ran).toBeGreaterThan(50);
    expect(falls).toEqual([{ sector: 2, at, cause: 'void' }]);
    // sector 1 surges once, and the autopilot outran it (it finished without a fall)
    expect(outrun).toHaveLength(1);
    expect(outrun[0]).toMatchObject({ sector: 1 });
    expect(outrun[0].at).toBeGreaterThan(0);
    first.dispose();
    sim.dispose();
  });
});

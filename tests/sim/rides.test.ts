import { beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import { SECTIONS } from '../../src/endless/sector';
import { StyleScore } from '../../src/endless/StyleScore';
import { ABILITY_IDS } from '../../src/evolution/abilities';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import { Course } from '../../src/levels/sections';
import { emptyInput, MoveState } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { FWD, testMeta } from './harness';

beforeAll(() => initPhysics());

type Lay = (c: Course) => void;

/** A straight course: a run-up, one section, and a long floor after it. */
function course(lay: Lay, run = 40) {
  const b = new LevelBuilder();
  b.spawnCheckpoint(0, 0, 4);
  const c = new Course(b, [0, 0, 0], { id: 'rides', level: 9, fresh: true });
  c.runway(run);
  const from = c.z;
  lay(c);
  const to = c.z;
  c.runway(48);
  c.finish(c.z - 9);
  b.data.bot = c.bot.map((p) => (Array.isArray(p) ? { p: [p[0], p[1], p[2]], act: p[3], r: p[4] } : p));
  return { data: b.data, from, to, y: c.y };
}
type Built = ReturnType<typeof course>;

const LEVELS: Record<string, Partial<Record<string, number>>> = {
  plain: {},
  some: { stride: 2, spring: 1, glide: 1 },
  fast: { stride: 3, flywheel: 2, spring: 2, endurance: 3 },
  most: Object.fromEntries(ABILITY_IDS.map((id) => [id, 4])),
};

function start(built: Built, levels: keyof typeof LEVELS = 'plain') {
  const evolve = levels === 'plain' ? undefined : { seed: 5, slots: [] };
  const sim = new Simulation(
    testMeta({ spawn: { p: [0, 0, 4], yaw: Math.PI }, killY: -20 }),
    built.data,
    evolve ? { evolve } : {},
  );
  if (sim.evo) {
    Object.assign(sim.evo.levels, LEVELS[levels]);
    sim.evo.restore(sim.evo.carry());
  }
  const seen: Record<string, number> = {};
  sim.events.on('signal', (e) => (seen[e.kind] = (seen[e.kind] ?? 0) + 1));
  return { sim, seen };
}

/** The autopilot through a course; `burst` holds the fastest sprint there is. */
function auto(built: Built, levels: keyof typeof LEVELS, burst = false) {
  const { sim, seen } = start(built, levels);
  const bot = new Bot(sim);
  let top = 0;
  for (let t = 0; t < 120 * 60 && !sim.stats.finished && !sim.stats.deaths; t++) {
    const inp = bot.step();
    inp.burst = burst;
    sim.tick(inp);
    top = Math.max(top, sim.player.speed);
  }
  const p = sim.player.pos;
  const end = `${p.x},${p.y},${p.z},${sim.runTime}`;
  const out = { falls: sim.stats.deaths, finished: sim.stats.finished, seen, end, top };
  sim.dispose();
  return out;
}

/** Forward only (no jump, no steering) unless `act` says otherwise. */
function hold(built: Built, act?: (sim: Simulation) => { jump?: boolean; x?: number }, sprint = true) {
  const { sim, seen } = start(built);
  const states = new Set<MoveState>();
  for (let t = 0; t < 120 * 40 && sim.player.pos.z < built.to - 2 && !sim.stats.deaths; t++) {
    const a = act?.(sim) ?? {};
    sim.tick({
      ...emptyInput(),
      moveZ: 1,
      moveX: a.x ?? 0,
      yaw: FWD,
      sprint,
      jumpPressed: !!a.jump,
      jumpHeld: true,
    });
    states.add(sim.player.state);
  }
  return { sim, seen, states, falls: sim.stats.deaths };
}

describe('the ride sections and the autopilot', () => {
  for (const id of ['bouncePads', 'grindRails', 'swingBars']) {
    const def = SECTIONS.find((s) => s.id === id)!;
    it(`${id}: no falls, at every hardness, with and without upgrades`, { timeout: 120_000 }, () => {
      const falls: string[] = [];
      let runs = 0;
      for (const h of [0.1, 0.3, 0.5, 0.7, 0.85, 1])
        for (let k = 0; k < 4; k++) {
          const built = course((c) => def.lay(c, makeRng(k * 97 + h * 1000), h, null));
          for (const lv of Object.keys(LEVELS))
            for (const burst of [false, true]) {
              const r = auto(built, lv, burst);
              runs++;
              if (r.falls || !r.finished) falls.push(`h${h} k${k} ${lv}${burst ? ' burst' : ''}`);
            }
        }
      expect(falls, `${runs} runs`).toEqual([]);
    });
  }

  it('gives the same run every time', () => {
    const built = course((c) => {
      c.bouncePads(3, 4, 4, 1);
      c.grindRails(3, 84, 1.3, 1, false);
      c.swingBars(4, 13, 1);
    });
    expect(auto(built, 'fast')).toEqual(auto(built, 'fast'));
  });
});

describe('grind rails', () => {
  it('carry a runner who only holds forward to the far side, no slower than they came', () => {
    const { sim, seen, falls } = hold(course((c) => c.grindRails(1, 40, 0.8)));
    expect(falls).toBe(0);
    expect(seen.grind).toBe(1);
    expect(sim.player.speed).toBeGreaterThan(12);
  });
  it('hop to the next rail by themselves where they are laid to', () => {
    const { seen, falls } = hold(course((c) => c.grindRails(2, 66, 1, -1, true)));
    expect(falls).toBe(0);
    expect(seen.grind).toBe(2);
  });
  it('need the hop where they are not', () => {
    expect(hold(course((c) => c.grindRails(2, 66, 1, -1, false))).falls).toBe(1);
  });
  it('let go on a jump at any time', () => {
    let on = 0;
    const { seen, states } = hold(
      course((c) => c.grindRails(1, 40, 0.8)),
      (sim) => ({ jump: sim.player.state === MoveState.Rail && ++on === 60 }),
    );
    expect(states.has(MoveState.Rail)).toBe(true);
    // (straight on along it: it comes down on the rail again)
    expect(seen.grindOff).toBeGreaterThanOrEqual(1);
    expect(seen.grind).toBe(2);
  });
});

describe('bounce pads', () => {
  it('throw a runner who only holds forward from pad to pad and up to the landing', () => {
    const built = course((c) => c.bouncePads(3, 5, 4, 1));
    const { sim, seen, falls } = hold(built);
    expect(falls).toBe(0);
    expect(seen.jumppad).toBe(4);
    expect(sim.player.pos.y).toBeCloseTo(built.y, 1);
  });
});

describe('swinging bars', () => {
  const built = () => course((c) => c.swingBars(3, 12, 0.8));
  const edge = (sim: Simulation, from: number) =>
    sim.player.grounded && sim.player.pos.z > from + 14.2 && sim.player.pos.z < from + 16;
  it('catch a jump and throw on by themselves at the top', () => {
    const b = built();
    const { seen, falls } = hold(b, (sim) => ({ jump: edge(sim, b.from) }));
    expect(falls).toBe(0);
    expect(seen.swing).toBe(3);
    expect(seen.swingOff).toBe(3);
  });
  it('let go early on a jump, at any moment of the swing, and still reach the next', () => {
    for (const wait of [1, 10, 25, 40]) {
      const b = built();
      let hung = 0;
      const { seen, falls } = hold(b, (sim) => {
        hung = sim.player.state === MoveState.Swing ? hung + 1 : 0;
        return { jump: edge(sim, b.from) || hung === wait };
      });
      expect(falls, `after ${wait} ticks`).toBe(0);
      expect(seen.swing).toBe(3);
    }
  });
  it('are in reach of a tired runner, at a walk', () => {
    const b = built();
    const { seen, falls } = hold(b, (sim) => ({ jump: edge(sim, b.from) }), false);
    expect(falls).toBe(0);
    expect(seen.swing).toBe(3);
  });
  it('are missed by a runner who never jumps', () => {
    expect(hold(built()).falls).toBe(1);
  });
});

describe('style', () => {
  it.each([
    ['bouncePads', 'Bounce'],
    ['grindRails', 'Rail grind'],
    ['swingBars', 'Bar swing'],
  ])('%s pay as themselves, never as a long gap too', (id, label) => {
    const kind = SECTIONS.find((s) => s.id === id)!;
    const { sim } = start(course((c) => kind.lay(c, makeRng(3), 0.3, null)));
    const score = new StyleScore(() => ({ sector: 1, distance: 0, risk: 'safe' }));
    score.enter(sim);
    const bot = new Bot(sim);
    const labels = new Set<string>();
    for (let t = 0; t < 120 * 40 && !sim.stats.finished; t++) {
      sim.tick(bot.step());
      score.tick();
      if (score.last) labels.add(score.last.label);
    }
    expect(sim.stats.deaths).toBe(0);
    expect(labels).toContain(label);
    expect(labels).not.toContain('Long gap');
    sim.dispose();
  });
});

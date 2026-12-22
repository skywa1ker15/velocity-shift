/** Style score: what pays and what does not, how it goes stale, the multiplier, and the record. */
import { beforeAll, describe, expect, it } from 'vitest';
import { EndlessRun, SURGE } from '../../src/endless/EndlessRun';
import type { Risk } from '../../src/endless/kinds';
import { buildSector } from '../../src/endless/sector';
import { STYLE, StyleScore } from '../../src/endless/StyleScore';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import type { LevelBuilder } from '../../src/levels/LevelBuilder';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { recordEndless } from '../../src/progression/Progression';
import { defaultSave, sanitizeSave } from '../../src/save/SaveSystem';
import { HOLD, HeldLine } from '../../src/ui/heldLine';
import { makeSim, type Keys } from './harness';

beforeAll(() => initPhysics());

const place = { sector: 1, distance: 0, risk: 'safe' as Risk };
const newScore = (risk: Risk = 'safe') => new StyleScore(() => ({ ...place, risk }));

/** A small course with its score running: `go` plays on, `labels` is every move that paid. */
async function scene(build: (b: LevelBuilder) => void, spawn: [number, number, number] = [0, 0, 0]) {
  const d = await makeSim(build, spawn);
  const score = newScore();
  score.enter(d.sim);
  const labels: string[] = [];
  let last = score.last;
  const tick = (keys: Keys) => {
    d.tick(keys);
    if (!d.sim.dead) score.tick();
    if (score.last !== last) labels.push((last = score.last)!.label);
  };
  const go = (seconds: number, keys: Keys = {}) => {
    for (let i = 0; i < Math.round(seconds * 120); i++)
      tick(i === 0 ? keys : { ...keys, jump: false, slide: undefined, dash: false, attack: false });
  };
  /** Play on until the runner is at `z`. */
  const to = (z: number, keys: Keys = {}) => {
    for (let i = 0; i < 1200 && d.pl.pos.z < z; i++)
      tick(i === 0 ? keys : { ...keys, jump: false, slide: undefined, dash: false, attack: false });
  };
  return { d, score, labels, go, to };
}
const flat = (b: LevelBuilder) => void b.plat(0, 0, 200, 12, 440);
const run: Keys = { moveZ: 1, sprint: true };

describe('what pays', () => {
  it('running, jumping, double jumping, sliding and dashing on flat ground pay nothing', async () => {
    const s = await scene(flat);
    s.go(1, run);
    for (let i = 0; i < 6; i++) {
      s.go(0.9, { ...run, jump: true, jumpHeld: true });
      s.go(0.8, { ...run, slide: true, slideHeld: true });
      s.go(0.3, { ...run, jump: true, jumpHeld: true, slideHeld: false });
      s.go(1, { ...run, jump: true });
      s.go(0.5, { ...run, dash: true });
    }
    expect(s.d.sim.stats.slides).toBeGreaterThan(3);
    expect(s.d.sim.stats.doubleJumps).toBeGreaterThan(3);
    expect(s.labels).toEqual([]);
    expect(s.score.points).toBe(0);
    expect(s.score.mult).toBe(1);
  });

  it('a timed roll pays; the same landing without one does not', async () => {
    const drop = (b: LevelBuilder) => {
      b.plat(0, 6, 0, 8, 20);
      b.plat(0, 0, 60, 8, 100);
    };
    const land = async (roll: boolean) => {
      const s = await scene(drop, [0, 6, 0]);
      s.to(10.5, run);
      while (!s.d.pl.grounded && s.d.pl.pos.y > 1.6) s.go(1 / 120, run);
      s.go(0.6, roll ? { ...run, slide: true } : run);
      return s;
    };
    const rolled = await land(true);
    expect(rolled.labels).toEqual(['Roll']);
    expect(rolled.score.points).toBeGreaterThanOrEqual(70);
    expect((await land(false)).labels).toEqual([]);
  });

  it('a slide pays for the beam it goes under, once per beam', async () => {
    const s = await scene((b) => {
      flat(b);
      b.solid({ p: [0, 1.85, 20], s: [9, 1.4, 1.6], mat: 'alt' });
    });
    s.to(15, run);
    s.go(1.2, { ...run, slide: true, slideHeld: true });
    expect(s.d.pl.pos.z).toBeGreaterThan(21);
    expect(s.labels).toEqual(['Slide under']);
    // back and through again: the same beam is worth nothing now
    const paid = s.score.points;
    s.d.pl.pos.z = 15;
    s.go(1.2, { ...run, slide: true, slideHeld: true });
    expect(s.score.points).toBe(paid);
  });

  it('a leap over open air pays when it is long; a short hop over a crack does not', async () => {
    const jump = async (gap: number) => {
      const s = await scene((b) => {
        b.plat(0, 0, 10, 8, 30);
        b.plat(0, 0, 25 + gap + 30, 8, 60);
      });
      s.to(24, run);
      s.go(0.35, { ...run, jump: true, jumpHeld: true });
      s.go(1.4, { ...run, jump: true, jumpHeld: true });
      expect(s.d.sim.stats.deaths).toBe(0);
      expect(s.d.pl.pos.z).toBeGreaterThan(25 + gap);
      return s;
    };
    expect((await jump(8)).labels).toEqual(['Long gap']);
    expect((await jump(3)).labels).toEqual([]);
  });

  it('passing close to a laser pays once; a wide berth, a slow look and a touch do not', async () => {
    const pass = async (x: number, keys: Keys = run) => {
      const s = await scene(
        (b) => {
          flat(b);
          b.entity({ type: 'hazard', p: [0, 1, 20], s: [1, 2, 4] });
        },
        [x, 0, 0],
      );
      s.to(24, keys);
      s.go(1, keys);
      return s;
    };
    // the kill box reaches 0.5 + 0.55 × 0.35 = 0.69 m from the middle
    const close = await pass(1);
    expect(close.labels).toEqual(['Near miss']);
    expect(close.score.points).toBeGreaterThanOrEqual(80);
    expect((await pass(2)).labels).toEqual([]);
    const hit = await pass(0.4);
    expect(hit.d.sim.stats.deaths).toBeGreaterThan(0);
    expect(hit.labels).toEqual([]);
    const slow = await scene(
      (b) => {
        flat(b);
        b.entity({ type: 'hazard', p: [0, 1, 6], s: [1, 2, 1] });
      },
      [1, 0, 0],
    );
    for (let i = 0; i < 600; i++) {
      slow.go(1 / 120, { moveZ: slow.d.pl.speed > 3 ? 0 : 1 });
    }
    expect(slow.d.pl.pos.z).toBeGreaterThan(8);
    expect(slow.labels).toEqual([]);
  });

  it('a lethal gate that is resting is not a near miss', async () => {
    const s = await scene(
      (b) => {
        flat(b);
        b.entity({
          type: 'mover',
          lethal: true,
          ghost: true,
          telegraph: true,
          s: [1, 2, 4],
          path: [
            [0, 1, 20],
            [0, 4, 20],
          ],
          speed: 9,
          rest: 60,
          pause: 1,
          phase: 3,
        });
      },
      [1, 0, 0],
    );
    s.to(26, run);
    expect(s.labels).toEqual([]);
  });

  it('wall runs pay as a chain, on landing, and a single one does not', async () => {
    const s = await scene(flat);
    const mv = s.d.pl.events;
    s.go(0.5, run);
    mv.emit('wallRunStart', { side: 1 });
    mv.emit('land', { speed: 5, slide: false });
    s.go(0.1, run);
    expect(s.labels).toEqual([]);
    for (let i = 0; i < 3; i++) mv.emit('wallRunStart', { side: i % 2 ? 1 : -1 });
    s.go(0.1, run);
    expect(s.labels).toEqual([]);
    mv.emit('land', { speed: 5, slide: false });
    s.go(0.1, run);
    expect(s.labels).toEqual(['Wall chain ×3']);
    expect(s.score.points).toBe(180);
  });

  it('the blade pays for each clean cut, more in the air; running into things pays a little', async () => {
    const cut = async (how: 'blade' | 'body' | 'ability') => {
      const s = await scene((b) => {
        flat(b);
        b.breakable('core', 0, 0, 12, { ground: 0 });
      });
      if (how === 'ability') s.d.sim.cutObject(0, 'sword');
      else if (how === 'body') s.to(14, run);
      else {
        s.to(8.5, run);
        s.go(0.6, { ...run, attack: true });
        if (!s.d.sim.stats.cuts) s.go(0.6, { attack: true });
      }
      s.go(0.1);
      return s;
    };
    const blade = await cut('blade');
    expect(blade.d.sim.stats.cuts).toBe(1);
    expect(blade.labels).toEqual(['Clean slash']);
    expect((await cut('body')).labels).toEqual(['Smash']);
    expect(blade.score.points).toBeGreaterThan((await cut('body')).score.points);
    expect((await cut('ability')).labels).toEqual([]);
  });

  it('outlasting a surge pays; a fall during it does not', { timeout: 60_000 }, () => {
    const r = new EndlessRun(1);
    const sim = new Simulation(r.sector.meta, r.sector.data, {});
    r.enter(sim);
    const bot = new Bot(sim);
    const got: string[] = [];
    const play = (until: () => boolean) => {
      let last = r.score.last;
      for (let i = 0; i < 120 * 120 && !until() && !sim.stats.finished; i++) {
        sim.tick(bot.step());
        r.tick();
        if (r.score.last !== last) got.push((last = r.score.last)!.label);
      }
    };
    play(() => r.snapshot().surge === 'hunt');
    expect(got).not.toContain('Outran the Fade');
    play(() => r.snapshot().surge === 'calm');
    expect(got).toContain('Outran the Fade');
    // another, and this time the runner falls
    r.score.last = null;
    r.marks.push(0);
    play(() => r.snapshot().surge === 'hunt');
    sim.kill('void');
    play(() => !sim.dead && r.snapshot().surge === 'calm');
    for (let i = 0; i < SURGE.hunt * 120 && !sim.stats.finished; i++) {
      sim.tick(bot.step());
      r.tick();
    }
    expect((r.score.last as { label: string } | null)?.label).not.toBe('Outran the Fade');
    sim.dispose();
  });
});

describe('repeats and the multiplier', () => {
  it('the same move again pays less each time, and soon nothing', () => {
    const s = newScore();
    const pays: number[] = [];
    let was = 0;
    for (let i = 0; i < 12; i++) {
      s.award('roll', 'Roll', 100);
      pays.push(s.points - was);
      was = s.points;
    }
    expect(pays[0]).toBe(100);
    for (let i = 1; i < pays.length; i++) expect(pays[i]).toBeLessThanOrEqual(pays[i - 1]);
    expect(pays.slice(8)).toEqual([0, 0, 0, 0]);
    expect(s.points).toBeLessThan(400);
  });

  it('spamming the one flat-ground move that can pay earns very little next to a varied run', async () => {
    const s = await scene(flat);
    // a double jump and a timed roll, over and over, for half a minute
    let rolls = 0;
    s.d.pl.events.on('roll', () => rolls++);
    s.go(0.5, run);
    for (let i = 0; i < 24; i++) {
      s.go(0.3, { ...run, jump: true, jumpHeld: true });
      s.go(0.1, { ...run, jump: true, jumpHeld: true });
      while (!(s.d.pl.vel.y < -13.2 && s.d.pl.pos.y < 1.7) && !s.d.pl.grounded) s.go(1 / 120, run);
      s.go(0.35, { ...run, slide: true });
      if (s.d.pl.pos.z > 380) s.d.pl.pos.z = 5;
    }
    expect(rolls).toBeGreaterThan(15);
    expect(s.score.points).toBeLessThan(350);
    expect(s.score.mult).toBeLessThanOrEqual(1.5);
    // the same number of moves, mixed
    const v = newScore();
    for (let i = 0; i < rolls; i++) v.award(['roll', 'under', 'gap', 'near', 'cut-air'][i % 5], 'Move', 80);
    expect(v.points).toBeGreaterThan(s.score.points * 6);
  });

  it('varied moves lift it to its ceiling; one move alone hardly lifts it', () => {
    const varied = newScore(),
      same = newScore();
    for (let i = 0; i < 40; i++) {
      varied.award('abcdef'[i % 6], 'Move', 100);
      same.award('a', 'Move', 100);
    }
    expect(varied.mult).toBe(STYLE.maxMult);
    expect(same.mult).toBeLessThanOrEqual(1.5);
  });

  it('it holds for a while, then slips away in small steps, and never below one', async () => {
    const s = await scene(flat);
    for (let i = 0; i < 40; i++) s.score.award('abcdef'[i % 6], 'Move', 100);
    s.go(STYLE.hold - 0.1);
    expect(s.score.mult).toBe(STYLE.maxMult);
    let was = s.score.mult,
      drop = 0;
    for (let i = 0; i < 40; i++) {
      s.go(1);
      drop = Math.max(drop, was - s.score.mult);
      was = s.score.mult;
    }
    expect(drop).toBeLessThanOrEqual(0.5);
    expect(s.score.mult).toBe(1);
  });

  it('a fall takes the multiplier and the chain in hand, and leaves the points', async () => {
    const s = await scene(flat);
    s.go(0.3, run);
    for (let i = 0; i < 12; i++) s.score.award('abc'[i % 3], 'Move', 100);
    const { points, best } = s.score;
    expect(s.score.mult).toBeGreaterThan(1.5);
    for (let i = 0; i < 3; i++) s.d.pl.events.emit('wallRunStart', { side: 1 });
    s.d.sim.kill('void');
    s.go(1);
    expect(s.score.mult).toBe(1);
    expect(s.score.points).toBe(points);
    expect(s.score.best).toBe(best);
  });

  it('a risky sector pays half as much again', () => {
    const safe = newScore(),
      risky = newScore('risky');
    for (const s of [safe, risky]) s.award('roll', 'Roll', 100);
    expect(risky.points).toBe(safe.points * STYLE.risky);
  });

  it('the best moment is the one that paid most, with where it was', () => {
    let distance = 10.7;
    const s = new StyleScore(() => ({ sector: 2, distance, risk: 'safe' }));
    s.award('a', 'Small', 50);
    distance = 99.2;
    s.award('b', 'Big', 200);
    distance = 200;
    s.award('c', 'Middling', 100);
    expect(s.best).toMatchObject({ label: 'Big', sector: 2, distance: 99 });
    expect(s.last?.label).toBe('Middling');
  });
});

describe('over a whole run', () => {
  const play = (seed: number, sectors: number) => {
    const r = new EndlessRun(seed);
    const marks: unknown[] = [];
    for (let n = 1; n <= sectors; n++) {
      const sim = new Simulation(r.sector.meta, r.sector.data, {});
      r.enter(sim);
      const bot = new Bot(sim);
      while (!sim.stats.finished && !r.over) {
        sim.tick(bot.step());
        r.tick();
      }
      const { style, mult, bestMoment } = r.snapshot();
      marks.push({ style, mult, bestMoment, ticks: sim.stats.ticks, z: sim.player.pos.z });
      r.next();
      sim.dispose();
    }
    return marks as { style: number }[];
  };

  it('the same run scores the same, sector by sector, and the score carries on', { timeout: 60_000 }, () => {
    const a = play(3, 2);
    expect(a).toEqual(play(3, 2));
    expect(a[0].style).toBeGreaterThan(500);
    expect(a[1].style).toBeGreaterThan(a[0].style);
  });

  it('watching for style changes nothing about the run', { timeout: 60_000 }, () => {
    const s = buildSector(3, 1);
    const sim = new Simulation(s.meta, s.data);
    const bot = new Bot(sim);
    while (!sim.stats.finished) sim.tick(bot.step());
    expect(play(3, 1)[0]).toMatchObject({ ticks: sim.stats.ticks, z: sim.player.pos.z });
    sim.dispose();
  });
});

describe('the record', () => {
  it('keeps the best style apart from the distance, and says which run set it', () => {
    const save = defaultSave();
    const rec = (distance: number, style: number) => recordEndless(save, { distance, sector: 1, style });
    expect(rec(1000, 800)).toMatchObject({ record: true, styleRecord: true });
    expect(rec(500, 2000)).toMatchObject({ record: false, styleRecord: true });
    expect(rec(1500, 2000)).toMatchObject({ record: true, styleRecord: false });
    expect(rec(1600, 0)).toMatchObject({ styleRecord: false });
    expect(save.endless).toMatchObject({ best: 1600, bestStyle: 2000 });
  });

  it('an older save has none yet; a damaged one is repaired', () => {
    const load = (endless: object) => sanitizeSave({ version: 6, levels: {}, endless }).endless;
    expect(load({ best: 900 })).toMatchObject({ best: 900, bestStyle: 0 });
    expect(load({ best: 900, bestStyle: 'lots' })).toMatchObject({ best: 900, bestStyle: 0 });
    expect(load({ bestStyle: 1234.5 }).bestStyle).toBe(1234);
  });
});

describe('the line that names a move', () => {
  it('holds each one long enough to read, keeps the best of a burst, then goes', () => {
    const line = new HeldLine<{ points: number }>();
    const m = [50, 200, 80].map((points) => ({ points }));
    expect(line.step(1000)).toBe(null);
    line.offer(m[0]);
    line.step(1000);
    expect(line.shown).toBe(m[0]);
    line.offer(m[1]);
    line.offer(m[2]);
    line.offer(m[2]);
    expect(line.step(1200)).toBe(HOLD.least - 200);
    expect(line.shown).toBe(m[0]);
    line.step(1000 + HOLD.least);
    expect(line.shown).toBe(m[1]);
    expect(line.step(1000 + HOLD.least + HOLD.all)).toBe(null);
    expect(line.on).toBe(false);
    // what was already there when the line appeared is not news
    const late = new HeldLine(m[0]);
    late.offer(m[0]);
    late.step(0);
    expect(late.on).toBe(false);
  });
});

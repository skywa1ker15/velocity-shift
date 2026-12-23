/** Moves taught as they come up (endless/Coach.ts), and what is said after a fall. */
import { beforeAll, describe, expect, it } from 'vitest';
import { routeSlots } from '../../src/evolution/slots';
import { SIM_DT } from '../../src/core/loop';
import { fallTip } from '../../src/endless/causes';
import { Coach, LESSONS, placesOf, type Move } from '../../src/endless/Coach';
import { doorCentre } from '../../src/endless/doors';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { buildSector } from '../../src/endless/sector';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';

beforeAll(() => initPhysics());

function start(seed: number, known: string[] = []) {
  const run = new EndlessRun(seed);
  const { meta, data } = run.sector;
  const sim = new Simulation(meta, data, { evolve: { seed: meta.seed, slots: routeSlots(data) } });
  run.enter(sim);
  const learnt: Move[] = [];
  const coach = new Coach(known, (m) => learnt.push(m));
  coach.enter(sim, run);
  return { run, sim, coach, learnt };
}
type Up = { move: Move; from: number; to: number };

const surge = (run: EndlessRun, phase: string) =>
  (run as unknown as { enterPhase(p: string): void }).enterPhase(phase);

/** The autopilot runs `seconds` of the sector; every lesson that came up, and from where to where. */
function watch(o: ReturnType<typeof start>, seconds: number) {
  const bot = new Bot(o.sim),
    ups: Up[] = [];
  for (let t = 0; t < seconds * 120 && !o.sim.stats.finished && !o.run.over; t++) {
    o.sim.tick(bot.step());
    o.run.tick();
    const was = o.coach.now;
    o.coach.update(SIM_DT);
    const along = o.run.route.progress.along;
    if (o.coach.now && o.coach.now !== was) ups.push({ move: o.coach.now, from: along, to: along });
    if (o.coach.now) ups[ups.length - 1].to = along;
  }
  return ups;
}

describe('places on the route', () => {
  it('every sector gives its places in order, each with an end', () => {
    for (let seed = 1; seed <= 25; seed++)
      for (const n of [1, 2, 5]) {
        const ps = placesOf(buildSector(seed, n).data);
        expect(ps.length, `${seed}/${n}`).toBeGreaterThan(0);
        ps.forEach((p, i) => {
          expect(p.end, `${seed}/${n}/${p.move}`).toBeGreaterThan(p.at);
          if (i) expect(p.at).toBeGreaterThanOrEqual(ps[i - 1].at);
        });
      }
  });

  it('reads walls, double jumps, slides, dashes and gates off the line', () => {
    const line = (...acts: (string | undefined)[]) =>
      placesOf({
        checkpoints: [{ p: [0, 0, 0], yaw: 0 }],
        bot: acts.map((act, i) => ({ p: [0, 0, 10 * (i + 1)] as [number, number, number], act })),
      }).map((p) => `${p.move}@${p.at}-${p.end}`);
    expect(line('j', undefined, 'wj', undefined, 'wj', undefined, 's', undefined, 'u', 'jj')).toEqual([
      'wall@10-60',
      'slide@70-90',
      'double@100-110',
    ]);
    expect(line('j+d', 'g', 'j+line', undefined)).toEqual(['dash@10-20', 'gate@20-30', 'jump@30-40']);
  });
});

describe('the coach', () => {
  it('names a move just before the first place that needs it, once, and lets it go when it is made', () => {
    for (const seed of [2, 5, 9, 14]) {
      const o = start(seed);
      const places = placesOf(o.sim.data);
      const ups = watch(o, 60);
      expect(ups.length, String(seed)).toBeGreaterThan(1);
      expect(new Set(ups.map((u) => u.move)).size, String(seed)).toBe(ups.length);
      for (const u of ups) {
        const p = places.find((x) => x.move === u.move);
        if (!p || !['jump', 'slide', 'double', 'wall'].includes(u.move)) continue;
        expect(u.from, `${seed} ${u.move}`).toBeLessThanOrEqual(p.at + 1);
        expect(u.from, `${seed} ${u.move}`).toBeGreaterThan(p.at - 32);
        expect(u.to, `${seed} ${u.move}`).toBeLessThanOrEqual(p.end + 1);
      }
      expect(new Set(o.learnt).size).toBe(o.learnt.length);
    }
  });

  it('keeps the sword back until jumping and sliding are learned', () => {
    for (const seed of [2, 5, 9, 14]) {
      const o = start(seed);
      const order = watch(o, 60).map((u) => u.move);
      if (!order.includes('sword')) continue;
      expect(o.learnt.indexOf('sword')).toBeGreaterThan(o.learnt.indexOf('jump'));
      expect(o.learnt.indexOf('sword')).toBeGreaterThan(o.learnt.indexOf('slide'));
    }
  });

  it('says nothing to someone who knows it all, before the first step, or after a fall at once', () => {
    const o = start(5, Object.keys(LESSONS));
    expect(watch(o, 40)).toEqual([]);
    const fresh = start(5);
    fresh.sim.tick(emptyInput());
    fresh.coach.update(1);
    expect(fresh.coach.now).toBeNull();
  });

  it('a lesson goes once it is out of date, and one that would not be seen is not given', () => {
    const o = start(5, ['jump', 'double', 'slide', 'wall', 'dash', 'gate', 'sword', 'doors']);
    const at = o.run.route.pose(1, { x: 0, y: 0, z: 0, yaw: 0 });
    Object.assign(o.sim.player.pos, { x: at.x, y: at.y, z: at.z });
    o.sim.stats.started = true;
    surge(o.run, 'warn');
    o.coach.update(0.1, 'danger');
    expect(o.coach.now).toBeNull();
    expect(o.learnt).toEqual([]);
    o.coach.update(0.1);
    expect(o.coach.now).toBe('fade');
    // (covered: its time stands still)
    for (let i = 0; i < 100; i++) o.coach.update(0.1, 'danger');
    expect(o.coach.now).toBe('fade');
    surge(o.run, 'calm');
    o.coach.update(0.1);
    expect(o.coach.now).toBeNull();
  });

  it('at the doors only the choice is spoken of', () => {
    const o = start(5);
    const c = doorCentre(o.sim.data.doors!, 'safe');
    const f = o.sim.data.doors!.f;
    Object.assign(o.sim.player.pos, { x: c[0] - f[0] * 30, y: c[1], z: c[2] - f[1] * 30 });
    o.sim.stats.started = true;
    o.coach.now = 'fade';
    surge(o.run, 'warn');
    o.coach.update(0.1, 'doors');
    expect(o.coach.now).toBe('doors');
    Object.assign(o.sim.player.pos, { x: c[0] + f[0] * 5, z: c[2] + f[1] * 5 });
    o.coach.update(0.1);
    expect(o.coach.now).not.toBe('doors');
  });

  it('two falls at the same kind of place bring its lesson back, once', () => {
    const o = start(5, Object.keys(LESSONS));
    const p = placesOf(o.sim.data).find((x) => x.move === 'jump')!;
    const stand = (along: number) => {
      const at = o.run.route.pose(along, { x: 0, y: 0, z: 0, yaw: 0 });
      Object.assign(o.sim.player.pos, { x: at.x, y: at.y, z: at.z });
      o.run.route.place([at.x, at.y, at.z]);
      Object.assign(o.sim.player, { grounded: true });
      o.sim.stats.started = true;
      for (let i = 0; i < 100; i++) o.coach.update(0.02);
    };
    const fall = () => {
      stand(p.at - 1);
      o.sim.kill('void');
      expect(o.coach.at).toBe('jump');
      o.sim.dead = false;
    };
    fall();
    stand(p.at - 5);
    expect(o.coach.now).toBeNull();
    fall();
    stand(p.at - 5);
    expect(o.coach.now).toBe('jump');
    stand(p.end + 3);
    expect(o.coach.now).not.toBe('jump');
    stand(p.at - 5);
    expect(o.coach.now).toBeNull();
  });
});

describe('after a fall', () => {
  const air = { jump: false, double: false, dash: false, wall: false };
  it('says what was missing, in a few words', () => {
    expect(fallTip('fade', 'fade', air)).toBe('Keep moving forward');
    expect(fallTip('void', 'jump', air)).toBe('Jump before the edge');
    expect(fallTip('void', 'jump', { ...air, jump: true })).toBe('Jump again in mid-air');
    expect(fallTip('void', 'double', { ...air, jump: true, double: true })).toBe('Dash in mid-air');
    expect(fallTip('void', 'wall', { ...air, jump: true, wall: true })).toBe('Jump off the wall');
    expect(fallTip('lethal', 'gate', air)).toBe('Wait for the gate');
    for (const reason of ['fade', 'void', 'lethal', 'hazard', 'train', 'tower', 'crushed'])
      for (const at of [null, ...(Object.keys(LESSONS) as Move[])])
        expect(fallTip(reason, at, air).split(' ').length).toBeLessThanOrEqual(5);
  });
});

/** Phase 5: a world that turns (real geometry), breaks open, and the systems that follow it. */
import { beforeAll, describe, expect, test } from 'vitest';
import { Bot } from '../../src/gameplay/Bot';
import { BendMap, eulerFromQuat } from '../../src/levels/bend';
import { Course } from '../../src/levels/sections';
import type { LevelBuilder } from '../../src/levels/LevelBuilder';
import { quatFromEuler } from '../../src/core/math';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { makeSim, type Driver } from './harness';

beforeAll(() => initPhysics());

async function sections(build: (c: Course) => void) {
  let course!: Course;
  const d = await makeSim((b: LevelBuilder) => {
    course = new Course(b, [0, 0, 0], { id: 't', level: 9 });
    build(course);
    const { finishZ } = course.finale();
    course.finish(finishZ);
    b.bot(...course.bot);
  });
  d.settle();
  return d;
}
const runBot = (d: Driver, seconds = 90) => {
  const bot = new Bot(d.sim);
  for (let k = 0; k < seconds * 120 && d.sim.stats.deaths === 0 && !d.sim.stats.finished; k++)
    d.sim.tick(bot.step());
  return bot;
};

describe('bend map', () => {
  test('a left quarter turn maps the straight strip onto an arc and what follows onto +X', () => {
    const R = 28,
      L = (R * Math.PI) / 2;
    const m = new BendMap([{ z: 100, x: 0, y: 0, dir: 1, R, L, w: 12 }]);
    expect(m.frame(50).pt([3, 1, 50])).toEqual([3, 1, 50]);
    const end = m.frame(100 + L);
    expect(end.a).toBeCloseTo(Math.PI / 2);
    const p = end.pt([0, 0, 100 + L]);
    expect(p[0]).toBeCloseTo(R);
    expect(p[2]).toBeCloseTo(100 + R);
    // 10 m further on is 10 m along +X; a point 2 m to the runner's left is 2 m toward -Z... no: +Z→+X is a left turn, so left is now -Z? check by handedness
    const q = m.frame(100 + L + 10).pt([0, 0, 100 + L + 10]);
    expect(q[0]).toBeCloseTo(R + 10);
    expect(q[2]).toBeCloseTo(100 + R);
    // the centreline keeps its distance from the hub all the way round
    for (let s = 0; s <= L; s += L / 8) {
      const c = m.frame(100 + s).pt([0, 0, 100 + s]);
      expect(Math.hypot(c[0] - R, c[2] - 100)).toBeCloseTo(R);
    }
  });

  test('left then right returns to the original heading, offset sideways', () => {
    const R = 20,
      L = (R * Math.PI) / 2;
    const m = new BendMap([
      { z: 0, x: 0, y: 0, dir: 1, R, L, w: 12 },
      { z: L + 10, x: 0, y: 0, dir: -1, R, L, w: 12 },
    ]);
    const f = m.frame(2 * L + 10 + 5);
    expect(f.a).toBeCloseTo(0);
    const p = f.pt([0, 0, 2 * L + 10 + 5]);
    expect(p[0]).toBeCloseTo(2 * R + 10);
    expect(p[2]).toBeCloseTo(2 * R + 5);
  });

  test('euler angles round-trip through a quaternion', () => {
    for (const r of [
      [0.3, -0.8, 1.1],
      [-Math.PI / 2, 0, 0],
      [0, 0, Math.PI / 2],
    ] as const) {
      const e = eulerFromQuat(quatFromEuler(r[0], r[1], r[2]));
      const a = quatFromEuler(r[0], r[1], r[2]),
        b = quatFromEuler(e[0], e[1], e[2]);
      expect(Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)).toBeCloseTo(1, 6);
    }
  });
});

describe('turns', () => {
  test('holding only forward through a left turn: the view follows, the runner stays on the deck and exits heading +X', async () => {
    const d = await sections((c) => {
      c.runway(30);
      c.turn(1);
      c.runway(40);
    });
    const t = d.sim.data.turns![0];
    expect(t.dir).toBe(1);
    const yaw0 = d.inp.yaw;
    // run until well past the turn (heading +X): only W held
    const took = d.until(() => d.pl.pos.x > t.c[0] + 12, { moveZ: 1 }, 20);
    expect(took).toBeGreaterThan(0);
    expect(d.sim.stats.deaths).toBe(0);
    expect(d.inp.yaw - yaw0).toBeCloseTo(Math.PI / 2, 1);
    // on the centreline of the new heading, within a couple of metres
    expect(Math.abs(d.pl.pos.z - (t.c[2] + t.R))).toBeLessThan(2.5);
    expect(d.pl.grounded).toBe(true);
  });

  test('a right turn turns the view the other way', async () => {
    const d = await sections((c) => {
      c.runway(30);
      c.turn(-1);
      c.runway(40);
    });
    const t = d.sim.data.turns![0];
    const yaw0 = d.inp.yaw;
    expect(d.until(() => d.pl.pos.x < t.c[0] - 12, { moveZ: 1 }, 20)).toBeGreaterThan(0);
    expect(d.inp.yaw - yaw0).toBeCloseTo(-Math.PI / 2, 1);
    expect(d.sim.stats.deaths).toBe(0);
  });

  test('the bot finishes a course of turns, an S-bend and every section laid across them, at tiers 0 and 2', async () => {
    const d = await sections((c) => {
      c.runway(30);
      c.turn(1);
      c.hurdles(2);
      c.gaps(3);
      c.breakWall();
      c.turn(-1);
      c.pillarHall();
      c.splitRoute();
      c.sBend(-1);
      c.laserGate();
      c.drawbridge();
      c.collapseRun();
      c.turn(-1);
      c.stairs();
      c.chute();
      c.wallChain();
      c.turn(1);
      c.roll(1);
      c.climbOver();
    });
    expect(d.sim.data.turns).toHaveLength(6);
    for (const tier of [0, 2]) {
      d.sim.director.forced = tier;
      d.sim.restart();
      d.settle();
      runBot(d, 240);
      expect(d.sim.stats.deaths, 'tier ' + tier).toBe(0);
      expect(d.sim.stats.finished, 'tier ' + tier).toBe(true);
    }
  }, 240000);
});

describe('the slashable wall', () => {
  test('the tunnel is sealed until the wall is cut; body contact never opens it; cutting it counts as the shortcut', async () => {
    const d = await sections((c) => c.breakWall());
    const i = d.sim.data.breakables.findIndex((b) => b.kind === 'wall');
    const w = d.sim.data.breakables[i];
    d.pl.reset(w.p[0], w.p[1] + 0.05, w.p[2] - 4, Math.PI);
    d.run(1.5, { moveZ: 1 });
    expect(d.pl.pos.z).toBeLessThan(w.p[2] + 0.4);
    expect(d.sim.broken[i]).toBe(false);
    d.sim.cutObject(i, 'sword');
    d.run(0.4, { moveZ: 0 });
    d.run(2.2, { moveZ: 1 });
    expect(d.pl.pos.z).toBeGreaterThan(w.p[2] + 10);
    expect(d.sim.stats.shortcuts.length).toBe(1);
    expect(d.sim.stats.cutPoints).toBeGreaterThanOrEqual(120);
  });
});

// ----- timed power-ups (Evolve) -----------------------------------------------------------------
import { makeEvoSim } from './harness';
import type { Evolution } from '../../src/evolution/Evolution';
import { POWER, POWERS } from '../../src/evolution/powerups';

const CFG_KEYS = ['sprintSpeed', 'runSpeed', 'softSpeedCap', 'jumpVelocity', 'doubleJumpVelocity'] as const;
async function field(extra?: (b: LevelBuilder) => void) {
  const d = await makeEvoSim((b) => {
    b.plat(0, 0, 60, 30, 160);
    extra?.(b);
  });
  d.settle();
  return { d, evo: d.sim.evo as Evolution };
}
const cfgOf = (d: Driver) => Object.fromEntries(CFG_KEYS.map((k) => [k, d.pl.cfg[k]]));

describe('timed power-ups', () => {
  test('running through a pickup starts its clock; the effects list shows the real time left; it ends by itself', async () => {
    const { d, evo } = await field(
      (b) => ((b.data.powerups ??= []), b.data.powerups.push({ kind: 'haste', p: [0, 1.1, 6] })),
    );
    d.sim.restart();
    d.settle();
    expect(evo.powerItems).toHaveLength(1);
    expect(d.until(() => evo.power.haste > 0, { moveZ: 1 }, 5)).toBeGreaterThan(0);
    expect(evo.powerItems[0].taken).toBe(true);
    const row = evo.effects().find((e) => e.id === 'pw-haste')!;
    expect(row.name).toBe('Haste');
    expect(row.left).toBeCloseTo(POWERS.haste.time, 0);
    d.run(POWERS.haste.time + 0.2, { moveZ: 0 });
    expect(evo.power.haste).toBe(0);
    expect(evo.effects().find((e) => e.id === 'pw-haste')).toBeUndefined();
  });

  test('Haste is really faster, Skybound really jumps higher, and both leave nothing behind', async () => {
    const { d, evo } = await field();
    const base = cfgOf(d);
    d.run(3, { moveZ: 1 });
    const v0 = d.pl.speed;
    d.run(0.05, { jump: true, moveZ: 0 });
    let apex0 = 0;
    d.until(
      () => ((apex0 = Math.max(apex0, d.pl.pos.y)), d.pl.grounded && d.pl.pos.y < 0.1),
      { moveZ: 0 },
      3,
    );
    evo.grantPower('haste');
    evo.grantPower('sky');
    d.run(3, { moveZ: 1 });
    expect(d.pl.speed).toBeGreaterThan(v0 + POWER.hasteAdd - 0.4);
    d.run(0.6, { moveZ: 0 });
    d.run(0.05, { jump: true, moveZ: 0 });
    let apex1 = 0;
    d.until(
      () => ((apex1 = Math.max(apex1, d.pl.pos.y)), d.pl.grounded && d.pl.pos.y < 0.1),
      { moveZ: 0 },
      4,
    );
    expect(apex1).toBeGreaterThan(apex0 * 1.6);
    // let both run out: every value is exactly what it was
    d.run(POWERS.sky.time + 1, { moveZ: 0 });
    expect(evo.power.haste + evo.power.sky).toBe(0);
    expect(cfgOf(d)).toEqual(base);
  });

  test('different power-ups run together; the same one adds time up to twice its duration', async () => {
    const { d, evo } = await field();
    evo.grantPower('blade');
    evo.grantPower('wave');
    evo.grantPower('haste');
    expect(
      evo
        .effects()
        .filter((e) => e.id.startsWith('pw-'))
        .map((e) => e.id)
        .sort(),
    ).toEqual(['pw-blade', 'pw-haste', 'pw-wave']);
    evo.grantPower('wave');
    expect(evo.power.wave).toBeCloseTo(POWERS.wave.time * 2);
    evo.grantPower('wave');
    expect(evo.power.wave).toBeCloseTo(POWERS.wave.time * POWER.cap);
    d.run(1, { moveZ: 0 });
    expect(evo.power.wave).toBeCloseTo(POWERS.wave.time * 2 - 1, 1);
    expect(evo.power.blade).toBeCloseTo(POWERS.blade.time - 1, 1);
  });

  test('Energy Blade reaches what the plain blade cannot', async () => {
    const mk = () => field((b) => b.breakable('crate', 0, 0, 5.2));
    const plain = await mk();
    plain.d.run(0.9, { attack: true, moveZ: 0 });
    expect(plain.d.sim.stats.cuts).toBe(0);
    const long = await mk();
    long.evo.grantPower('blade');
    expect(long.d.sim.sword.reachAdd).toBeGreaterThanOrEqual(POWER.bladeReach);
    long.d.run(0.9, { attack: true, moveZ: 0 });
    expect(long.d.sim.stats.cuts).toBe(1);
  });

  test('Forward Wave: one slash cuts everything down the lane, and nothing off to the side', async () => {
    const { d, evo } = await field((b) => {
      for (const z of [8, 14, 20, 26, 32]) b.breakable('crate', 0, 0, z);
      b.breakable('crate', 9, 0, 16);
      b.breakable('wall', 0, 0, 36);
    });
    evo.grantPower('wave');
    d.run(1.6, { attack: true, moveZ: 0 });
    const bs = d.sim.data.breakables;
    const broken = bs.map((_, i) => d.sim.broken[i]);
    expect(broken.slice(0, 5)).toEqual([true, true, true, true, true]);
    expect(broken[5]).toBe(false);
    expect(broken[6]).toBe(true); // it opens slashable walls from a distance
    expect(evo.waves).toHaveLength(0);
  });

  test('Blade Burst: one slash cuts everything around you, behind included', async () => {
    const { d, evo } = await field((b) => {
      b.breakable('crate', 0, 0, -5);
      b.breakable('crate', 5, 0, 0);
      b.breakable('crate', 0, 0, 12);
    });
    evo.grantPower('burst');
    d.run(0.9, { attack: true, moveZ: 0 });
    expect([0, 1, 2].map((i) => d.sim.broken[i])).toEqual([true, true, false]);
  });

  test('the base simulation (reference runs) has no power-ups', async () => {
    const d = await makeSim((b) => {
      b.plat(0, 0, 60, 30, 160);
      (b.data.powerups ??= []).push({ kind: 'haste', p: [0, 1.1, 6] });
    });
    d.settle();
    expect(d.sim.evo).toBeFalsy();
    const v = d.pl.cfg.sprintSpeed;
    d.run(2, { moveZ: 1 });
    expect(d.pl.cfg.sprintSpeed).toBe(v);
  });
});

// ----- the nine courses ---------------------------------------------------------------------------
import { levels } from '../../src/levels/registry';
import { medalFor } from '../../src/progression/Progression';
import { botRun } from './botdebug';

describe('every course turns, breaks open and runs about 200 s', () => {
  for (const l of levels.filter((x) => !x.meta.training)) {
    test(`${l.meta.id}: turns both ways, a slashable wall, pillars, power-ups, and a 180-230 s reference run`, async () => {
      const r = await botRun(l.meta.id, 300);
      const d = r.sim.data;
      expect(r.finished).toBe(true);
      expect(r.deaths).toBe(0);
      expect(r.time).toBeGreaterThan(180);
      expect(r.time).toBeLessThan(230);
      expect(medalFor(r.time, l.meta.medals)).toBe(3);
      const turns = d.turns ?? [];
      expect(turns.length).toBeGreaterThanOrEqual(4);
      expect(turns.some((t) => t.dir === 1) && turns.some((t) => t.dir === -1)).toBe(true);
      // the reference run really changes heading: it ends well off the old straight line
      const xs = d.bot.map((q) => q.p[0]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(100);
      for (const kind of ['wall', 'pillar', 'container'])
        expect(
          d.breakables.some((b) => b.kind === kind),
          kind,
        ).toBe(true);
      expect(new Set((d.powerups ?? []).map((p) => p.kind)).size).toBeGreaterThanOrEqual(4);
      // the reference line never needs a cut: no sealed route was opened
      expect(r.sim.stats.cuts).toBe(0);
      expect(d.breakables.filter((b, i) => b.kind === 'wall' && r.sim.broken[i])).toHaveLength(0);
    }, 120000);
  }
});

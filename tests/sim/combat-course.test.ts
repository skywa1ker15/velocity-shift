/**
 * The existing game is untouched by the campaign's combat layer: a course never has one, and the
 * layer itself (present but with nothing to fight) changes nothing about how the runner moves or
 * how the sword cuts. Determinism of fights is proved here too.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import { levels } from '../../src/levels/registry';
import { emptyInput, type InputFrame } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { fightOf, lap, makeArena, spawnOf } from './combat-arena';
import { loadCourse, slotsFor } from './course';
import { FWD, makeSim, testMeta } from './harness';

beforeAll(() => initPhysics());

/** A reproducible stream of busy input: running, turning, jumping, dashing, sliding, swinging. */
function inputs(seed: number, ticks: number): InputFrame[] {
  const rng = makeRng(seed);
  const out: InputFrame[] = [];
  let yaw = FWD,
    moveX = 0,
    moveZ = 1,
    slide = false;
  for (let i = 0; i < ticks; i++) {
    if (i % 40 === 0) {
      moveX = Math.round(rng() * 2 - 1);
      moveZ = rng() < 0.8 ? 1 : 0;
      slide = rng() < 0.2;
    }
    yaw += (rng() - 0.5) * 0.06;
    const f = emptyInput();
    f.yaw = yaw;
    f.pitch = (rng() - 0.5) * 0.4;
    f.moveX = moveX;
    f.moveZ = moveZ;
    f.sprint = true;
    f.jumpPressed = rng() < 0.012;
    f.jumpHeld = f.jumpPressed || rng() < 0.5;
    f.dashPressed = rng() < 0.006;
    f.slidePressed = slide && i % 40 === 0;
    f.slideHeld = slide;
    f.attackPressed = rng() < 0.03;
    f.swordPressed = rng() < 0.004;
    out.push(f);
  }
  return out;
}

describe('courses have no combat layer', () => {
  it('every course in the game: no campaign block, and sim.combat is null', async () => {
    expect(levels.length).toBeGreaterThanOrEqual(10);
    for (const l of levels) {
      const data = await loadCourse(l);
      expect(data.campaign, l.meta.id).toBeUndefined();
      const base = new Simulation(l.meta, data);
      expect(base.combat, l.meta.id).toBeNull();
      base.dispose();
      // as the game runs it (Evolve), and even if campaign options are passed by mistake
      const evo = new Simulation(l.meta, data, {
        evolve: { seed: l.meta.seed, slots: slotsFor(l.meta.id) },
        campaign: { difficulty: 'hard', weapons: ['edge', 'fangs'], weapon: 'fangs', integrity: 1 },
      });
      expect(evo.combat, l.meta.id).toBeNull();
      evo.dispose();
    }
  });

  it('a level without a campaign block never gets one, whatever options it is given', async () => {
    const d = await makeSim((b) => b.plat(0, 0, 0, 40, 40), [0, 0, 0], {
      campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' },
    });
    expect(d.sim.combat).toBeNull();
    const seen: string[] = [];
    for (const t of ['enemy', 'integrity', 'fight', 'weapon'] as const)
      d.sim.events.on(t, () => seen.push(t));
    d.run(2, { moveZ: 1, attack: true });
    expect(seen).toEqual([]);
  });

  it('the layer itself changes nothing: the same inputs give the same run, to the bit, with and without it', () => {
    const build = (campaign: boolean) => {
      const b = new LevelBuilder();
      b.spawnCheckpoint(0, 0, 0, FWD);
      b.plat(0, 0, 20, 30, 80);
      b.wall(-6, 0, 20, 0.6, 5, 30);
      b.plat(0, 1.2, 30, 8, 6, { h: 1.2 });
      b.checkpoint(0, 0, 14);
      for (let i = 0; i < 8; i++) b.breakable(i % 2 ? 'crate' : 'target', -3 + i, 0, 6 + i * 3);
      if (campaign) b.data.campaign = {};
      return new Simulation(testMeta({ spawn: { p: [0, 0, 0], yaw: FWD } }), b.data);
    };
    const plain = build(false),
      zone = build(true);
    expect(plain.combat).toBeNull();
    expect(zone.combat).not.toBeNull();
    const stream = inputs(11, 120 * 25);
    for (const f of stream) {
      plain.tick({ ...f });
      zone.tick({ ...f });
      const a = plain.player,
        b = zone.player;
      if (
        !Object.is(a.pos.x, b.pos.x) ||
        !Object.is(a.pos.y, b.pos.y) ||
        !Object.is(a.pos.z, b.pos.z) ||
        !Object.is(a.vel.x, b.vel.x) ||
        !Object.is(a.vel.y, b.vel.y) ||
        !Object.is(a.vel.z, b.vel.z) ||
        a.state !== b.state ||
        plain.sword.phase !== zone.sword.phase ||
        !Object.is(plain.sword.t, zone.sword.t)
      )
        throw new Error(`the runs differ at tick ${plain.stats.ticks}`);
    }
    expect(zone.stats).toEqual(plain.stats);
    expect(zone.broken).toEqual(plain.broken);
    expect(plain.stats.slashes).toBeGreaterThan(20);
    expect(plain.stats.cuts + plain.stats.smashes).toBeGreaterThan(0);
    expect(plain.stats.distance).toBeGreaterThan(50);
    expect(zone.combat!.integrity).toBe(5);
  });
});

describe('combat is deterministic', () => {
  it('the same inputs give the same fight, twice', async () => {
    const make = () => {
      const ringOf = (n: number, rad: number) =>
        Array.from({ length: n }, (_, i) =>
          spawnOf('stalker', Math.cos(i * 1.3) * rad, Math.sin(i * 1.3) * rad),
        );
      return makeArena({
        fights: [
          fightOf(
            'f',
            [[...ringOf(4, 8), spawnOf('bulwark', 0, 7, { yaw: 0 })], ringOf(3, 10), ringOf(5, 9)],
            {},
            13,
            0,
          ),
          fightOf('g', [spawnOf('stalker', 0, 40, { asleep: true })], {}, 6, 40),
        ],
        ground: 60,
      });
    };
    const run = async (replay?: InputFrame[]) => {
      const a = await make();
      const rng = makeRng(5);
      const trace: number[] = [],
        frames: InputFrame[] = [];
      for (let i = 0; i < 120 * 40; i++) {
        // the first run steers by what it sees and records its frames; the second replays them blind
        const f = replay ? { ...replay[i] } : lap(a, rng, 5, 0.012);
        // (a runner who never stops is never caught: stand still for a while every few seconds)
        if (!replay && i % 600 > 380) f.moveZ = 0;
        frames.push({ ...f });
        a.d.sim.tick(f);
        const p = a.d.pl.pos;
        trace.push(p.x, p.y, p.z, a.combat.integrity, a.combat.enemies.length);
        for (const e of a.combat.enemies)
          trace.push(e.id, e.pos.x, e.pos.y, e.pos.z, e.yaw, e.health, e.phaseT, e.guard);
      }
      return {
        frames,
        trace,
        events: a.log.enemy.map((e) => `${e.type}:${e.id}:${e.attack ?? ''}:${e.damage ?? ''}`),
        integrity: a.log.integrity.map((e) => `${e.type}:${e.pips}`),
        fights: a.log.fight.map((e) => `${e.type}:${e.id}:${e.wave}`),
        deaths: a.d.sim.stats.deaths,
      };
    };
    const one = await run();
    const two = await run(one.frames);
    // a real fight happened: tells, attacks, hits both ways
    const count = (k: string) => one.events.filter((e) => e.startsWith(k)).length;
    expect(count('attack')).toBeGreaterThan(5);
    expect(count('hit')).toBeGreaterThan(2);
    expect(one.integrity.length).toBeGreaterThan(2);
    console.log(
      `determinism run: ${count('tell')} tells, ${count('attack')} attacks, ${count('hit')} hits, ${count('death')} defeats, ` +
        `${one.integrity.length} Integrity events, ${one.deaths} deaths, fights ${one.fights.join(' ')}`,
    );
    expect(two.events).toEqual(one.events);
    expect(two.integrity).toEqual(one.integrity);
    expect(two.fights).toEqual(one.fights);
    expect(two.deaths).toBe(one.deaths);
    expect(two.trace.length).toBe(one.trace.length);
    let firstDiff = -1;
    for (let i = 0; i < one.trace.length; i++)
      if (!Object.is(one.trace[i], two.trace[i])) {
        firstDiff = i;
        break;
      }
    expect(firstDiff).toBe(-1);
  });

  it('nothing in the combat simulation uses Math.random or a wall clock', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        if (f.isDirectory()) walk(join(dir, f.name));
        else if (f.name.endsWith('.ts')) files.push(join(dir, f.name));
      }
    };
    walk('src/combat');
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date\(|setTimeout|setInterval/);
    }
  });
});

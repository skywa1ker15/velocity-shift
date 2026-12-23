/** Set pieces: chosen by the seed, passable at every speed, and never caught by their own surge. */
import { beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import { EndlessRun, fadeRetry, surgeClose } from '../../src/endless/EndlessRun';
import type { Risk, SetPieceId, TwistId } from '../../src/endless/kinds';
import { buildSector } from '../../src/endless/sector';
import {
  EASIEST,
  hasSetPiece,
  laySetPiece,
  setPieceOf,
  toPiece,
  type SetPiece,
} from '../../src/endless/setpieces';
import { LOW_GRAVITY, twistOf } from '../../src/endless/twists';
import { Structure } from '../../src/entities/Entities';
import { ABILITY_IDS } from '../../src/evolution/abilities';
import { Bot } from '../../src/gameplay/Bot';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import { Course } from '../../src/levels/sections';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { testMeta } from './harness';

beforeAll(() => initPhysics());

const LEVELS: Record<string, Partial<Record<string, number>>> = {
  plain: {},
  some: { stride: 2, spring: 1, glide: 1 },
  fast: { stride: 3, flywheel: 2, spring: 2, endurance: 3 },
  most: Object.fromEntries(ABILITY_IDS.map((id) => [id, 4])),
};

/** A straight course with one set piece in it. */
function course(id: SetPieceId, e: number, k: number, twist: TwistId | null) {
  const b = new LevelBuilder();
  b.spawnCheckpoint(0, 0, 4);
  const c = new Course(b, [0, 0, 0], { id: 'piece', level: 9, fresh: true });
  c.runway(20);
  let piece!: SetPiece;
  c.place((l) => {
    const laid = laySetPiece(l, id, makeRng(k * 31), e, twist);
    piece = laid.piece;
    return laid.next;
  });
  c.runway(30);
  c.finish(c.z - 9);
  b.data.bot = c.bot.map((p) => (Array.isArray(p) ? { p: [p[0], p[1], p[2]], act: p[3], r: p[4] } : p));
  return { data: b.data, piece };
}

/** The autopilot over it: true if it came through without a fall. */
function clears(id: SetPieceId, e: number, k: number, twist: TwistId | null, lv: string, burst: boolean) {
  const { data, piece } = course(id, e, k, twist);
  const meta = testMeta({
    spawn: { p: [0, 0, 4], yaw: Math.PI },
    killY: -80,
    ...(twist === 'lowGravity' && { gravity: LOW_GRAVITY }),
  });
  const sim = new Simulation(meta, data, lv === 'plain' ? {} : { evolve: { seed: 5, slots: [] } });
  if (sim.evo) {
    Object.assign(sim.evo.levels, LEVELS[lv]);
    sim.evo.restore(sim.evo.carry());
  }
  const bot = new Bot(sim);
  let through = false;
  for (let t = 0; t < 120 * 45 && !through && !sim.dead; t++) {
    const inp = bot.step();
    inp.burst = burst;
    sim.tick(inp);
    const at = toPiece(piece, sim.player.pos);
    if (piece.pit && at.z > 0 && at.z < piece.end && at.y < piece.pit.y) break;
    through = at.z >= piece.end + 8 && at.y > piece.endY - 1;
  }
  sim.dispose();
  return through;
}

/** Sector `n` of a run, behind either door, with the Fade in it. */
function runAt(seed: number, n: number, risk: Risk) {
  const run = new EndlessRun(seed);
  const own = run as unknown as { newRoute(): EndlessRun['route']; setMarks(): void };
  run.sector = buildSector(seed, n, risk);
  run.route = own.newRoute();
  own.setMarks();
  return run;
}

describe('which set piece', () => {
  it('sectors 2, 4 and 6 have one, then every third; never the same twice running, and all three turn up', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let last: SetPieceId | null = null;
      for (let n = 1; n <= 30; n++) {
        const id = setPieceOf(seed, n);
        expect(id === null).toBe(![2, 4, 6, 9, 12, 15, 18, 21, 24, 27, 30].includes(n));
        expect(hasSetPiece(n)).toBe(id !== null);
        if (!id) continue;
        expect(id).not.toBe(last);
        if (twistOf(seed, n) === 'lowGravity') expect(id).not.toBe('longSlide');
        seen.add(`${n > 2 ? 'later' : 'first'} ${id}`);
        last = id;
      }
    }
    expect(seen.size).toBe(6);
  });

  it('both doors lead to the same one, the risky one harder, about two thirds of the way along', () => {
    for (let seed = 1; seed <= 12; seed++)
      for (const n of [4, 6, 9, 12]) {
        const safe = buildSector(seed, n, 'safe'),
          risky = buildSector(seed, n, 'risky');
        expect(safe.setPiece).toBe(setPieceOf(seed, n));
        expect(risky.setPiece).toBe(safe.setPiece);
        expect(risky.piece!.e).toBeGreaterThan(safe.piece!.e);
        for (const risk of ['safe', 'risky'] as const) {
          const run = runAt(seed, n, risk);
          const at = run.route.alongOf(run.sector.piece!.origin) / run.route.length;
          expect(at, `seed ${seed} sector ${n} ${risk}`).toBeGreaterThan(0.45);
          expect(at, `seed ${seed} sector ${n} ${risk}`).toBeLessThan(0.82);
        }
      }
    expect(buildSector(1, 3).piece).toBeNull();
  });
});

describe('set pieces and the autopilot', () => {
  for (const id of ['towerFall', 'trainRoof', 'longSlide'] as const)
    it(`${id}: no falls, at any hardness, with and without upgrades`, { timeout: 240_000 }, () => {
      const falls: string[] = [];
      for (const twist of id === 'longSlide' ? [null] : [null, 'lowGravity' as const])
        for (const e of [EASIEST, 0, 0.35, 0.65, 1])
          for (const k of id === 'longSlide' ? [1, 2, 3, 4] : [1, 2])
            for (const lv of Object.keys(LEVELS))
              for (const burst of [false, true])
                if (!clears(id, e, k, twist, lv, burst))
                  falls.push(`${twist ?? 'plain'} e${e} k${k} ${lv}${burst ? ' burst' : ''}`);
      expect(falls).toEqual([]);
    });
});

describe('a set piece in a run', () => {
  /** Play until the set piece is behind the runner (`stop`: until it has begun). */
  function play(seed: number, n: number, risk: Risk) {
    const run = runAt(seed, n, risk);
    const sim = new Simulation(run.sector.meta, run.sector.data);
    run.enter(sim);
    const piece = run.sector.piece!;
    const bot = new Bot(sim);
    let nearest = Infinity,
      hunted = false;
    for (let t = 0; t < 120 * 240 && !sim.stats.finished && !run.over; t++) {
      sim.tick(bot.step());
      run.tick();
      const z = toPiece(piece, sim.player.pos).z;
      if (z > 0 && z < piece.end && !sim.dead && !run.snapshot().setPieces) {
        nearest = Math.min(nearest, run.snapshot().gap);
        hunted ||= run.snapshot().surge === 'hunt';
      }
    }
    return { run, sim, nearest, hunted };
  }

  it('is hunted by the Fade, never caught, and pays once', { timeout: 240_000 }, () => {
    const seen = new Set<string>();
    for (const [seed, n, risk] of [
      [1, 4, 'safe'],
      [2, 2, 'risky'],
      [3, 6, 'safe'],
      [4, 6, 'risky'],
      [5, 9, 'safe'],
      [6, 9, 'risky'],
    ] as const) {
      const { run, sim, nearest, hunted } = play(seed, n, risk);
      const what = `seed ${seed} sector ${n} ${risk} ${run.sector.setPiece}`;
      seen.add(run.sector.setPiece!);
      expect(run.causes, what).toEqual([]);
      expect(sim.stats.finished, what).toBe(true);
      expect(run.snapshot().setPieces, what).toBe(1);
      expect(hunted, what).toBe(true);
      expect(nearest, what).toBeGreaterThan(5);
      expect(nearest, what).toBeLessThan(surgeClose(n) + 12);
      run.leave();
      sim.dispose();
    }
    expect(seen.size).toBe(3);
  });

  it('a fall in it costs a life, says why, and starts it again from its checkpoint', () => {
    for (const id of ['towerFall', 'trainRoof'] as const) {
      const seed = Array.from({ length: 40 }, (_, i) => i + 1).find((s) => setPieceOf(s, 4) === id)!;
      const run = runAt(seed, 4, 'safe');
      const sim = new Simulation(run.sector.meta, run.sector.data);
      run.enter(sim);
      const piece = run.sector.piece!;
      const bot = new Bot(sim);
      let fell = false;
      for (let t = 0; t < 120 * 240 && !sim.stats.finished; t++) {
        const inp = bot.step();
        // once on it, straight off its side, until that has cost a life
        const at = toPiece(piece, sim.player.pos);
        if (!fell && at.z > 4 && at.z < piece.end && Math.abs(at.x) < 14) {
          inp.moveX = 1;
          inp.moveZ = 0;
          inp.jumpPressed = inp.jumpHeld = false;
        }
        sim.tick(inp);
        run.tick();
        fell ||= sim.dead;
      }
      expect(run.causes).toEqual([id === 'towerFall' ? 'tower' : 'train']);
      expect(sim.stats.finished).toBe(true);
      expect(run.snapshot().setPieces).toBe(1);
      run.leave();
      sim.dispose();
    }
  });

  it('Aegis pulls a runner back to the run-up, with the tower whole and the Fade behind them', () => {
    for (const id of ['towerFall', 'trainRoof'] as const) {
      const seed = Array.from({ length: 40 }, (_, i) => i + 1).find((s) => setPieceOf(s, 4) === id)!;
      const run = runAt(seed, 4, 'safe');
      const sim = new Simulation(run.sector.meta, run.sector.data, { evolve: { seed: 5, slots: [] } });
      const evo = sim.evo!;
      evo.voidReady = true;
      run.enter(sim);
      let caught = 0;
      evo.events.on('aegis', (e) => (caught += e.kind === 'void' ? 1 : 0));
      const piece = run.sector.piece!;
      const bot = new Bot(sim);
      for (let t = 0; t < 120 * 240 && !sim.stats.finished && !run.over; t++) {
        const at = toPiece(piece, sim.player.pos);
        const inp = bot.step();
        if (!caught && at.z > 32 && at.z < piece.end && Math.abs(at.x) < 14) {
          inp.moveX = 1;
          inp.moveZ = 0;
          inp.jumpPressed = inp.jumpHeld = false;
        }
        sim.tick(inp);
        run.tick();
        if (caught) break;
      }
      expect(caught, id).toBe(1);
      expect(sim.dead).toBe(false);
      const back = toPiece(piece, sim.player.pos);
      expect(back.z, id).toBeLessThan(1);
      expect(run.snapshot().gap).toBeGreaterThanOrEqual(fadeRetry(4) - 1);
      sim.tick(bot.step());
      run.tick();
      expect(run.causes).toEqual([]);
      for (const s of sim.entities) if (s instanceof Structure) expect(s.stage).toBeLessThan(3);
      run.leave();
      sim.dispose();
    }
  });

  it('the tower is down before the fastest runner is there, and each storey falls behind them', () => {
    const { data, piece } = course('towerFall', 1, 1, null);
    const sim = new Simulation(testMeta({ spawn: { p: [0, 0, 4], yaw: Math.PI }, killY: -80 }), data);
    const storeys = sim.entities.filter((e): e is Structure => e instanceof Structure);
    expect(storeys.length).toBeGreaterThan(5);
    const bot = new Bot(sim);
    let boosted = false;
    for (let t = 0; t < 120 * 30 && !sim.stats.finished && !sim.dead; t++) {
      sim.tick(bot.step());
      const z = toPiece(piece, sim.player.pos).z;
      if (z > -26 && !boosted) {
        boosted = true;
        sim.player.vel.z = 38;
      }
      if (z > -3.5 && z < 0) for (const s of storeys) expect(s.arrived).toBe(true);
      if (z > piece.end + 12) expect(storeys.every((s) => s.stage >= 3)).toBe(true);
    }
    expect(boosted).toBe(true);
    sim.dispose();
  });
});

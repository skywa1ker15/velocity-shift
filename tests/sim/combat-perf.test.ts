/**
 * The cost of combat: with eight enemies active (the thinking budget), one combat tick must cost
 * well under a millisecond on average. The number is printed.
 */
import { describe, expect, it } from 'vitest';
import { makeRng } from '../../src/core/math';
import { fightOf, lap, makeArena, spawnOf } from './combat-arena';

describe('performance', () => {
  it('eight active enemies cost well under a millisecond per tick', async () => {
    const sp = [
      ...Array.from({ length: 6 }, (_, i) => spawnOf('stalker', Math.cos(i) * 9, Math.sin(i) * 9)),
      spawnOf('bulwark', 0, 8, { yaw: 0 }),
      spawnOf('bulwark', 0, -8),
    ];
    const a = await makeArena({ fights: [fightOf('f', sp, {}, 16, 0)] });
    // nobody falls, so all eight stay active for the whole measurement
    a.combat.runner.invuln = 1e9;
    for (const e of a.combat.enemies) e.health = e.maxHealth = 1e9;
    // warm up first (everyone engaged, the code compiled): the steady state is what is measured
    const warm = makeRng(9);
    for (let i = 0; i < 120 * 20; i++) a.d.sim.tick(lap(a, warm, 5, 0.04));
    const cb = a.combat;
    const tick = cb.tick.bind(cb);
    const N = 120 * 60;
    const times = new Float64Array(N);
    let n = 0;
    cb.tick = (inp) => {
      const t0 = performance.now();
      tick(inp);
      times[n++] = performance.now() - t0;
    };
    // the runner laps among them, cutting, for a minute of game time
    const rng = makeRng(3);
    let active = 8,
      hits = 0;
    a.d.sim.events.on('enemy', (e) => void (e.type === 'hit' && hits++));
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      a.d.sim.tick(lap(a, rng, 5, 0.04));
      active = Math.min(
        active,
        a.enemies().filter((e) => e.aware && e.phase !== 'idle' && e.phase !== 'asleep').length,
      );
    }
    const whole = (performance.now() - t0) / N;
    expect(n).toBe(N);
    expect(active).toBe(8);
    expect(hits).toBeGreaterThan(20);
    const avg = times.reduce((x, y) => x + y, 0) / N;
    const sorted = times.slice().sort();
    const p99 = sorted[Math.floor(N * 0.99)];
    // the same average without the slowest 1% of ticks (pauses of the test process, not of the simulation)
    const kept = Math.floor(N * 0.99);
    let trimmed = 0;
    for (let i = 0; i < kept; i++) trimmed += sorted[i];
    trimmed /= kept;
    console.log(
      `combat tick with 8 active enemies: ${(avg * 1000).toFixed(1)} µs average (${(trimmed * 1000).toFixed(1)} µs without the slowest 1%), ` +
        `${(p99 * 1000).toFixed(1)} µs 99th percentile, ${sorted[N - 1].toFixed(3)} ms worst single tick, over ${N} ticks ` +
        `(whole simulation tick: ${(whole * 1000).toFixed(1)} µs average)`,
    );
    // under a millisecond on average even counting every pause of a busy test machine, and well
    // under (a quarter of one) for the simulation's own work
    expect(avg).toBeLessThan(1);
    expect(trimmed).toBeLessThan(0.25);
    expect(p99).toBeLessThan(1);
  });
});

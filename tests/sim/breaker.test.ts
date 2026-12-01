/**
 * The Breaker through the real simulation (docs/campaign/04): chapter 3 (emberlock). A wide, slow
 * swing that hits everything in its arc with a heavy blow and breaks stone and metal; the Slam: from
 * the air a drop into a shockwave, on the ground an uppercut that throws the runner up; a
 * Forgehand takes the maul full on its plate. Deterministic.
 */
import { describe, expect, it } from 'vitest';
import type { CombatSimEvents, EnemySpawn } from '../../src/campaign/contract';
import { BreakerWeapon, SLAM, SWING, UPPER } from '../../src/combat/weapons/breaker';
import { fightOf, FWD, makeArena, place, spawnOf, yawTo, type Arena } from './combat-arena';
import type { LevelBuilder } from '../../src/levels/LevelBuilder';

const BREAKER = { weapons: ['edge', 'breaker'] as ('edge' | 'breaker')[], weapon: 'breaker' as const };
const statue = (kind: EnemySpawn['kind'], x: number, z: number, more: Partial<EnemySpawn> = {}) =>
  spawnOf(kind, x, z, { asleep: true, wake: 99, yaw: yawTo(x, z, 0, 0), ...more });

async function arena(spawns: EnemySpawn[], build?: (b: LevelBuilder) => void) {
  const a = await makeArena({ fights: [fightOf('f', spawns, {}, 14, 0)], options: BREAKER, build });
  const uses: CombatSimEvents['weaponUse'][] = [];
  a.d.sim.events.on('weaponUse', (e) => uses.push(e));
  const w = a.combat.rack.weaponOf('breaker') as BreakerWeapon;
  return { a, uses, w };
}
const hits = (a: Arena) => a.log.enemy.filter((x) => x.type === 'hit' && x.by === 'breaker');
const alt = (a: Arena) => {
  a.d.inp.altPressed = true;
  a.d.tick();
  a.d.inp.altPressed = false;
};

describe('the Breaker', () => {
  it('is on the rack and in hand, ready', async () => {
    const { a, w } = await arena([]);
    expect(a.combat.rack.current).toBe('breaker');
    expect(w.phase).toBe('ready');
  });

  it('a swing winds up, then strikes everything in its arc at once, heavy; then recovers', async () => {
    const { a, w, uses } = await arena([
      statue('stalker', -1.6, 2),
      statue('stalker', 1.6, 2),
      statue('stalker', 0, -6),
    ]);
    place(a, 0, 0, FWD);
    a.d.tick({ attack: true });
    expect(uses.map((u) => u.move)).toEqual(['swing']);
    expect(w.busy).toBe(true);
    expect(hits(a)).toHaveLength(0);
    a.d.run(SWING.windup + 0.02);
    // the two in front, not the one behind
    expect(hits(a)).toHaveLength(2);
    expect(w.last.move).toBe('swing');
    a.d.run(SWING.recover + 0.02);
    expect(w.busy).toBe(false);
  });

  it('breaks stone and metal as well as wood', async () => {
    const { a } = await arena([], (b) => {
      b.breakable('crate', -0.8, 0, 1.6);
      b.breakable('urn', 0.8, 0, 1.6);
      b.breakable('barrel', 0, 0, 2.2);
    });
    place(a, 0, 0, FWD);
    a.d.tick({ attack: true });
    a.d.run(SWING.windup + SWING.recover + 0.1);
    const bs = a.d.sim.data.breakables;
    for (let i = 0; i < bs.length; i++) expect(a.d.sim.broken[i], bs[i].kind).toBe(true);
  });

  it('a Forgehand takes the maul full on its plate', async () => {
    const { a } = await arena([statue('forgehand', 0, 2.4)]);
    place(a, 0, 0, FWD);
    a.d.tick({ attack: true });
    a.d.run(SWING.windup + 0.05);
    const h = hits(a);
    expect(h).toHaveLength(1);
    expect(h[0].damage).toBe(SWING.damage);
  });

  it('on the ground the Slam is an uppercut: a blow in front, and the runner goes up', async () => {
    const { a, w, uses } = await arena([statue('stalker', 0, 2)]);
    place(a, 0, 0, FWD);
    const y0 = a.d.pl.pos.y;
    alt(a);
    expect(uses.map((u) => u.move)).toEqual(['upper']);
    expect(hits(a)).toHaveLength(1);
    expect(a.d.pl.vel.y).toBeGreaterThan(UPPER.lift * 0.8);
    a.d.run(0.3);
    expect(a.d.pl.pos.y).toBeGreaterThan(y0 + 1.5);
    // and it has a cooldown
    expect(w.cooldown).toBeGreaterThan(0);
  });

  it('from the air the Slam drives down and rings out a shockwave on landing', async () => {
    const { a, w, uses } = await arena([
      statue('stalker', 3, 2),
      statue('stalker', -3, -2),
      statue('stalker', 0, 12),
    ]);
    place(a, 0, 0, FWD);
    a.d.tick({ jump: true });
    a.d.run(0.25);
    expect(a.d.pl.grounded).toBe(false);
    alt(a);
    expect(uses.map((u) => u.move)).toContain('slam');
    expect(a.d.pl.vel.y).toBeLessThan(-SLAM.drop * 0.8);
    a.d.until(() => w.last.move === 'slam', {}, 2);
    // the two near, not the one far away
    expect(hits(a)).toHaveLength(2);
  });

  it('is deterministic', async () => {
    const run = async () => {
      const { a, w } = await arena([statue('stalker', -1.6, 2), statue('forgehand', 1.6, 2.4)]);
      place(a, 0, 0, FWD);
      for (let k = 0; k < 4; k++) {
        a.d.tick({ attack: true });
        a.d.run(0.9);
      }
      alt(a);
      a.d.run(1);
      return [w.last.serial, hits(a).length, a.d.pl.pos.x, a.d.pl.pos.y, a.d.pl.pos.z];
    };
    expect(await run()).toEqual(await run());
  });
});

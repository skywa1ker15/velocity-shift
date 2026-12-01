/**
 * The Arc Caster through the real simulation (docs/campaign/04): bolts along the view at what the
 * aim cone finds, one charge each; the cell refills faster at speed (on the rack too); the Arc,
 * charged by holding the alternate attack, chains to nearby enemies or pierces a line; armour turns
 * it aside. Deterministic.
 */
import { describe, expect, it } from 'vitest';
import type { CombatSimEvents, EnemySpawn } from '../../src/campaign/contract';
import { ARC, BOLT, CasterWeapon, CELL, casterClass } from '../../src/combat/weapons/caster';
import { fightOf, makeArena, spawnOf, yawTo, type Arena } from './combat-arena';

const CASTER = { weapons: ['edge', 'caster'] as ('edge' | 'caster')[], weapon: 'caster' as const };
const statue = (kind: EnemySpawn['kind'], x: number, z: number, more: Partial<EnemySpawn> = {}) =>
  spawnOf(kind, x, z, { asleep: true, wake: 99, yaw: yawTo(x, z, 0, 0), ...more });

async function arena(spawns: EnemySpawn[]) {
  const a = await makeArena({ fights: [fightOf('f', spawns, {}, 14, 0)], options: CASTER });
  const uses: CombatSimEvents['weaponUse'][] = [];
  a.d.sim.events.on('weaponUse', (e) => uses.push(e));
  const caster = a.combat.rack.weaponOf('caster') as CasterWeapon;
  return { a, uses, caster };
}
const hits = (a: Arena) => a.log.enemy.filter((x) => x.type === 'hit' && x.by === 'caster');
/** Look at (x, z) from where the runner stands, level. */
const look = (a: Arena, x: number, z: number) => {
  const p = a.d.pl.pos;
  a.d.inp.yaw = yawTo(p.x, p.z, x, z);
  a.d.inp.pitch = -0.04;
};

describe('the Arc Caster', () => {
  it('is on the rack and in hand, with a full cell', async () => {
    const { a, caster } = await arena([]);
    expect(a.combat.rack.current).toBe('caster');
    expect(caster.charges).toBe(CELL);
  });

  it('a bolt hits what it is aimed at, far away, for one charge; then a short cooldown', async () => {
    const { a, caster, uses } = await arena([statue('stalker', 0, 12)]);
    look(a, 0, 12);
    a.d.tick({ attack: true });
    expect(uses.map((u) => u.move)).toEqual(['bolt']);
    expect(hits(a)).toHaveLength(1);
    expect(hits(a)[0].damage).toBe(BOLT.light);
    expect(caster.charges).toBeLessThan(CELL);
    expect(caster.charges).toBeGreaterThanOrEqual(CELL - 1);
    // pressed again at once: still cooling down
    a.d.tick({ attack: true });
    expect(uses).toHaveLength(1);
    a.d.run(BOLT.cooldown + 0.05);
    a.d.tick({ attack: true });
    expect(uses).toHaveLength(2);
  });

  it('misses what it is not aimed at, and nothing goes through a wall', async () => {
    const { a } = await arena([statue('stalker', 6, 10)]);
    look(a, -6, 10);
    a.d.tick({ attack: true });
    expect(hits(a)).toHaveLength(0);
    const walled = await makeArena({
      fights: [fightOf('f', [statue('stalker', 0, 12)], {}, 14, 0)],
      options: CASTER,
      build: (b) => b.solid({ p: [0, 1.5, 6], s: [6, 3, 0.6], mat: 'base' }),
    });
    look(walled, 0, 12);
    walled.d.tick({ attack: true });
    expect(walled.log.enemy.filter((x) => x.type === 'hit' && x.by === 'caster')).toHaveLength(0);
  });

  it('runs dry after eight bolts, and refills faster on the run than standing', async () => {
    const { a, caster } = await arena([]);
    for (let i = 0; i < 12; i++) {
      a.d.tick({ attack: true });
      a.d.run(BOLT.cooldown + 0.02);
    }
    expect(caster.charges).toBeLessThan(1.5);
    const c0 = caster.charges;
    a.d.run(1);
    const standing = caster.charges - c0;
    const c1 = caster.charges;
    a.d.run(1, { moveZ: 1, sprint: true });
    const running = caster.charges - c1;
    expect(running).toBeGreaterThan(standing * 1.8);
  });

  it('the Arc: held to charge, it chains from the target to the enemies near it', async () => {
    const { a, caster, uses } = await arena([
      statue('stalker', 0, 12),
      statue('stalker', 2.5, 13),
      statue('stalker', -2.5, 13),
    ]);
    look(a, 0, 12);
    a.d.inp.altHeld = true;
    a.d.run(ARC.charge * 0.5);
    expect(caster.charge).toBeGreaterThan(0);
    expect(caster.busy).toBe(true);
    a.d.run(ARC.charge * 0.6);
    a.d.inp.altHeld = false;
    a.d.tick();
    expect(uses.map((u) => u.move)).toContain('arc');
    const ids = new Set(hits(a).map((h) => h.id));
    expect(ids.size).toBe(3);
    expect(caster.last.kind).toBe('arc');
    expect(caster.last.to.length).toBe(3);
    expect(caster.charges).toBeLessThan(CELL - ARC.cost + 0.5);
  });

  it('let go too soon, the Arc is dropped and costs nothing', async () => {
    const { a, caster, uses } = await arena([statue('stalker', 0, 12)]);
    look(a, 0, 12);
    a.d.inp.altHeld = true;
    a.d.run(ARC.charge * 0.4);
    a.d.inp.altHeld = false;
    a.d.tick();
    expect(uses).toHaveLength(0);
    expect(caster.charges).toBeGreaterThan(CELL - 0.01);
  });

  it('heavies take half; armour turns it aside', async () => {
    expect(casterClass('stalker')).toBe('light');
    expect(casterClass('mason')).toBe('heavy');
    expect(casterClass('forgehand')).toBe('armour');
    const { a } = await arena([statue('mason', 0, 10)]);
    look(a, 0, 10);
    a.d.tick({ attack: true });
    // (half a bolt, and a mason's stone takes the edge off light blows again)
    expect(hits(a)[0].damage).toBeGreaterThan(0);
    expect(hits(a)[0].damage).toBeLessThanOrEqual(BOLT.light * 0.5);
  });

  it('is deterministic', async () => {
    const run = async () => {
      const { a, caster } = await arena([statue('stalker', 0, 12), statue('stalker', 3, 14)]);
      look(a, 0, 12);
      for (let i = 0; i < 6; i++) {
        a.d.tick({ attack: true });
        a.d.run(0.2, { moveZ: 1 });
      }
      return JSON.stringify([caster.charges, hits(a).map((h) => [h.id, h.damage])]);
    };
    expect(await run()).toBe(await run());
  });
});

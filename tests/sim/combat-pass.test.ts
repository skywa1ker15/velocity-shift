/**
 * The first combat pass (Chapter 1): attacks that catch a runner who only keeps moving while a
 * dodge at the right moment still works, poise against stun-locks, a soft body between the runner
 * and enemies, blade cuts on enemies in the sword's chain and Evolve's area cuts reaching enemies.
 */
import { describe, expect, it } from 'vitest';
import { DIFFICULTY, MIN_TELL, STAGGER_GUARD } from '../../src/combat/config';
import { stalker } from '../../src/combat/kinds/stalker';
import { newBlow } from '../../src/combat/types';
import { emptyInput } from '../../src/movement/types';
import { FWD, fightOf, makeArena, place, spawnOf, yawTo, type Arena } from './combat-arena';

/** A runner sprinting round (0, z0) at radius r, never stopping, never dodging. */
function circle(a: Arena, z0: number, r: number, seconds: number) {
  const f = emptyInput();
  f.sprint = true;
  f.moveZ = 1;
  for (let i = 0; i < seconds * 120; i++) {
    const p = a.d.pl.pos;
    const ahead = Math.atan2(p.z - z0, p.x) + 0.5;
    f.yaw = yawTo(p.x, p.z, Math.cos(ahead) * r, z0 + Math.sin(ahead) * r);
    a.d.sim.tick(f);
  }
}

const blow = (a: Arena, heavy = false, damage = 0) => {
  const b = newBlow();
  const p = a.d.pl.pos;
  b.heavy = heavy;
  b.damage = damage;
  b.fx = p.x;
  b.fy = p.y + 1.6;
  b.fz = p.z;
  return b;
};

describe('attacks catch a runner who only keeps moving', () => {
  it('sprinting in circles round a Stalker is not immunity (standard and hard)', async () => {
    for (const difficulty of ['standard', 'hard'] as const) {
      const a = await makeArena({
        fights: [fightOf('f', [spawnOf('stalker', 0, 8, { yaw: 0 })], {}, 16, 8)],
        options: { difficulty },
      });
      place(a, 6, 8);
      circle(a, 8, 6, 20);
      const hits = a.log.integrity.filter((e) => e.type === 'damage').length;
      console.log(`${difficulty}: a runner circling at a sprint for 20 s was hit ${hits} times`);
      expect(hits, difficulty).toBeGreaterThanOrEqual(2);
    }
  });

  it('the aim leads within limits, and every wind-up is still at least the minimum tell', async () => {
    for (const d of Object.values(DIFFICULTY)) {
      expect(d.lead).toBeGreaterThanOrEqual(0);
      expect(d.lead).toBeLessThanOrEqual(1);
    }
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 8, { yaw: 0 })], {}, 16, 8)] });
    place(a, 6, 8);
    circle(a, 8, 6, 12);
    const tells = a.log.enemy.filter((e) => e.type === 'tell');
    expect(tells.length).toBeGreaterThan(0);
    for (const t of tells) expect(t.seconds!).toBeGreaterThanOrEqual(MIN_TELL);
  });

  it('a jump timed over the lunge still clears it', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 14, 0)] });
    const e = a.first();
    let lunges = 0,
      was = '';
    for (let i = 0; i < 120 * 20 && lunges < 3; i++) {
      const p = a.d.pl.pos;
      // jump as the dive is let go (it is low: the jump carries the runner over it)
      const late = e.phase === 'windup' && e.phaseDur - e.phaseT < 0.07;
      a.d.tick({
        yaw: yawTo(p.x, p.z, e.pos.x, e.pos.z),
        jump: late && a.d.pl.grounded,
        jumpHeld: late || e.phase === 'attack',
      });
      if (e.phase === 'recover' && was === 'attack') lunges++;
      was = e.phase;
    }
    expect(lunges).toBe(3);
    expect(a.combat.damageTaken).toBe(0);
  });
});

describe('poise: no stun-lock', () => {
  it('back on its feet a Stalker cannot be staggered again at once, and close staggers get shorter', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 6, { yaw: 0, elite: true })], {}, 12, 0)],
    });
    a.combat.runner.invuln = 1e9;
    const e = a.first();
    a.d.until(() => e.phase === 'pursue' || e.phase === 'circle', {}, 4);
    expect(a.combat.strike(e, blow(a)).staggered).toBe(true);
    const first = e.phaseDur;
    a.d.until(() => e.phase !== 'stagger', {}, 2);
    // steady for a moment: a light blow lands but does not stagger
    expect(a.combat.strike(e, blow(a)).staggered).toBe(false);
    a.d.run(STAGGER_GUARD + 0.05);
    const r = a.combat.strike(e, blow(a));
    expect(r.staggered).toBe(true);
    expect(e.phaseDur).toBeLessThan(first);
  });

  it('a blade that never stops cannot hold an elite Stalker in place: it gets its attacks off', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 4, { yaw: 0, elite: true })], {}, 12, 0)],
    });
    a.combat.runner.invuln = 1e9;
    const e = a.first();
    a.d.until(() => e.phase === 'pursue' || e.phase === 'circle', {}, 4);
    let staggered = 0,
      ticks = 0;
    for (let i = 0; i < 120 * 8; i++) {
      // a light blow every quarter of a second, for eight seconds (no damage: it stays up)
      if (i % 30 === 0) a.combat.strike(e, blow(a));
      a.d.tick();
      ticks++;
      if (e.phase === 'stagger') staggered++;
    }
    expect(staggered / ticks).toBeLessThan(0.6);
    expect(a.log.enemy.filter((x) => x.type === 'attack' && x.id === e.id).length).toBeGreaterThan(0);
  });

  it('an elite gathering itself for an attack shrugs off a light blow, not a heavy one', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0, elite: true })], {}, 12, 0)],
    });
    a.combat.runner.invuln = 1e9;
    const e = a.first();
    a.d.until(() => e.phase === 'windup', {}, 8);
    expect(a.combat.strike(e, blow(a, false, 1)).staggered).toBe(false);
    expect(e.phase).toBe('windup');
    expect(a.combat.strike(e, blow(a, true, 1)).staggered).toBe(true);
    // a standard Stalker is staggered out of its crouch by any blow
    expect(stalker.poise).toBe(1);
  });
});

describe('a soft body', () => {
  it('a runner standing in a Stalker is eased off it; one sprinting through keeps their speed', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 3, { yaw: 0, asleep: true, wake: 0.1 })], {}, 12, 0)],
    });
    const e = a.first();
    // stand right against it (statues do not move; the runner is nudged, not stopped dead)
    place(a, 0, 3.4, FWD);
    e.phase = 'idle';
    const before = Math.hypot(a.d.pl.pos.x - e.pos.x, a.d.pl.pos.z - e.pos.z);
    a.d.run(0.5);
    const after = Math.hypot(a.d.pl.pos.x - e.pos.x, a.d.pl.pos.z - e.pos.z);
    expect(after).toBeGreaterThan(before);

    const b = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 14, { yaw: 0 })], {}, 16, 8)] });
    b.combat.runner.invuln = 1e9;
    const s = b.first();
    // sprint straight at it and through
    let speedIn = 0,
      lowest = Infinity,
      touched = false;
    for (let i = 0; i < 120 * 4; i++) {
      const p = b.d.pl.pos;
      b.d.tick({ moveZ: 1, sprint: true, yaw: FWD });
      const d = Math.hypot(p.x - s.pos.x, p.z - s.pos.z);
      if (d < 1.4 && !touched) {
        touched = true;
        speedIn = b.d.pl.speed;
      }
      if (touched && d < 1.4) lowest = Math.min(lowest, b.d.pl.speed);
    }
    if (touched) expect(lowest).toBeGreaterThan(speedIn * 0.9);
  });
});

describe("blade cuts on enemies are part of the sword's chain", () => {
  it('a cut that lands counts toward the chain and feeds Evolve; a blocked one does not', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 2.2, { yaw: 0, asleep: true, wake: 0.2 })], {}, 12, 0)],
      evolve: true,
    });
    a.combat.runner.invuln = 1e9;
    const sim = a.d.sim;
    expect(sim.stats.bestCombo).toBe(0);
    const flux = sim.evo?.flux ?? 0;
    // swing until the blade finds it
    for (let i = 0; i < 120 * 3 && a.enemies().length; i++) {
      const e = a.enemies()[0];
      a.d.tick({ yaw: yawTo(a.d.pl.pos.x, a.d.pl.pos.z, e.pos.x, e.pos.z), attack: i % 20 === 0 });
    }
    const hits = a.log.enemy.filter((x) => x.type === 'hit' && x.by === 'edge' && !x.blocked);
    expect(hits.length).toBeGreaterThan(0);
    expect(sim.stats.bestCombo).toBeGreaterThanOrEqual(1);
    // cuts on enemies are not broken objects
    expect(sim.stats.cuts).toBe(0);
    if (sim.evo) expect(sim.evo.flux).toBeGreaterThan(flux);
  });
});

describe("Evolve's area cuts reach enemies", () => {
  it("Blade Burst's ring cuts the enemies round the runner; a Forward Wave cuts one ahead once", async () => {
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [
            spawnOf('stalker', 2.5, 0, { asleep: true, wake: 0.1, elite: true }),
            spawnOf('stalker', 0, 8, { asleep: true, wake: 0.1, elite: true }),
          ],
          {},
          12,
          0,
        ),
      ],
      evolve: true,
    });
    a.combat.runner.invuln = 1e9;
    const evo = a.d.sim.evo!;
    expect(evo).toBeTruthy();
    evo.power.burst = 5;
    evo.power.wave = 5;
    const [near, far] = a.enemies();
    const h0 = near.health,
      f0 = far.health;
    // one swing, looking at the far one (+Z ahead): the burst rings out, a wave goes forward
    a.d.tick({ yaw: FWD, attack: true });
    a.d.run(1.5, { yaw: FWD });
    expect(near.health).toBeLessThan(h0);
    expect(far.health).toBe(f0 - 1);
  });
});

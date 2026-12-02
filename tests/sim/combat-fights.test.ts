/**
 * Fights and the runner's side of combat, through the real simulation: triggers and ambient starts,
 * waves, barriers (real colliders), clear, reset on respawn, Integrity, falls, environment damage,
 * the weapon rack, and what `sim.combat` publishes.
 */
import { describe, expect, it } from 'vitest';
import type { FightDef, WeaponId } from '../../src/campaign/contract';
import type { Enemy } from '../../src/combat/Enemy';
import { newBlow } from '../../src/combat/types';
import { registerWeapon, type Weapon } from '../../src/combat/Weapon';
import { SwordPhase } from '../../src/gameplay/Sword';
import type { InputFrame, RayHit } from '../../src/movement/types';
import { fightOf, FWD, makeArena, place, spawnOf, square, yawTo, type Arena } from './combat-arena';

const kill = (a: Arena, e: Enemy, by: 'edge' | 'env' = 'edge') =>
  a.combat.strike(e, { ...newBlow(), by, damage: 99, pierce: true, fx: e.pos.x, fz: e.pos.z - 1 });
const untouchable = (a: Arena) => (a.combat.runner.invuln = 1e9);

/** A walled-in fight ahead of the spawn: trigger just inside, a barrier that closes behind the runner. */
const statue = { asleep: true, wake: 3 };
const gated = (
  spawns = [spawnOf('stalker', -3, 18, statue), spawnOf('stalker', 3, 18, statue)],
  more: Partial<FightDef> = {},
) =>
  fightOf(
    'gate',
    spawns,
    {
      trigger: { p: [0, 1, 9], s: [16, 4, 2] },
      barriers: [{ p: [0, 2, 5.5], s: [16, 4, 0.6] }],
      ...more,
    },
    8,
    14,
  );

describe('fight lifecycle', () => {
  it('starts when the runner enters its trigger box', async () => {
    const a = await makeArena({ fights: [gated()] });
    a.d.run(1);
    expect(a.combat.fightState('gate')).toBe('idle');
    expect(a.enemies()).toHaveLength(2); // they are there before it starts
    a.d.until(() => a.combat.fightState('gate') === 'active', { moveZ: 1, sprint: true }, 4);
    expect(a.d.pl.pos.z).toBeGreaterThan(7.5);
    expect(a.d.pl.pos.z).toBeLessThan(10.5);
    expect(a.log.fight).toEqual([{ type: 'start', id: 'gate', wave: 0 }]);
    expect(a.enemies().every((e) => e.aware)).toBe(true);
  });

  it('an ambient fight starts when one of its enemies notices the runner, and that alerts the rest', async () => {
    const away = yawTo(0, 0, 0, 12);
    const a = await makeArena({
      fights: [
        fightOf(
          'amb',
          [spawnOf('stalker', 0, 12, { yaw: 0 }), spawnOf('bulwark', 3, 14, { yaw: away })],
          {},
          8,
          12,
        ),
      ],
      build: (b) => b.wall(0, 0, 6, 12, 4, 0.5),
    });
    a.d.run(1);
    expect(a.combat.fightState('amb')).toBe('idle');
    place(a, 13, 4); // into view of the one that is looking this way
    a.d.run(0.3);
    expect(a.combat.fightState('amb')).toBe('active');
    expect(a.enemies().every((e) => e.aware)).toBe(true);
    expect(a.log.enemy.filter((e) => e.type === 'alert')).toHaveLength(2);
  });

  it('brings in waves when few enough remain, after the delay, and clears after the last', async () => {
    const def = fightOf('w', [], {}, 10, 0);
    def.waves = [
      {
        spawns: [spawnOf('stalker', -4, 6), spawnOf('stalker', 0, 6), spawnOf('stalker', 4, 6)],
        when: 1,
        delay: 0.5,
      },
      { spawns: [spawnOf('stalker', -4, -6), spawnOf('stalker', 4, -6)] },
      { spawns: [spawnOf('bulwark', 0, 8)] },
    ];
    const a = await makeArena({ fights: [def] });
    untouchable(a);
    a.combat.startFight('w');
    expect(a.combat.enemyTotal).toEqual({ standard: 6, elite: 0 });
    a.d.run(0.5);
    kill(a, a.enemies()[0]);
    a.d.run(1);
    expect(a.combat.fight('w')!.wave).toBe(0); // two remain: more than `when`
    kill(a, a.enemies()[0]);
    a.d.run(0.4);
    expect(a.combat.fight('w')!.wave).toBe(0); // one remains, but the delay has not passed
    a.d.run(0.2);
    expect(a.combat.fight('w')!.wave).toBe(1);
    expect(a.enemies()).toHaveLength(3);
    // arrivals are announced, come in already aware, and take a moment before they act
    const arrived = a.enemies().filter((e) => e.wave === 1);
    expect(arrived.map((e) => e.phase)).toEqual(['alert', 'alert']);
    expect(a.log.enemy.filter((e) => e.type === 'spawn')).toHaveLength(2);
    // wave 2 waits for wave 1's default: none left
    for (const e of a.enemies().slice(0, 2)) kill(a, e);
    a.d.run(0.2);
    expect(a.combat.fight('w')!.wave).toBe(1);
    kill(a, a.enemies()[0]);
    a.d.run(0.1);
    expect(a.combat.fight('w')!.wave).toBe(2);
    expect(a.combat.fightState('w')).toBe('active');
    kill(a, a.enemies()[0]);
    a.d.run(0.1);
    expect(a.combat.fightState('w')).toBe('clear');
    expect(a.log.fight.map((e) => `${e.type}:${e.wave}`)).toEqual(['start:0', 'wave:1', 'wave:2', 'clear:2']);
    expect(a.combat.defeated).toEqual({ standard: 6, elite: 0 });
  });

  it('skips enemy kinds that are not built yet, and says which', async () => {
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [spawnOf('stalker', 0, 6), spawnOf('shardback', 2, 6), spawnOf('bloomcaster', 4, 6)],
          {},
          10,
          0,
        ),
      ],
    });
    expect(a.combat.unbuilt).toEqual(['shardback', 'bloomcaster']);
    expect(a.enemies().map((e) => e.kind)).toEqual(['stalker']);
    expect(a.combat.enemyTotal).toEqual({ standard: 1, elite: 0 });
    kill(a, a.first());
    a.d.run(0.1);
    expect(a.combat.fightState('f')).toBe('clear');
  });
});

describe('barriers', () => {
  const blocked = (a: Arena) => {
    const hit = {} as RayHit;
    // a ray from inside the arena back toward the spawn, at chest height
    return a.d.sim.physics.raycast(0, 1, 9, 0, 0, -1, 8, hit) ? hit.dist : -1;
  };

  it('are real walls while the fight runs and are gone when it is cleared', async () => {
    const a = await makeArena({ fights: [gated()] });
    untouchable(a);
    expect(blocked(a)).toBe(-1);
    a.d.until(() => a.combat.fightState('gate') === 'active', { moveZ: 1, sprint: true }, 4);
    a.d.run(0.05, { moveZ: 0 });
    expect(a.combat.fight('gate')!.barrierClosed(0)).toBe(true);
    expect(blocked(a)).toBeCloseTo(9 - 5.8, 1);
    // the runner cannot leave: running back at it, they are stopped at its face
    a.d.run(1.5, { yaw: FWD + Math.PI, moveZ: 1, sprint: true });
    expect(a.d.pl.pos.z).toBeGreaterThan(5.8);
    expect(a.d.pl.pos.z).toBeLessThan(6.6);
    expect(a.d.sim.dead).toBe(false);
    for (const e of a.enemies()) kill(a, e);
    a.d.run(0.1);
    expect(a.combat.fightState('gate')).toBe('clear');
    expect(a.combat.fight('gate')!.barrierClosed(0)).toBe(false);
    expect(blocked(a)).toBe(-1);
    a.d.run(1, { yaw: FWD + Math.PI, moveZ: 1, sprint: true });
    expect(a.d.pl.pos.z).toBeLessThan(4);
  });

  it('never close on top of the runner: they wait until the runner has stepped clear', async () => {
    // here the trigger sits right on the barrier line
    const a = await makeArena({
      fights: [gated(undefined, { trigger: { p: [0, 1, 5.5], s: [16, 4, 1] } })],
    });
    untouchable(a);
    a.d.until(() => a.combat.fightState('gate') === 'active', { moveZ: 1 }, 4);
    const f = a.combat.fight('gate')!;
    expect(Math.abs(a.d.pl.pos.z - 5.5)).toBeLessThan(0.9);
    expect(f.barrierClosed(0)).toBe(false);
    a.d.until(() => f.barrierClosed(0), { moveZ: 1 }, 2);
    expect(f.barrierClosed(0)).toBe(true);
    expect(Math.abs(a.d.pl.pos.z - 5.5)).toBeGreaterThan(0.89);
    a.d.run(0.5, { moveZ: 1 });
    expect(a.d.sim.dead).toBe(false);
    expect(a.d.sim.stats.deaths).toBe(0);
  });
});

describe('Integrity in the simulation', () => {
  it('going down is the ordinary death: respawn at the checkpoint with full Integrity, the fight starts over', async () => {
    const a = await makeArena({
      fights: [
        gated([
          spawnOf('stalker', -3, 18, statue),
          spawnOf('stalker', 3, 18, statue),
          spawnOf('bulwark', 0, 20, statue),
        ]),
      ],
    });
    const deaths: string[] = [];
    a.d.sim.events.on('death', (e) => deaths.push(e.reason));
    a.d.until(() => a.combat.fightState('gate') === 'active', { moveZ: 1, sprint: true }, 4);
    // cut one down, then stand and take it
    const victim = a.enemies()[0];
    const before = a.enemies().map((e) => e.id);
    kill(a, victim);
    expect(a.combat.defeated.standard).toBe(1);
    a.d.until(() => a.d.sim.dead, { moveZ: 0 }, 60);
    expect(deaths).toEqual(['integrity']);
    expect(a.combat.integrity).toBe(0);
    expect(a.combat.downs).toBe(1);
    expect(a.log.integrity.at(-1)).toMatchObject({ type: 'down', pips: 0 });
    // no single hit took more than was left of a full bar
    for (const e of a.log.integrity) if (e.type === 'damage') expect(e.amount).toBeLessThan(5);
    a.d.until(() => !a.d.sim.dead, {}, 2);
    // back at the start, whole again
    expect(Math.hypot(a.d.pl.pos.x, a.d.pl.pos.z)).toBeLessThan(0.5);
    expect(a.combat.integrity).toBe(5);
    expect(a.log.integrity.at(-1)).toMatchObject({ type: 'heal', pips: 5 });
    expect(a.d.sim.stats.deaths).toBe(1);
    expect(a.combat.falls).toBe(0);
    expect(a.combat.damageTaken).toBe(5);
    // the fight is as it was before it began: everyone back, whole, unaware; defeats given back
    expect(a.combat.fightState('gate')).toBe('idle');
    expect(a.log.fight.map((e) => e.type)).toEqual(['start', 'reset']);
    const es = a.enemies();
    expect(es).toHaveLength(3);
    expect(es.every((e) => e.health === e.maxHealth && !e.aware && e.phase === 'asleep')).toBe(true);
    expect(es.map((e) => [e.pos.x, e.pos.z])).toEqual([
      [-3, 18],
      [3, 18],
      [0, 20],
    ]);
    expect(es.some((e) => before.includes(e.id))).toBe(false); // new ids: views drop the old ones
    expect(a.combat.defeated.standard).toBe(0);
    expect(a.combat.fight('gate')!.barrierClosed(0)).toBe(false);
    expect(a.combat.tokensHeld('melee')).toBe(0);
    // and it can be fought again
    a.d.until(() => a.combat.fightState('gate') === 'active', { moveZ: 1, sprint: true }, 4);
    expect(a.combat.fight('gate')!.attempt).toBe(1);
  });

  it('a cleared fight stays cleared through a respawn', async () => {
    const a = await makeArena({
      fights: [
        fightOf('first', [spawnOf('stalker', 0, 6)], {}, 6, 6),
        fightOf('second', [spawnOf('bulwark', 0, 30, { yaw: 0 })], {}, 6, 26),
      ],
    });
    kill(a, a.first('stalker'));
    a.d.run(0.1);
    expect(a.combat.fightState('first')).toBe('clear');
    a.combat.startFight('second');
    a.d.sim.restartFromCheckpoint();
    expect(a.combat.fightState('first')).toBe('clear');
    expect(a.combat.fightState('second')).toBe('idle');
    expect(a.combat.defeated.standard).toBe(1);
    expect(a.enemies().map((e) => e.kind)).toEqual(['bulwark']);
    expect(a.log.fight.map((e) => `${e.type}:${e.id}`)).toEqual([
      'start:first',
      'clear:first',
      'start:second',
      'reset:second',
    ]);
  });

  it('a fall respawns as always and costs no pip, but is counted', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 20, { asleep: true })], {}, 6, 20)],
      ground: 12,
    });
    a.combat.hurtRunner(false, 0, 1, 5);
    expect(a.combat.integrity).toBe(4);
    const reasons: string[] = [];
    a.d.sim.events.on('death', (e) => reasons.push(e.reason));
    // off the edge of the slab
    a.d.until(() => a.d.sim.dead, { yaw: FWD + Math.PI, moveZ: 1, sprint: true }, 8);
    expect(reasons).toEqual(['void']);
    a.d.until(() => !a.d.sim.dead, {}, 2);
    expect(a.combat.falls).toBe(1);
    expect(a.combat.integrity).toBe(4);
    expect(a.combat.downs).toBe(0);
    expect(a.d.sim.stats.deaths).toBe(1);
  });

  it('a pip comes back after five seconds without damage; hits inside the window after a hit do nothing', async () => {
    const a = await makeArena({ fights: [] });
    expect(a.combat.hurtRunner(true, 0, 1, 3)).toBe(true);
    expect(a.combat.hurtRunner(true, 0, 1, 3)).toBe(false);
    expect(a.combat.integrity).toBe(3);
    a.d.run(4.9);
    expect(a.combat.integrity).toBe(3);
    a.d.run(0.2);
    expect(a.combat.integrity).toBe(4);
    expect(a.log.integrity.map((e) => `${e.type}:${e.pips}`)).toEqual(['damage:3', 'heal:4']);
    a.d.run(5.1);
    expect(a.combat.integrity).toBe(5);
    a.d.run(6);
    expect(a.combat.integrity).toBe(5);
  });

  it('is carried in from the previous zone, and a full restart returns to that', async () => {
    const a = await makeArena({ fights: [], options: { integrity: 2, difficulty: 'hard' } });
    expect(a.combat.integrity).toBe(2);
    expect(a.combat.maxIntegrity).toBe(5);
    expect(a.combat.difficulty).toBe('hard');
    a.combat.hurtRunner(false, 0, 1, 3);
    a.d.sim.restart();
    expect(a.combat.integrity).toBe(2);
    expect(a.combat.damageTaken).toBe(0);
  });

  it('a full restart puts every fight back, cleared ones included', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 6), spawnOf('stalker', 2, 6)], {}, 6, 6)],
    });
    for (const e of a.enemies()) kill(a, e, 'env');
    a.d.run(0.1);
    expect(a.combat.fightState('f')).toBe('clear');
    expect(a.combat.envKills).toBe(2);
    a.d.sim.restart();
    expect(a.combat.fightState('f')).toBe('idle');
    expect(a.enemies()).toHaveLength(2);
    expect(a.combat.defeated).toEqual({ standard: 0, elite: 0 });
    expect(a.combat.envKills).toBe(0);
    expect(a.combat.falls).toBe(0);
  });
});

describe('environment damage', () => {
  it('hurts every enemy within the radius; defeats count as environment kills', async () => {
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [
            spawnOf('stalker', 0, 10),
            spawnOf('stalker', 2, 10),
            spawnOf('stalker', 9, 10),
            spawnOf('bulwark', -2, 10, { yaw: 0 }),
          ],
          {},
          12,
          8,
        ),
      ],
    });
    untouchable(a);
    a.combat.startFight('f');
    a.d.run(1.5);
    const [near, alsoNear, far, shield] = a.combat.enemies;
    const at = { x: near.pos.x, z: near.pos.z };
    const reached = a.combat.damageArea(at.x, 1, at.z, 4);
    expect(reached).toBeGreaterThanOrEqual(1);
    expect(near.alive).toBe(false);
    expect(a.log.enemy.find((e) => e.type === 'death' && e.id === near.id)).toMatchObject({ by: 'env' });
    for (const e of [alsoNear, far, shield]) {
      const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
      if (e === shield && d < 4) {
        // a blast is not stopped by a shield
        expect(e.guardUp || e.phase === 'stagger').toBe(true);
        expect(e.health).toBe(e.maxHealth - 2);
      }
      if (d > 4 + e.def.radius + 0.1) expect(e.health).toBe(e.maxHealth);
    }
    expect(a.combat.envKills).toBe(a.log.enemy.filter((e) => e.type === 'death').length);
    expect(a.combat.envKills).toBeGreaterThanOrEqual(1);
    expect(a.combat.weaponsUsed).toEqual([]);
    // options: lighter, and it can catch the runner too
    const p = a.d.pl.pos;
    a.combat.runner.invuln = 0;
    expect(a.combat.damageArea(p.x, 1, p.z, 2, { damage: 0, heavy: false, runner: 'light' })).toBe(0);
    expect(a.combat.integrity).toBe(4);
  });

  it('a blast that sets off another from inside its own event works', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10), spawnOf('stalker', 6, 10)], {}, 12, 8)],
    });
    const [first, second] = a.combat.enemies;
    a.d.sim.events.on('enemy', (e) => {
      if (e.type === 'death' && e.id === first.id) a.combat.damageArea(6, 1, 10, 2);
    });
    a.combat.damageArea(0, 1, 10, 2);
    expect(first.alive).toBe(false);
    expect(second.alive).toBe(false);
    expect(a.combat.envKills).toBe(2);
  });
});

// ----- a stand-in second weapon: what the rack needs of a weapon file ---------------------------
class Stub implements Weapon {
  readonly id: WeaponId = 'fangs';
  busy = false;
  attacks = 0;
  idles = 0;
  tick(inp: InputFrame) {
    if (inp.attackPressed) this.attacks++;
  }
  idle() {
    this.idles++;
  }
  holster() {}
  reset() {}
}
let fangs = new Stub();
registerWeapon('fangs', () => (fangs = new Stub()));

describe('weapons in the simulation', () => {
  const key = (a: Arena, slot: number) => {
    a.d.inp.weaponSlot = slot;
    a.d.tick({});
    a.d.inp.weaponSlot = 0;
  };

  it('the sword is the weapon in hand and cuts enemies; the rack only holds what is owned', async () => {
    // (every weapon is built now, the Lash included: one asked for but not owned is not on the rack)
    const a = await makeArena({ fights: [], options: { weapons: ['edge'], weapon: 'lash' } });
    expect(a.combat.weapon).toBe('edge');
    expect(a.combat.rack.owned).toEqual(['edge']);
    key(a, 2);
    a.d.run(0.5);
    expect(a.combat.weapon).toBe('edge');
    expect(a.log.weapon).toEqual([]);
  });

  it('a slot key switches in a quarter of a second and emits the weapon event; the sword rests meanwhile', async () => {
    const a = await makeArena({
      fights: [],
      options: { weapons: ['edge', 'fangs'], weapon: 'edge' },
      build: (b) => b.breakable('crate', 0, 0, 4),
    });
    key(a, 2);
    expect(a.log.weapon).toEqual([{ type: 'switch', from: 'edge', to: 'fangs' }]);
    expect(a.combat.weapon).toBe('edge');
    a.d.run(0.23);
    expect(a.combat.weapon).toBe('edge');
    a.d.run(0.02);
    expect(a.combat.weapon).toBe('fangs');
    // attack now goes to the weapon in hand; the sword stays on the back
    a.d.tick({ attack: true });
    a.d.run(0.3);
    expect(fangs.attacks).toBe(1);
    expect(a.d.sim.sword.phase).toBe(SwordPhase.Sheathed);
    expect(a.d.sim.stats.slashes).toBe(0);
    // running into a breakable still smashes it, whatever is held
    a.d.until(() => a.d.sim.broken[0], { moveZ: 1 }, 3);
    expect(a.d.sim.broken[0]).toBe(true);
    // and back
    key(a, 1);
    a.d.run(0.26);
    expect(a.combat.weapon).toBe('edge');
    expect(fangs.idles).toBeGreaterThan(0);
    a.d.tick({ attack: true });
    expect(a.d.sim.sword.phase).toBe(SwordPhase.Attack);
  });

  it('a switch cannot interrupt a swing: the cut still lands, then the weapon changes', async () => {
    const away = yawTo(0, 0, 0, 10);
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: away })], {}, 12, 10)],
      options: { weapons: ['edge', 'fangs'], weapon: 'edge' },
    });
    place(a, 0, 7.6);
    const e = a.first();
    a.d.tick({ attack: true });
    key(a, 2); // asked for one tick into the swing
    expect(a.combat.rack.switching).toBe(false);
    expect(a.d.sim.sword.phase).toBe(SwordPhase.Attack);
    a.d.until(() => a.combat.rack.switching, {}, 1);
    expect(e.alive).toBe(false); // the swing finished its cut first
    expect(a.d.sim.sword.cutting).toBe(false);
    a.d.run(0.26);
    expect(a.combat.weapon).toBe('fangs');
    expect(a.combat.weaponsUsed).toEqual(['edge']);
  });

  it('a respawn or restart puts the sword back to rest and keeps or restores the weapon', async () => {
    const a = await makeArena({ fights: [], options: { weapons: ['edge', 'fangs'], weapon: 'fangs' } });
    expect(a.combat.weapon).toBe('fangs');
    key(a, 1);
    a.d.run(0.3);
    expect(a.combat.weapon).toBe('edge');
    a.d.sim.restartFromCheckpoint();
    expect(a.combat.weapon).toBe('edge'); // a respawn keeps what is in hand
    a.d.sim.restart();
    expect(a.combat.weapon).toBe('fangs'); // a restart: what the runner came in with
  });
});

describe('what sim.combat publishes', () => {
  it('implements the contract view and gives each enemy state a view can animate', async () => {
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [spawnOf('stalker', 0, 9, { yaw: 0 }), spawnOf('bulwark', 3, 9, { yaw: 0, elite: true })],
          {},
          12,
          0,
        ),
      ],
    });
    const cb = a.d.sim.combat!;
    expect(cb.integrity).toBe(5);
    expect(cb.maxIntegrity).toBe(5);
    expect(cb.weapon).toBe('edge');
    expect(cb.fightState('f')).toBe('active');
    expect(cb.fightState('nope')).toBe('idle');
    expect(cb.defeated).toEqual({ standard: 0, elite: 0 });
    expect(cb.damageTaken).toBe(0);
    expect(cb.falls).toBe(0);
    expect(cb.envKills).toBe(0);
    expect(cb.enemyTotal).toEqual({ standard: 1, elite: 1 });
    expect(cb.enemies).toHaveLength(2);
    untouchable(a);
    // through a whole attack, the published state says what is happening and for how long
    const seen = new Set<string>();
    let lastId = '';
    for (let i = 0; i < 120 * 14; i++) {
      a.d.tick({});
      for (const e of cb.enemies) {
        seen.add(e.phase);
        expect(e.phaseT).toBeGreaterThanOrEqual(0);
        if (e.phaseDur > 0) expect(e.phaseT).toBeLessThanOrEqual(e.phaseDur + 1 / 60);
        if (e.phase === 'windup' || e.phase === 'attack') {
          expect(e.attack).not.toBe('');
          expect(e.phaseDur).toBeGreaterThan(0);
          lastId = e.attack;
          // the aim is ahead of it, along its facing
          const ax = e.aim.x - e.pos.x,
            az = e.aim.z - e.pos.z;
          if (e.phase === 'windup') expect(ax * e.fx + az * e.fz).toBeGreaterThan(0.5);
        }
        expect(e.guard).toBeGreaterThanOrEqual(0);
        expect(e.guard).toBeLessThanOrEqual(1);
        if (e.kind === 'stalker') expect(e.guardUp).toBe(false);
        expect(Number.isFinite(e.yaw + e.pos.x + e.pos.y + e.pos.z + e.vel.x + e.vel.z)).toBe(true);
        // interpolation: one tick never moves it far
        expect(Math.hypot(e.pos.x - e.prevPos.x, e.pos.z - e.prevPos.z)).toBeLessThan(0.3);
        expect(e.fight).toBe('f');
        expect(e.stage).toBe(0);
        expect(e.age).toBeGreaterThan(0);
      }
    }
    for (const ph of ['pursue', 'circle', 'windup', 'attack', 'recover']) expect(seen).toContain(ph);
    expect(lastId).not.toBe('');
    const b = cb.enemies.find((e) => e.kind === 'bulwark')!;
    expect(b.elite).toBe(true);
    expect(b.guard).toBe(1);
  });

  it('emits spawn, alert, tell, attack, hit, stagger and death for an enemy, in an order a view can follow', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0, elite: true })], {}, 12, 0)],
    });
    untouchable(a);
    const e = a.first();
    a.d.until(() => e.phase === 'recover', {}, 10);
    a.combat.strike(e, { ...newBlow(), fx: 0, fz: 0, dx: 0, dy: 0, dz: 1 });
    a.combat.strike(e, { ...newBlow(), damage: 9, heavy: true, fx: 0, fz: 0 });
    const types = a.log.enemy.map((x) => x.type);
    expect(types).toEqual(['alert', 'tell', 'attack', 'tell', 'attack', 'hit', 'stagger', 'hit', 'death']);
    for (const ev of a.log.enemy) {
      expect(ev.id).toBe(e.id);
      expect(ev.kind).toBe('stalker');
      expect(Number.isFinite(ev.at.x + ev.at.y + ev.at.z)).toBe(true);
    }
    expect(a.log.enemy[5]).toMatchObject({
      by: 'edge',
      damage: 1,
      heavy: false,
      blocked: false,
      dir: { x: 0, y: 0, z: 1 },
    });
    // a fight reset re-announces the enemies it puts back
    a.log.enemy.length = 0;
    const g = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 12, 0)] });
    g.d.sim.restartFromCheckpoint();
    expect(g.log.enemy.filter((x) => x.type === 'spawn')).toHaveLength(1);
  });
});

describe('several fights in one zone', () => {
  it('run independently, each on its own floors', async () => {
    const a = await makeArena({
      fights: [
        {
          id: 'left',
          floors: [{ id: 'a', y: 0, poly: square(-20, 10, 6) }],
          waves: [{ spawns: [spawnOf('stalker', -20, 10, { yaw: 0 })] }],
        },
        {
          id: 'right',
          floors: [{ id: 'a', y: 0, poly: square(20, 10, 6) }],
          waves: [{ spawns: [spawnOf('stalker', 20, 10, { yaw: 0 })] }],
        },
      ],
    });
    untouchable(a);
    place(a, -20, 6);
    a.d.run(3);
    expect(a.combat.fightState('left')).toBe('active');
    expect(a.combat.fightState('right')).toBe('idle');
    const right = a.combat.enemies.find((e) => e.fight === 'right')!;
    expect([right.pos.x, right.pos.z]).toEqual([20, 10]);
  });
});

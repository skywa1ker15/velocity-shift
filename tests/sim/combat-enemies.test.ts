/**
 * Enemy behaviour through the real simulation, one behaviour at a time: detect, wake, pursue and
 * stay on the floors, tell, attack, tokens, stagger, guard, defeat (docs/campaign/07).
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty, EnemySpawn } from '../../src/campaign/contract';
import { CORPSE_TIME, DIFFICULTY, LEASH_TIME, MIN_TELL, THINK_BUDGET } from '../../src/combat/config';
import type { Enemy } from '../../src/combat/Enemy';
import { registerEnemyKind } from '../../src/combat/kinds';
import { bulwark, BULWARK_STANDOFF } from '../../src/combat/kinds/bulwark';
import { stalker, STALKER_RING } from '../../src/combat/kinds/stalker';
import { newBlow, type Blow } from '../../src/combat/types';
import { SwordPhase } from '../../src/gameplay/Sword';
import { MoveState } from '../../src/movement/types';
import { fightOf, FWD, makeArena, place, spawnOf, square, yawTo, type Arena } from './combat-arena';

/** Strike an enemy from a point (default: where the runner stands). Returns a copy of the result. */
function strike(a: Arena, e: Enemy, o: Partial<Blow> & { from?: [number, number] } = {}) {
  const p = a.d.pl.pos;
  const b: Blow = { ...newBlow(), fx: o.from?.[0] ?? p.x, fy: p.y + 1.6, fz: o.from?.[1] ?? p.z, ...o };
  return { ...a.combat.strike(e, b) };
}
/** The runner cannot be hurt (to watch enemies attack for a long time). */
const untouchable = (a: Arena) => (a.combat.runner.invuln = 1e9);
const dist = (e: Enemy, a: Arena) => Math.hypot(e.pos.x - a.d.pl.pos.x, e.pos.z - a.d.pl.pos.z);
const events = (a: Arena, type: string) => a.log.enemy.filter((e) => e.type === type);
/** Tick until an enemy is engaged and free to act. */
const engage = (a: Arena, e: Enemy) => a.d.until(() => e.phase === 'pursue' || e.phase === 'circle', {}, 5);

describe('detect', () => {
  it('sees the runner inside its sight cone, and not behind its back', async () => {
    // one faces the runner at the origin, the other faces away; both 10 m off, beyond hearing
    const a = await makeArena({
      fights: [
        {
          id: 'seen',
          floors: [{ id: 'a', y: 0, poly: square(-8, 10, 3) }],
          waves: [{ spawns: [spawnOf('stalker', -8, 10, { yaw: yawTo(-8, 10, 0, 0) })] }],
        },
        {
          id: 'unseen',
          floors: [{ id: 'a', y: 0, poly: square(8, 10, 3) }],
          waves: [{ spawns: [spawnOf('stalker', 8, 10, { yaw: yawTo(0, 0, 8, 10) })] }],
        },
      ],
    });
    a.d.run(1);
    expect(a.combat.fightState('seen')).toBe('active');
    expect(a.combat.fightState('unseen')).toBe('idle');
    const [seen, unseen] = a.combat.enemies;
    expect(seen.aware).toBe(true);
    expect(unseen.phase).toBe('idle');
    expect(events(a, 'alert').map((e) => e.id)).toEqual([seen.id]);
  });

  it('does not see through walls', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: 0 })], {}, 5, 12)],
      build: (b) => b.wall(0, 0, 5, 8, 4, 0.5),
    });
    a.d.run(1.5);
    expect(a.combat.fightState('f')).toBe('idle');
    // step out from behind the wall (slowly: it is too far to hear)
    place(a, 12, 0);
    a.d.run(0.5);
    expect(a.combat.fightState('f')).toBe('active');
  });

  it('hears a runner moving close behind it, but not one standing still', async () => {
    const away = yawTo(0, 0, 0, 10); // facing away from the runner's side
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: away })], {}, 12, 10)],
    });
    place(a, 0, 6); // 4 m behind it, inside its hearing radius
    a.d.run(2);
    expect(a.first().phase).toBe('idle');
    a.d.until(() => a.first().aware, { moveX: 1 }, 1);
    expect(a.first().aware).toBe(true);
    expect(dist(a.first(), a)).toBeLessThan(stalker.hearing);
  });

  it('hears the sword being swung', async () => {
    const away = yawTo(0, 0, 0, 10);
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: away })], {}, 12, 10)],
    });
    place(a, 0, 5);
    a.d.run(1);
    expect(a.first().aware).toBe(false);
    // a swing the other way: it cuts nothing, but it is heard
    a.d.tick({ attack: true, yaw: FWD + Math.PI });
    a.d.run(0.2);
    expect(a.first().aware).toBe(true);
  });
});

describe('statues', () => {
  it('stand asleep until the runner comes within their wake distance', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 20, { asleep: true, yaw: 0, wake: 6 })], {}, 12, 14)],
    });
    const e = a.first();
    // in plain sight and sprinting at it: still a statue until 6 m
    a.d.until(() => e.phase !== 'asleep', { moveZ: 1, sprint: true }, 6);
    expect(dist(e, a)).toBeLessThan(6);
    expect(dist(e, a)).toBeGreaterThan(5);
    expect(e.phase).toBe('alert');
    expect(e.phaseDur).toBeCloseTo(stalker.wakeTime);
    expect(events(a, 'wake')).toHaveLength(1);
    expect(a.combat.fightState('f')).toBe('active');
    // default wake distance is 9 m
    const b = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 20, { asleep: true })], {}, 12, 14)],
    });
    b.d.until(() => b.first().phase !== 'asleep', { moveZ: 1, sprint: true }, 6);
    expect(dist(b.first(), b)).toBeGreaterThan(8);
    expect(dist(b.first(), b)).toBeLessThan(9);
  });

  it('wake when their fight starts, wherever the runner is', async () => {
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [
            spawnOf('stalker', -4, 30, { asleep: true, wake: 2 }),
            spawnOf('bulwark', 4, 30, { asleep: true, wake: 2 }),
          ],
          { trigger: { p: [0, 1, 6], s: [8, 4, 2] } },
          12,
          24,
        ),
      ],
    });
    a.d.run(1);
    expect(a.enemies().every((e) => e.phase === 'asleep')).toBe(true);
    a.d.until(() => a.combat.fightState('f') === 'active', { moveZ: 1, sprint: true }, 4);
    expect(a.log.fight).toEqual([{ type: 'start', id: 'f', wave: 0 }]);
    expect(a.enemies().every((e) => e.phase === 'alert')).toBe(true);
    expect(events(a, 'wake')).toHaveLength(2);
    expect(Math.min(...a.enemies().map((e) => dist(e, a)))).toBeGreaterThan(20);
  });

  it('can be struck first: an unaware Bulwark has no guard up', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('bulwark', 0, 20, { asleep: true, yaw: 0 })])],
    });
    const e = a.first();
    expect(e.guardUp).toBe(false);
    const r = strike(a, e, { from: [0, 17] }); // from straight in front
    expect(r.blocked).toBe(false);
    expect(e.health).toBe(bulwark.health - 1);
    // and that wakes it and starts the fight
    expect(e.aware).toBe(true);
    expect(a.combat.fightState('f')).toBe('active');
  });
});

describe('pursue, floors and the leash', () => {
  it('runs the runner down and then circles at its ring', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 14, { yaw: 0 })], {}, 16, 0)] });
    untouchable(a);
    const e = a.first();
    const d0 = dist(e, a);
    a.d.until(() => e.phase === 'pursue', {}, 2);
    a.d.run(0.5);
    expect(dist(e, a)).toBeLessThan(d0 - 2);
    a.d.until(() => e.phase === 'circle', {}, 4);
    expect(e.phase).toBe('circle');
    // while circling it keeps near its ring and keeps moving round the runner
    let moved = 0;
    for (let i = 0; i < 90; i++) {
      a.d.tick({});
      if (e.phase !== 'circle') break;
      moved += Math.hypot(e.pos.x - e.prevPos.x, e.pos.z - e.prevPos.z);
      expect(Math.abs(dist(e, a) - STALKER_RING)).toBeLessThan(1.5);
    }
    expect(moved).toBeGreaterThan(1);
  });

  it('never leaves its floors, wherever the runner goes', async () => {
    const half = 5;
    const a = await makeArena({
      fights: [
        fightOf(
          'f',
          [spawnOf('stalker', 0, 10), spawnOf('stalker', 2, 12), spawnOf('bulwark', -2, 12)],
          {},
          half,
          10,
        ),
      ],
    });
    untouchable(a);
    place(a, 0, 8);
    const f = a.combat.fight('f')!;
    // run a lap round the outside of the floor, close enough to keep them interested
    const lap: [number, number][] = [
      [8, 3],
      [8, 17],
      [-8, 17],
      [-8, 3],
      [8, 3],
    ];
    for (const [x, z] of lap) {
      for (let i = 0; i < 400; i++) {
        const p = a.d.pl.pos;
        if (Math.hypot(x - p.x, z - p.z) < 1) break;
        a.d.tick({ yaw: yawTo(p.x, p.z, x, z), moveZ: 1, sprint: true });
        for (const e of a.enemies())
          expect(f.arena.depth(0, e.pos.x, e.pos.z)).toBeGreaterThan(e.def.radius - 0.02);
      }
    }
    expect(a.combat.fightState('f')).toBe('active');
  });

  it('gives up when the runner leaves, goes home, and takes up again when they return', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: 0 })], {}, 5, 10)],
      ground: 60,
    });
    untouchable(a);
    const e = a.first();
    place(a, 0, 8);
    engage(a, e);
    place(a, 0, -40); // far beyond the leash
    a.d.run(LEASH_TIME + 0.2);
    expect(e.phase).toBe('idle');
    a.d.run(4);
    expect(Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z)).toBeLessThan(0.5);
    expect(a.combat.fightState('f')).toBe('active'); // the fight itself is not over
    place(a, 0, 8);
    a.d.run(0.2);
    expect(e.phase).toBe('alert');
  });

  it('walks between floors that touch and jumps across links', async () => {
    // floor a (ground) touches floor b (ground); a link leads from b up to c, a raised platform
    const a = await makeArena({
      fights: [
        {
          id: 'f',
          floors: [
            { id: 'a', y: 0, poly: square(0, 10, 4) },
            { id: 'b', y: 0, poly: square(8, 10, 4) },
            { id: 'c', y: 2, poly: square(18, 10, 4) },
          ],
          links: [{ from: 'b', to: 'c', a: [11.2, 0, 10], b: [14.8, 2, 10] }],
          waves: [{ spawns: [spawnOf('stalker', -2, 10, { yaw: 0 })] }],
        },
      ],
      build: (b) => b.plat(18, 2, 10, 8, 8, { h: 0.4, dress: false }),
    });
    untouchable(a);
    const e = a.first();
    expect(e.floor).toBe(0);
    place(a, 18, 10, FWD, 2); // the runner stands on the raised platform
    a.combat.startFight('f');
    let hopped = false,
      top = 0;
    const took = a.d.until(
      () => {
        if (e.hop > 0) hopped = true;
        top = Math.max(top, e.pos.y);
        return e.floor === 2 && e.hop === 0;
      },
      {},
      12,
    );
    expect(took).toBeGreaterThan(0);
    expect(hopped).toBe(true);
    expect(top).toBeGreaterThan(2.2); // an arc, not a slide
    expect(e.pos.y).toBeCloseTo(2, 1);
  });

  it('jumps down from a perch when it first has to move', async () => {
    const a = await makeArena({
      fights: [
        {
          id: 'f',
          floors: [{ id: 'main', y: 0, poly: square(0, 10, 6) }],
          waves: [{ spawns: [{ kind: 'stalker', p: [0, 3, 18], asleep: true }] }],
        },
      ],
      build: (b) => b.plat(0, 3, 18.5, 3, 3, { h: 0.4, dress: false }),
    });
    untouchable(a);
    const e = a.first();
    expect(e.perched).toBe(true);
    expect(e.pos.y).toBe(3);
    place(a, 0, 8);
    a.combat.startFight('f');
    a.d.until(() => e.hop > 0, {}, 4);
    expect(e.hop).toBeGreaterThan(0);
    a.d.until(() => e.hop === 0, {}, 2);
    expect(e.pos.y).toBeCloseTo(0, 1);
    expect(a.combat.fight('f')!.arena.depth(0, e.pos.x, e.pos.z)).toBeGreaterThan(0.3);
  });

  it('keeps bodies apart', async () => {
    const pile = Array.from({ length: 6 }, () => spawnOf('stalker', 0, 12, { yaw: 0 }));
    const a = await makeArena({ fights: [fightOf('f', pile, {}, 16, 0)] });
    untouchable(a);
    a.d.run(2.5);
    const es = a.enemies();
    for (let i = 0; i < es.length; i++)
      for (let j = i + 1; j < es.length; j++)
        expect(Math.hypot(es[i].pos.x - es[j].pos.x, es[i].pos.z - es[j].pos.z)).toBeGreaterThan(0.75);
  });
});

describe('tell and attack', () => {
  it.each(['story', 'standard', 'hard'] as Difficulty[])(
    'every attack is telegraphed for at least 0.4 s (%s)',
    async (difficulty) => {
      const a = await makeArena({
        fights: [
          fightOf(
            'f',
            [
              spawnOf('stalker', 0, 8),
              spawnOf('stalker', 3, 8, { elite: true }),
              spawnOf('bulwark', -3, 6),
              spawnOf('bulwark', -6, -7, { elite: true }),
            ],
            {},
            14,
            0,
          ),
        ],
        options: { difficulty },
      });
      untouchable(a);
      const told = new Map<number, { t: number; attack: string; seconds: number }>();
      const seen = new Set<string>();
      let checked = 0;
      a.d.sim.events.on('enemy', (ev) => {
        if (ev.type === 'tell')
          told.set(ev.id, { t: a.combat.time, attack: ev.attack!, seconds: ev.seconds! });
        else if (ev.type === 'attack') {
          const t = told.get(ev.id)!;
          expect(t.attack).toBe(ev.attack);
          expect(t.seconds).toBeGreaterThanOrEqual(MIN_TELL);
          expect(a.combat.time - t.t).toBeGreaterThanOrEqual(MIN_TELL - 1e-6);
          expect(a.combat.time - t.t).toBeCloseTo(t.seconds, 1);
          seen.add(ev.attack!);
          checked++;
        }
      });
      a.d.run(40);
      expect(checked).toBeGreaterThan(8);
      expect([...seen].sort()).toEqual(['bash', 'charge', 'lunge', 'relunge']);
      // difficulty stretches or tightens the tell, but never below the floor
      const lunge = stalker.attacks.lunge.tell * DIFFICULTY[difficulty].tell;
      expect(a.log.enemy.find((e) => e.type === 'tell' && e.attack === 'lunge')!.seconds).toBeCloseTo(
        Math.max(MIN_TELL, lunge),
      );
    },
  );

  it('a Stalker crouches, then lunges: a runner who stands still loses one pip', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 12, 0)] });
    const e = a.first();
    a.d.until(() => e.phase === 'windup', {}, 6);
    expect(e.attack).toBe('lunge');
    expect(e.phaseDur).toBeCloseTo(stalker.attacks.lunge.tell);
    const from = { x: e.pos.x, z: e.pos.z };
    // it holds still through the crouch
    a.d.until(() => e.phase === 'attack', {}, 1);
    expect(Math.hypot(e.pos.x - from.x, e.pos.z - from.z)).toBeLessThan(0.3);
    expect(a.combat.integrity).toBe(5);
    a.d.until(() => e.phase === 'recover', {}, 1);
    expect(a.combat.integrity).toBe(4);
    expect(a.combat.damageTaken).toBe(1);
    const hit = a.log.integrity[0];
    expect(hit).toMatchObject({ type: 'damage', pips: 4, max: 5, amount: 1, heavy: false });
    expect(Math.hypot(hit.from!.x, hit.from!.z)).toBeLessThan(2.5);
    // it stays put while it recovers, open to a counter-cut
    expect(e.phaseDur).toBeCloseTo(stalker.attacks.lunge.recover * DIFFICULTY.standard.recover);
    expect(e.attack).toBe('lunge');
    a.d.until(() => e.phase !== 'recover', {}, 2);
    expect(e.attack).toBe('');
  });

  it('a runner who sidesteps the lunge once its line is fixed is not hit', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 14, 0)] });
    const e = a.first();
    let lunges = 0,
      was = '';
    for (let i = 0; i < 120 * 20 && lunges < 4; i++) {
      const p = a.d.pl.pos;
      // face it; step sideways from the moment its aim is fixed (the end of the crouch's tracking)
      // until its lunge has gone by. (Moving off earlier is read: the lunge is aimed where the
      // runner is going. See 'combat pass' below.)
      const locked = e.phase === 'windup' && e.phaseT >= e.phaseDur * stalker.attacks.lunge.track;
      const dodge = locked || e.phase === 'attack';
      a.d.tick({ yaw: yawTo(p.x, p.z, e.pos.x, e.pos.z), moveX: dodge ? 1 : 0, moveZ: 0 });
      if (e.phase === 'recover' && was === 'attack') lunges++;
      was = e.phase;
    }
    expect(lunges).toBe(4);
    expect(a.combat.integrity).toBe(5);
    expect(a.log.integrity).toEqual([]);
  });

  it('a Bulwark bash is a heavy hit that throws the runner back; its cost follows the difficulty', async () => {
    for (const [difficulty, cost] of [
      ['story', 1],
      ['standard', 2],
      ['hard', 3],
    ] as [Difficulty, number][]) {
      const a = await makeArena({
        fights: [fightOf('f', [spawnOf('bulwark', 0, 6, { yaw: 0 })], {}, 12, 0)],
        options: { difficulty },
      });
      const e = a.first();
      a.d.until(() => a.log.integrity.length > 0, {}, 12);
      expect(e.attack).toBe('bash');
      expect(a.log.integrity[0]).toMatchObject({ type: 'damage', amount: cost, heavy: true, pips: 5 - cost });
      // thrown into the air and away from it
      expect(a.d.pl.grounded).toBe(false);
      const d0 = dist(e, a);
      a.d.run(0.4);
      expect(dist(e, a)).toBeGreaterThan(d0 + 1.2);
      // nothing takes the runner from full to zero in one hit
      expect(a.combat.integrity).toBeGreaterThan(0);
    }
  });

  it('a jump clears a lunge', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 12, 0)] });
    const e = a.first();
    a.d.until(() => e.phase === 'windup' && e.phaseT > e.phaseDur - 0.06, {}, 6);
    a.d.tick({ jump: true });
    a.d.until(() => e.phase === 'recover', { jumpHeld: true }, 2);
    expect(a.combat.integrity).toBe(5);
  });
});

describe('attack tokens', () => {
  it('at most two enemies attack in melee at once; the rest circle; everyone gets a turn', async () => {
    const ring = Array.from({ length: 6 }, (_, i) => spawnOf('stalker', Math.cos(i) * 9, Math.sin(i) * 9));
    const a = await makeArena({ fights: [fightOf('f', ring, {}, 16, 0)] });
    untouchable(a);
    let most = 0,
      circlingWhileFull = 0;
    const attackers = new Set<number>();
    for (let i = 0; i < 120 * 30; i++) {
      a.d.tick({});
      const es = a.enemies();
      const busy = es.filter((e) => e.phase === 'windup' || e.phase === 'attack');
      most = Math.max(most, busy.length);
      expect(busy.length).toBeLessThanOrEqual(2);
      expect(a.combat.tokensHeld('melee')).toBe(busy.length);
      for (const e of busy) attackers.add(e.id);
      if (busy.length === 2 && es.filter((e) => e.phase === 'circle').length >= 3) circlingWhileFull++;
    }
    expect(most).toBe(2);
    expect(circlingWhileFull).toBeGreaterThan(60);
    expect(attackers.size).toBe(6);
  });

  it('only one enemy fires at once, alongside the two in melee (a stand-in ranged kind)', async () => {
    // what a ranged attacker needs from the framework: the 'ranged' token and a custom delivery
    let shots = 0;
    registerEnemyKind({
      ...stalker,
      kind: 'lancer',
      attacks: {
        shot: {
          ...stalker.attacks.lunge,
          id: 'shot',
          token: 'ranged',
          tell: 1.2,
          track: 0.9,
          active: 0.1,
          recover: 0.5,
          cooldown: 0.5,
          dash: 0,
          custom: true,
          release: () => void shots++,
        },
      },
      think(e, w, dt) {
        const p = w.player.pos;
        e.face(p.x, p.z, e.def.turn, dt);
        if (e.attackCd <= 0 && w.takeToken(e, 'ranged')) w.beginAttack(e, 'shot');
      },
    });
    const sp: EnemySpawn[] = [
      ...Array.from({ length: 4 }, (_, i) => spawnOf('lancer', -9 + i * 6, 12)),
      ...Array.from({ length: 4 }, (_, i) => spawnOf('stalker', -9 + i * 6, -9)),
    ];
    const a = await makeArena({ fights: [fightOf('f', sp, {}, 16, 0)] });
    untouchable(a);
    let both = 0;
    const shooters = new Set<number>();
    for (let i = 0; i < 120 * 30; i++) {
      a.d.tick({});
      const busy = a.enemies().filter((e) => e.phase === 'windup' || e.phase === 'attack');
      const firing = busy.filter((e) => e.kind === 'lancer'),
        melee = busy.filter((e) => e.kind === 'stalker');
      expect(firing.length).toBeLessThanOrEqual(1);
      expect(melee.length).toBeLessThanOrEqual(2);
      if (firing.length === 1 && melee.length === 2) both++;
      for (const e of firing) shooters.add(e.id);
    }
    expect(shots).toBeGreaterThan(8);
    expect(shooters.size).toBe(4);
    expect(both).toBeGreaterThan(0);
  });

  it('only eight think at once; the others hold until there is room', async () => {
    const crowd = Array.from({ length: 11 }, (_, i) => spawnOf('stalker', -10 + i * 2, 10));
    const a = await makeArena({ fights: [fightOf('f', crowd, {}, 16, 0)] });
    untouchable(a);
    a.d.run(3.5);
    const engaged = a.enemies().filter((e) => e.phase !== 'idle' && e.phase !== 'asleep');
    expect(engaged).toHaveLength(11);
    expect(engaged.filter((e) => e.thinking)).toHaveLength(THINK_BUDGET);
    const waiting = engaged.filter((e) => !e.thinking);
    // the ones waiting have not come forward
    for (const e of waiting) expect(Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z)).toBeLessThan(1.5);
    // room is made: they take their turn
    for (const e of engaged.slice(0, 3)) strike(a, e, { damage: 9 });
    a.d.run(0.1);
    expect(waiting.every((e) => e.thinking)).toBe(true);
  });
});

describe('hit reactions', () => {
  it('a hit staggers a Stalker out of its crouch and frees its token', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 12, 0)],
    });
    untouchable(a);
    const e = a.first();
    a.d.until(() => e.phase === 'windup', {}, 6);
    expect(a.combat.tokensHeld('melee')).toBe(1);
    const r = strike(a, e);
    expect(r).toMatchObject({ hit: true, damage: 1, staggered: true, killed: false });
    expect(e.phase).toBe('stagger');
    expect(e.phaseDur).toBeCloseTo(stalker.staggerTime);
    expect(e.attack).toBe('');
    expect(a.combat.tokensHeld('melee')).toBe(0);
    expect(events(a, 'stagger')).toHaveLength(1);
    expect(events(a, 'attack')).toHaveLength(0);
    a.d.run(stalker.staggerTime + 0.05);
    expect(e.phase === 'pursue' || e.phase === 'circle').toBe(true);
  });

  it('a heavy hit staggers longer and knocks it back', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 3, { yaw: 0, elite: true })], {}, 12, 0)],
    });
    untouchable(a);
    const e = a.first();
    engage(a, e);
    const light = { x: e.pos.x, z: e.pos.z };
    strike(a, e);
    a.d.run(0.3);
    const lightPush = Math.hypot(e.pos.x - light.x, e.pos.z - light.z);
    // (staggers close together get shorter: this one comes well after the first)
    a.d.run(3);
    const from = { x: e.pos.x, z: e.pos.z },
      d0 = dist(e, a);
    const r = strike(a, e, { heavy: true, damage: 2 });
    expect(r.staggered).toBe(true);
    expect(e.phaseDur).toBeCloseTo(stalker.heavyStagger);
    a.d.run(0.3);
    const heavyPush = Math.hypot(e.pos.x - from.x, e.pos.z - from.z);
    expect(heavyPush).toBeGreaterThan(0.6);
    expect(heavyPush).toBeGreaterThan(lightPush * 2);
    expect(dist(e, a)).toBeGreaterThan(d0); // away from the blow
  });

  it('a Bulwark shrugs off one light hit from behind, but two in quick succession stagger it', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('bulwark', 0, 8, { yaw: 0 })], {}, 12, 0)] });
    untouchable(a);
    const e = a.first();
    engage(a, e);
    const behind: [number, number] = [e.pos.x - e.fx * 2, e.pos.z - e.fz * 2];
    expect(strike(a, e, { from: behind })).toMatchObject({ damage: 1, staggered: false });
    expect(strike(a, e, { from: behind })).toMatchObject({ damage: 1, staggered: true });
    expect(e.phase).toBe('stagger');
  });
});

describe('guard: the Bulwark shield', () => {
  async function facing(elite = false) {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('bulwark', 0, 5, { yaw: 0, elite })], {}, 12, 0)],
    });
    untouchable(a);
    const e = a.first();
    engage(a, e);
    e.attackCd = 1e9; // it only guards in these tests
    a.d.run(0.2);
    expect(e.guardUp).toBe(true);
    expect(e.angleTo(a.d.pl.pos.x, a.d.pl.pos.z)).toBeLessThan(0.2);
    return { a, e };
  }

  it('stops light cuts from the front', async () => {
    const { a, e } = await facing();
    const r = strike(a, e);
    expect(r).toMatchObject({ hit: true, blocked: true, damage: 0, staggered: false });
    expect(e.health).toBe(bulwark.health);
    expect(e.guard).toBe(1);
    expect(e.phase).not.toBe('stagger');
    expect(events(a, 'hit')[0]).toMatchObject({ blocked: true, damage: 0, by: 'edge' });
  });

  it('heavy blows get through and wear the shield down; the second breaks it', async () => {
    const { a, e } = await facing();
    const first = strike(a, e, { heavy: true, damage: 2 });
    expect(first).toMatchObject({ blocked: false, damage: 2, guardBroke: false, staggered: false });
    expect(e.health).toBe(bulwark.health - 2);
    expect(e.guard).toBe(0.5);
    expect(e.guardUp).toBe(true);
    const second = strike(a, e, { heavy: true, damage: 2 });
    expect(second).toMatchObject({ damage: 2, guardBroke: true, staggered: true });
    expect(e.guard).toBe(0);
    expect(e.phase).toBe('stagger');
    expect(e.phaseDur).toBeCloseTo(bulwark.guard!.breakStagger);
    expect(events(a, 'guardBreak')).toHaveLength(1);
    // broken for good: once it recovers, light cuts from the front land
    a.d.run(bulwark.guard!.breakStagger + 0.3);
    expect(e.guardUp).toBe(false);
    expect(strike(a, e)).toMatchObject({ blocked: false, damage: 1 });
  });

  it('does not cover its back or its flanks', async () => {
    const { a, e } = await facing();
    const behind: [number, number] = [e.pos.x - e.fx * 2, e.pos.z - e.fz * 2];
    const side: [number, number] = [e.pos.x - e.fz * 2, e.pos.z + e.fx * 2];
    const edge = bulwark.guard!.arc;
    const justInside: [number, number] = [
      e.pos.x + Math.sin(e.yaw - (edge - 0.1)) * -2,
      e.pos.z + Math.cos(e.yaw - (edge - 0.1)) * -2,
    ];
    expect(strike(a, e, { from: justInside }).blocked).toBe(true);
    expect(strike(a, e, { from: side })).toMatchObject({ blocked: false, damage: 1 });
    expect(strike(a, e, { from: behind })).toMatchObject({ blocked: false, damage: 1 });
    expect(e.health).toBe(bulwark.health - 2);
  });

  it('blasts ignore it, and a shield-breaking blow takes it off at once', async () => {
    const { a, e } = await facing();
    expect(strike(a, e, { by: 'env', pierce: true, damage: 2 })).toMatchObject({ blocked: false, damage: 2 });
    expect(e.guard).toBe(1);
    // what the later maul or chain lash will ask for: all the guard in one blow
    const r = strike(a, e, { heavy: true, damage: 0, guardDamage: 99, by: 'breaker' });
    expect(r.guardBroke).toBe(true);
    expect(e.guard).toBe(0);
    // the same from an area blow that does not pierce (a ground slam's ring)
    const b = await facing();
    const p = b.a.d.pl.pos;
    expect(
      b.a.combat.damageArea(p.x, 1, p.z, 6, { by: 'breaker', pierce: false, guardDamage: 99, damage: 1 }),
    ).toBe(1);
    expect(b.e.guard).toBe(0);
    expect(b.a.log.enemy.some((x) => x.type === 'guardBreak')).toBe(true);
    expect(b.a.combat.envKills).toBe(0);
    expect(b.a.combat.weaponsUsed).toEqual(['breaker']);
  });

  it('lowers it while recovering from a bash', async () => {
    const a = await makeArena({ fights: [fightOf('f', [spawnOf('bulwark', 0, 5, { yaw: 0 })], {}, 12, 0)] });
    untouchable(a);
    const e = a.first();
    a.d.until(() => e.phase === 'windup', {}, 8);
    expect(e.guardUp).toBe(true); // up through the wind-up and the bash
    a.d.until(() => e.phase === 'recover', {}, 3);
    a.d.tick({});
    expect(e.guardUp).toBe(false);
    expect(strike(a, e, { from: [e.pos.x + e.fx * 2, e.pos.z + e.fz * 2] })).toMatchObject({
      blocked: false,
      damage: 1,
    });
  });

  it('the perfected Bulwark has a sturdier shield', async () => {
    const { a, e } = await facing(true);
    expect(e.maxHealth).toBe(bulwark.eliteHealth);
    strike(a, e, { heavy: true, damage: 2 });
    strike(a, e, { heavy: true, damage: 2 });
    expect(e.guardUp).toBe(true);
    expect(strike(a, e, { heavy: true, damage: 2 }).guardBroke).toBe(true);
  });

  it('with the real sword: a light cut is stopped, an aerial cut goes through', async () => {
    const { a, e } = await facing();
    const aim = () => {
      const p = a.d.pl.pos;
      return yawTo(p.x, p.z, e.pos.x, e.pos.z);
    };
    // draw first, so the cut is an ordinary one and not a quick-draw
    a.d.tick({ sword: true, yaw: aim() });
    a.d.until(() => a.d.sim.sword.phase === SwordPhase.Ready, { yaw: aim() }, 1);
    a.d.until(() => dist(e, a) < 2.6, { yaw: aim() }, 4);
    a.d.tick({ attack: true, yaw: aim() });
    a.d.until(() => events(a, 'hit').length > 0, { yaw: aim() }, 1);
    expect(events(a, 'hit')[0]).toMatchObject({ blocked: true, damage: 0, heavy: false, by: 'edge' });
    expect(e.health).toBe(bulwark.health);
    a.d.run(0.6, { yaw: aim() });
    // off the ground, then cut
    a.d.tick({ jump: true, yaw: aim() });
    a.d.until(() => !a.d.pl.grounded, { yaw: aim() }, 0.5);
    a.d.tick({ attack: true, yaw: aim(), pitch: -0.3 });
    a.d.until(() => events(a, 'hit').length > 1, { yaw: aim(), pitch: -0.3 }, 1);
    expect(events(a, 'hit')[1]).toMatchObject({ blocked: false, damage: 2, heavy: true });
    expect(e.health).toBe(bulwark.health - 2);
    expect(a.combat.weaponsUsed).toEqual(['edge']);
  });

  it('is a wall to walk into, but a slide goes past it and its back is open', async () => {
    const { a, e } = await facing();
    const aim = () => {
      const p = a.d.pl.pos;
      return yawTo(p.x, p.z, e.pos.x, e.pos.z);
    };
    // walking at the shield: pushed back off it every time, never through, never hurt
    let nearest = Infinity;
    for (let i = 0; i < 360; i++) {
      a.d.tick({ yaw: aim(), moveZ: 1, sprint: true });
      nearest = Math.min(nearest, dist(e, a));
      expect(e.angleTo(a.d.pl.pos.x, a.d.pl.pos.z)).toBeLessThan(bulwark.guard!.arc);
    }
    expect(nearest).toBeGreaterThan(0.7);
    expect(a.combat.damageTaken).toBe(0);
    // from a run-up, a slide goes by and comes out past its flank, where the shield does not reach
    place(
      a,
      e.pos.x + e.fx * 7,
      e.pos.z + e.fz * 7,
      yawTo(e.pos.x + e.fx * 7, e.pos.z + e.fz * 7, e.pos.x, e.pos.z),
    );
    const yaw = a.d.inp.yaw;
    a.d.until(() => a.d.pl.speed > 9, { yaw, moveZ: 1, sprint: true }, 3);
    a.d.tick({ yaw, moveZ: 1, slide: true });
    let slid = false,
      behind = false;
    for (let i = 0; i < 200 && !behind; i++) {
      a.d.tick({ yaw, moveZ: 1, slideHeld: true });
      if (a.d.pl.state === MoveState.Slide && dist(e, a) < 1.2) slid = true;
      behind = e.angleTo(a.d.pl.pos.x, a.d.pl.pos.z) > bulwark.guard!.arc + 0.5 && dist(e, a) > 1;
    }
    expect(slid).toBe(true);
    expect(behind).toBe(true);
  });
});

describe('defeat', () => {
  it('a Stalker falls to two light hits, or one heavy one', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', -2, 8), spawnOf('stalker', 2, 8)], {}, 12, 0)],
    });
    untouchable(a);
    const [one, two] = a.combat.enemies;
    expect(one.maxHealth).toBe(2);
    expect(strike(a, one).killed).toBe(false);
    expect(strike(a, one)).toMatchObject({ killed: true, damage: 1 });
    expect(strike(a, two, { heavy: true, damage: 2 }).killed).toBe(true);
    expect(one.alive).toBe(false);
    expect(one.phase).toBe('dead');
    expect(one.health).toBe(0);
    expect(events(a, 'death').map((e) => [e.id, e.by])).toEqual([
      [one.id, 'edge'],
      [two.id, 'edge'],
    ]);
    expect(a.combat.defeated).toEqual({ standard: 2, elite: 0 });
    // a blow on the fallen does nothing
    expect(strike(a, one).hit).toBe(false);
    // it stays published while it breaks apart, then it is gone, and so is its sword target
    expect(a.combat.enemies).toHaveLength(2);
    a.d.run(CORPSE_TIME - 0.2);
    expect(a.combat.enemies).toHaveLength(2);
    a.d.run(0.4);
    expect(a.combat.enemies).toHaveLength(0);
    expect(a.combat.targets.every((t) => t === null)).toBe(true);
    expect(a.combat.fightState('f')).toBe('clear');
  });

  it('with the real sword: a quick-draw cuts down an unaware Stalker in one stroke', async () => {
    const away = yawTo(0, 0, 0, 10);
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 10, { yaw: away })], {}, 12, 10)],
    });
    const e = a.first();
    place(a, 0, 7.6); // close behind it, standing still: not heard
    a.d.run(0.3);
    expect(e.aware).toBe(false);
    a.d.tick({ attack: true });
    a.d.until(() => !e.alive, {}, 0.5);
    expect(e.alive).toBe(false);
    expect(events(a, 'hit')[0]).toMatchObject({ heavy: true, damage: 2, by: 'edge' });
    expect(events(a, 'death')[0].dir).toBeDefined();
    expect(a.combat.defeated.standard).toBe(1);
    expect(a.d.sim.stats.slashes).toBe(1);
  });

  it('counts elites apart', async () => {
    const a = await makeArena({
      fights: [
        fightOf('f', [spawnOf('stalker', -2, 8, { elite: true }), spawnOf('bulwark', 2, 8)], {}, 12, 0),
      ],
    });
    expect(a.combat.enemyTotal).toEqual({ standard: 1, elite: 1 });
    for (const e of a.enemies()) strike(a, e, { damage: 99, by: 'env', pierce: true });
    expect(a.combat.defeated).toEqual({ standard: 1, elite: 1 });
  });
});

describe('perfected variants: one extra move', () => {
  it('a perfected Stalker lunges twice in a row', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0, elite: true })], {}, 14, 0)],
    });
    untouchable(a);
    const e = a.first();
    expect(e.maxHealth).toBe(stalker.eliteHealth);
    a.d.until(() => e.phase === 'recover', {}, 10);
    const order = a.log.enemy
      .filter((x) => x.type === 'tell' || x.type === 'attack')
      .map((x) => `${x.type}:${x.attack}`);
    expect(order).toEqual(['tell:lunge', 'attack:lunge', 'tell:relunge', 'attack:relunge']);
    expect(e.attack).toBe('relunge');
    // an ordinary Stalker does not
    const b = await makeArena({ fights: [fightOf('f', [spawnOf('stalker', 0, 9, { yaw: 0 })], {}, 14, 0)] });
    untouchable(b);
    b.d.until(() => b.first().phase === 'recover', {}, 10);
    expect(b.log.enemy.some((x) => x.attack === 'relunge')).toBe(false);
  });

  it('a perfected Bulwark charges from range', async () => {
    const a = await makeArena({
      fights: [fightOf('f', [spawnOf('bulwark', 0, 9, { yaw: 0, elite: true })], {}, 14, 0)],
    });
    untouchable(a);
    const e = a.first();
    a.d.until(() => e.phase === 'windup', {}, 6);
    expect(e.attack).toBe('charge');
    const from = { x: e.pos.x, z: e.pos.z };
    a.d.until(() => e.phase === 'recover', {}, 4);
    expect(Math.hypot(e.pos.x - from.x, e.pos.z - from.z)).toBeGreaterThan(4);
    // an ordinary one walks up and bashes
    const b = await makeArena({ fights: [fightOf('f', [spawnOf('bulwark', 0, 9, { yaw: 0 })], {}, 14, 0)] });
    untouchable(b);
    b.d.until(() => b.first().phase === 'windup', {}, 8);
    expect(b.first().attack).toBe('bash');
    expect(dist(b.first(), b)).toBeLessThan(BULWARK_STANDOFF + 1.2);
  });
});

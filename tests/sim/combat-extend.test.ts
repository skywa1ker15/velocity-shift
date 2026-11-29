/**
 * The framework's extension points, exercised with stand-in kinds (none of these enemies exists in
 * the game yet): a flyer that keeps to the fight's air box, and a boss with extra hit zones, stages
 * and a memory that survives the fight being reset. A stand-in ranged kind is in
 * combat-enemies.test.ts (attack tokens).
 */
import { describe, expect, it } from 'vitest';
import type { FightDef } from '../../src/campaign/contract';
import { registerEnemyKind } from '../../src/combat/kinds';
import { stalker } from '../../src/combat/kinds/stalker';
import { newBlow } from '../../src/combat/types';
import { fightOf, FWD, makeArena, place, spawnOf, yawTo } from './combat-arena';

// ----- a flyer: one file's worth of kind, using mover 'air' -------------------------------------
registerEnemyKind({
  ...stalker,
  kind: 'skimmer',
  mover: 'air',
  walk: 6,
  accel: 20,
  attacks: {},
  think(e, w, dt) {
    // hover four metres over the runner
    const p = w.player.pos;
    const dx = p.x - e.pos.x,
      dy = p.y + 4 - e.pos.y,
      dz = p.z - e.pos.z;
    const l = Math.hypot(dx, dy, dz);
    if (l > 0.2) e.wish((dx / l) * e.def.walk, (dz / l) * e.def.walk, (dy / l) * e.def.walk);
    e.face(p.x, p.z, e.def.turn, dt);
  },
});

// ----- a boss: extra hit zones, stages, memory --------------------------------------------------
registerEnemyKind({
  ...stalker,
  kind: 'gatekeeper',
  health: 6,
  poise: 99,
  attacks: {},
  onSpawn(e) {
    // two seals at its ankles; a stage already beaten stays beaten
    e.addZone('seal', -1, 0.4, 0, 0.5);
    e.addZone('seal', 1, 0.4, 0, 0.5);
    e.stage = e.owner.memory.get('stage') ?? 0;
    if (e.stage >= 1) e.health = 3;
  },
  resolve(_e, b, r) {
    // only the seals can be hurt
    if (b.zone === 0) {
      r.damage = 0;
      r.blocked = true;
    }
  },
  onTick(e) {
    if (e.stage === 0 && e.health <= 3) {
      e.stage = 1;
      e.owner.memory.set('stage', 1);
    }
  },
  think(e, w, dt) {
    const p = w.player.pos;
    e.face(p.x, p.z, 1, dt);
  },
});

describe('flyers', () => {
  const air: FightDef['air'] = [
    [-6, 2, 4],
    [6, 7, 16],
  ];

  it("steer freely in three dimensions and keep to the fight's air box", async () => {
    const a = await makeArena({
      fights: [
        { id: 'sky', floors: [], air, waves: [{ spawns: [{ kind: 'skimmer', p: [0, 3, 10], yaw: 0 }] }] },
      ],
    });
    const e = a.first();
    expect(e.floor).toBe(-1);
    expect(e.pos.y).toBe(3);
    place(a, 0, 10);
    a.combat.startFight('sky');
    a.d.run(2);
    // it rose to hover over the runner
    expect(e.pos.y).toBeGreaterThan(3.7);
    expect(Math.hypot(e.pos.x, e.pos.z - 10)).toBeLessThan(1);
    // the runner walks far away: it follows to the edge of its box and no further, at any height
    place(a, 30, 30);
    for (let i = 0; i < 600; i++) {
      a.d.tick({});
      expect(e.pos.x).toBeLessThanOrEqual(6 - e.def.radius + 1e-6);
      expect(e.pos.z).toBeLessThanOrEqual(16 - e.def.radius + 1e-6);
      expect(e.pos.y).toBeGreaterThanOrEqual(2 + e.def.radius - 1e-6);
      expect(e.pos.y).toBeLessThanOrEqual(7 - e.def.radius + 1e-6);
    }
    expect(e.pos.x).toBeCloseTo(6 - e.def.radius, 3);
    expect(e.blocked).toBe(true);
  });

  it("can be cut out of the air: the blade's sweep finds it where it flies", async () => {
    const a = await makeArena({
      fights: [
        { id: 'sky', floors: [], air, waves: [{ spawns: [{ kind: 'skimmer', p: [0, 2.6, 10], yaw: 0 }] }] },
      ],
    });
    const e = a.first();
    e.health = e.maxHealth = 2;
    // from the ground under it, the blade does not reach
    place(a, 0, 8.2, FWD);
    a.d.tick({ attack: true, yaw: yawTo(0, 8.2, 0, 10), pitch: 0 });
    a.d.run(0.5);
    expect(a.log.enemy.filter((x) => x.type === 'hit')).toHaveLength(0);
    // jump and cut upward at it
    a.d.run(1.2);
    a.d.tick({ jump: true });
    a.d.until(() => a.d.pl.pos.y > 0.9, { jumpHeld: true }, 1);
    a.d.tick({ attack: true, pitch: 0.5 });
    a.d.run(0.4, { pitch: 0.5 });
    expect(a.log.enemy.filter((x) => x.type === 'hit').length).toBeGreaterThan(0);
    expect(a.log.enemy.at(-1)!.by).toBe('edge');
  });
});

describe('a multi-stage boss', () => {
  it('has extra hit zones the sword can find, and its kind decides what each one means', async () => {
    const a = await makeArena({
      fights: [fightOf('boss', [spawnOf('gatekeeper', 0, 6, { yaw: 0 })], {}, 12, 0)],
    });
    a.combat.runner.invuln = 1e9;
    const e = a.first();
    expect(e.zones.map((z) => z.tag)).toEqual(['body', 'seal', 'seal']);
    // each zone is a sword target of its own, placed in the boss's frame
    expect(a.combat.targets.filter(Boolean)).toHaveLength(3);
    e.placeZones();
    expect(Math.abs(e.zones[1].x - e.zones[2].x)).toBeCloseTo(2, 5);
    expect(e.zones[1].y).toBeCloseTo(0.4);
    // a blow on the body does nothing; one on a seal counts
    const hit = (zone: number) => ({ ...a.combat.strike(e, { ...newBlow(), zone, fx: 0, fz: 0 }) });
    expect(hit(0)).toMatchObject({ blocked: true, damage: 0 });
    expect(hit(1)).toMatchObject({ blocked: false, damage: 1 });
    expect(e.health).toBe(5);
  });

  it('keeps a stage that was beaten when the fight starts over, and forgets it on a full restart', async () => {
    const a = await makeArena({
      fights: [fightOf('boss', [spawnOf('gatekeeper', 0, 6, { yaw: 0 })], {}, 12, 0)],
    });
    a.combat.runner.invuln = 1e9;
    let e = a.first();
    expect(e.stage).toBe(0);
    for (let i = 0; i < 3; i++) a.combat.strike(e, { ...newBlow(), zone: 2, fx: 0, fz: 0 });
    a.d.run(0.1);
    expect(e.stage).toBe(1);
    // the runner respawns: the fight resets, the boss comes back at the stage that was reached
    a.d.sim.restartFromCheckpoint();
    e = a.first();
    expect(a.combat.fightState('boss')).toBe('idle');
    expect(e.stage).toBe(1);
    expect(e.health).toBe(3);
    // a full restart of the level starts it from the beginning
    a.d.sim.restart();
    e = a.first();
    expect(e.stage).toBe(0);
    expect(e.health).toBe(6);
  });
});

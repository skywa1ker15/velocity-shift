/**
 * The Twin Fangs through the real simulation, one rule at a time (docs/campaign/04): alternating
 * cuts at about twice the sword's rate and 60% of its reach, the flurry, Crossfall and its refund,
 * movement (never slowed, height kept in the air), what glances off and what breaks, the switch,
 * power-ups and statistics. Deterministic.
 */
import { describe, expect, it } from 'vitest';
import type { CombatSimEvents, EnemySpawn } from '../../src/campaign/contract';
import { SWITCH_TIME } from '../../src/combat/config';
import type { Enemy } from '../../src/combat/Enemy';
import {
  AIR_HANG,
  CROSS,
  FANG_DAMAGE,
  FANG_REACH,
  FANG_STROKES,
  fangClass,
  fangDir,
  FLURRY_HOLD,
  FangsWeapon,
  handOf,
  strokeOf,
} from '../../src/combat/weapons/fangs';
import { POWER } from '../../src/evolution/powerups';
import { SLASHES, SwordPhase } from '../../src/gameplay/Sword';
import { fightOf, FWD, makeArena, place, spawnOf, yawTo, type Arena } from './combat-arena';
import { makeSim } from './harness';

const FANGS = { weapons: ['edge', 'fangs'] as ('edge' | 'fangs')[], weapon: 'fangs' as const };

/** One statue (it stays put until struck) at (x, z), facing the runner at the origin. */
const statue = (kind: EnemySpawn['kind'], x: number, z: number, more: Partial<EnemySpawn> = {}) =>
  spawnOf(kind, x, z, { asleep: true, wake: 0.2, yaw: yawTo(x, z, 0, 0), ...more });

async function arena(
  spawns: EnemySpawn[],
  o: { weapon?: 'edge' | 'fangs'; build?: Parameters<typeof makeArena>[0]['build'] } = {},
) {
  const a = await makeArena({
    fights: [fightOf('f', spawns, {}, 14, 0)],
    options: o.weapon === 'edge' ? { weapons: ['edge', 'fangs'], weapon: 'edge' } : FANGS,
    build: o.build,
  });
  const uses: CombatSimEvents['weaponUse'][] = [];
  const glances: CombatSimEvents['glance'][] = [];
  a.d.sim.events.on('weaponUse', (e) => uses.push(e));
  a.d.sim.events.on('glance', (e) => glances.push(e));
  const fangs = a.combat.rack.weaponOf('fangs') as FangsWeapon;
  return { a, uses, glances, fangs };
}
/** One tick with the alternate attack pressed. */
const alt = (a: Arena) => {
  a.d.inp.altPressed = true;
  a.d.tick();
  a.d.inp.altPressed = false;
};
const hits = (a: Arena, e?: Enemy) =>
  a.log.enemy.filter((x) => x.type === 'hit' && x.by === 'fangs' && (!e || x.id === e.id));

describe('strokes', () => {
  it('alternate hands, right first, and the left mirrors the right', () => {
    expect([0, 1, 2, 3, 4, 5].map(handOf)).toEqual([1, -1, 1, -1, 1, -1]);
    // pairs share a stroke: falling, flat, rising
    expect(strokeOf(0, false)).toBe(strokeOf(1, false));
    expect(strokeOf(2, false)).not.toBe(strokeOf(0, false));
    const r: [number, number, number] = [0, 0, 0],
      l: [number, number, number] = [0, 0, 0];
    const s = FANG_STROKES[0];
    for (const t of [0, 0.02, s.windup, s.windup + 0.03, s.windup + s.active, 0.2]) {
      fangDir(s, 1, t, r);
      fangDir(s, -1, t, l);
      expect(l[0]).toBeCloseTo(-r[0], 6);
      expect(l[1]).toBeCloseTo(r[1], 6);
      expect(l[2]).toBeCloseTo(r[2], 6);
      expect(Math.hypot(...r)).toBeCloseTo(1, 5);
    }
    // the right hand cuts from its own side across to the other
    fangDir(s, 1, s.windup, r);
    expect(r[0]).toBeGreaterThan(0.5);
    fangDir(s, 1, s.windup + s.active, r);
    expect(r[0]).toBeLessThan(-0.5);
  });

  it('cut about twice as often as the sword, at 60% of its reach', async () => {
    expect(FANG_REACH).toBeCloseTo(SLASHES[0].reach * 0.6, 1);
    // attack pressed on every tick for two seconds: how many swings each weapon throws
    const count = async (weapon: 'edge' | 'fangs') => {
      const { a, uses } = await arena([], { weapon });
      if (weapon === 'edge') {
        a.d.tick({ sword: true });
        a.d.run(0.4);
      }
      const s0 = a.d.sim.stats.slashes;
      for (let i = 0; i < 240; i++) a.d.tick({ attack: true });
      return weapon === 'edge' ? a.d.sim.stats.slashes - s0 : uses.length;
    };
    const sword = await count('edge');
    const fangs = await count('fangs');
    expect(fangs / sword).toBeGreaterThan(1.7);
    expect(fangs / sword).toBeLessThan(2.6);
  });

  it('hit a light enemy inside their reach and nothing past it; the sword reaches further', async () => {
    const near = await arena([statue('stalker', 0, 1.5)]);
    near.a.d.tick({ attack: true });
    near.a.d.run(0.2);
    expect(hits(near.a)).toHaveLength(1);
    expect(hits(near.a)[0].damage).toBe(FANG_DAMAGE.light.cut);

    const far = await arena([statue('stalker', 0, 2.5)]);
    far.a.d.tick({ attack: true });
    far.a.d.run(0.2);
    expect(hits(far.a)).toHaveLength(0);
    // the same stalker, the sword: in reach
    const sw = await arena([statue('stalker', 0, 2.5)], { weapon: 'edge' });
    sw.a.d.tick({ attack: true });
    sw.a.d.run(0.4);
    expect(sw.a.log.enemy.some((x) => x.type === 'hit' && x.by === 'edge')).toBe(true);
  });

  it('a pair of cuts fells a Stalker (two light hits)', async () => {
    const { a } = await arena([statue('stalker', 0, 1.4)]);
    const e = a.first('stalker');
    a.d.tick({ attack: true });
    a.d.run(0.06);
    a.d.tick({ attack: true }); // the left hand, queued
    a.d.run(0.3);
    expect(hits(a, e).length).toBeGreaterThanOrEqual(2);
    expect(e.alive).toBe(false);
    expect(a.log.enemy.find((x) => x.type === 'death')?.by).toBe('fangs');
  });
});

describe('flurry', () => {
  it('holding attack keeps cutting, faster than the chain, until it is let go', async () => {
    const { a, uses, fangs } = await arena([]);
    a.d.inp.attackHeld = true;
    a.d.tick({ attack: true });
    for (let i = 0; i < 119; i++) a.d.tick();
    const held = uses.length;
    expect(fangs.flurry).toBe(true);
    expect(uses.some((u) => u.move === 'flurry')).toBe(true);
    // before the hold time only ordinary cuts are thrown
    expect(uses[0].move).toBe('cut');
    // one second of flurry beats one second of pressing as fast as the chain allows
    const tapped = await arena([]);
    for (let i = 0; i < 120; i++) tapped.a.d.tick({ attack: true });
    expect(held).toBeGreaterThan(tapped.uses.length);
    // let go: the chain stops
    a.d.inp.attackHeld = false;
    a.d.run(0.3);
    const after = uses.length;
    a.d.run(0.5);
    expect(uses.length).toBe(after);
    expect(fangs.phase).toBe('idle');
    expect(FLURRY_HOLD).toBeGreaterThan(0.1);
  });
});

describe('crossfall', () => {
  it('dashes through the target with an X-cut, and a kill refunds it', async () => {
    const { a, uses, fangs } = await arena([statue('stalker', 0, 5)]);
    const e = a.first('stalker');
    place(a, 0, 0, FWD);
    alt(a);
    expect(fangs.phase).toBe('cross');
    expect(fangs.busy).toBe(true);
    a.d.until(() => fangs.phase !== 'cross', {}, 1);
    expect(e.alive).toBe(false);
    expect(hits(a, e)[0].damage).toBe(FANG_DAMAGE.light.cross);
    // through it: the runner ends beyond where it stood
    expect(a.d.pl.pos.z).toBeGreaterThan(5.5);
    expect(fangs.crossCd).toBe(0);
    expect(uses.map((u) => u.move)).toEqual(['crossfall']);
  });

  it('without a kill it has a cooldown; with nothing in front it dashes straight ahead', async () => {
    const { a, fangs } = await arena([]);
    place(a, 0, 0, FWD);
    alt(a);
    a.d.until(() => fangs.phase !== 'cross', {}, 1);
    expect(a.d.pl.pos.z).toBeGreaterThan(CROSS.free * 0.7);
    expect(fangs.crossCd).toBeCloseTo(CROSS.cooldown, 1);
    // pressed again on cooldown: nothing
    alt(a);
    expect(fangs.phase).not.toBe('cross');
    a.d.run(CROSS.cooldown);
    alt(a);
    expect(fangs.phase).toBe('cross');
  });

  it('chains through a line of light enemies, one refund after another', async () => {
    const { a, fangs } = await arena([
      statue('stalker', 0, 4),
      statue('stalker', 0.4, 10),
      statue('stalker', -0.3, 16),
    ]);
    place(a, 0, 0, FWD);
    let n = 0;
    for (let i = 0; i < 3; i++) {
      alt(a);
      if (fangs.phase === 'cross') n++;
      a.d.until(() => fangs.phase !== 'cross', {}, 1);
    }
    expect(n).toBe(3);
    expect(a.enemies()).toHaveLength(0);
  });

  it('glances off a raised Bulwark shield: no damage, thrown back, no refund', async () => {
    const { a, glances, fangs } = await arena([spawnOf('bulwark', 0, 4, { yaw: yawTo(0, 4, 0, 0) })]);
    const e = a.first('bulwark');
    a.combat.runner.invuln = 1e9;
    // let it see the runner and raise its shield
    a.d.until(() => e.guardUp, {}, 3);
    place(a, 0, 0, yawTo(0, 0, e.pos.x, e.pos.z));
    a.d.until(() => e.guardUp, {}, 3);
    const hp = e.health;
    alt(a);
    a.d.until(() => fangs.phase !== 'cross', {}, 1);
    expect(e.health).toBe(hp);
    expect(glances.some((g) => g.on === 'shield' && g.enemy === e.id)).toBe(true);
    expect(fangs.cross.glanced).toBe(true);
    expect(fangs.crossCd).toBeCloseTo(CROSS.cooldown, 1);
    // the shield is not worn down by it
    expect(e.guard).toBe(1);
  });
});

describe('movement', () => {
  it('cuts never slow the runner: the same run with and without cutting', async () => {
    const run = async (cut: boolean) => {
      const { a } = await arena([]);
      place(a, 0, -10, FWD);
      for (let i = 0; i < 180; i++) a.d.tick({ moveZ: 1, sprint: true, attack: cut && i % 6 === 0 });
      return { x: a.d.pl.pos.x, z: a.d.pl.pos.z, speed: a.d.pl.speed };
    };
    const plain = await run(false);
    const cutting = await run(true);
    expect(cutting.z).toBeCloseTo(plain.z, 6);
    expect(cutting.speed).toBeCloseTo(plain.speed, 6);
  });

  it('a Crossfall leaves at least as fast as it arrived', async () => {
    const { a, fangs } = await arena([]);
    place(a, 0, -20, FWD);
    a.d.run(1.2, { moveZ: 1, sprint: true });
    const before = a.d.pl.speed;
    alt(a);
    a.d.until(() => fangs.phase !== 'cross', { moveZ: 1, sprint: true }, 1);
    expect(a.d.pl.speed).toBeGreaterThanOrEqual(before - 0.3);
  });

  it('air cuts keep height', async () => {
    const fall = async (cut: boolean) => {
      const { a, fangs } = await arena([]);
      place(a, 0, 0, FWD, 10);
      // (place waits for ground: start the drop again from high up)
      a.d.pl.reset(0, 10, 0, FWD);
      a.d.run(0.2);
      const y0 = a.d.pl.pos.y;
      if (cut) a.d.inp.attackHeld = true;
      for (let i = 0; i < 48; i++) a.d.tick({ attack: cut && i % 10 === 0 });
      a.d.inp.attackHeld = false;
      return { drop: y0 - a.d.pl.pos.y, used: fangs.hangUsed };
    };
    const plain = await fall(false);
    const cutting = await fall(true);
    expect(plain.drop).toBeGreaterThan(1);
    // (gravity still acts within each tick: a few centimetres a tenth of a second)
    expect(cutting.drop).toBeLessThan(0.3);
    expect(cutting.drop).toBeLessThan(plain.drop * 0.2);
    expect(cutting.used).toBeLessThanOrEqual(AIR_HANG + 1e-9);
  });
});

describe('what it cuts', () => {
  it('glances off a Bulwark shield from the front, and cuts it from behind', async () => {
    const { a, glances } = await arena([spawnOf('bulwark', 0, 1.6, { yaw: yawTo(0, 1.6, 0, 0) })]);
    const e = a.first('bulwark');
    a.combat.runner.invuln = 1e9;
    a.d.until(() => e.guardUp, {}, 3);
    place(a, e.pos.x, e.pos.z - 1.5, yawTo(e.pos.x, e.pos.z - 1.5, e.pos.x, e.pos.z));
    a.d.until(() => e.guardUp && Math.abs(e.angleTo(a.d.pl.pos.x, a.d.pl.pos.z)) < 0.5, {}, 3);
    const hp = e.health;
    a.d.tick({ attack: true });
    a.d.run(0.15);
    expect(hits(a, e).length).toBeGreaterThan(0);
    expect(hits(a, e).every((h) => h.blocked && h.damage === 0)).toBe(true);
    expect(glances.filter((g) => g.on === 'shield')).toHaveLength(hits(a, e).length);
    expect(e.health).toBe(hp);
    expect(e.guard).toBe(1);
    // from behind it lands, for half a cut (it is not a light enemy)
    const b = await arena([statue('bulwark', 0, 1.4, { yaw: 0 })]);
    const be = b.a.first('bulwark');
    b.a.d.tick({ attack: true });
    b.a.d.run(0.15);
    expect(hits(b.a, be)[0].damage).toBe(FANG_DAMAGE.heavy.cut);
    expect(hits(b.a, be)[0].blocked).toBe(false);
  });

  it('armour turns it aside (by class: the armoured kinds are not built yet)', () => {
    expect(fangClass('stalker')).toBe('light');
    expect(fangClass('bulwark')).toBe('heavy');
    expect(fangClass('forgehand')).toBe('armour');
    expect(fangClass('shardback')).toBe('front');
  });

  it('breaks wood and glass, glances off stone and metal', async () => {
    const { a, glances } = await arena([], {
      build: (b) => {
        b.breakable('crate', -0.6, 0, 1.2);
        b.breakable('urn', 0.6, 0, 1.2);
        b.breakable('window', 0, 0, 1.4, { yaw: 0 });
        b.breakable('sign', 0, 1.7, 1.3);
      },
    });
    const bs = a.d.sim.data.breakables;
    const idx = (k: string) => bs.findIndex((x) => x.kind === k);
    place(a, 0, 0, FWD);
    a.d.inp.pitch = -0.25;
    a.d.inp.attackHeld = true;
    a.d.tick({ attack: true });
    a.d.run(0.8);
    a.d.inp.attackHeld = false;
    expect(a.d.sim.broken[idx('crate')]).toBe(true);
    expect(a.d.sim.broken[idx('window')]).toBe(true);
    expect(a.d.sim.broken[idx('urn')]).toBe(false);
    expect(glances.some((g) => g.on === 'stone' && g.index === idx('urn'))).toBe(true);
    // one glance per cut that met it, never a stream of them per tick
    const perUrn = glances.filter((g) => g.index === idx('urn')).length;
    expect(perUrn).toBeLessThanOrEqual(20);
  });
});

describe('the rack', () => {
  it('switches sword → Fangs → sword in a quarter second, never mid-cut, and the sword comes out drawn', async () => {
    const { a, fangs } = await arena([], { weapon: 'edge' });
    const rack = a.combat.rack;
    a.d.tick({ sword: true });
    a.d.run(0.4);
    a.d.tick({ attack: true });
    a.d.inp.weaponSlot = 2;
    a.d.tick();
    a.d.inp.weaponSlot = 0;
    // the swing finishes first
    expect(rack.current).toBe('edge');
    a.d.until(() => rack.switching, {}, 1);
    const t = a.d.until(() => !rack.switching, {}, 1);
    expect(t).toBeCloseTo(SWITCH_TIME, 1);
    expect(rack.current).toBe('fangs');
    a.d.tick({ attack: true });
    expect(fangs.phase).toBe('cut');
    a.d.inp.weaponSlot = 1;
    a.d.tick();
    a.d.inp.weaponSlot = 0;
    expect(rack.switching).toBe(false); // the cut is committed
    a.d.until(() => !rack.switching && rack.current === 'edge', {}, 1);
    expect(a.d.sim.sword.phase).toBe(SwordPhase.Ready);
  });

  it('can be granted mid-zone (debug)', async () => {
    const a = await makeArena({ fights: [fightOf('f', [], {}, 14, 0)] });
    expect(a.combat.rack.owned).toEqual(['edge']);
    expect(a.combat.rack.grant('fangs')).toBe(true);
    expect(a.combat.rack.grant('fangs')).toBe(false);
    expect(a.combat.rack.owned).toEqual(['edge', 'fangs']);
    expect(a.combat.rack.request('fangs')).toBe(true);
  });
});

describe('power-ups and statistics', () => {
  it('Energy Blade lengthens the Fangs too', async () => {
    const d = await makeSim(
      (b) => {
        b.plat(0, 0, 0, 60, 60, { dress: false });
        b.data.campaign = { fights: [fightOf('f', [statue('stalker', 0, 3.4)], {}, 14, 0)] };
      },
      [0, 0, 0],
      { evolve: { seed: 7, slots: [] }, campaign: { difficulty: 'standard', ...FANGS } },
    );
    d.settle();
    const evo = d.sim.evo!;
    const hitsBy: string[] = [];
    d.sim.events.on('enemy', (e) => e.type === 'hit' && hitsBy.push(e.by ?? ''));
    d.tick({ attack: true });
    d.run(0.2);
    expect(hitsBy).toEqual([]);
    evo.power.blade = 10;
    d.run(0.05);
    expect(d.sim.sword.reachAdd).toBeGreaterThanOrEqual(POWER.bladeReach);
    d.tick({ attack: true });
    d.run(0.2);
    expect(hitsBy).toEqual(['fangs']);
  });

  it('Forward Wave and Blade Burst answer the Fangs', async () => {
    const d = await makeSim(
      (b) => {
        b.plat(0, 0, 0, 60, 60, { dress: false });
        b.data.campaign = { fights: [] };
      },
      [0, 0, 0],
      { evolve: { seed: 7, slots: [] }, campaign: { difficulty: 'standard', ...FANGS } },
    );
    d.settle();
    const evo = d.sim.evo!;
    const shocks: string[] = [];
    evo.events.on('pwave', () => shocks.push('wave'));
    evo.events.on('shockwave', (e) => shocks.push(e.kind));
    evo.power.wave = 5;
    evo.power.burst = 5;
    d.tick({ attack: true });
    d.run(0.1);
    expect(shocks).toContain('wave');
    expect(shocks).toContain('finisher');
  });

  it('weapon use is recorded: weaponsUsed and the moves it made', async () => {
    const { a, uses } = await arena([statue('stalker', 0, 1.4)]);
    a.d.tick({ attack: true });
    a.d.run(0.3);
    expect(a.combat.weaponsUsed).toEqual(['fangs']);
    alt(a);
    a.d.run(0.5);
    expect(new Set(uses.map((u) => u.move))).toEqual(new Set(['cut', 'crossfall']));
    expect(uses.every((u) => u.weapon === 'fangs')).toBe(true);
  });

  it('is deterministic', async () => {
    const go = async () => {
      const { a, uses, glances } = await arena([
        spawnOf('stalker', 2, 7),
        spawnOf('stalker', -3, 9),
        spawnOf('bulwark', 0, 10),
      ]);
      a.combat.runner.invuln = 1e9;
      for (let i = 0; i < 600; i++) {
        const p = a.d.pl.pos;
        const e = a.enemies()[0];
        const yaw = e ? yawTo(p.x, p.z, e.pos.x, e.pos.z) : FWD;
        a.d.inp.attackHeld = i % 200 > 120;
        a.d.inp.altPressed = i % 97 === 0;
        a.d.tick({ yaw, moveZ: 1, attack: i % 9 === 0 });
      }
      return JSON.stringify([a.log.enemy, uses, glances, a.d.pl.pos]);
    };
    expect(await go()).toBe(await go());
  });
});

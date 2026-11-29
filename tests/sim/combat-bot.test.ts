/**
 * The combat bot: it fights through the real simulation with ordinary inputs and clears fights on
 * standard difficulty, reliably and identically every time. The campaign autopilot (`CampaignBot`,
 * campaign/runtime) joins it to the waypoint bot so a level with a fight in it can be finished.
 */
import { describe, expect, it } from 'vitest';
import type { EnemySpawn, FightDef } from '../../src/campaign/contract';
import { CampaignBot, runCampaignBot } from '../../src/campaign/runtime/CampaignBot';
import { CombatBot, runCombatBot } from '../../src/combat/CombatBot';
import { fightOf, makeArena, spawnOf, square, type Arena } from './combat-arena';

const ring = (kind: 'stalker' | 'bulwark', n: number, r: number, phase = 0, more: Partial<EnemySpawn> = {}) =>
  Array.from({ length: n }, (_, i) =>
    spawnOf(
      kind,
      Math.cos(phase + (i * Math.PI * 2) / n) * r,
      Math.sin(phase + (i * Math.PI * 2) / n) * r,
      more,
    ),
  );

/** Run the bot on one fight. Returns what happened. */
async function fight(def: FightDef, seconds = 90) {
  const a = await makeArena({ fights: [def] });
  let worst = 5;
  const took = runCombatBot(a.d.sim, seconds, () => (worst = Math.min(worst, a.combat.integrity)));
  return { a, took, worst };
}
const report = (name: string, r: { a: Arena; took: number; worst: number }) =>
  `${name}: ${r.took.toFixed(1)} s, pips lost ${r.a.combat.damageTaken}, lowest ${r.worst}, deaths ${r.a.d.sim.stats.deaths}`;

describe('combat bot', () => {
  it('clears a five-Stalker wave on standard, from any of several layouts', async () => {
    const layouts: Record<string, FightDef> = {
      'ring of five': fightOf('f', ring('stalker', 5, 10), {}, 16, 0),
      'ring, turned': fightOf('f', ring('stalker', 5, 12, 0.7), {}, 16, 0),
      'in a line ahead': fightOf(
        'f',
        [0, 1, 2, 3, 4].map((i) => spawnOf('stalker', -6 + i * 3, 9)),
        {},
        16,
        0,
      ),
      'all behind': fightOf(
        'f',
        [0, 1, 2, 3, 4].map((i) => spawnOf('stalker', -4 + i * 2, -11)),
        {},
        16,
        0,
      ),
      'statues that wake': fightOf('f', ring('stalker', 5, 9, 0.3, { asleep: true }), {}, 16, 0),
      'arriving as a second wave': fightOf(
        'f',
        [[spawnOf('stalker', 0, 8)], ring('stalker', 5, 11, 1.1)],
        {},
        16,
        0,
      ),
      'a small floor': fightOf('f', ring('stalker', 5, 5, 0.2), {}, 7, 0),
    };
    const lines: string[] = [];
    for (const [name, def] of Object.entries(layouts)) {
      const r = await fight(def);
      lines.push(report(name, r));
      expect(r.took, name).toBeGreaterThan(0);
      expect(r.a.combat.fightState('f'), name).toBe('clear');
      expect(r.a.d.sim.stats.deaths, name).toBe(0);
      expect(r.a.combat.defeated.standard, name).toBe(r.a.combat.enemyTotal.standard);
      expect(r.took, name).toBeLessThan(45);
    }
    console.log('five Stalkers, standard\n  ' + lines.join('\n  '));
  });

  it('clears a fight with a Bulwark on standard: alone, with Stalkers, two at once, perfected', async () => {
    const layouts: Record<string, FightDef> = {
      'one Bulwark': fightOf('f', [spawnOf('bulwark', 0, 9, { yaw: 0 })], {}, 14, 0),
      'a Bulwark and two Stalkers': fightOf(
        'f',
        [spawnOf('bulwark', 0, 9, { yaw: 0 }), spawnOf('stalker', -6, 8), spawnOf('stalker', 6, 8)],
        {},
        14,
        0,
      ),
      'a Bulwark and four Stalkers': fightOf(
        'f',
        [spawnOf('bulwark', 0, 9, { yaw: 0 }), ...ring('stalker', 4, 10, 0.5)],
        {},
        14,
        0,
      ),
      'two Bulwarks': fightOf(
        'f',
        [spawnOf('bulwark', -3, 9, { yaw: 0 }), spawnOf('bulwark', 3, 9, { yaw: 0 })],
        {},
        14,
        0,
      ),
      'a Bulwark after a wave of Stalkers': fightOf(
        'f',
        [ring('stalker', 3, 8), [spawnOf('bulwark', 0, 10), spawnOf('bulwark', 0, -10)]],
        {},
        14,
        0,
      ),
      'a perfected Bulwark': fightOf('f', [spawnOf('bulwark', 0, 10, { yaw: 0, elite: true })], {}, 14, 0),
      'on a small floor': fightOf(
        'f',
        [spawnOf('bulwark', 0, 4, { yaw: 0 }), spawnOf('stalker', 3, -3)],
        {},
        6,
        0,
      ),
    };
    const lines: string[] = [];
    for (const [name, def] of Object.entries(layouts)) {
      const r = await fight(def);
      lines.push(report(name, r));
      expect(r.took, name).toBeGreaterThan(0);
      expect(r.a.combat.fightState('f'), name).toBe('clear');
      expect(r.a.d.sim.stats.deaths, name).toBe(0);
      expect(r.took, name).toBeLessThan(60);
    }
    console.log('Bulwark fights, standard\n  ' + lines.join('\n  '));
  });

  it('meets the shield the way a player must: blocked cuts teach nothing, heavy cuts and open moments do the work', async () => {
    const r = await fight(fightOf('f', [spawnOf('bulwark', 0, 9, { yaw: 0 })], {}, 14, 0));
    const hits = r.a.log.enemy.filter((e) => e.type === 'hit');
    const landed = hits.filter((e) => !e.blocked);
    // nearly everything it throws lands: it does not flail at the shield
    expect(landed.length).toBeGreaterThanOrEqual(hits.length - 2);
    expect(landed.reduce((n, e) => n + (e.damage ?? 0), 0)).toBeGreaterThanOrEqual(8);
    expect(r.a.d.sim.stats.jumps).toBeGreaterThan(0); // it went over the top at least once
  });

  it('is deterministic: the same fight plays out identically twice', async () => {
    const def = () =>
      fightOf(
        'f',
        [[spawnOf('bulwark', 0, 9, { yaw: 0 }), ...ring('stalker', 4, 10, 0.5)], ring('stalker', 3, 9)],
        {},
        14,
        0,
      );
    const run = async () => {
      const a = await makeArena({ fights: [def()] });
      const bot = new CombatBot(a.d.sim);
      bot.seek = true;
      const trace: number[] = [];
      let t = 0;
      for (; t < 120 * 60 && a.combat.fightState('f') !== 'clear'; t++) {
        const inp = bot.step();
        // ordinary inputs only
        expect(Math.abs(inp.moveX)).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(inp.moveZ)).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(inp.pitch)).toBeLessThan(1.56);
        a.d.sim.tick(inp);
        const p = a.d.pl.pos;
        trace.push(p.x, p.y, p.z, a.combat.integrity);
        for (const e of a.combat.enemies) trace.push(e.id, e.pos.x, e.pos.z, e.yaw, e.health, e.phaseT);
      }
      return {
        t,
        trace,
        events: a.log.enemy.map((e) => `${e.type}:${e.id}:${e.attack ?? ''}:${e.damage ?? ''}`),
      };
    };
    const one = await run(),
      two = await run();
    expect(one.t).toBeLessThan(120 * 60);
    expect(two.t).toBe(one.t);
    expect(two.events).toEqual(one.events);
    expect(two.trace.length).toBe(one.trace.length);
    let same = true;
    for (let i = 0; i < one.trace.length && same; i++) same = Object.is(one.trace[i], two.trace[i]);
    expect(same).toBe(true);
  });
});

describe('campaign bot', () => {
  /** A runway through a walled arena: barriers at both ends, the finish beyond the far one. */
  async function level(spawns: EnemySpawn[]) {
    const a = await makeArena({
      fights: [
        {
          id: 'hall',
          floors: [{ id: 'main', y: 0, poly: square(0, 22, 9) }],
          trigger: { p: [0, 1, 15], s: [18, 4, 2] },
          barriers: [
            { p: [0, 2, 12.5], s: [18, 4, 0.6] },
            { p: [0, 2, 31.5], s: [18, 4, 0.6] },
          ],
          waves: [{ spawns }],
        },
      ],
      build: (b) => {
        b.bot([0, 0, 6], [0, 0, 16], [0, 0, 28], [0, 0, 36]);
        b.finish(0, 0, 37);
      },
    });
    return a;
  }
  const crowd = [
    spawnOf('stalker', -5, 26, { asleep: true }),
    spawnOf('stalker', 5, 26, { asleep: true }),
    spawnOf('stalker', 0, 28, { asleep: true }),
    spawnOf('bulwark', 0, 24, { asleep: true, yaw: 0 }),
  ];

  it('follows the route, fights when the fight starts, and finishes once the way is open', async () => {
    const a = await level(crowd);
    let wasFighting = false;
    const r = runCampaignBot(a.d.sim, 120, () => {
      if (a.combat.fightState('hall') === 'active') {
        wasFighting = true;
        // while it runs the far barrier keeps the finish out of reach
        expect(a.d.pl.pos.z).toBeLessThan(31.3);
      }
    });
    expect(wasFighting).toBe(true);
    expect(r.finished).toBe(true);
    expect(r.deaths).toBe(0);
    expect(a.combat.fightState('hall')).toBe('clear');
    expect(a.combat.defeated.standard).toBe(4);
    console.log(`campaign bot: finished in ${r.time.toFixed(1)} s, pips lost ${a.combat.damageTaken}`);
  });

  it('picks the route up again after a death, fights the fight again and still finishes', async () => {
    const a = await level(crowd);
    const bot = new CampaignBot(a.d.sim);
    let killed = false,
      t = 0;
    for (; t < 120 * 150 && !a.d.sim.stats.finished; t++) {
      a.d.sim.tick(bot.step());
      // something else kills the runner a moment into the fight
      if (
        !killed &&
        a.combat.fightState('hall') === 'active' &&
        a.combat.fight('hall')!.sealed &&
        t % 120 === 60
      ) {
        killed = true;
        a.d.sim.kill('hazard');
      }
    }
    expect(killed).toBe(true);
    expect(a.d.sim.stats.finished).toBe(true);
    expect(a.d.sim.stats.deaths).toBe(1);
    expect(a.log.fight.map((e) => e.type)).toEqual(['start', 'reset', 'start', 'clear']);
    expect(a.combat.defeated.standard).toBe(4);
  });

  it('on a level with no fights it is simply the waypoint bot', async () => {
    const a = await makeArena({
      fights: [],
      build: (b) => {
        b.bot([0, 0, 6], [0, 0, 20]);
        b.finish(0, 0, 22);
      },
    });
    const r = runCampaignBot(a.d.sim, 30);
    expect(r.finished).toBe(true);
    expect(a.d.sim.stats.slashes).toBe(0);
  });
});

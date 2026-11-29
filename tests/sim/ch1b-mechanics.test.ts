/**
 * ch1b: the combat additions for 1-8 Lockdown and 1-9 The Long Stair (combat/defence.ts):
 * defended targets that enemies besiege, waves as a sequence of fights (a death restarts only the
 * current one), patrols that walk a round and can be passed unseen, sparking floor panels.
 */
import { describe, expect, test } from 'vitest';
import type { FightDef, ZoneCampaign } from '../../src/campaign/contract';
import { ZoneRuntime } from '../../src/campaign/runtime';
import { SIEGE_DAMAGE } from '../../src/combat/defence';
import { square } from './combat-arena';
import { makeSim, type Driver } from './harness';

const CORE = { id: 'core', p: [0, 0, 14] as [number, number, number], r: 1.6, h: 4, health: 20 };

async function zone(
  campaign: ZoneCampaign,
  build?: (d: Parameters<Parameters<typeof makeSim>[0]>[0]) => void,
) {
  const d = await makeSim(
    (b) => {
      b.plat(0, 0, 0, 80, 80, { dress: false });
      build?.(b);
      b.data.campaign = campaign;
    },
    [0, 0, 0],
    { campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' } },
  );
  d.run(0.1);
  return d;
}

const wave = (id: string, n: number, more: Partial<FightDef> = {}): FightDef => ({
  id,
  floors: [{ id: 'hall', y: 0, poly: square(0, 14, 14) }],
  obstacles: [{ p: [0, 2, 14], s: [3.2, 4, 3.2] }],
  waves: [
    {
      spawns: Array.from({ length: n }, (_, i) => ({
        kind: 'stalker' as const,
        p: [-10 + i * 6, 0, 24] as [number, number, number],
        siege: 'core',
      })),
    },
  ],
  ...more,
});

/** Stand still, far from everything (the runner does nothing). */
const idle = (d: Driver, s: number) => d.run(s, { moveX: 0, moveZ: 0 });

describe('defended targets', () => {
  test('besiegers walk to the target, wind up at it and take its health; the runner is left alone', async () => {
    const d = await zone({
      targets: [CORE],
      fights: [wave('w1', 2, { trigger: { p: [0, 1, 0], s: [6, 4, 6] } })],
    });
    const cb = d.sim.combat!;
    const tells: string[] = [];
    d.sim.events.on('enemy', (e) => e.type === 'tell' && tells.push(e.attack!));
    const hits: number[] = [];
    d.sim.events.on('target', (e) => e.type === 'hit' && hits.push(e.health));
    idle(d, 12);
    expect(cb.fightState('w1')).toBe('active');
    expect(hits.length).toBeGreaterThan(1);
    expect(tells.every((t) => t === 'lunge')).toBe(true);
    const t = cb.defence.target('core')!;
    expect(t.health).toBeLessThan(20);
    expect(t.health).toBe(20 - hits.length * SIEGE_DAMAGE.light);
    // they stand at the rim, not inside it
    for (const e of cb.enemies) expect(Math.hypot(e.pos.x - 0, e.pos.z - 14)).toBeGreaterThan(1.6);
    expect(cb.damageTaken).toBe(0);
    expect(cb.defended![0]).toMatchObject({ id: 'core', max: 20 });
  });

  test('a besieger turns on the runner when they come close, and for good', async () => {
    const d = await zone({
      targets: [CORE],
      fights: [wave('w1', 1, { trigger: { p: [0, 1, 0], s: [6, 4, 6] } })],
    });
    const cb = d.sim.combat!;
    idle(d, 6);
    const e = cb.enemies[0];
    expect(e.siege).toBe(0);
    // walk up behind it
    d.pl.reset(e.pos.x + 1.2, 0.05, e.pos.z + 1.2, 0);
    d.run(0.2);
    expect(e.siege).toBe(-1);
    d.pl.reset(-12, 0.05, 2, 0);
    idle(d, 3);
    expect(e.siege).toBe(-1);
  });

  test('cutting a coolant line repairs it; a lost target puts the runner down and the wave starts over', async () => {
    const d = await zone({
      targets: [{ ...CORE, health: 6, repair: [{ event: 'coolant-1', amount: 3 }] }],
      fights: [
        wave('w1', 1, { trigger: { p: [0, 1, 0], s: [6, 4, 6] } }),
        wave('w2', 3, { after: { fight: 'w1', delay: 1 } }),
      ],
    });
    const cb = d.sim.combat!;
    const t = cb.defence.target('core')!;
    // nothing of the second wave is there before it starts
    expect(cb.enemies.filter((e) => e.fight === 'w2')).toHaveLength(0);
    cb.defence.damage(t, 4);
    expect(t.health).toBe(2);
    d.sim.fire('coolant-1');
    expect(t.health).toBe(5);
    // clear the first wave by hand, then let the second besiege it
    for (const e of cb.enemies) cb.damageArea(e.pos.x, e.pos.y + 1, e.pos.z, 0.1, { damage: 9 });
    d.until(() => cb.fightState('w1') === 'clear', {}, 2);
    expect(d.until(() => cb.fightState('w2') === 'active', {}, 3)).toBeGreaterThan(0);
    expect(cb.enemies.filter((e) => e.fight === 'w2' && e.alive)).toHaveLength(3);
    const deaths = d.sim.stats.deaths;
    expect(d.until(() => d.sim.stats.deaths > deaths, {}, 60)).toBeGreaterThan(0);
    // down: the wave starts over after its delay, and the core is as it was when the wave began
    d.run(0.6);
    expect(cb.fightState('w1')).toBe('clear');
    expect(cb.fightState('w2')).toBe('idle');
    expect(t.health).toBe(5);
    expect(cb.enemies.filter((e) => e.fight === 'w2' && e.alive)).toHaveLength(0);
    expect(d.until(() => cb.fightState('w2') === 'active', {}, 3)).toBeGreaterThan(0.5);
  });

  test('`held` fires its event when the fights are clear and the target never fell below the share', async () => {
    const make = (dmg: number) =>
      zone({
        targets: [{ ...CORE, held: { frac: 0.5, event: 'done:held', fights: ['w1'] } }],
        fights: [wave('w1', 1, { trigger: { p: [0, 1, 0], s: [6, 4, 6] } })],
      }).then((d) => {
        const cb = d.sim.combat!;
        const got: string[] = [];
        d.sim.events.on('event', (e) => got.push(e.name));
        cb.defence.damage(cb.defence.target('core')!, dmg);
        for (const e of cb.enemies) cb.damageArea(e.pos.x, e.pos.y + 1, e.pos.z, 0.1, { damage: 9 });
        d.run(0.5);
        return got;
      });
    expect(await make(9)).toContain('done:held');
    expect(await make(11)).not.toContain('done:held');
  });
});

describe('patrols', () => {
  const route: [number, number, number][] = [
    [-8, 0, 20],
    [8, 0, 20],
    [8, 0, 28],
    [-8, 0, 28],
  ];
  const patrolFight: FightDef = {
    id: 'pat',
    floors: [{ id: 'f', y: 0, poly: square(0, 24, 10) }],
    waves: [{ spawns: [{ kind: 'stalker', p: [-8, 0, 20], patrol: route }] }],
  };

  test('an unaware patrol walks its round, and notices a runner in its sight', async () => {
    const d = await zone({ fights: [patrolFight] });
    const cb = d.sim.combat!;
    d.pl.reset(-30, 0.05, -30, 0);
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      d.run(0.5, { moveX: 0, moveZ: 0 });
      const e = cb.enemies[0];
      for (let i = 0; i < route.length; i++)
        if (Math.hypot(e.pos.x - route[i][0], e.pos.z - route[i][2]) < 1) seen.add(String(i));
    }
    expect(cb.fightState('pat')).toBe('idle');
    expect(seen.size).toBe(4);
    // in front of it: it sees them
    const e = cb.enemies[0];
    d.pl.reset(e.pos.x + e.fx * 6, 0.05, e.pos.z + e.fz * 6, 0);
    d.run(0.6, { moveX: 0, moveZ: 0 });
    expect(cb.fightState('pat')).toBe('active');
  });

  test('an `unseen` goal is done passing the box unnoticed, and spoiled once noticed', async () => {
    const goal = {
      id: 'sneak',
      label: 'Pass unseen',
      optional: true,
      kind: 'unseen' as const,
      fights: ['pat'],
      p: [0, 1, -20] as [number, number, number],
      s: [4, 3, 4] as [number, number, number],
    };
    const d = await zone({ fights: [patrolFight], goals: [goal] });
    const rt = new ZoneRuntime(d.sim, d.sim.data);
    d.pl.reset(0, 0.05, -20, 0);
    d.tick();
    rt.tick();
    expect(rt.goals[0].done).toBe(true);
    const d2 = await zone({ fights: [patrolFight], goals: [goal] });
    const rt2 = new ZoneRuntime(d2.sim, d2.sim.data);
    d2.sim.combat!.startFight('pat');
    d2.tick();
    rt2.tick();
    d2.pl.reset(0, 0.05, -20, 0);
    d2.tick();
    rt2.tick();
    expect(rt2.goals[0].done).toBe(false);
    expect(rt2.goals[0].failed).toBe(true);
  });
});

describe('sparking panels', () => {
  test('a live panel costs a runner standing on it a pip once per spark; a dead one does nothing', async () => {
    const d = await zone({ sparks: [{ id: 'sp', entity: 'sp-m', p: [0, 0.05, 4], s: [4, 0.4, 4] }] }, (b) =>
      b.entity({
        type: 'mover',
        id: 'sp-m',
        s: [3.8, 0.05, 3.8],
        path: [
          [0, -0.3, 4],
          [0, 0.03, 4],
        ],
        speed: 0.5,
        pause: 1.5,
        rest: 3,
        mat: 'accent',
      }),
    );
    const cb = d.sim.combat!;
    d.pl.reset(0, 0.05, 4, 0);
    let lost = 0,
      live = 0;
    d.sim.events.on('integrity', (e) => e.type === 'damage' && (lost += e.amount ?? 0));
    for (let i = 0; i < 120 * 9; i++) {
      d.tick({ moveX: 0, moveZ: 0 });
      if (cb.defence.sparkLive('sp')) live++;
      // stand still on it (the sting pushes a little)
      if (Math.hypot(d.pl.pos.x, d.pl.pos.z - 4) > 1) d.pl.reset(0, 0.05, 4, 0);
    }
    // two sparks in nine seconds (out 0.66 s, live 1.5 s, back, 3 s at rest)
    expect(live / 120).toBeGreaterThan(2.5);
    expect(lost).toBe(2);
  });
});

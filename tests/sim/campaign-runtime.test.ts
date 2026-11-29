/**
 * The zone runtime and the campaign session (src/campaign/runtime): goals of every kind, the exit
 * gate, the shard, secrets, pages and story cues, the simulation events, and what a run carries
 * from zone to zone.
 */
import { describe, expect, test } from 'vitest';
import type { CombatView, GoalDef, ZoneCampaign, ZoneEntry } from '../../src/campaign/contract';
import { CampaignSession, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { Simulation } from '../../src/gameplay/Simulation';
import { LevelBuilder } from '../../src/levels/LevelBuilder';
import type { LevelData } from '../../src/levels/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { emptyInput } from '../../src/movement/types';
import { FWD } from './harness';

/** A 60 m floor heading +Z with the exit at its far end, and whatever campaign block is asked for. */
function strip(c: ZoneCampaign, extra?: (b: LevelBuilder) => void): LevelData {
  const b = new LevelBuilder();
  b.spawnCheckpoint(0, 0, 0, FWD);
  b.plat(0, 0, 30, 10, 70, { dress: false });
  b.checkpoint(0, 0, 20);
  b.data.finish = { p: [0, 3, 58], s: [10, 6, 3] };
  extra?.(b);
  b.data.campaign = { ground: -20, ...c };
  return b.data;
}

const entryOf = (id: string, data: () => LevelData): ZoneEntry => ({
  id,
  load: async () => ({ build: data }),
});

async function open(data: LevelData) {
  await initPhysics();
  const sim = new Simulation(
    zoneMeta(
      'c1-00',
      0,
      entryOf('t', () => data),
      data,
    ),
    data,
    {
      campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' },
    },
  );
  const zone = new ZoneRuntime(sim, data);
  const events: string[] = [];
  sim.events.on('campaign', (e) =>
    events.push(
      e.type === 'goal'
        ? `goal:${e.id}:${e.done}/${e.of}`
        : e.type === 'comms'
          ? `comms:${e.cue.id}`
          : 'id' in e
            ? `${e.type}:${e.id}`
            : e.type,
    ),
  );
  const fired: string[] = [];
  sim.events.on('event', (e) => fired.push(e.name));
  const inp = emptyInput();
  inp.yaw = FWD;
  inp.sprint = true;
  /** Run forward (or stand) for `seconds`. */
  const run = (seconds: number, move = 1) => {
    inp.moveZ = move;
    for (let i = 0; i < Math.round(seconds * 120) && !sim.stats.finished; i++) {
      sim.tick(inp);
      zone.tick();
    }
  };
  /** Run until z is reached. */
  const to = (z: number) => {
    inp.moveZ = 1;
    for (let i = 0; i < 120 * 30 && sim.player.pos.z < z && !sim.stats.finished; i++) {
      sim.tick(inp);
      zone.tick();
    }
  };
  return { sim, zone, events, fired, run, to };
}

/** A stand-in for the combat layer: fights are whatever the test says they are. */
type Writable<T> = { -readonly [K in keyof T]: T[K] };
function fakeCombat(): Writable<CombatView> & { states: Record<string, 'idle' | 'active' | 'clear'> } {
  const c = {
    integrity: 5,
    maxIntegrity: 5,
    enemies: [],
    weapon: 'edge' as const,
    states: {} as Record<string, 'idle' | 'active' | 'clear'>,
    fightState(id: string) {
      return c.states[id] ?? 'idle';
    },
    defeated: { standard: 0, elite: 0 },
    damageTaken: 0,
  };
  return c;
}

const FIGHT = {
  id: 'f1',
  floors: [
    {
      id: 'a',
      y: 0,
      poly: [
        [-4, 20],
        [-4, 40],
        [4, 40],
        [4, 20],
      ] as [number, number][],
    },
  ],
  trigger: { p: [0, 2, 25] as [number, number, number], s: [10, 4, 6] as [number, number, number] },
  waves: [{ spawns: [{ kind: 'stalker' as const, p: [0, 0, 35] as [number, number, number] }] }],
};

describe('zone runtime', () => {
  test('a zone without goals is simply open: reaching the exit finishes it', async () => {
    const t = await open(strip({}));
    expect(t.zone.goalsDone).toBe(true);
    expect(t.zone.objective).toBeNull();
    t.to(70);
    expect(t.sim.stats.finished).toBe(true);
    expect(t.events).not.toContain('goals-done');
  });

  test('the exit stays shut until the required goals are done (finishGate)', async () => {
    const goal: GoalDef = { id: 'far', kind: 'custom', label: 'Throw the lever' };
    const t = await open(strip({ goals: [goal] }));
    expect(t.zone.objective).toEqual({ id: 'far', label: 'Throw the lever', done: 0, of: 1 });
    t.to(57);
    t.run(0.4, 0);
    expect(t.sim.player.pos.z).toBeGreaterThan(56.6);
    expect(t.sim.player.pos.z).toBeLessThan(59.4);
    expect(t.sim.stats.finished).toBe(false);
    // the goal completes from code; the exit opens and the runner (standing in it) finishes
    t.zone.complete('far');
    t.run(0.1, 0);
    expect(t.zone.goalsDone).toBe(true);
    expect(t.sim.stats.finished).toBe(true);
    expect(t.events).toEqual(['goal:far:1/1', 'goals-done']);
    expect(t.fired).toEqual(expect.arrayContaining(['goal:far', 'goals-done']));
  });

  test('reach: entering the box completes it; optional goals never hold the exit', async () => {
    const t = await open(
      strip({
        goals: [
          { id: 'door', kind: 'reach', label: 'Reach the door', p: [0, 2, 30], s: [10, 4, 2] },
          { id: 'roof', kind: 'reach', optional: true, label: 'Find the roof', p: [0, 30, 30], s: [4, 4, 4] },
        ],
      }),
    );
    t.to(28);
    expect(t.zone.goalsDone).toBe(false);
    t.to(32);
    expect(t.zone.goalsDone).toBe(true);
    expect(t.zone.optionalDone).toEqual([]);
    t.to(70);
    expect(t.sim.stats.finished).toBe(true);
  });

  test('clear: with no combat layer a fight counts as cleared once its trigger is entered', async () => {
    const t = await open(
      strip({ fights: [FIGHT], goals: [{ id: 'c', kind: 'clear', fight: 'f1', label: 'Clear it' }] }),
    );
    expect(t.sim.combat).toBeNull();
    t.to(15);
    expect(t.zone.fightState('f1')).toBe('idle');
    expect(t.zone.goalsDone).toBe(false);
    t.to(24);
    expect(t.zone.fightState('f1')).toBe('clear');
    expect(t.zone.goalsDone).toBe(true);
    expect(t.fired).toEqual(
      expect.arrayContaining(['fight:f1:start', 'fight:f1:clear', 'goal:c', 'goals-done']),
    );
  });

  test('clear: with a combat layer its fight state is the authority, and `untouched` needs a clean fight', async () => {
    const data = strip({
      fights: [FIGHT],
      goals: [
        { id: 'c', kind: 'clear', fight: 'f1', label: 'Clear it' },
        { id: 'clean', kind: 'clear', fight: 'f1', untouched: true, optional: true, label: 'Untouched' },
      ],
    });
    const t = await open(data);
    const combat = fakeCombat();
    t.sim.combat = combat;
    t.to(30);
    expect(t.zone.goalsDone).toBe(false); // in the trigger, but the fight has not even started
    combat.states.f1 = 'active';
    t.run(0.2, 0);
    combat.damageTaken = 1; // hit during the fight
    combat.states.f1 = 'clear';
    t.run(0.2, 0);
    expect(t.zone.goalsDone).toBe(true);
    expect(t.zone.optionalDone).toEqual([]);

    // the same fight taken clean
    const u = await open(strip(data.campaign!));
    const c2 = fakeCombat();
    u.sim.combat = c2;
    c2.damageTaken = 2; // lost earlier in the zone: does not count against this fight
    u.run(0.1, 0);
    c2.states.f1 = 'active';
    u.run(0.2, 0);
    c2.states.f1 = 'clear';
    u.run(0.2, 0);
    expect(u.zone.optionalDone).toEqual(['clean']);
  });

  test('destroy: counts tagged objects, with progress', async () => {
    const t = await open(
      strip(
        { goals: [{ id: 'urns', kind: 'destroy', tag: 'urn', count: 2, label: 'Smash two urns' }] },
        (b) => {
          b.breakable('urn', 0, 0, 10);
          b.breakable('crate', 0, 0, 16);
          b.breakable('urn', 0, 0, 24);
        },
      ),
    );
    t.to(12);
    expect(t.zone.objective).toMatchObject({ done: 1, of: 2 });
    t.to(20);
    expect(t.zone.objective).toMatchObject({ done: 1, of: 2 }); // the crate is not an urn
    t.to(27);
    expect(t.zone.goalsDone).toBe(true);
    expect(t.events).toEqual(['goal:urns:1/2', 'goal:urns:2/2', 'goals-done']);
  });

  test('switches: level events thrown in any order, kept across a respawn', async () => {
    const t = await open(
      strip(
        { goals: [{ id: 'sw', kind: 'switches', ids: ['sw-a', 'sw-b'], label: 'Throw both switches' }] },
        (b) => {
          b.trigger([0, 2, 12], [10, 4, 2], 'sw-b');
          b.trigger([0, 2, 30], [10, 4, 2], 'sw-a');
        },
      ),
    );
    t.to(14);
    expect(t.zone.objective).toMatchObject({ done: 1, of: 2 });
    t.sim.kill('test');
    t.run(0.5, 0);
    expect(t.sim.dead).toBe(false);
    expect(t.zone.objective).toMatchObject({ done: 1, of: 2 });
    t.to(31);
    expect(t.zone.goalsDone).toBe(true);
  });

  test('survive: a clock that restarts when the runner goes down', async () => {
    const t = await open(strip({ goals: [{ id: 'hold', kind: 'survive', seconds: 3, label: 'Hold out' }] }));
    t.run(2, 0);
    expect(t.zone.objective).toMatchObject({ done: 2, of: 3 });
    t.sim.kill('test');
    t.run(0.6, 0);
    expect(t.zone.objective!.done).toBeLessThan(2);
    t.run(3.1, 0);
    expect(t.zone.goalsDone).toBe(true);
  });

  test('defend: holds while its target stands; losing it fails the goal', async () => {
    const goals: GoalDef[] = [
      { id: 'keep', kind: 'defend', target: 'bell', label: 'Keep the bell standing' },
      { id: 'door', kind: 'reach', label: 'Reach the door', p: [0, 2, 40], s: [10, 4, 2] },
    ];
    const withBell = (b: LevelBuilder) => b.breakable('relic', 4, 0, 10, { id: 'bell' });
    const t = await open(strip({ goals }, withBell));
    t.to(41);
    expect(t.zone.goalsDone).toBe(true); // everything else done, the bell still stands
    const u = await open(strip({ goals }, withBell));
    u.run(0.2, 0);
    u.sim.cutObject(0, 'sword');
    u.run(0.1, 0);
    expect(u.zone.goals[0].failed).toBe(true);
    expect(u.events).toContain('goal-failed:keep');
    expect(u.zone.goalsDone).toBe(false);
  });

  test('custom: a level event named done:<id> completes it', async () => {
    const t = await open(
      strip({ goals: [{ id: 'lever', kind: 'custom', label: 'Throw the lever' }] }, (b) =>
        b.trigger([0, 2, 20], [10, 4, 2], 'done:lever'),
      ),
    );
    t.to(22);
    expect(t.zone.goalsDone).toBe(true);
  });

  test('the shard, secrets and pages are picked up once, and announced', async () => {
    const t = await open(
      strip({
        shard: { p: [0, 1, 12] },
        secrets: [{ id: 'nook', p: [0, 2, 24], s: [10, 4, 2] }],
        pages: [
          { id: 'p1', p: [0, 1, 32] },
          { id: 'p2', p: [30, 1, 32] },
        ],
      }),
    );
    t.to(40);
    expect(t.zone.shard).toBe(true);
    expect(t.zone.secrets).toEqual(['nook']);
    expect(t.zone.pages).toEqual(['p1']);
    expect(t.events).toEqual(['shard', 'secret:nook', 'page:p1']);
    expect(t.fired).toEqual(expect.arrayContaining(['shard', 'secret:nook', 'page:p1']));
    // carried in already: not found again
    const data = strip({ shard: { p: [0, 1, 12] }, pages: [{ id: 'p1', p: [0, 1, 32] }] });
    await initPhysics();
    const sim = new Simulation(
      zoneMeta(
        'c1-00',
        0,
        entryOf('t', () => data),
        data,
      ),
      data,
    );
    const zone = new ZoneRuntime(sim, data, { shard: true, pages: ['p1'] });
    const got: string[] = [];
    sim.events.on('campaign', (e) => got.push(e.type));
    const inp = emptyInput();
    inp.yaw = FWD;
    inp.moveZ = 1;
    for (let i = 0; i < 120 * 5; i++) {
      sim.tick(inp);
      zone.tick();
    }
    expect(got).toEqual([]);
    expect(zone.pages).toEqual([]);
  });

  test('story cues fire once: at the start, on a place, on a named moment', async () => {
    const t = await open(
      strip({
        goals: [{ id: 'door', kind: 'reach', label: 'Reach the door', p: [0, 2, 40], s: [10, 4, 2] }],
        comms: [
          { id: 'hello', who: 'dess', text: 'Morning.', on: 'zone:start' },
          { id: 'here', who: 'dess', text: 'Here.', at: { p: [0, 2, 20], s: [10, 4, 2] } },
          { id: 'done', who: 'kite', text: 'Done.', on: 'goal:door' },
        ],
      }),
    );
    t.to(45);
    expect(t.events.filter((e) => e.startsWith('comms'))).toEqual([
      'comms:hello',
      'comms:here',
      'comms:done',
    ]);
    t.sim.restartFromCheckpoint();
    t.to(45);
    expect(t.events.filter((e) => e.startsWith('comms'))).toHaveLength(3);
  });

  test('a level event thrown by the runtime starts entities waiting on it (a gate on goals-done)', async () => {
    const t = await open(
      strip(
        { goals: [{ id: 'door', kind: 'reach', label: 'Reach the plate', p: [0, 2, 20], s: [10, 4, 2] }] },
        (b) =>
          b.entity({
            type: 'mover',
            on: 'goals-done',
            s: [10, 4, 0.4],
            path: [
              [0, 2, 40],
              [0, 7, 40],
            ],
            speed: 5,
            mode: 'once',
          }),
      ),
    );
    t.to(22);
    t.run(6);
    // the gate was shut, the goal raised it, and the runner got through to the exit
    expect(t.sim.stats.finished).toBe(true);
  });
});

describe('campaign session', () => {
  const zoneA = () =>
    strip({
      shard: { p: [0, 1, 12] },
      pages: [{ id: 'p1', p: [0, 1, 32] }],
      comms: [{ id: 'a', who: 'dess', text: 'Go.', on: 'zone:start' }],
    });
  const zoneB = () =>
    strip({
      fights: [FIGHT],
      goals: [
        { id: 'c', kind: 'clear', fight: 'f1', label: 'Clear it' },
        { id: 'extra', kind: 'reach', optional: true, label: 'Extra', p: [0, 2, 45], s: [10, 4, 2] },
      ],
      secrets: [{ id: 's1', p: [0, 2, 50], s: [10, 4, 2] }],
    });
  const zones: ZoneEntry[] = [entryOf('z-a', zoneA), entryOf('z-b', zoneB)];

  async function play(session: CampaignSession, extraTicks = 0) {
    await initPhysics();
    const entry = session.entry;
    const data = (await entry.load()).build();
    const sim = new Simulation(zoneMeta(session.levelId, session.zone, entry, data), data, {
      campaign: session.simOptions(),
    });
    session.enter(sim, data);
    const inp = emptyInput();
    inp.yaw = FWD;
    inp.sprint = true;
    for (let i = 0; i < extraTicks; i++) {
      sim.tick(inp);
      session.tick();
    }
    inp.moveZ = 1;
    for (let i = 0; i < 120 * 30 && !sim.stats.finished; i++) {
      sim.tick(inp);
      session.tick();
    }
    return sim;
  }

  test('zones are played in order; the run carries its time, the shard, pages and counts; the last zone gives the result', async () => {
    const s = new CampaignSession('c1-00', zones);
    expect(s.simOptions()).toEqual({
      difficulty: 'standard',
      integrity: undefined,
      weapons: ['edge'],
      weapon: 'edge',
    });
    const a = await play(s);
    expect(a.meta.id).toBe('c1-00/z1');
    const tA = a.runTime;
    expect(s.seconds).toBeCloseTo(tA, 6);
    expect(s.snapshot()).toMatchObject({ zone: 0, zones: 2, shard: true, pages: ['p1'], exitOpen: true });
    expect(s.completeZone()).toBe('next');
    a.dispose();
    expect(s.zone).toBe(1);
    expect(s.result).toBeNull();

    // the second zone's clock starts at once (the run is under way), even before any input
    const b = await play(s, 60);
    expect(b.meta.id).toBe('c1-00/z2');
    expect(b.stats.started).toBe(true);
    const tB = b.runTime;
    expect(tB).toBeGreaterThan(0.5);
    expect(s.seconds).toBeCloseTo(tA + tB, 6);
    expect(s.completeZone()).toBe('done');
    const r = s.result!;
    expect(r.levelId).toBe('c1-00');
    expect(r.difficulty).toBe('standard');
    expect(r.seconds).toBeCloseTo(tA + tB, 6);
    expect(r.shard).toBe(true);
    expect(r.pagesFound).toEqual(['p1']);
    expect(r.secretsFound).toEqual(['s1']);
    expect(r.optionalDone).toEqual(['extra']);
    expect(r.enemies).toEqual({ standard: 0, elite: 0, total: 1 });
    expect(r.deaths).toBe(0);
    expect(r.falls).toBe(0);
    expect(r.moveKinds).toBe(0);
    expect(r.objects).toEqual({ broken: 0, total: 0 });
    b.dispose();
  });

  test('falls and deaths are counted apart; Integrity, damage and defeats come from the combat layer', async () => {
    const s = new CampaignSession('c1-00', zones, {
      difficulty: 'hard',
      weapons: ['edge', 'fangs'],
      weapon: 'fangs',
    });
    await initPhysics();
    const data = zoneA();
    const sim = new Simulation(zoneMeta('c1-00', 0, s.entry, data), data, { campaign: s.simOptions() });
    const combat = fakeCombat();
    sim.combat = combat;
    s.enter(sim, data);
    sim.kill('void');
    const inp = emptyInput();
    inp.yaw = FWD;
    for (let i = 0; i < 60; i++) {
      sim.tick(inp);
      s.tick();
    }
    sim.kill('integrity');
    inp.moveZ = 1;
    for (let i = 0; i < 120 * 30 && !sim.stats.finished; i++) {
      sim.tick(inp);
      s.tick();
    }
    combat.integrity = 3;
    combat.damageTaken = 2;
    combat.defeated.standard = 4;
    combat.defeated.elite = 1;
    expect(s.snapshot()).toMatchObject({ integrity: 3, maxIntegrity: 5, falls: 1, deaths: 1 });
    s.completeZone();
    expect(s.simOptions()).toEqual({
      difficulty: 'hard',
      integrity: 3,
      weapons: ['edge', 'fangs'],
      weapon: 'edge',
    });
    sim.dispose();
    await play(s);
    s.completeZone();
    expect(s.result).toMatchObject({ difficulty: 'hard', falls: 1, deaths: 1, damageTaken: 2 });
    expect(s.result!.enemies).toEqual({ standard: 4, elite: 1, total: 1 });
  });

  test('a lost defence restarts the zone; the time already spent still counts', async () => {
    const data = strip({ goals: [{ id: 'keep', kind: 'defend', target: 'bell', label: 'Keep it' }] }, (b) =>
      b.breakable('relic', 4, 0, 10, { id: 'bell' }),
    );
    const s = new CampaignSession('c1-00', [entryOf('z', () => data)]);
    await initPhysics();
    const sim = new Simulation(zoneMeta('c1-00', 0, s.entry, data), data, { campaign: s.simOptions() });
    s.enter(sim, data);
    const inp = emptyInput();
    inp.yaw = FWD;
    inp.moveZ = 1;
    for (let i = 0; i < 120; i++) {
      sim.tick(inp);
      s.tick();
    }
    const spent = sim.runTime;
    expect(spent).toBeGreaterThan(0.9);
    sim.cutObject(0, 'sword');
    sim.tick(inp);
    s.tick();
    // back at the start, the bell standing again, the clock not forgiven
    expect(sim.broken[0]).toBe(false);
    expect(sim.player.pos.z).toBeLessThan(1);
    expect(s.seconds).toBeGreaterThanOrEqual(spent);
    expect(s.runtime!.goals[0].failed).toBe(false);
  });

  test('a restarted session is fresh', async () => {
    const s = new CampaignSession('c1-00', zones);
    const a = await play(s);
    s.completeZone();
    a.dispose();
    const again = s.restarted();
    expect(again.zone).toBe(0);
    expect(again.shard).toBe(false);
    expect(again.seconds).toBe(0);
    expect(again.pages).toEqual([]);
  });
});

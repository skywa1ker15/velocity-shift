/**
 * ch1b: 1-8 Lockdown and 1-9 The Long Stair as designed (docs/campaign/03). The general completion
 * tests (campaign-levels.test.ts) prove both can be finished and their shards taken; these check
 * what makes each level itself, through the real simulation.
 */
import { beforeAll, describe, expect, test } from 'vitest';
import type { LevelData } from '../../src/levels/types';
import { buildZone, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { mergedLevelId } from '../../src/campaign/levels';
import { Simulation } from '../../src/gameplay/Simulation';
import { zonesOf as runZones } from '../../src/levels/campaign';
import { sourceMeta, sourceZones as zonesOf } from './source-levels';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { runLevel, type LevelRun } from './campaign-run';

const built = new Map<string, LevelData[]>();
const shardRuns = new Map<string, LevelRun>();
const mainRuns = new Map<string, LevelRun>();

beforeAll(async () => {
  await initPhysics();
  for (const id of ['c1-08', 'c1-09']) {
    const zs: LevelData[] = [];
    for (const z of zonesOf(id)) zs.push(await buildZone(z));
    built.set(id, zs);
    // (overhaul phase 1: the level is the second half of a run; the run is played whole and this
    // level's zones picked out of it)
    const run = mergedLevelId(id);
    const pick = (r: LevelRun): LevelRun => ({
      ...r,
      zones: r.zones.filter((z) => z.id.startsWith(id + '-')),
    });
    shardRuns.set(id, pick(await runLevel(run, runZones(run), 'shard')));
    mainRuns.set(id, pick(await runLevel(run, runZones(run), 'main')));
  }
}, 600_000);

const words = (s: string) => s.trim().split(/\s+/).length;
const kinds = (d: LevelData) =>
  new Set((d.campaign?.fights ?? []).flatMap((f) => f.waves.flatMap((w) => w.spawns.map((s) => s.kind))));

/** A zone's simulation as the game builds it, with its runtime. */
async function zoneSim(level: string, k: number, route: 'main' | 'shard' = 'main') {
  const entry = zonesOf(level)[k];
  let data = await buildZone(entry);
  if (route === 'shard' && data.campaign?.shardRoute) data = { ...data, bot: data.campaign.shardRoute };
  const sim = new Simulation(zoneMeta(level, k, entry, data), data, {
    evolve: { seed: 7, slots: [] },
    campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' },
  });
  return { sim, zone: new ZoneRuntime(sim, data), data };
}

describe.each(['c1-08', 'c1-09'])('%s, as a whole', (id) => {
  test('the story stays inside its budget: at most 8 lines, at most 20 words each', () => {
    const cues = built.get(id)!.flatMap((d) => d.campaign?.comms ?? []);
    expect(cues.length).toBeLessThanOrEqual(8);
    for (const c of cues) expect(words(c.text), c.id).toBeLessThanOrEqual(20);
  });
  // progression: Chapter 1's four kinds (Stalker, Bulwark, Skitter, Mason; levels/campaign/encounters.ts)
  test('Chapter 1 uses only its own four enemy kinds', () => {
    for (const d of built.get(id)!)
      for (const k of kinds(d)) expect(['stalker', 'bulwark', 'skitter', 'mason']).toContain(k);
  });
  test("its optional goal in its run's campaign/levels.ts list is in the level, and the shard route does it", () => {
    const meta = sourceMeta(id);
    const ids = meta.optional.map((o) => o.id);
    const goals = built.get(id)!.flatMap((d) => (d.campaign?.goals ?? []).filter((g) => g.optional));
    // (overhaul phase 1: a run lists one optional goal from each of its two old levels; the
    // level's other goals are still there to do)
    for (const o of ids) expect(goals.map((g) => g.id)).toContain(o);
    const res = shardRuns.get(id)!.result!;
    expect(res.shard).toBe(true);
    for (const o of ids) expect(res.optionalDone, o).toContain(o);
  });
});

describe('1-8 Lockdown', () => {
  const hall = () => built.get('c1-08')![1];
  test('three zones: the pump quarter, the junction hall, the feeder line', () => {
    expect(zonesOf('c1-08').map((z) => z.title)).toEqual(['Pump Quarter', 'Junction Hall', 'Feeder Line']);
  });

  test('the hall: four waves in sequence, each its own fight; no core to hold (no tasks)', () => {
    const c = hall().campaign!;
    // (player request: levels are combat and parkour; the junction core is no longer defended, so
    // its waves come for the runner alone and nothing is lost if the runner moves on)
    expect(c.targets ?? []).toEqual([]);
    expect(c.goals!.some((g) => g.kind === 'defend')).toBe(false);
    for (const g of c.goals!) expect(g.optional, g.id).toBe(true);
    const waves = c.fights!;
    expect(waves.map((f) => f.id)).toEqual(['c1-08-w1', 'c1-08-w2', 'c1-08-w3', 'c1-08-w4']);
    expect(waves[0].trigger).toBeDefined();
    for (let k = 1; k < 4; k++) expect(waves[k].after?.fight).toBe(waves[k - 1].id);
    // a breather between waves, and the long one while the core vents
    expect(waves[2].after!.delay).toBeGreaterThan(waves[1].after!.delay);
    const spawns = waves.flatMap((f) => f.waves.flatMap((w) => w.spawns));
    expect(spawns.some((s) => s.siege)).toBe(false);
  });

  test('the room fights back: drums, a crane, steam grates in every wave; panels that spark', () => {
    const c = hall().campaign!;
    for (const f of c.fights!) {
      const k = (f.traps ?? []).map((t) => t.kind).sort();
      expect(k).toEqual(['blast', 'blast', 'crane', 'steam', 'steam']);
    }
    expect(c.sparks!.length).toBeGreaterThanOrEqual(4);
    for (const s of c.sparks!) expect(hall().entities.some((e) => e.id === s.entity)).toBe(true);
  });

  test('the shard lies in the pit under the core plate, which sinks only while the core vents after wave two', () => {
    const d = hall();
    const plate = d.entities.find((e) => e.type === 'structure' && e.id === 'c1-08-plate');
    expect(plate?.on).toBe('fight:c1-08-w2:clear');
    const sh = d.campaign!.shard!.p;
    // (the core no longer has a target to hold; its plate is where it stands)
    const core = (plate as unknown as { p: number[] }).p;
    expect(sh[1]).toBeLessThan(core[1] - 0.5);
    expect(Math.hypot(sh[0] - core[0], sh[2] - core[2])).toBeLessThan(5);
    expect(mainRuns.get('c1-08')!.zones[1].shard).toBe(false);
    expect(shardRuns.get('c1-08')!.zones[1].shard).toBe(true);
  });

  test('the main line runs through the hall without going down', () => {
    const z = mainRuns.get('c1-08')!.zones[1];
    expect(z.finished).toBe(true);
    expect(z.fights[0].state).toBe('clear');
    expect(z.deaths).toBe(0);
  });
});

describe('1-9 The Long Stair', () => {
  const zs = () => built.get('c1-09')!;
  test('five zones up the tower', () => {
    // length: the reading rooms stand between the stacks and the buttress walk
    expect(zonesOf('c1-09').map((z) => z.title)).toEqual([
      'Archive Foot',
      'The Stacks',
      'The Reading Rooms',
      'The Buttress Walk',
      'The Crown Stair',
    ]);
  });

  test('three seal-keys in three reading rooms; the crown door opens with the zone (no tasks)', () => {
    const seals = zs().flatMap((d) => d.breakables.filter((b) => b.kind === 'seal'));
    expect(seals.map((s) => s.id)).toEqual(['c1-09-seal-1', 'c1-09-seal-2', 'c1-09-seal-3']);
    for (const d of zs())
      for (const s of d.breakables.filter((b) => b.kind === 'seal'))
        // (no tasks: each seal is there to break, never required)
        expect(d.campaign!.goals!.some((g) => g.kind === 'destroy' && g.tag === s.id && g.optional)).toBe(
          true,
        );
    const crown = zs()[4];
    expect(crown.entities.some((e) => e.type === 'mover' && e.on === 'goals-done')).toBe(true);
    // a Bulwark guards it
    expect([...kinds(crown)]).toContain('bulwark');
  });

  test('the stacks: rows that slide shut, ridden stacks; a closing pair crushes what is between', async () => {
    const stacks = zs()[1].entities.filter((e) => e.type === 'structure' && e.loop);
    expect(stacks.length).toBeGreaterThanOrEqual(7);
    expect(zs()[0].entities.some((e) => e.type === 'structure' && e.loop)).toBe(true);
    // stand in the middle of the first row and wait
    const { sim } = await zoneSim('c1-09', 1);
    const rowZ = sim.data.campaign!.fights![0].floors[0].poly[0][1] + 9.4 - 4;
    const tx = (sim.data.campaign!.fights![0].floors[0].poly[0][0] + 9.4) as number;
    let reason = '';
    sim.events.on('death', (d) => (reason ||= d.reason));
    for (let t = 0; t < 120 * 12 && !reason; t++) {
      if (t % 30 === 0 && !sim.dead) sim.player.reset(tx, 0.05, rowZ, Math.PI);
      sim.tick(emptyInput());
    }
    expect(reason).toBe('crushed');
    sim.dispose();
  });

  test('patrols walk their rounds; the shard route passes them unseen, the main line fights them', () => {
    const d = zs()[1];
    const pats = d.campaign!.fights!.filter((f) => f.waves.some((w) => w.spawns.some((s) => s.patrol)));
    expect(pats).toHaveLength(2);
    const main = mainRuns.get('c1-09')!,
      shard = shardRuns.get('c1-09')!;
    expect(shard.result!.optionalDone).toContain('c1-09-unseen');
    expect(main.result!.optionalDone).not.toContain('c1-09-unseen');
    for (const f of shard.zones[1].fights) expect(f.state).toBe('clear');
  });

  test('the shard is in the lift car stuck in its shaft, reached from above; its gate gives from inside', () => {
    const d = zs()[4];
    const sh = d.campaign!.shard!.p;
    expect(sh[1]).toBeGreaterThan(d.checkpoints[0].p[1] + 1);
    expect(d.entities.some((e) => e.type === 'mover' && e.on === 'shard')).toBe(true);
    // the route there climbs above the car before it comes down to it
    const route = d.campaign!.shardRoute!;
    const k = route.findIndex((p) => Math.hypot(p.p[0] - sh[0], p.p[2] - sh[2]) < 2.5 && p.p[1] < sh[1]);
    expect(Math.max(...route.slice(0, k).map((p) => p.p[1]))).toBeGreaterThan(sh[1] + 6);
    expect(mainRuns.get('c1-09')!.result!.shard).toBe(false);
  });
});

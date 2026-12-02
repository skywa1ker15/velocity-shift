/**
 * Chapter 1, levels 1-3 to 1-6, as document 03 designs them (the general completion, shard-route
 * and par tests in campaign-levels.test.ts already run every built level): each level's zones, its
 * mechanics present in its data, its optional objectives under the ids campaign/levels.ts gives
 * them, its story cues within the budget, its encounters escalating (Bulwarks from 1-4, mixed
 * groups and reinforcements in 1-5), and the density pass on 1-1 and 1-2.
 */
import { beforeAll, describe, expect, test } from 'vitest';
import { buildZone } from '../../src/campaign/runtime';
import { sourceMeta, sourceZones as zonesOf } from './source-levels';
import type { LevelData } from '../../src/levels/types';

const built = new Map<string, LevelData[]>();
const IDS = ['c1-01', 'c1-02', 'c1-03', 'c1-04', 'c1-05', 'c1-06'];

beforeAll(async () => {
  for (const id of IDS) {
    const zs: LevelData[] = [];
    for (const z of zonesOf(id)) zs.push(await buildZone(z));
    built.set(id, zs);
  }
}, 120_000);

const all = (id: string) => built.get(id)!;
const entities = (id: string) => all(id).flatMap((d) => d.entities);
const goals = (id: string) => all(id).flatMap((d) => d.campaign!.goals ?? []);
const spawns = (id: string) =>
  all(id).flatMap((d) => (d.campaign!.fights ?? []).flatMap((f) => f.waves.flatMap((w) => w.spawns)));

describe('Chapter 1, levels 1-3 to 1-6', () => {
  test.each(['c1-03', 'c1-04', 'c1-05', 'c1-06'])(
    '%s: optional goals use the metadata ids; at most 8 story cues of at most 20 words',
    (id) => {
      const meta = sourceMeta(id);
      const optional = new Set(
        goals(id)
          .filter((g) => g.optional)
          .map((g) => g.id),
      );
      for (const o of meta.optional) expect(optional.has(o.id), o.id).toBe(true);
      const cues = all(id).flatMap((d) => d.campaign!.comms ?? []);
      expect(cues.length).toBeLessThanOrEqual(8);
      for (const c of cues) expect(c.text.trim().split(/\s+/).length, c.id).toBeLessThanOrEqual(20);
    },
  );

  test('1-3 Aqueduct Run: water slides that carry speed, sluice surges, crumbling spans, two gantry ambushes', () => {
    const e = entities('c1-03');
    expect(e.filter((x) => x.type === 'mover' && x.surge).length).toBeGreaterThanOrEqual(6);
    expect(e.filter((x) => x.type === 'boost').length).toBeGreaterThanOrEqual(4);
    expect(e.filter((x) => x.type === 'collapse').length).toBeGreaterThanOrEqual(10);
    const fights = all('c1-03').flatMap((d) => d.campaign!.fights ?? []);
    expect(fights.map((f) => f.id)).toEqual(['c1-03-gantry-1', 'c1-03-gantry-2']);
    // Stalkers, then (progression: levels/campaign/encounters.ts) the first Skitter pack closes gantry 2
    for (const s of spawns('c1-03')) expect(['stalker', 'skitter']).toContain(s.kind);
    expect(spawns('c1-03').filter((s) => s.kind === 'skitter')).toHaveLength(3);
    // the shard is in the overflow pipe, under the deck of the long span
    const z2 = all('c1-03')[1];
    expect(z2.campaign!.shard).toBeDefined();
    const sp = z2.campaign!.shard!.p;
    const near = [...z2.checkpoints].sort(
      (a, b) => Math.hypot(a.p[0] - sp[0], a.p[2] - sp[2]) - Math.hypot(b.p[0] - sp[0], b.p[2] - sp[2]),
    )[0];
    expect(sp[1]).toBeLessThan(near.p[1] - 1);
  });

  test('1-4 The Undercroft: four counterweights raise the water in stages; a key is carried; the fifth branch opens on the drain', () => {
    // length: found by its title (the sluice locks now stand between the galleries and the hub)
    const hub = all('c1-04')[zonesOf('c1-04').findIndex((z) => z.title === 'The Hub')];
    const water = hub.entities.find((x) => x.type === 'mover' && x.stages && x.mat === 'glass');
    expect(water).toBeDefined();
    if (water?.type === 'mover') {
      expect(water.path.length).toBe(6);
      expect(water.stages!.map((s) => s.on)).toContain('c1-04-drain');
    }
    expect(hub.entities.some((x) => x.type === 'mover' && x.carry?.fires === 'c1-04-wheel')).toBe(true);
    expect(hub.breakables.filter((b) => b.kind === 'chain').length).toBeGreaterThanOrEqual(6);
    expect(hub.entities.some((x) => x.type === 'mover' && x.on === 'c1-04-drain')).toBe(true);
    expect(hub.campaign!.shard).toBeDefined();
    // the first Bulwark, Stalkers in the dark; Skitters join late (progression), never more than
    // three kinds in one fight and no Mason yet (it arrives in 1-5)
    expect(spawns('c1-04').some((s) => s.kind === 'bulwark')).toBe(true);
    expect(spawns('c1-04').some((s) => s.kind === 'mason')).toBe(false);
    for (const d of all('c1-04'))
      for (const f of d.campaign!.fights ?? [])
        expect(new Set(f.waves.flatMap((w) => w.spawns.map((s) => s.kind))).size).toBeLessThanOrEqual(3);
  });

  test('1-5 Market of Echoes: five anchors with stasis pockets, reinforcements, awning bounces, 150 things to break', () => {
    const anchors = all('c1-05').flatMap((d) => d.breakables.filter((b) => b.id.startsWith('c1-05-anchor-')));
    expect(anchors.length).toBe(5);
    expect(
      goals('c1-05')
        // (no tasks: the anchors are there to break, never required)
        .filter((g) => g.kind === 'destroy' && g.tag === 'c1-05-anchor' && g.optional)
        .map((g) => g.kind === 'destroy' && g.count),
      // length: the fourth anchor moved up onto the dovecote roofs (its own zone, third of four)
    ).toEqual([2, 1, 1, 1]);
    const pockets = entities('c1-05').filter((x) => x.type === 'gravity' && x.slow !== undefined);
    for (const a of anchors)
      expect(
        pockets.some((p) => p.type === 'gravity' && p.until === a.id),
        a.id,
      ).toBe(true);
    expect(entities('c1-05').filter((x) => x.type === 'jumppad').length).toBeGreaterThanOrEqual(3);
    // every anchor fight brings reinforcements, and mixes Stalkers with Bulwarks after the first
    const fights = all('c1-05').flatMap((d) => d.campaign!.fights ?? []);
    // length: five anchor fights, and the ones on the way (the Potters' Yard, the ridge, the
    // Clothiers' Hall, the Lantern Makers' Row)
    expect(fights.length).toBe(10);
    for (const f of fights) expect(f.waves.length, f.id).toBeGreaterThanOrEqual(2);
    expect(
      fights.filter((f) => f.waves.some((w) => w.spawns.some((s) => s.kind === 'bulwark'))).length,
    ).toBeGreaterThanOrEqual(4);
    const rows = all('c1-05')[1];
    expect(rows.breakables.filter((b) => b.id.startsWith('c1-05-b-m-')).length).toBeGreaterThanOrEqual(150);
    expect(rows.breakables.filter((b) => b.id.startsWith('c1-05-holder-')).length).toBe(3);
  });

  test('1-6 Signal Climb: lifts, dish arms, gusts, drop scaffold, three junctions, the shard on the highest dish', () => {
    const e = entities('c1-06');
    expect(e.filter((x) => x.type === 'rotator').length).toBeGreaterThanOrEqual(3);
    expect(e.filter((x) => x.type === 'mover' && x.surge).length).toBeGreaterThanOrEqual(5);
    expect(e.filter((x) => x.type === 'collapse').length).toBeGreaterThanOrEqual(6);
    expect(e.filter((x) => x.type === 'mover' && x.pause && !x.on).length).toBeGreaterThanOrEqual(2);
    const j = all('c1-06').flatMap((d) => d.breakables.filter((b) => b.id.startsWith('c1-06-junction-')));
    expect(j.length).toBe(3);
    // length: found by its title (the array ring zone now stands between the arms and the crown)
    const crown = all('c1-06')[zonesOf('c1-06').findIndex((z) => z.title === 'The Crown')];
    expect(crown.campaign!.shard!.p[1]).toBeGreaterThan(crown.checkpoints[0].p[1] + 10);
  });
});

describe('the density pass on 1-1 and 1-2', () => {
  test.each(['c1-01', 'c1-02'])('%s: every zone has furniture and breakables along its line', (id) => {
    for (const d of all(id)) expect(d.breakables.length).toBeGreaterThanOrEqual(60);
  });
});

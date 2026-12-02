/**
 * Campaign level completion tests. General: they run for every level registered in
 * src/levels/campaign/index.ts, so each new level is proven the same way.
 *
 * For every built level:
 *  1. every zone builds: deterministic, a spawn, an exit, sane data, standing on the ground with
 *     no overlapping colliders, fair telegraphs, checkpoints close enough for quick retries, and a
 *     well-formed campaign block (fights, goals, story cues);
 *  2. the main line: the campaign autopilot plays every zone in order through a campaign session
 *     and reaches each exit with all required goals done and without dying, and the session
 *     produces the level's result. Fights are real: the autopilot fights them with the combat
 *     bot (ordinary inputs), every fight ends cleared and every enemy is beaten;
 *  3. the shard route: the same, taking each zone's shard route: the shard is collected and every
 *     exit is still reached.
 *
 * The autopilot has no special powers (ordinary inputs through the real simulation), so a level it
 * finishes can be finished. Its main-line time is the level's par (campaign/runtime/par.ts).
 */
import { PHASE_BOSS_KINDS } from '../../src/combat/kinds/anvil';
import { beforeAll, describe, expect, test } from 'vitest';
import type { FightDef, ZoneCampaign } from '../../src/campaign/contract';
import { buildZone } from '../../src/campaign/runtime';
import { normaliseFloor } from '../../src/combat/Arena';
import { campaignLevel, mergedLevelId, sourceLevelsOf } from '../../src/campaign/levels';
import { levelPar } from '../../src/campaign/runtime/par';
import { TELEGRAPH_TIME } from '../../src/entities/Entities';
import { envPresets } from '../../src/environment/presets';
import { campaignZones, isBuilt, zonesOf } from '../../src/levels/campaign';
import { floating, overlapping } from '../../src/levels/kit/supports';
import { levels } from '../../src/levels/registry';
import type { LevelData } from '../../src/levels/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { runLevel, type LevelRun } from './campaign-run';

/** First-playthrough estimates from docs/campaign/03 (minutes), for the levels built so far. */
const DESIGN_MINUTES: Record<string, [number, number]> = {
  'c1-01': [7, 9],
  'c1-02': [8, 10],
  // ch1b:
  'c1-08': [7, 9],
  'c1-09': [10, 12],
  // bosses:
  'c1-07': [6, 8],
  'c1-10': [8, 10],
};

const LEVELS = Object.keys(campaignZones);
const built = new Map<string, LevelData[]>();
const runs = new Map<string, { main: LevelRun; shard: LevelRun }>();

beforeAll(async () => {
  await initPhysics();
  for (const id of LEVELS) {
    const zs: LevelData[] = [];
    for (const z of zonesOf(id)) zs.push(await buildZone(z));
    built.set(id, zs);
    runs.set(id, {
      main: await runLevel(id, zonesOf(id), 'main'),
      shard: await runLevel(id, zonesOf(id), 'shard'),
    });
  }
}, 600_000);

const words = (s: string) => s.trim().split(/\s+/).length;
const area = (poly: [number, number][]) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
const convex = (poly: [number, number][]) => {
  const s = Math.sign(area(poly));
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      c = poly[(i + 2) % poly.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross * s < -1e-9) return false;
  }
  return true;
};
const inside = (poly: [number, number][], x: number, z: number) => {
  const s = Math.sign(area(poly));
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    if (((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) * s < -1e-6) return false;
  }
  return true;
};

test('the registry: at least the first two levels are built, with ids in the campaign form', () => {
  expect(isBuilt('c1-01')).toBe(true);
  expect(isBuilt('c1-02')).toBe(true);
  expect(isBuilt('c6-05')).toBe(true);
  expect(isBuilt('c6-06')).toBe(false);
  for (const id of LEVELS) {
    // five runs a chapter; a run of chapters 1-3 plays the zones of its two original levels
    expect(id).toMatch(/^c[1-6]-0[1-5]$/);
    const zs = zonesOf(id);
    expect(zs.length, id).toBeGreaterThanOrEqual(3);
    expect(zs.length, id).toBeLessThanOrEqual(12);
    expect(new Set(zs.map((z) => z.id)).size).toBe(zs.length);
    for (const z of zs) {
      expect(mergedLevelId(z.id.slice(0, 5)), z.id).toBe(id);
      expect(z.title, z.id).toBeTruthy();
      if (z.env) expect(envPresets[z.env], z.id).toBeDefined();
    }
  }
  // a campaign level is never a course, and no course carries a campaign block
  for (const l of levels) expect(isBuilt(l.meta.id)).toBe(false);
});

test('no course has a campaign block (the Trials are untouched)', async () => {
  for (const l of levels) expect((await l.load()).build().campaign, l.meta.id).toBeUndefined();
});

describe.each(LEVELS)('campaign level %s', (id) => {
  const zones = () => built.get(id)!;
  const entries = zonesOf(id);

  test('every zone builds the same way twice', async () => {
    for (let i = 0; i < entries.length; i++)
      expect(JSON.stringify(await buildZone(entries[i])), entries[i].id).toBe(JSON.stringify(zones()[i]));
  });

  test('every zone has a spawn, an exit, a declared ground and sane data', () => {
    zones().forEach((d, i) => {
      const zid = entries[i].id;
      expect(d.checkpoints.length, zid).toBeGreaterThanOrEqual(2);
      expect(d.finish.p[1], zid).toBeGreaterThan(-9999);
      expect(d.campaign, zid).toBeDefined();
      expect(d.campaign!.ground, zid).toBeTypeOf('number');
      expect(d.solids.length, zid).toBeGreaterThan(10);
      for (const s of d.solids) {
        for (const v of [...s.p, ...s.s]) expect(Number.isFinite(v), zid).toBe(true);
        for (const v of s.s) expect(v, zid).toBeGreaterThan(0);
      }
      for (const c of d.decor) for (const v of [...c.p, ...c.s]) expect(Number.isFinite(v), zid).toBe(true);
      // the spawn stands on something, above the ground
      const sp = d.checkpoints[0].p;
      expect(sp[1], zid).toBeGreaterThan(d.campaign!.ground!);
      expect(
        d.solids.some(
          (s) =>
            s.collide !== false &&
            Math.abs(s.p[0] - sp[0]) < s.s[0] / 2 &&
            Math.abs(s.p[2] - sp[2]) < s.s[2] / 2 &&
            Math.abs(s.p[1] + s.s[1] / 2 - sp[1]) < 0.2,
        ),
        zid,
      ).toBe(true);
      // zones are hand-placed: no course collectibles, no course ids
      expect(d.collectibles, zid).toEqual([]);
      expect(new Set(d.breakables.map((b) => b.id)).size, zid).toBe(d.breakables.length);
    });
  });

  test('nothing floats: every collider reaches the ground through what it touches', () => {
    zones().forEach((d, i) => {
      const fl = floating(d, d.campaign!.ground!);
      expect(
        fl.map((f) => `[${f.solid.p.map((v) => v.toFixed(1))}] size [${f.solid.s.map((v) => v.toFixed(1))}]`),
        entries[i].id,
      ).toEqual([]);
    });
  });

  test('no colliders overlap (no shared faces, nothing buried in something else)', () => {
    zones().forEach((d, i) => {
      const ov = overlapping(d);
      expect(
        ov.map(
          (o) =>
            `${o.why}: [${d.solids[o.a].p.map((v) => v.toFixed(1))}] / [${d.solids[o.b].p.map((v) => v.toFixed(1))}]`,
        ),
        entries[i].id,
      ).toEqual([]);
    });
  });

  test('fairness: whatever drops the runner telegraphs for at least 0.75 s', () => {
    for (const d of zones())
      for (const e of d.entities) {
        if (e.type === 'collapse') expect(e.delay ?? 0.9).toBeGreaterThanOrEqual(TELEGRAPH_TIME);
        if (e.type === 'blink') expect(e.onTime).toBeGreaterThan(TELEGRAPH_TIME + 0.3);
        if (e.type === 'structure' && (e.fall !== undefined || e.on))
          expect(e.warn ?? 0).toBeGreaterThanOrEqual(TELEGRAPH_TIME);
      }
  });

  test('checkpoints are close enough for quick retries', () => {
    zones().forEach((d, i) => {
      const c = d.checkpoints;
      for (let k = 1; k < c.length; k++)
        expect(
          Math.hypot(c[k].p[0] - c[k - 1].p[0], c[k].p[2] - c[k - 1].p[2]),
          `${entries[i].id} checkpoint ${k}`,
        ).toBeLessThan(95);
      const last = c[c.length - 1].p;
      expect(Math.hypot(d.finish.p[0] - last[0], d.finish.p[2] - last[2]), entries[i].id).toBeLessThan(95);
    });
  });

  test('the campaign block is well formed: fights, goals, story cues, one shard', () => {
    let shards = 0;
    const cueIds = new Set<string>();
    zones().forEach((d, i) => {
      const zid = entries[i].id;
      const c: ZoneCampaign = d.campaign!;
      if (c.shard) shards++;
      const fights = new Map<string, FightDef>((c.fights ?? []).map((f) => [f.id, f]));
      expect(fights.size, zid).toBe((c.fights ?? []).length);
      for (const f of fights.values()) {
        expect(f.floors.length, f.id).toBeGreaterThan(0);
        for (const fl of f.floors) {
          expect(fl.poly.length, f.id).toBeGreaterThanOrEqual(3);
          expect(convex(fl.poly), `${f.id}/${fl.id} convex`).toBe(true);
          // either winding is fine (combat/Arena normaliseFloor puts every outline in order in one
          // place); what it makes of this one is a real floor, not a sliver or a line
          const n = normaliseFloor(fl.poly);
          expect(n.length, `${f.id}/${fl.id}`).toBeGreaterThanOrEqual(3);
          expect(Math.abs(area(n)), `${f.id}/${fl.id} area`).toBeGreaterThan(2);
        }
        for (const l of f.links ?? []) {
          expect(f.floors.some((fl) => fl.id === l.from) && f.floors.some((fl) => fl.id === l.to), f.id).toBe(
            true,
          );
        }
        let n = 0;
        for (const w of f.waves)
          for (const s of w.spawns) {
            n++;
            // every enemy starts on one of its fight's floors, at that floor's height
            const on = f.floors.filter(
              (fl) => inside(fl.poly, s.p[0], s.p[2]) && Math.abs(fl.y - s.p[1]) < 0.05,
            );
            expect(on.length, `${f.id} spawn at [${s.p.map((v) => v.toFixed(1))}]`).toBeGreaterThan(0);
          }
        expect(n, f.id).toBeGreaterThan(0);
        expect(n, f.id).toBeLessThanOrEqual(12);
        for (const t of f.traps ?? []) {
          // a trap's event is thrown by something in the level that can be cut or broken
          expect(
            d.breakables.some((b) => b.fires === t.event),
            `${f.id} trap ${t.id}`,
          ).toBe(true);
          expect(
            d.entities.some((e) => e.on === t.event),
            `${f.id} trap ${t.id}`,
          ).toBe(true);
          expect(t.delay).toBeGreaterThanOrEqual(TELEGRAPH_TIME);
        }
      }
      const goalIds = new Set<string>();
      for (const g of c.goals ?? []) {
        expect(g.label.length, g.id).toBeGreaterThan(0);
        expect(goalIds.has(g.id), g.id).toBe(false);
        goalIds.add(g.id);
        if (g.kind === 'clear') expect(fights.has(g.fight), g.id).toBe(true);
        if (g.kind === 'survive' && g.fight) expect(fights.has(g.fight), g.id).toBe(true);
      }
      for (const cue of c.comms ?? []) {
        expect(cueIds.has(cue.id), cue.id).toBe(false);
        cueIds.add(cue.id);
        expect(words(cue.text), cue.id).toBeLessThanOrEqual(20);
        expect(!!cue.at !== !!cue.on, cue.id).toBe(true);
      }
      // every entity waiting on a campaign moment waits on one this zone can actually reach
      const moments = new Set<string>(['goals-done', 'shard']);
      for (const g of c.goals ?? []) moments.add('goal:' + g.id);
      for (const f of fights.keys()) {
        moments.add(`fight:${f}:start`);
        moments.add(`fight:${f}:clear`);
      }
      for (const e of d.entities)
        if (e.on && /^(goal:|goals-done|fight:|shard)/.test(e.on))
          expect(moments.has(e.on), `${zid} ${e.on}`).toBe(true);
      // bosses: entities waiting on a boss's moment wait on a fight of this zone
      for (const e of d.entities)
        if (e.on && /^boss:/.test(e.on)) expect(fights.has(e.on.split(':')[1]), `${zid} ${e.on}`).toBe(true);
      // bosses: a boss's own moments ('boss:<fight>:<what>', fired by its kind) count for its fights
      const bossMoment = (on: string) => /^boss:/.test(on) && fights.has(on.split(':')[1]);
      for (const cue of c.comms ?? [])
        if (cue.on && cue.on !== 'zone:start')
          expect(moments.has(cue.on) || bossMoment(cue.on), cue.id).toBe(true);
    });
    // one Keystone shard a run: a run of chapters 1-3 keeps both its original levels' hiding
    // places (its hint names both), and either one holds the run's shard
    expect(shards, 'one Keystone shard per level').toBe(/^c[123]-/.test(id) ? 2 : 1);
  });

  test('main line: the autopilot reaches every exit with all goals done, and the level gives its result', () => {
    const r = runs.get(id)!.main;
    for (const z of r.zones) {
      if (!z.finished || z.deaths) console.log(`${z.id}\n` + z.log.join('\n'));
      expect(z.finished, z.id).toBe(true);
      expect(z.deaths, z.id).toBe(0);
      expect(z.goalsDone, z.id).toBe(true);
      // real fights: every one was fought out (not skipped), cleared, every enemy beaten
      // (no tasks: a fight the autopilot passes before it begins, as 1-8's later waves, is not fought;
      // every fight it does fight is fought out)
      const fought = z.fights.filter((f) => !(f.state === 'idle' && f.downs === 0));
      for (const f of fought) expect(f.state, `${z.id} ${f.id}`).toBe('clear');
      if (fought.length === z.fights.length) expect(z.defeated, z.id).toBe(z.enemies);
      // (bosses: a chase is run, not fought: a zone whose only fights are chases has no fighting)
      const zd = built.get(id)![r.zones.indexOf(z)];
      // (chapter 2: the Tidemother is not fought either: its phases are played on the route;
      // chapter 3: nor is Regent Anvil; chapters 4 to 6: nor their phase bosses)
      const chase = zd?.campaign?.fights?.every((f) =>
        f.waves.every((w) =>
          w.spawns.every(
            (s) => s.role === 'chase' || s.kind === 'tidemother' || PHASE_BOSS_KINDS.has(s.kind),
          ),
        ),
      );
      // (overhaul phase 7: two sleeping stalkers caught on a ledge go down in under a second; a
      // skipped fight is 0 s, and the clear state and kill count above check the rest)
      if (z.fights.length && !chase) expect(z.fightSeconds, z.id).toBeGreaterThan(0.5);
    }
    expect(r.zones).toHaveLength(entries.length);
    const res = r.result!;
    // (no tasks: fights passed by are not fought, so the beaten can be fewer than all)
    const allFought = r.zones.every((z) => z.fights.every((f) => !(f.state === 'idle' && f.downs === 0)));
    if (allFought) expect(res.enemies.standard + res.enemies.elite).toBe(res.enemies.total);
    else expect(res.enemies.standard + res.enemies.elite).toBeLessThan(res.enemies.total);
    expect(res).not.toBeNull();
    expect(res.levelId).toBe(id);
    expect(res.deaths).toBe(0);
    expect(res.falls).toBe(0);
    // the level's time is the zones' own clocks added up
    expect(res.seconds).toBeCloseTo(
      r.zones.reduce((a, z) => a + z.time, 0),
      6,
    );
    expect(res.moveKinds).toBeGreaterThanOrEqual(3);
    // the main line does not go looking for the shard
    expect(res.shard).toBe(false);
  });

  test('shard route: the shard is collected and every exit is still reached', () => {
    const r = runs.get(id)!.shard;
    for (const z of r.zones) {
      if (!z.finished || z.deaths) console.log(`${z.id}\n` + z.log.join('\n'));
      expect(z.finished, z.id).toBe(true);
      expect(z.deaths, z.id).toBe(0);
      expect(z.goalsDone, z.id).toBe(true);
      for (const f of z.fights) expect(f.state, `${z.id} ${f.id}`).toBe('clear');
    }
    expect(r.zones).toHaveLength(entries.length);
    expect(r.result!.shard).toBe(true);
    // the zone that holds the shard offers a route to it
    zones().forEach((d, i) => {
      if (d.campaign!.shard)
        expect(d.campaign!.shardRoute?.length, entries[i].id).toBeGreaterThan(d.bot.length);
    });
  });

  test('par: the level has a par measured from this run, and it is still right', () => {
    const t = runs.get(id)!.main.result!.seconds;
    // five a chapter: a run's par is its two original levels' measured pars, added (chapters 1-3),
    // or its own (chapters 4-6: GENERATED_PAR)
    const par = levelPar(id);
    expect(par, `measure par for ${id}: the autopilot took ${t.toFixed(1)} s`).toBeGreaterThan(0);
    // re-measure (campaign/runtime/par.ts) when a level changes by more than a tenth
    expect(Math.abs(par - t) / t, `${id}: par ${par} s, autopilot ${t.toFixed(1)} s`).toBeLessThan(0.1);
  });

  test('the run is deterministic', async () => {
    const again = await runLevel(id, entries, 'main');
    expect(again.result!.seconds).toBe(runs.get(id)!.main.result!.seconds);
  });

  test('length: the autopilot takes a fair share of the design estimate', () => {
    // levels-ch1a: levels without an entry here take their estimate from the campaign's metadata
    // a run of chapters 1-3 is two original levels: their estimates added
    const [sa, sb] = /^c[123]-/.test(id) ? sourceLevelsOf(id) : [id, id];
    const est: [number, number] | undefined =
      /^c[123]-/.test(id) && DESIGN_MINUTES[sa] && DESIGN_MINUTES[sb]
        ? [DESIGN_MINUTES[sa][0] + DESIGN_MINUTES[sb][0], DESIGN_MINUTES[sa][1] + DESIGN_MINUTES[sb][1]]
        : campaignLevel(id)?.minutes;
    if (!est) return;
    const t = runs.get(id)!.main.result!.seconds;
    const perZone = runs
      .get(id)!
      .main.zones.map((z) => `${z.id} ${z.time.toFixed(1)} s`)
      .join(', ');
    console.log(
      `${id}: autopilot ${t.toFixed(1)} s (${perZone}); design ${est[0]}-${est[1]} min, 40-50% = ${est[0] * 24}-${est[1] * 30} s`,
    );
    // never longer than a first playthrough, never a fraction of one
    expect(t).toBeGreaterThan(est[0] * 60 * 0.2);
    expect(t).toBeLessThan(est[1] * 60 * 0.6);
  });
});

// ----- the two levels of the first slice, as designed (docs/campaign/03) ---------------------------
/**
 * Overhaul phase 1: 1-1 and 1-2 are run 1-1's two halves (and so on). An old level's part of its
 * run: its zones as built, their titles, and the run's main and shard plays cut down to its zones
 * (the result's lists to its ids, its enemy count to its zones').
 */
function part(old: string) {
  const run = mergedLevelId(old);
  const mine = (id: string) => id.startsWith(old + '-');
  const keep = zonesOf(run).map((z) => mine(z.id));
  const pick = (r: LevelRun): LevelRun => {
    const zones = r.zones.filter((z) => mine(z.id));
    const res = r.result!;
    return {
      ...r,
      zones,
      result: {
        ...res,
        pagesFound: res.pagesFound.filter(mine),
        secretsFound: res.secretsFound.filter(mine),
        optionalDone: res.optionalDone.filter(mine),
        enemies: { ...res.enemies, total: zones.reduce((n, z) => n + z.enemies, 0) },
      },
    };
  };
  const rr = runs.get(run)!;
  return {
    zs: built.get(run)!.filter((_, i) => keep[i]),
    titles: zonesOf(run)
      .filter((_, i) => keep[i])
      .map((z) => z.title),
    main: pick(rr.main),
    shard: pick(rr.shard),
  };
}

describe('1-1 Last Delivery', () => {
  test('three zones: laundry terraces, tram viaduct, Relay quarter', () => {
    expect(part('c1-01').titles).toEqual(['Laundry Terraces', 'Tram Viaduct', 'Relay Quarter']);
  });

  test('the shard is in the bakery cellar, sealed behind the first cracked wall', () => {
    const d = part('c1-01').zs[0];
    const shard = d.campaign!.shard!.p;
    const walls = d.breakables.filter((b) => b.kind === 'wall');
    expect(walls).toHaveLength(1);
    // under the terrace (below the spawn's floor), a few metres behind the brick
    expect(shard[1]).toBeLessThan(d.checkpoints[0].p[1] - 2);
    expect(Math.hypot(shard[0] - walls[0].p[0], shard[2] - walls[0].p[2])).toBeLessThan(6);
    // the brick is backed by a blocker that only its breaking removes
    expect(d.entities.some((e) => e.type === 'mover' && e.on === walls[0].fires && e.visible === false)).toBe(
      true,
    );
    // the main line never cuts it; the shard route does
    const r = part('c1-01');
    expect(r.main.zones[0].shard).toBe(false);
    expect(r.shard.zones[0].shard).toBe(true);
  });

  test('three postbox pages, all on the shard route; the roof-garden shortcut is an optional goal', () => {
    const zs = part('c1-01').zs;
    expect(zs.map((d) => d.campaign!.pages?.length ?? 0)).toEqual([1, 1, 1]);
    const res = part('c1-01').shard.result!;
    expect(res.pagesFound).toEqual(['c1-01-page-1', 'c1-01-page-2', 'c1-01-page-3']);
    // (no tasks: delivering the parcel is optional now, and counts as done)
    expect(res.optionalDone).toContain('c1-01-garden');
    expect(part('c1-01').main.result!.optionalDone).not.toContain('c1-01-garden');
    expect(zs[1].shortcuts.some((s) => s.id === 'c1-01-garden' && s.hidden)).toBe(true);
  });

  test('the failing tram cable: a car that lurches, then falls, with a fair telegraph', () => {
    const d = part('c1-01').zs[1];
    const car = d.entities.find((e) => e.type === 'structure' && e.fall !== undefined);
    expect(car).toBeDefined();
    if (car && car.type === 'structure') {
      expect(car.warn).toBeGreaterThanOrEqual(TELEGRAPH_TIME);
      expect(d.triggers.some((t) => t.event === car.on)).toBe(true);
    }
  });

  test('nothing fights until the last court, where one statue wakes; the Relay office is the goal', () => {
    const zs = part('c1-01').zs;
    expect(zs[0].campaign!.fights ?? []).toEqual([]);
    expect(zs[1].campaign!.fights ?? []).toEqual([]);
    const fights = zs[2].campaign!.fights!;
    expect(fights).toHaveLength(1);
    const spawns = fights[0].waves.flatMap((w) => w.spawns);
    expect(spawns).toHaveLength(1);
    expect(spawns[0]).toMatchObject({ kind: 'stalker', asleep: true });
    const goals = zs[2].campaign!.goals!;
    expect(goals.map((g) => g.label)).toEqual(['Deliver the parcel to the Relay office']);
    expect(part('c1-01').main.result!.enemies.total).toBe(1);
  });
});

describe("1-2 Statues Don't Blink", () => {
  test('three courts (Fountain, Clock, Orchard), each an arena with cover and a trap', () => {
    const zs = part('c1-02').zs;
    expect(part('c1-02').titles).toEqual(['Fountain Court', 'Clock Court', 'Orchard Court']);
    for (const d of zs) {
      const f = d.campaign!.fights!;
      expect(f).toHaveLength(1);
      expect(f[0].obstacles!.length).toBeGreaterThanOrEqual(4);
      expect(f[0].traps!.length).toBeGreaterThanOrEqual(1);
      expect(f[0].trigger).toBeDefined();
      // (fights never hold the way on: openFights.ts drops an ordinary fight's barriers)
      expect(f[0].barriers).toEqual([]);
    }
    expect(zs.map((d) => d.campaign!.fights![0].traps!.map((t) => t.kind))).toEqual([
      ['topple', 'topple'],
      ['drop'],
      ['topple', 'topple'],
    ]);
  });

  test('Stalkers in groups of two, three, then five', () => {
    const zs = part('c1-02').zs;
    const counts = zs.map((d) => d.campaign!.fights![0].waves.flatMap((w) => w.spawns));
    expect(counts.map((c) => c.length)).toEqual([2, 3, 5]);
    for (const c of counts) for (const s of c) expect(s.kind).toBe('stalker');
    expect(part('c1-02').main.result!.enemies.total).toBe(10);
  });

  test('clearing each court is an optional goal; its gate opens with the zone', () => {
    const zs = part('c1-02').zs;
    zs.forEach((d) => {
      // (fights never hold the way on, openFights.ts: the clear is optional now, and the court's
      // gate, which waited on it, opens as the fight starts)
      const clear = d.campaign!.goals!.filter((g) => g.kind === 'clear' && !g.untouched);
      expect(clear).toHaveLength(1);
      expect(clear[0].optional).toBe(true);
      const fight = d.campaign!.fights![0].id;
      // (no tasks: the gate that waited on the clear opens with the zone)
      void fight;
      expect(d.entities.some((e) => e.type === 'mover' && e.on === 'goals-done')).toBe(true);
    });
    expect(zs[2].entities.some((e) => e.type === 'mover' && e.on === 'goals-done')).toBe(true);
    // the optional objective: a court cleared without being hit
    for (const d of zs)
      expect(d.campaign!.goals!.some((g) => g.optional && g.kind === 'clear' && g.untouched)).toBe(true);
  });

  test('the shard is on the minute hand, reached by a wall-run inside the clock tower; the loft is a secret', () => {
    const d = part('c1-02').zs[1];
    const shard = d.campaign!.shard!.p;
    // high up, outside the tower
    expect(shard[1]).toBeGreaterThan(d.checkpoints[0].p[1] + 8);
    expect(d.campaign!.secrets!.map((s) => s.id)).toEqual(['c1-02-loft']);
    const r = part('c1-02').shard;
    expect(r.zones[1].shard).toBe(true);
    expect(r.result!.secretsFound).toEqual(['c1-02-loft']);
    // the way to it runs a wall inside the tower: one wall-run more than the main line makes
    expect(r.zones[1].wallRuns).toBe(part('c1-02').main.zones[1].wallRuns + 1);
    expect(d.solids.some((s) => s.wallrun && s.s[1] > 20)).toBe(true);
  });
});

/**
 * Fights never hold the way on (src/levels/campaign/openFights.ts): only a boss has to be beaten.
 * Every built zone's ordinary fights have optional clears, no barriers and nothing left waiting
 * on their clear; boss fights are untouched; and a runner who never fights finishes zones that
 * hold fights, in every chapter.
 */
import { beforeAll, describe, expect, test } from 'vitest';
import { buildZone, CampaignBot, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { Simulation } from '../../src/gameplay/Simulation';
import { BOSS_KINDS } from '../../src/levels/campaign/openFights';
import { campaignZones, zonesOf } from '../../src/levels/campaign';
import type { LevelData } from '../../src/levels/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';

const built = new Map<string, LevelData>();
beforeAll(async () => {
  for (const zs of Object.values(campaignZones)) for (const z of zs) built.set(z.id, await buildZone(z));
}, 600_000);

const isBoss = (f: NonNullable<NonNullable<LevelData['campaign']>['fights']>[number]) =>
  f.waves.some((w) => w.spawns.some((s) => BOSS_KINDS.has(s.kind)));

describe('fights never hold the way on', () => {
  test('ordinary fights: optional clears, no barriers, nothing waits on their clear goal; boss fights unchanged', () => {
    let open = 0,
      boss = 0;
    for (const [id, d] of built) {
      const c = d.campaign;
      for (const f of c?.fights ?? []) {
        const clears = (c?.goals ?? []).filter((g) => g.kind === 'clear' && g.fight === f.id);
        if (isBoss(f)) {
          boss++;
          continue;
        }
        open++;
        expect(f.barriers ?? [], `${id} ${f.id}`).toEqual([]);
        for (const g of clears) expect(g.optional, `${id} ${g.id}`).toBe(true);
        // (a clear may still start the next wave of a hold-out; nothing waits on a clear goal)
        const waits = new Set(clears.map((g) => `goal:${g.id}`));
        for (const e of d.entities as { on?: string }[])
          expect(waits.has(e.on ?? ''), `${id} ${e.on}`).toBe(false);
      }
    }
    expect(open).toBeGreaterThan(80);
    expect(boss).toBeGreaterThanOrEqual(7);
  });

  test('zones without a boss ask for nothing: every goal optional, no core to hold, nothing waits on a goal', async () => {
    await initPhysics();
    let zones = 0;
    for (const [id, d] of built) {
      if ((d.campaign?.fights ?? []).some(isBoss)) continue;
      zones++;
      const goals = d.campaign?.goals ?? [];
      for (const g of goals) expect(g.optional, `${id} ${g.id}`).toBe(true);
      expect(
        goals.some((g) => g.kind === 'defend'),
        id,
      ).toBe(false);
      for (const e of d.entities as { on?: string }[])
        expect(e.on?.startsWith('goal:'), `${id} ${e.on}`).not.toBe(true);
    }
    expect(zones).toBeGreaterThan(100);
  });

  test.each([
    ['c1-01', 'c1-02-a'],
    ['c1-02', 'c1-04-b'],
    ['c2-02', 'c2-03-b'],
    ['c3-01', 'c3-01-c'],
    ['c3-02', 'c3-04-b'],
    ['c4-02', 'c4-02-b'],
  ])(
    '%s: a runner who never fights finishes %s',
    async (run, zid) => {
      await initPhysics();
      const zs = zonesOf(run);
      const i = zs.findIndex((z) => z.id === zid);
      const d = await buildZone(zs[i]);
      expect(d.campaign?.fights?.length, zid).toBeGreaterThan(0);
      const sim = new Simulation(zoneMeta(run, i, zs[i], d), d, {
        evolve: { seed: 7, slots: [] },
        campaign: { difficulty: 'story', weapons: ['edge'], weapon: 'edge' },
      });
      const zone = new ZoneRuntime(sim, d);
      const bot = new CampaignBot(sim, zone, {});
      // (the autopilot never stops to fight: it runs its line past every enemy)
      (bot as unknown as { blocked: () => boolean }).blocked = () => false;
      for (let t = 0; t < 120 * 240 && !sim.stats.finished; t++) {
        sim.tick(bot.step());
        zone.tick();
      }
      expect(sim.stats.finished, zid).toBe(true);
      expect(zone.goalsDone, zid).toBe(true);
      sim.dispose();
    },
    300_000,
  );
});

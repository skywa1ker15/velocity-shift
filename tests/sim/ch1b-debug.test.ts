/**
 * Authoring tool (not a regression test): a zone's fights in detail. `CH1B=c1-08:1 npx vitest run
 * tests/sim/ch1b-debug.test.ts` (ROUTE=shard, DIFF=hard, HUMAN=<seed>, EVERY=<s>).
 */
import { expect, test } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, CampaignSession, zoneMeta, ZoneRuntime } from '../../src/campaign/runtime';
import { Simulation } from '../../src/gameplay/Simulation';
import { zonesOf } from '../../src/levels/campaign';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { driveZone } from './campaign-run';

const spec = process.env.CH1B;

test.skipIf(!spec)(
  'ch1b zone fights',
  async () => {
    await initPhysics();
    const [level, idx] = spec!.split(':');
    const entry = zonesOf(level)[Number(idx)];
    const diff = (process.env.DIFF ?? 'standard') as Difficulty;
    const shardRoute = process.env.ROUTE === 'shard';
    // FULL=1: play the zones before it through a session first (Integrity and the rest carried in)
    const session = new CampaignSession(level, zonesOf(level), { difficulty: diff });
    let data = await buildZone(entry);
    if (process.env.FULL) {
      while (session.zone < Number(idx)) {
        const e = session.entry;
        let d = await buildZone(e);
        if (shardRoute && d.campaign?.shardRoute) d = { ...d, bot: d.campaign.shardRoute };
        const s0 = new Simulation(zoneMeta(level, session.zone, e, d), d, {
          evolve: { seed: 7, slots: [] },
          campaign: session.simOptions(),
        });
        const z0 = session.enter(s0, d);
        driveZone(s0, z0, () => session.tick(), 300);
        session.completeZone();
        s0.dispose();
      }
    }
    if (shardRoute && data.campaign?.shardRoute) data = { ...data, bot: data.campaign.shardRoute };
    const sim = new Simulation(zoneMeta(level, Number(idx), entry, data), data, {
      evolve: { seed: 7, slots: [] },
      campaign: process.env.FULL
        ? session.simOptions()
        : { difficulty: diff, weapons: ['edge'], weapon: 'edge' },
    });
    const zone = process.env.FULL ? session.enter(sim, data) : new ZoneRuntime(sim, data);
    const every = Number(process.env.EVERY ?? 5) * 120;
    let n = 0;
    const lines: string[] = [];
    const r = driveZone(
      sim,
      zone,
      () => {
        if (process.env.FULL) session.tick();
        else zone.tick();
        if (++n % every) return;
        const cb = sim.combat!;
        const p = sim.player.pos;
        const t = cb.defence.targets.map((x) => `${x.id}=${x.health}`).join(' ');
        lines.push(
          `t=${sim.runTime.toFixed(1)} runner (${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}) pips=${cb.integrity} ${t} ` +
            cb.enemies
              .filter((e) => e.alive)
              .map(
                (e) =>
                  `${e.kind[0]}${e.id}f${e.floor}@(${e.pos.x.toFixed(0)},${e.pos.y.toFixed(0)},${e.pos.z.toFixed(0)}) ${e.phase}${e.siege >= 0 ? '*' : ''}`,
              )
              .join(' '),
        );
      },
      Number(process.env.MAX ?? 300),
      false,
      process.env.HUMAN ? { human: { seed: Number(process.env.HUMAN) } } : {},
    );
    console.log(r.log.filter((l) => !l.includes('traps')).join('\n'));
    console.log(lines.join('\n'));
    console.log(
      r.fights
        .map((f) => `${f.id}: ${f.state} pips ${f.pips} ${f.seconds.toFixed(1)} s downs ${f.downs}`)
        .join('\n'),
    );
    expect(r).toBeTruthy();
  },
  600_000,
);

import { it, expect } from 'vitest';
import '../../src/combat/kinds';
import { CAMPAIGN_LEVELS } from '../../src/campaign/levels';
import { zonesOf } from '../../src/levels/campaign';
import { buildZone, zoneMeta } from '../../src/campaign/runtime/CampaignSession';
import { Simulation } from '../../src/gameplay/Simulation';
import { initPhysics } from '../../src/physics/PhysicsWorld';

it('every zone builds and starts', async () => {
  await initPhysics();
  const bad: string[] = [];
  let n = 0;
  for (const l of CAMPAIGN_LEVELS) {
    const zs = zonesOf(l.id);
    if (!zs.length) bad.push(l.id + ': no zones');
    for (let i = 0; i < zs.length; i++) {
      try {
        const d = await buildZone(zs[i]);
        const sim = new Simulation(zoneMeta(l.id, i, zs[i], d), d, {});
        for (let t = 0; t < 30; t++) sim.tick({} as never);
        n++;
      } catch (e) {
        bad.push(`${zs[i].id}: ${(e as Error).message}`);
      }
    }
  }
  (await import('node:fs')).writeFileSync('/tmp/smoke.json', JSON.stringify({ n, levels: CAMPAIGN_LEVELS.length, bad }));
  expect(bad).toEqual([]);
}, 600000);

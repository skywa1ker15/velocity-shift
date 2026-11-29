/**
 * Authoring tool (not a regression test): run the campaign autopilot through one zone and print
 * what happened. `ZONE=c1-01:0 npx vitest run tests/sim/zone-debug.test.ts` (add ROUTE=shard for
 * the shard route, VERBOSE=1 for every waypoint).
 */
import { expect, test } from 'vitest';
import { buildZone } from '../../src/campaign/runtime';
import { zonesOf } from '../../src/levels/campaign';
import { floating, overlapping } from '../../src/levels/kit/supports';
import { runZoneData } from './campaign-run';

const spec = process.env.ZONE;

test.skipIf(!spec)('zone debug run', async () => {
  const [level, idx] = spec!.split(':');
  const entry = zonesOf(level)[Number(idx)];
  const data = await buildZone(entry);
  const route = process.env.ROUTE === 'shard' ? 'shard' : 'main';
  const r = await runZoneData(data, route, 400, !!process.env.VERBOSE);
  console.log(r.log.join('\n'));
  const g = data.campaign!.ground!;
  const fl = floating(data, g);
  const ov = overlapping(data);
  console.log(
    `solids=${data.solids.length} decor=${data.decor.length} entities=${data.entities.length} breakables=${data.breakables.length} checkpoints=${data.checkpoints.length} bot=${data.bot.length} floating=${fl.length} overlapping=${ov.length}`,
  );
  for (const f of fl.slice(0, 12))
    console.log(
      `  floating solid [${f.solid.p.map((v) => v.toFixed(1))}] [${f.solid.s.map((v) => v.toFixed(1))}]`,
    );
  for (const o of ov.slice(0, 12))
    console.log(
      `  overlap ${o.why}: [${data.solids[o.a].p.map((v) => v.toFixed(1))}] [${data.solids[o.a].s.map((v) => v.toFixed(1))}] / [${data.solids[o.b].p.map((v) => v.toFixed(1))}] [${data.solids[o.b].s.map((v) => v.toFixed(1))}]`,
    );
  let len = 0;
  for (let i = 1; i < data.bot.length; i++)
    len += Math.hypot(data.bot[i].p[0] - data.bot[i - 1].p[0], data.bot[i].p[2] - data.bot[i - 1].p[2]);
  console.log(`line length ${len.toFixed(0)} m`);
  expect(r).toBeTruthy();
});

/**
 * A boss is in view when its fight starts (overhaul phase 2): it spawns within a readable distance
 * of the fight's trigger, so the runner sees it at its introduction instead of a speck 100 m off.
 */
import { expect, test } from 'vitest';
import { buildZone } from '../../src/campaign/runtime';
import { campaignZones } from '../../src/levels/campaign';

const BOSSES = new Set(['gatekeeper', 'sable', 'tidemother', 'anvil', 'chorus', 'prime', 'curator']);
/** Metres, trigger to boss, across the ground. */
const IN_VIEW = 40;

test('every boss spawns within a readable distance of its fight trigger', async () => {
  const seen: string[] = [];
  for (const zones of Object.values(campaignZones))
    for (const z of zones) {
      // as the game builds it: with the run's bends and dressing applied
      const d = await buildZone(z);
      for (const f of d.campaign?.fights ?? []) {
        if (!f.trigger) continue;
        for (const w of f.waves)
          for (const s of w.spawns) {
            if (!BOSSES.has(s.kind)) continue;
            const dist = Math.hypot(s.p[0] - f.trigger.p[0], s.p[2] - f.trigger.p[2]);
            seen.push(`${z.id} ${s.kind} ${dist.toFixed(0)}`);
            expect(dist, `${z.id} ${s.kind}`).toBeLessThanOrEqual(IN_VIEW);
          }
      }
    }
  // every boss of the campaign: the Gatekeeper, Sable, the Tidemother and the four phase bosses
  // every boss of the campaign: the Gatekeeper, Sable, the Tidemother and the four phase bosses
  expect(seen.length).toBeGreaterThanOrEqual(17);
});

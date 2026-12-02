/**
 * Overhaul phase 1 made each run of chapters 1 to 3 out of two of the old levels (zone ids keep
 * their old level's id: c1-04-b is in run c1-02). The tests written per old level find that
 * level's zones and its metadata here.
 */
import type { ZoneEntry } from '../../src/campaign/contract';
import { campaignLevel, mergedLevelId, type CampaignLevelMeta } from '../../src/campaign/levels';
import { zonesOf } from '../../src/levels/campaign';

/** The zones of an old level (in the order its run plays them). */
export function sourceZones(old: string): ZoneEntry[] {
  const run = mergedLevelId(old);
  return run === old ? zonesOf(old) : zonesOf(run).filter((z) => z.id.startsWith(old + '-'));
}

/** An old level's share of its run's metadata: its optional goals. */
export function sourceMeta(old: string): { optional: CampaignLevelMeta['optional'][number][] } {
  const meta = campaignLevel(mergedLevelId(old))!;
  return { optional: meta.optional.filter((o) => o.id.startsWith(old + '-')) };
}

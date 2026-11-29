/**
 * 1-8 LOCKDOWN — what its three zones share: the pump quarter's ground, its streets round the line,
 * and the ids the level's goals use (they must match campaign/levels.ts).
 */
import { town } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

export const GROUND = -14;
export const LEVEL = 'c1-08';
/** Optional objectives (campaign/levels.ts: 'core', 'traps'). */
export const OPT_CORE = `${LEVEL}-core`;
export const OPT_TRAPS = `${LEVEL}-traps`;

/** The pump quarter beside the line: lower, plainer houses, towers and the aqueduct far off. */
export function dressPumps(zn: Zone, o: { from?: number; to?: number; setback?: number } = {}) {
  town(zn, {
    setback: o.setback ?? 22,
    eaves: [-2, 6],
    rows: 2,
    towers: 140,
    cypresses: 120,
    aqueduct: 90,
    aqueductTop: 30,
    ...(o.from !== undefined ? { from: o.from } : {}),
    ...(o.to !== undefined ? { to: o.to } : {}),
  });
}

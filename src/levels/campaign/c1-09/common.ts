/**
 * 1-9 THE LONG STAIR — what its three zones share: the ground under the Tower, the ids its goals
 * use (they must match campaign/levels.ts), and the town far below round the tower.
 */
import { town } from '../../kit/halcyon';
import type { Zone } from '../../kit/zone';

/** The street under each zone: the foot of the Tower, then far below as the stair climbs. */
export const GROUND = { foot: -6, stacks: -40, crown: -70 } as const;
export const LEVEL = 'c1-09';
/** Optional objectives (campaign/levels.ts: 'unseen', 'ledgers'). */
export const OPT_UNSEEN = `${LEVEL}-unseen`;
export const OPT_LEDGERS = `${LEVEL}-ledgers`;
/** The ledger pages, one in each zone. */
export const PAGES = [1, 2, 3].map((k) => `${LEVEL}-page-${k}`);

/** Halcyon round the Tower, seen through its slits and from its bridges: `drop` metres below the line. */
export function dressTower(zn: Zone, drop: number) {
  town(zn, {
    setback: 34,
    eaves: [-drop - 2, -drop + 10],
    rows: 3,
    domes: true,
    towers: 120,
    cypresses: 0,
    aqueduct: 120,
    aqueductTop: 36 - drop,
  });
}

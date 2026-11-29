/**
 * The campaign's zones: which lazy-loaded zone modules make up each built level.
 *
 * Owner: level authors. A level is "built" when it has an entry here; levels without one are
 * shown as not yet available. Metadata for all sixty levels lives in campaign/levels.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';
// bosses: Halcyon at dusk and stalled (1-7, 1-10)
import '../../environment/presets-bosses';

export const campaignZones: Record<string, ZoneEntry[]> = {
  // 1-1 Last Delivery (traversal)
  'c1-01': [
    { id: 'c1-01-a', title: 'Laundry Terraces', env: 'halcyon', load: () => import('./c1-01/terraces') },
    { id: 'c1-01-b', title: 'Tram Viaduct', env: 'halcyon', load: () => import('./c1-01/viaduct') },
    { id: 'c1-01-c', title: 'Relay Quarter', env: 'halcyon', load: () => import('./c1-01/relay') },
  ],
  // 1-2 Statues Don't Blink (combat)
  'c1-02': [
    { id: 'c1-02-a', title: 'Fountain Court', env: 'halcyonCivic', load: () => import('./c1-02/fountain') },
    { id: 'c1-02-b', title: 'Clock Court', env: 'halcyonCivic', load: () => import('./c1-02/clock') },
    { id: 'c1-02-c', title: 'Orchard Court', env: 'halcyonCivic', load: () => import('./c1-02/orchard') },
  ],
  // bosses: 1-7 Sable (chase and duel)
  'c1-07': [
    { id: 'c1-07-a', title: 'Bell Roofs', env: 'halcyonDusk', load: () => import('./c1-07/roofs') },
    { id: 'c1-07-b', title: 'The Cathedral Roof', env: 'halcyonDusk', load: () => import('./c1-07/chase') },
    { id: 'c1-07-c', title: 'The Glasshouse', env: 'halcyonDusk', load: () => import('./c1-07/glasshouse') },
  ],
  // bosses: 1-10 Gatekeeper (boss)
  'c1-10': [
    { id: 'c1-10-a', title: 'The Crown Stair', env: 'halcyonDusk', load: () => import('./c1-10/stair') },
    { id: 'c1-10-b', title: 'The Crown', env: 'halcyonDusk', load: () => import('./c1-10/crown') },
    { id: 'c1-10-c', title: 'The Stall', env: 'halcyonStall', load: () => import('./c1-10/stall') },
  ],
};

export const zonesOf = (levelId: string): ZoneEntry[] => campaignZones[levelId] ?? [];
export const isBuilt = (levelId: string): boolean => zonesOf(levelId).length > 0;

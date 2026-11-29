/**
 * The campaign's zones: which lazy-loaded zone modules make up each built level.
 *
 * Owner: level authors. A level is "built" when it has an entry here; levels without one are
 * shown as not yet available. Metadata for all sixty levels lives in campaign/levels.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';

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
  // ch1b: 1-8 Lockdown (survival)
  'c1-08': [
    { id: 'c1-08-a', title: 'Pump Quarter', env: 'halcyonLockdown', load: () => import('./c1-08/pumps') },
    { id: 'c1-08-b', title: 'Junction Hall', env: 'halcyonLockdown', load: () => import('./c1-08/hall') },
    { id: 'c1-08-c', title: 'Feeder Line', env: 'halcyonLockdown', load: () => import('./c1-08/feeder') },
  ],
  // ch1b: 1-9 The Long Stair (mixed)
  'c1-09': [
    { id: 'c1-09-a', title: 'Archive Foot', env: 'halcyonArchive', load: () => import('./c1-09/foot') },
    { id: 'c1-09-b', title: 'The Stacks', env: 'halcyonArchive', load: () => import('./c1-09/stacks') },
    {
      id: 'c1-09-c',
      title: 'The Buttress Walk',
      env: 'halcyonArchive',
      load: () => import('./c1-09/buttress'),
    },
    { id: 'c1-09-d', title: 'The Crown Stair', env: 'halcyonArchive', load: () => import('./c1-09/crown') },
  ],
};

export const zonesOf = (levelId: string): ZoneEntry[] => campaignZones[levelId] ?? [];
export const isBuilt = (levelId: string): boolean => zonesOf(levelId).length > 0;

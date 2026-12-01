/**
 * The campaign's zones: which lazy-loaded zone modules make up each built level.
 *
 * Owner: level authors. A level is "built" when it has an entry here; levels without one are
 * shown as not yet available. Metadata for all sixty levels lives in campaign/levels.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';
// bosses: Halcyon at dusk and stalled (1-7, 1-10)
import '../../environment/presets-bosses';
import { mixEncounters } from './encounters';
// chapter 2 (maren): Undertow's levels
import { chapter2Zones } from './chapter2';
import { chapter3Zones } from './chapter3';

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
  // levels-ch1a: 1-3 Aqueduct Run (traversal)
  'c1-03': [
    { id: 'c1-03-a', title: 'The Intake', env: 'halcyonAqueduct', load: () => import('./c1-03/intake') },
    { id: 'c1-03-b', title: 'The Long Span', env: 'halcyonAqueduct', load: () => import('./c1-03/span') },
    {
      id: 'c1-03-c',
      title: 'The Upper Sluice',
      env: 'halcyonAqueduct',
      load: () => import('./c1-03/sluice'),
    },
  ],
  // levels-ch1a: 1-4 The Undercroft (exploration and puzzle)
  'c1-04': [
    { id: 'c1-04-a', title: 'The Well Stair', env: 'halcyonCistern', load: () => import('./c1-04/well') },
    // length: the painted galleries, between the well stair and the flooded galleries
    {
      id: 'c1-04-e',
      title: 'The Painted Galleries',
      env: 'halcyonCistern',
      load: () => import('./c1-04/painted'),
    },
    {
      id: 'c1-04-b',
      title: 'The Flooded Galleries',
      env: 'halcyonCistern',
      load: () => import('./c1-04/flooded'),
    },
    // length: the sluice locks, between the galleries and the hub
    { id: 'c1-04-d', title: 'The Sluice Locks', env: 'halcyonCistern', load: () => import('./c1-04/locks') },
    { id: 'c1-04-c', title: 'The Hub', env: 'halcyonCistern', load: () => import('./c1-04/hub') },
  ],
  // levels-ch1a: 1-5 Market of Echoes (combat and destruction)
  'c1-05': [
    { id: 'c1-05-a', title: 'The Awning Lanes', env: 'halcyonMarket', load: () => import('./c1-05/lanes') },
    { id: 'c1-05-b', title: 'The Spice Rows', env: 'halcyonMarket', load: () => import('./c1-05/rows') },
    // length: the dovecote roofs, between the rows and the Lantern Square
    { id: 'c1-05-d', title: 'The Dovecote Roofs', env: 'halcyonMarket', load: () => import('./c1-05/roofs') },
    {
      id: 'c1-05-c',
      title: 'The Lantern Square',
      env: 'halcyonMarket',
      load: () => import('./c1-05/rotunda'),
    },
  ],
  // levels-ch1a: 1-6 Signal Climb (vertical traversal)
  'c1-06': [
    { id: 'c1-06-a', title: "The Spire's Foot", env: 'halcyonSpire', load: () => import('./c1-06/foot') },
    { id: 'c1-06-b', title: 'The Dish Arms', env: 'halcyonSpire', load: () => import('./c1-06/arms') },
    // length: the array ring, between the arms and the crown
    { id: 'c1-06-d', title: 'The Array Ring', env: 'halcyonSpire', load: () => import('./c1-06/array') },
    { id: 'c1-06-c', title: 'The Crown', env: 'halcyonSpire', load: () => import('./c1-06/crown') },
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
    // length: the reading rooms, between the stacks and the buttress walk
    {
      id: 'c1-09-e',
      title: 'The Reading Rooms',
      env: 'halcyonArchive',
      load: () => import('./c1-09/reading'),
    },
    {
      id: 'c1-09-c',
      title: 'The Buttress Walk',
      env: 'halcyonArchive',
      load: () => import('./c1-09/buttress'),
    },
    { id: 'c1-09-d', title: 'The Crown Stair', env: 'halcyonArchive', load: () => import('./c1-09/crown') },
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
  ...chapter2Zones,
  ...chapter3Zones,
};

// progression: every zone is built through the encounter pass (encounters.ts), which brings the
// Skitter and the Mason into Chapter 1's fights
for (const entries of Object.values(campaignZones))
  for (const z of entries) {
    const load = z.load;
    z.load = async () => {
      const m = await load();
      return { build: () => mixEncounters(m.build()) };
    };
  }

export const zonesOf = (levelId: string): ZoneEntry[] => campaignZones[levelId] ?? [];
export const isBuilt = (levelId: string): boolean => zonesOf(levelId).length > 0;

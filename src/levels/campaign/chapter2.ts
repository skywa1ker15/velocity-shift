/**
 * Chapter 2 · Undertow (Maren): which zone modules make up each built level. Merged into
 * `campaignZones` (index.ts). Environment presets: environment/presets-maren.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';
import '../../environment/presets-maren';

export const chapter2Zones: Record<string, ZoneEntry[]> = {
  // 2-1 Rainfall District (traversal and combat)
  'c2-01': [
    { id: 'c2-01-a', title: 'The Slate Roofs', env: 'maren', load: () => import('./c2-01/roofs') },
    { id: 'c2-01-b', title: 'The Wire Quarter', env: 'maren', load: () => import('./c2-01/wires') },
    { id: 'c2-01-c', title: 'The Waterline', env: 'maren', load: () => import('./c2-01/waterline') },
  ],
  // 2-2 The Stacks (puzzle)
  'c2-02': [
    { id: 'c2-02-a', title: 'The Reading Halls', env: 'marenStacks', load: () => import('./c2-02/halls') },
    { id: 'c2-02-b', title: 'The Map Room', env: 'marenStacks', load: () => import('./c2-02/maproom') },
    { id: 'c2-02-c', title: 'The Rotunda', env: 'marenStacks', load: () => import('./c2-02/rotunda') },
  ],
  // 2-3 Ferryman's Run (moving traversal)
  'c2-03': [
    { id: 'c2-03-a', title: 'The Quay Cut', env: 'maren', load: () => import('./c2-03/cut') },
    { id: 'c2-03-b', title: 'The Blockade', env: 'maren', load: () => import('./c2-03/blockade') },
    { id: 'c2-03-c', title: 'The Lock', env: 'maren', load: () => import('./c2-03/lock') },
  ],
  // 2-4 Frozen Wave (exploration)
  'c2-04': [
    { id: 'c2-04-a', title: 'The Still Street', env: 'marenPlated', load: () => import('./c2-04/street') },
    { id: 'c2-04-b', title: 'Inside the Wave', env: 'marenPlated', load: () => import('./c2-04/inside') },
    { id: 'c2-04-d', title: 'The Drowned Arcade', env: 'marenPlated', load: () => import('./c2-04/arcade') },
    { id: 'c2-04-c', title: 'The Crest', env: 'marenPlated', load: () => import('./c2-04/crest') },
  ],
  // 2-5 Pump Works (sabotage)
  'c2-05': [
    { id: 'c2-05-a', title: 'The Turbine Hall', env: 'marenPumps', load: () => import('./c2-05/turbine') },
    {
      id: 'c2-05-b',
      title: 'The Valve Galleries',
      env: 'marenPumps',
      load: () => import('./c2-05/galleries'),
    },
    { id: 'c2-05-c', title: 'The Outfall', env: 'marenPumps', load: () => import('./c2-05/outfall') },
  ],
  // 2-6 Blackwater Descent (vertical descent)
  'c2-06': [
    { id: 'c2-06-a', title: 'The Drain Head', env: 'marenDeep', load: () => import('./c2-06/head') },
    { id: 'c2-06-b', title: 'The Long Fall', env: 'marenDeep', load: () => import('./c2-06/fall') },
    { id: 'c2-06-c', title: 'The Bottom Grate', env: 'marenDeep', load: () => import('./c2-06/bottom') },
  ],
  // 2-7 Lighthouse Protocol (puzzle and combat)
  'c2-07': [
    { id: 'c2-07-a', title: 'The Breakwater', env: 'marenHarbour', load: () => import('./c2-07/breakwater') },
    { id: 'c2-07-b', title: 'The Lamp Room', env: 'marenHarbour', load: () => import('./c2-07/lamp') },
    { id: 'c2-07-c', title: 'The Mirror Towers', env: 'marenHarbour', load: () => import('./c2-07/towers') },
  ],
  // 2-8 Flood Line (timed escape)
  'c2-08': [
    { id: 'c2-08-a', title: 'The Breach', env: 'maren', load: () => import('./c2-08/breach') },
    { id: 'c2-08-b', title: 'The Stairwells', env: 'maren', load: () => import('./c2-08/stairwells') },
    { id: 'c2-08-c', title: 'The High Quarter', env: 'maren', load: () => import('./c2-08/high') },
  ],
  // 2-9 Archive of the First Runner (story exploration)
  'c2-09': [
    { id: 'c2-09-a', title: 'The Vault Door', env: 'marenVault', load: () => import('./c2-09/door') },
    { id: 'c2-09-b', title: 'The Memory Rooms', env: 'marenVault', load: () => import('./c2-09/rooms') },
    { id: 'c2-09-c', title: 'The Inner Vault', env: 'marenVault', load: () => import('./c2-09/inner') },
  ],
  // 2-10 Tidemother (boss)
  'c2-10': [
    {
      id: 'c2-10-a',
      title: 'The Amphitheatre Steps',
      env: 'marenStorm',
      load: () => import('./c2-10/steps'),
    },
    { id: 'c2-10-b', title: 'The Intakes', env: 'marenStorm', load: () => import('./c2-10/intakes') },
    { id: 'c2-10-c', title: 'The Rising', env: 'marenStorm', load: () => import('./c2-10/rising') },
    { id: 'c2-10-d', title: 'The Vortex', env: 'marenStorm', load: () => import('./c2-10/vortex') },
    { id: 'c2-10-e', title: 'The Rain Stops', env: 'marenClear', load: () => import('./c2-10/clear') },
  ],
};

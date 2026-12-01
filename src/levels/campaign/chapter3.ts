/**
 * Chapter 3 · The Foundry of Hours (Emberlock): which zone modules make up each built level.
 * Merged into `campaignZones` (index.ts). Environment presets: environment/presets-ember.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';
import '../../environment/presets-ember';

export const chapter3Zones: Record<string, ZoneEntry[]> = {
  // 3-1 Slag Coast (traversal)
  'c3-01': [
    { id: 'c3-01-a', title: 'The Glass Flats', env: 'ember', load: () => import('./c3-01/flats') },
    { id: 'c3-01-b', title: 'The Barge Wrecks', env: 'ember', load: () => import('./c3-01/wrecks') },
    { id: 'c3-01-c', title: 'The Intake Gate', env: 'ember', load: () => import('./c3-01/gate') },
  ],
  // 3-2 The Intake (conveyor maze)
  'c3-02': [
    { id: 'c3-02-a', title: 'The Sorting Halls', env: 'emberHall', load: () => import('./c3-02/halls') },
    { id: 'c3-02-b', title: 'The Bucket Line', env: 'emberHall', load: () => import('./c3-02/buckets') },
    { id: 'c3-02-c', title: 'The Smelter Lift', env: 'emberBellows', load: () => import('./c3-02/lift') },
  ],
  // 3-3 Rail Yard (rails)
  'c3-03': [
    { id: 'c3-03-a', title: 'The Signal Gantries', env: 'emberYard', load: () => import('./c3-03/gantries') },
    { id: 'c3-03-b', title: 'The Flatcars', env: 'emberYard', load: () => import('./c3-03/flatcars') },
    { id: 'c3-03-c', title: 'The Coupling', env: 'emberYard', load: () => import('./c3-03/coupling') },
  ],
  // 3-4 Assembly Line Nine (sabotage and combat)
  'c3-04': [
    {
      id: 'c3-04-a',
      title: 'Stations One and Two',
      env: 'emberHall',
      load: () => import('./c3-04/stations'),
    },
    { id: 'c3-04-b', title: 'The Parts Pit', env: 'emberHall', load: () => import('./c3-04/pit') },
    { id: 'c3-04-c', title: 'The Catwalks', env: 'emberHall', load: () => import('./c3-04/catwalks') },
  ],
  // 3-5 The Bellows (vertical)
  'c3-05': [
    { id: 'c3-05-a', title: 'The Lower Chambers', env: 'emberBellows', load: () => import('./c3-05/lower') },
    {
      id: 'c3-05-b',
      title: 'The Cinder Chamber',
      env: 'emberBellows',
      load: () => import('./c3-05/chamber'),
    },
    { id: 'c3-05-c', title: 'The Upper Chambers', env: 'emberBellows', load: () => import('./c3-05/upper') },
  ],
  // 3-6 Clockface (puzzle)
  'c3-06': [
    { id: 'c3-06-a', title: 'The Gear Train', env: 'emberClock', load: () => import('./c3-06/gears') },
    { id: 'c3-06-b', title: 'The Escapements', env: 'emberClock', load: () => import('./c3-06/escapements') },
    { id: 'c3-06-c', title: 'The Pendulum Hall', env: 'emberClock', load: () => import('./c3-06/pendulum') },
    { id: 'c3-06-d', title: 'The Hour Bridge', env: 'emberClock', load: () => import('./c3-06/bridge') },
  ],
  // 3-7 Meltdown (chase)
  'c3-07': [
    { id: 'c3-07-a', title: 'The Crucible Halls', env: 'emberMelt', load: () => import('./c3-07/halls') },
    { id: 'c3-07-b', title: 'The Ladle Run', env: 'emberMelt', load: () => import('./c3-07/ladles') },
    { id: 'c3-07-c', title: 'The Blast Doors', env: 'emberMelt', load: () => import('./c3-07/doors') },
  ],
  // 3-8 Proving Ground (survival)
  'c3-08': [
    { id: 'c3-08-a', title: 'The Antechamber', env: 'emberProving', load: () => import('./c3-08/ante') },
    { id: 'c3-08-b', title: 'The Test Floor', env: 'emberProving', load: () => import('./c3-08/floor') },
    { id: 'c3-08-c', title: 'The Last Waves', env: 'emberProving', load: () => import('./c3-08/final') },
  ],
  // 3-9 Regent's Causeway (mixed)
  'c3-09': [
    { id: 'c3-09-a', title: 'The Piston Bridge', env: 'emberForge', load: () => import('./c3-09/bridge') },
    {
      id: 'c3-09-b',
      title: 'The Side Galleries',
      env: 'emberForge',
      load: () => import('./c3-09/galleries'),
    },
    { id: 'c3-09-c', title: 'The Maintenance Rail', env: 'emberForge', load: () => import('./c3-09/finale') },
  ],
  // 3-10 Regent Anvil (boss)
  'c3-10': [
    { id: 'c3-10-a', title: 'The Forge Door', env: 'emberForge', load: () => import('./c3-10/door') },
    { id: 'c3-10-b', title: 'The Press Ring', env: 'emberForge', load: () => import('./c3-10/ring') },
    { id: 'c3-10-c', title: 'The Molten Rise', env: 'emberForge', load: () => import('./c3-10/rise') },
    { id: 'c3-10-d', title: 'The Crucible', env: 'emberForge', load: () => import('./c3-10/crucible') },
    { id: 'c3-10-e', title: 'The Forge Cools', env: 'emberStill', load: () => import('./c3-10/cooled') },
  ],
};

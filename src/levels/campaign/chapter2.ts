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
};

/**
 * The campaign's zones: which lazy-loaded zone modules make up each built level.
 *
 * Owner: level authors. A level is "built" when it has an entry here; levels without one are
 * shown as not yet available. Metadata for all sixty levels lives in campaign/levels.ts.
 */
import type { ZoneEntry } from '../../campaign/contract';

export const campaignZones: Record<string, ZoneEntry[]> = {};

export const zonesOf = (levelId: string): ZoneEntry[] => campaignZones[levelId] ?? [];
export const isBuilt = (levelId: string): boolean => zonesOf(levelId).length > 0;

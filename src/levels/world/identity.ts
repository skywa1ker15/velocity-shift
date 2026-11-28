/**
 * Level identities: what makes each course its own place.
 *
 * Every course draws its districts, landmarks and props from its own weighted mix, with its own
 * density, verticality and rhythm. Two courses can share a district (both pass a dense city, say)
 * and still differ in what dominates, how crowded it is, which monuments they pass and in what
 * order. Weights are relative; a missing entry means "never here".
 */
import type { DistrictId } from './districts';
import type { LandmarkId } from './landmarks';
import type { PropId } from './props';

export interface Identity {
  /** A short description, for the debug overlay and the docs. */
  motif: string;
  districts: Partial<Record<DistrictId, number>>;
  landmarks: Partial<Record<LandmarkId, number>>;
  props: Partial<Record<PropId, number>>;
  /** Overall dressing density (1 = the district's own). */
  density: number;
  /** Destructible density: one prop group per this many metres, on average. */
  propEvery: number;
  /** Length of one density swell (m): dense and sparse stretches alternate at this scale. */
  rhythm: number;
  /** Landmarks per kilometre. */
  landmarksPerKm: number;
  /** Destruction set pieces per kilometre. */
  setPiecesPerKm: number;
}

/** Which props suit which district (multiplied by the level's own prop weights). */
export const DISTRICT_PROPS: Record<DistrictId, Partial<Record<PropId, number>>> = {
  metropolis: { signRow: 3, barricade: 2, crateStack: 1.5, glassRow: 1.5 },
  rooftops: { crateStack: 3, containerStack: 2, signRow: 1.5, cratePile: 1.5 },
  foundry: { containerStack: 3, pylonCluster: 2, cratePile: 2, barricade: 1 },
  drift: { glassRow: 3, pylonCluster: 2, relicShrine: 1.5 },
  colonnade: { colonnade: 3, relicShrine: 2, targetRow: 1 },
  canyon: { barricade: 2.5, cratePile: 2, pillarRow: 2 },
  expanse: { relicShrine: 2, glassRow: 1.5, targetRow: 1 },
  scaffold: { crateStack: 2.5, barricade: 2, signRow: 1.5, containerStack: 1 },
  ruins: { colonnade: 2.5, pillarRow: 2.5, relicShrine: 2 },
  machine: { pylonCluster: 3, containerStack: 2, glassRow: 1 },
};

const ALL_PROPS = {
  crateStack: 1,
  cratePile: 1,
  barricade: 1,
  colonnade: 1,
  glassRow: 1,
  signRow: 1,
  pylonCluster: 1,
  containerStack: 1,
  pillarRow: 1,
  targetRow: 1,
  relicShrine: 1,
};

export const IDENTITIES: Record<string, Identity> = {
  awakening: {
    motif: 'marble ruins and grand colonnades drifting over a cloud sea',
    districts: { colonnade: 3.2, drift: 2.5, expanse: 2, ruins: 1.2 },
    landmarks: { megaArch: 3, colossus: 2, brokenHalo: 2, stairway: 2, cascade: 1 },
    props: { colonnade: 3, relicShrine: 2.5, pillarRow: 2, crateStack: 1, targetRow: 1, glassRow: 0.5 },
    density: 0.9,
    propEvery: 70,
    rhythm: 260,
    landmarksPerKm: 2.2,
    setPiecesPerKm: 1.2,
  },
  verticality: {
    motif: 'scaffolded spires and rooftops climbing into the dusk',
    districts: { scaffold: 3, metropolis: 2.5, rooftops: 2, drift: 1, expanse: 0.5 },
    landmarks: { spire: 3, skyBridges: 2.5, frozenCollapse: 2, stairway: 1.5, cascade: 1 },
    props: { signRow: 3, glassRow: 2.5, crateStack: 2, barricade: 1, containerStack: 1 },
    density: 1.05,
    propEvery: 65,
    rhythm: 220,
    landmarksPerKm: 2.4,
    setPiecesPerKm: 1.2,
  },
  momentum: {
    motif: 'a chrome canyon of foundries and engines at night',
    districts: { canyon: 3, foundry: 2.5, machine: 1.5, expanse: 1, scaffold: 0.5 },
    landmarks: { turbine: 3, megaArch: 2, frozenCollapse: 1.5, spire: 1, skyBridges: 1 },
    props: { pylonCluster: 3, containerStack: 2, crateStack: 1.5, barricade: 1.5, cratePile: 1 },
    density: 1,
    propEvery: 68,
    rhythm: 200,
    landmarksPerKm: 2,
    setPiecesPerKm: 1.1,
  },
  breakpoint: {
    motif: 'a printed city at noon: towers, rooftops and clutter everywhere',
    districts: { metropolis: 3, rooftops: 3, scaffold: 1.5, foundry: 1 },
    landmarks: { panelBoard: 3, skyBridges: 2.5, frozenCollapse: 2, colossus: 1.5, spire: 1 },
    props: { crateStack: 3, cratePile: 2.5, signRow: 2.5, barricade: 2.5, containerStack: 2, glassRow: 1 },
    density: 1.2,
    propEvery: 55,
    rhythm: 180,
    landmarksPerKm: 2.6,
    setPiecesPerKm: 1.5,
  },
  inkfalls: {
    motif: 'a brush-drawn gorge of cliffs, hoodoos and broken temples',
    districts: { canyon: 4, ruins: 2.5, drift: 1, scaffold: 0.6 },
    landmarks: { brokenHalo: 3, stairway: 2, frozenCollapse: 2, cascade: 2, panelBoard: 1 },
    props: { colonnade: 2.5, pillarRow: 2.5, relicShrine: 2, barricade: 1.5, cratePile: 1 },
    density: 1,
    propEvery: 66,
    rhythm: 240,
    landmarksPerKm: 2.2,
    setPiecesPerKm: 1.3,
  },
  faceted: {
    motif: 'a folded-paper valley of floating facets and paper colonnades',
    districts: { drift: 3, colonnade: 2, expanse: 2, ruins: 1, rooftops: 0.5 },
    landmarks: { colossus: 3, brokenHalo: 2, spire: 2, panelBoard: 1.5, cascade: 1 },
    props: { glassRow: 3, crateStack: 2, targetRow: 2, colonnade: 1, pylonCluster: 1 },
    density: 0.85,
    propEvery: 72,
    rhythm: 280,
    landmarksPerKm: 2,
    setPiecesPerKm: 1,
  },
  blockfall: {
    motif: 'blocks hanging in an open sky, a few half-built works',
    districts: { drift: 3, expanse: 3, scaffold: 1.5, ruins: 0.5 },
    landmarks: { frozenCollapse: 3, stairway: 2, megaArch: 2, cascade: 2, turbine: 1 },
    props: { crateStack: 2.5, pylonCluster: 2, glassRow: 2, containerStack: 1 },
    density: 0.75,
    propEvery: 75,
    rhythm: 300,
    landmarksPerKm: 2,
    setPiecesPerKm: 0.9,
  },
  core: {
    motif: 'inside a machine: engine rooms, foundries and gantries',
    districts: { machine: 3, foundry: 3, scaffold: 1.5, canyon: 0.5 },
    landmarks: { turbine: 3, spire: 2, megaArch: 1.5, skyBridges: 1.5, frozenCollapse: 1 },
    props: { pylonCluster: 3, containerStack: 2.5, glassRow: 1.5, crateStack: 1, barricade: 1 },
    density: 1.15,
    propEvery: 60,
    rhythm: 190,
    landmarksPerKm: 2.2,
    setPiecesPerKm: 1.3,
  },
  shiftpoint: {
    motif: 'everything at once: the world will not settle on one place',
    districts: {
      metropolis: 1.2,
      rooftops: 1,
      foundry: 1,
      drift: 1.4,
      colonnade: 1,
      canyon: 1,
      expanse: 0.8,
      scaffold: 1,
      ruins: 1,
      machine: 1.2,
    },
    landmarks: {
      colossus: 1,
      brokenHalo: 1,
      frozenCollapse: 1,
      megaArch: 1,
      skyBridges: 1,
      spire: 1,
      stairway: 1,
      panelBoard: 1,
      turbine: 1,
      cascade: 1,
    },
    props: ALL_PROPS,
    density: 1,
    propEvery: 62,
    rhythm: 160,
    landmarksPerKm: 2.8,
    setPiecesPerKm: 1.4,
  },
};

/** A neutral identity for a course without its own entry. */
export const DEFAULT_IDENTITY: Identity = {
  motif: 'a mixed course',
  districts: { colonnade: 1, drift: 1, expanse: 1, ruins: 1 },
  landmarks: { megaArch: 1, spire: 1, brokenHalo: 1 },
  props: ALL_PROPS,
  density: 1,
  propEvery: 70,
  rhythm: 220,
  landmarksPerKm: 2,
  setPiecesPerKm: 1,
};

export const identityFor = (levelId: string): Identity => IDENTITIES[levelId] ?? DEFAULT_IDENTITY;

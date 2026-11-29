/**
 * The ids of every panel illustration panelArt.tsx draws. The story data (campaign/story) names
 * panels by these ids; the data tests check every panel names one, and panelArt.tsx's registry is
 * typed by this list, so a missing drawing does not compile.
 */
export const PANEL_ART_IDS = [
  // Chapter 1 opening
  'c1-open-dawn',
  'c1-open-dispatch',
  'c1-open-kite',
  'c1-open-guardian',
  'c1-open-leap',
  // Sable's introduction (1-7)
  'c1-sable-roofs',
  'c1-sable-close',
  'c1-sable-shift',
  // the Gatekeeper's introduction (1-10)
  'c1-gk-gate',
  'c1-gk-face',
  'c1-gk-turn',
  // Chapter 1 ending
  'c1-end-fallen',
  'c1-end-plate',
  'c1-end-sable',
  'c1-end-shift',
  'c1-end-curator',
  // a weapon assembly (drawn over the turntable)
  'asm-rise',
  'asm-orbit',
  'asm-lock',
] as const;

export type PanelArtId = (typeof PANEL_ART_IDS)[number];

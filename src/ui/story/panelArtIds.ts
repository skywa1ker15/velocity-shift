/**
 * The ids of every panel illustration panelArt.tsx draws. The story data (campaign/story) names
 * panels by these ids; the data tests check every panel names one, and panelArt.tsx's registry is
 * typed by this list, so a missing drawing does not compile.
 */
/** chapter 2 (maren): Undertow's opening, the Tidemother's introduction and the ending (panelArtCh2.tsx). */
export const PANEL_ART_IDS_CH2 = [
  'c2-open-rain',
  'c2-open-shift',
  'c2-open-ferry',
  'c2-open-wave',
  'c2-tm-pool',
  'c2-tm-rise',
  'c2-tm-mouth',
  'c2-end-clear',
  'c2-end-sable',
  'c2-end-plate',
] as const;
export type PanelArtCh2Id = (typeof PANEL_ART_IDS_CH2)[number];
/** chapter 3 (emberlock): The Foundry of Hours' opening, Regent Anvil's introduction and the ending (panelArtCh3.tsx). */
export const PANEL_ART_IDS_CH3 = [
  'c3-open-coast',
  'c3-open-wall',
  'c3-open-gate',
  'c3-ra-forge',
  'c3-ra-rise',
  'c3-ra-maul',
  'c3-end-cool',
  'c3-end-sable',
  'c3-end-relay',
] as const;
export type PanelArtCh3Id = (typeof PANEL_ART_IDS_CH3)[number];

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
  // chapter 2 (maren): see PANEL_ART_IDS_CH2
  ...PANEL_ART_IDS_CH2,
  // chapter 3 (emberlock): see PANEL_ART_IDS_CH3
  ...PANEL_ART_IDS_CH3,
] as const;

export type PanelArtId = (typeof PANEL_ART_IDS)[number];

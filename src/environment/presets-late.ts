/**
 * Overhaul phase 5: Chapters 4 to 6 get worlds of their own. Until now their runs borrowed the
 * Trials' skies (faceted, verticality, inkfalls, breakpoint, …) zone by zone, so the three
 * chapters looked like each other and like the Trials. Each now has a family: one look, varied
 * zone by zone in light and weather, never in kind.
 *
 * Chapter 4, the Glass Wilds (Vireo): a canyon of singing crystal under a violet sky. Warm sandstone
 * floors, teal and cyan crystal, lilac shade; motes like pollen; a low sun throwing long light.
 *   wilds          the crystal shelves at noon-light
 *   wildsCanyon    deep in the canyon: blue shade, the crystals lit from inside
 *   wildsBloom     the leaf bridges: green-gold light through a canopy of crystal
 *   wildsStorm     the storm plain: slate cloud, lightning-white crystal
 *   wildsChorus    the Chorus's hollow: night, the crystal glowing, aurora singing
 *
 * Chapter 5, The Still (the Gallery): every stopped world hung on white walls. Bone-white stone,
 * charcoal frames, one crimson accent; cold even gallery light from a pale sky, no sun to speak of.
 *   still          the white margin: flat bright gallery light
 *   stillHall      the catalogue halls: lamp-warm, long shadows
 *   stillVault     the conservation wing: cold blue, dust in the air
 *   stillNegative  the negative room: the gallery inverted, black walls and white light
 *   stillFrame     Warden-Prime's final frame: a red dusk behind the glass
 *
 * Chapter 6, First Line (the Tear): the five worlds colliding at the edge of the Weave. Void-indigo
 * sky full of stars and aurora, magenta and cyan rifts, the floors of every chapter in pieces.
 *   tear           the frayed edge: indigo void, magenta rifts
 *   tearDrift      the drifting pieces: cyan auroras, debris of Halcyon
 *   tearSeam       the seam: white-hot light where the worlds meet
 *   tearCold       cold forge pieces: ember light in the void
 *   tearCurator    the centre of the Tear, the Curator's gallery of worlds
 *
 * Registered on import (levels/campaign/generated.ts imports this file).
 */
import { envPresets, type EnvPreset } from './presets';

const derive = (from: EnvPreset, id: string, o: Partial<EnvPreset>): EnvPreset => ({ ...from, ...o, id });
const A = envPresets.awakening;
const M = envPresets.momentum;

// ----- Chapter 4: the Glass Wilds ------------------------------------------------------------------
envPresets.wilds = derive(A, 'wilds', {
  look: {
    shade: 0x6a5aa8,
    shadeAmt: 0.45,
    structure: 0xe6c9a2,
    motif: 3,
    motifAmt: 0.7,
    lip: 0.6,
    glow: 1.2,
    skyline: { far: 0x9a86c8, near: 0x6a5c98, height: 0.2, spires: 3, windows: 0 },
  },
  hands: { sleeve: 0x2a4a9a, glove: 0x3a3456, trim: 0xfff0d0 },
  sky: {
    top: 0x4a3a9a,
    horizon: 0xf0b0c8,
    bottom: 0xd89a9a,
    sun: 0xfff0d8,
    sunDir: [0.6, 0.24, 0.7],
    sunGlow: 0.9,
    clouds: 0.5,
    cloudColor: 0xf0d8f0,
    stars: 0,
    aurora: 0,
    auroraColor: 0x7fffe0,
  },
  fog: { color: 0xd8b0d0, density: 0.0042, base: -16, falloff: 0.05 },
  light: { sun: 0xffe6c8, sunIntensity: 3.0, skyAmbient: 0xa8b8f0, groundAmbient: 0xb88a7a, ambient: 1.05 },
  palette: {
    base: 0xd8b48a,
    alt: 0x5ac8c0,
    dark: 0x4a3a6a,
    accent: 0x7fffe0,
    glass: 0xb8fff0,
    hazard: 0xff4a8a,
  },
  surface: { roughness: 0.55, metalness: 0.05, seam: 0.08, rim: 0.32 },
  post: {
    exposure: 1.03,
    bloom: 0.75,
    bloomThreshold: 0.82,
    vignette: 0.26,
    saturation: 0.16,
    contrast: 0.05,
  },
  motes: { color: 0xc8fff0, count: 220, rise: 0.25, size: 0.07 },
  streak: 0xc8fff0,
});
const W = envPresets.wilds;
envPresets.wildsCanyon = derive(W, 'wildsCanyon', {
  look: { ...W.look, shade: 0x3a5aa8, shadeAmt: 0.55, glow: 1.5 },
  sky: { ...W.sky, top: 0x2a2a7a, horizon: 0x8a9ae0, bottom: 0x5a5a9a, sunGlow: 0.5 },
  fog: { color: 0x7a86c8, density: 0.0062, base: -16, falloff: 0.05 },
  light: { ...W.light, sunIntensity: 2.2, ambient: 1.25, skyAmbient: 0x8aa0f0 },
});
envPresets.wildsBloom = derive(W, 'wildsBloom', {
  look: { ...W.look, shade: 0x5a8a5a, structure: 0xd8d0a0 },
  sky: { ...W.sky, top: 0x3a6a8a, horizon: 0xe8f0b0, bottom: 0xa8c890, cloudColor: 0xf0f8d8 },
  fog: { color: 0xc8d8a8, density: 0.0045, base: -16, falloff: 0.05 },
  palette: { ...W.palette, alt: 0x7ad89a, glass: 0xd8ffc0 },
  motes: { color: 0xe8ffb0, count: 260, rise: 0.15, size: 0.08 },
});
envPresets.wildsStorm = derive(W, 'wildsStorm', {
  look: { ...W.look, shade: 0x4a4a6a, glow: 1.6 },
  sky: {
    ...W.sky,
    top: 0x2a2a3a,
    horizon: 0x7a7a9a,
    bottom: 0x4a4a5a,
    sunGlow: 0.2,
    clouds: 1,
    cloudColor: 0x5a5a6a,
  },
  fog: { color: 0x6a6a82, density: 0.0072, base: -16, falloff: 0.04 },
  light: { ...W.light, sun: 0xd8e0ff, sunIntensity: 1.6, ambient: 1.35 },
  palette: { ...W.palette, alt: 0xa8f0ff, accent: 0xe8ffff },
});
envPresets.wildsChorus = derive(W, 'wildsChorus', {
  look: { ...W.look, shade: 0x3a2a7a, glow: 1.8 },
  sky: {
    ...W.sky,
    top: 0x0e0a2a,
    horizon: 0x4a3a8a,
    bottom: 0x1a1440,
    sunGlow: 0.15,
    clouds: 0.2,
    stars: 0.8,
    aurora: 0.7,
    auroraColor: 0x7fffe0,
  },
  fog: { color: 0x2a2458, density: 0.006, base: -16, falloff: 0.04 },
  light: { ...W.light, sun: 0xb8e8ff, sunIntensity: 1.2, ambient: 1.4, skyAmbient: 0x7a8ad8 },
  post: { ...W.post, bloom: 1.0, saturation: 0.2 },
});

// ----- Chapter 5: The Still -------------------------------------------------------------------------
envPresets.still = derive(A, 'still', {
  look: {
    shade: 0x8a8a9a,
    shadeAmt: 0.3,
    structure: 0xf4f0e8,
    motif: 1,
    motifAmt: 0.6,
    lip: 0.5,
    glow: 0.8,
    skyline: { far: 0xd8d4cc, near: 0xb8b4ac, height: 0.14, spires: 0, windows: 0.2 },
  },
  ink: 0x1a1818,
  hands: { sleeve: 0x2a3a6a, glove: 0x2a2a2a, trim: 0xd8203a },
  sky: {
    top: 0xc8d0d8,
    horizon: 0xf4f2ee,
    bottom: 0xe0dcd4,
    sun: 0xffffff,
    sunDir: [0.3, 0.7, 0.4],
    sunGlow: 0.3,
    clouds: 0.35,
    cloudColor: 0xffffff,
    stars: 0,
    aurora: 0,
    auroraColor: 0xffffff,
  },
  fog: { color: 0xe8e6e0, density: 0.0048, base: -16, falloff: 0.05 },
  light: { sun: 0xffffff, sunIntensity: 2.4, skyAmbient: 0xd8dce4, groundAmbient: 0xc8c0b8, ambient: 1.35 },
  palette: {
    base: 0xece6da,
    alt: 0xb8b2a8,
    dark: 0x2c2a28,
    accent: 0xd8203a,
    glass: 0xf0f4f8,
    hazard: 0xff2a4a,
  },
  surface: { roughness: 0.72, metalness: 0.0, seam: 0.12, rim: 0.18 },
  post: {
    exposure: 1.0,
    bloom: 0.35,
    bloomThreshold: 0.92,
    vignette: 0.32,
    saturation: -0.25,
    contrast: 0.1,
  },
  motes: { color: 0xffffff, count: 160, rise: 0.05, size: 0.05 },
  streak: 0xd8203a,
});
const S = envPresets.still;
envPresets.stillHall = derive(S, 'stillHall', {
  look: { ...S.look, shade: 0x8a6a4a, structure: 0xeadcc4 },
  sky: {
    ...S.sky,
    top: 0xa8a090,
    horizon: 0xf0dcb8,
    bottom: 0xd8c8a8,
    sunGlow: 0.6,
    sunDir: [0.7, 0.2, 0.5],
  },
  fog: { color: 0xe0d0b0, density: 0.0055, base: -16, falloff: 0.05 },
  light: { ...S.light, sun: 0xffe0b0, sunIntensity: 2.6, ambient: 1.2 },
  post: { ...S.post, saturation: -0.1 },
});
envPresets.stillVault = derive(S, 'stillVault', {
  look: { ...S.look, shade: 0x5a6a8a, structure: 0xdce4ec },
  sky: { ...S.sky, top: 0x7a8aa0, horizon: 0xc8d4e0, bottom: 0xa8b4c4 },
  fog: { color: 0xb8c4d4, density: 0.0068, base: -16, falloff: 0.05 },
  light: { ...S.light, sun: 0xd8e8ff, sunIntensity: 1.9, ambient: 1.45 },
  motes: { color: 0xe8f0ff, count: 300, rise: 0.02, size: 0.05 },
});
envPresets.stillNegative = derive(S, 'stillNegative', {
  look: {
    ...S.look,
    shade: 0x2a2a3a,
    structure: 0x2a2826,
    glow: 1.4,
    skyline: { ...S.look.skyline, far: 0x2a2a2a, near: 0x141414 },
  },
  ink: 0xf0ece4,
  sky: { ...S.sky, top: 0x0a0a0c, horizon: 0x3a3836, bottom: 0x181816, sunGlow: 0.1, stars: 0.3 },
  fog: { color: 0x1e1c1a, density: 0.006, base: -16, falloff: 0.05 },
  light: { ...S.light, sunIntensity: 1.6, ambient: 1.6, skyAmbient: 0x8a8a9a, groundAmbient: 0x3a3836 },
  palette: { ...S.palette, base: 0x3a3634, alt: 0x5a5652, dark: 0x0e0e0e, glass: 0xffffff },
  post: { ...S.post, bloom: 0.7, contrast: 0.16 },
});
envPresets.stillFrame = derive(S, 'stillFrame', {
  look: { ...S.look, shade: 0x8a3a4a, glow: 1.3 },
  sky: {
    ...S.sky,
    top: 0x3a1a2a,
    horizon: 0xe8603a,
    bottom: 0x8a3a3a,
    sunGlow: 0.9,
    sunDir: [0.5, 0.1, 0.8],
  },
  fog: { color: 0xa85a4a, density: 0.005, base: -16, falloff: 0.05 },
  light: { ...S.light, sun: 0xffa880, sunIntensity: 2.4, ambient: 1.2, skyAmbient: 0xc8909a },
  post: { ...S.post, saturation: 0.05, bloom: 0.6 },
});

// ----- Chapter 6: First Line (the Tear) ------------------------------------------------------------
envPresets.tear = derive(M, 'tear', {
  look: {
    shade: 0x6a2a9a,
    shadeAmt: 0.5,
    structure: 0x8a7ab8,
    motif: 4,
    motifAmt: 0.8,
    lip: 0.7,
    glow: 1.6,
    skyline: { far: 0x3a1a6a, near: 0x1e0e3a, height: 0.12, spires: 3, windows: 0.6 },
  },
  hands: { sleeve: 0x2a6ab8, glove: 0x1e1a2a, trim: 0xff4ad8 },
  sky: {
    top: 0x06041a,
    horizon: 0x5a1a6a,
    bottom: 0x14082a,
    sun: 0xff8ae8,
    sunDir: [0.4, 0.3, 0.8],
    sunGlow: 0.7,
    clouds: 0.3,
    cloudColor: 0x6a2a8a,
    stars: 1,
    aurora: 0.8,
    auroraColor: 0xff4ad8,
  },
  fog: { color: 0x2a1240, density: 0.0045, base: -16, falloff: 0.04 },
  light: { sun: 0xffb0f0, sunIntensity: 2.2, skyAmbient: 0x8a6ad8, groundAmbient: 0x4a2a5a, ambient: 1.35 },
  palette: {
    base: 0x9a8ab8,
    alt: 0x4ad8e8,
    dark: 0x24183a,
    accent: 0xff4ad8,
    glass: 0x8af0ff,
    hazard: 0xff3a3a,
  },
  surface: { roughness: 0.5, metalness: 0.15, seam: 0.1, rim: 0.4 },
  post: {
    exposure: 1.04,
    bloom: 0.95,
    bloomThreshold: 0.78,
    vignette: 0.34,
    saturation: 0.22,
    contrast: 0.08,
  },
  motes: { color: 0xff9af0, count: 240, rise: -0.1, size: 0.07 },
  streak: 0xff9af0,
});
const T = envPresets.tear;
envPresets.tearDrift = derive(T, 'tearDrift', {
  look: { ...T.look, shade: 0x2a5a9a },
  sky: { ...T.sky, horizon: 0x1a4a8a, auroraColor: 0x4ad8e8 },
  fog: { color: 0x14284a, density: 0.0045, base: -16, falloff: 0.04 },
  palette: { ...T.palette, base: 0xd9bf9c, accent: 0x4ad8e8 },
});
envPresets.tearSeam = derive(T, 'tearSeam', {
  look: { ...T.look, glow: 2.0 },
  sky: { ...T.sky, horizon: 0xf0d0ff, sunGlow: 1.2, sun: 0xffffff },
  light: { ...T.light, sun: 0xffffff, sunIntensity: 2.8 },
  post: { ...T.post, bloom: 1.2 },
});
envPresets.tearCold = derive(T, 'tearCold', {
  look: { ...T.look, shade: 0x6a2a2a, structure: 0x8a6a5a },
  sky: { ...T.sky, horizon: 0x8a2a1a, auroraColor: 0xff8a2a },
  fog: { color: 0x3a140e, density: 0.005, base: -16, falloff: 0.04 },
  palette: { ...T.palette, base: 0x7a7068, alt: 0xb07a3c, accent: 0xff8a2a },
  motes: { color: 0xffa040, count: 200, rise: 0.4, size: 0.06 },
});
envPresets.tearCurator = derive(T, 'tearCurator', {
  look: { ...T.look, shade: 0x8a2a4a, glow: 1.8 },
  sky: { ...T.sky, horizon: 0xc81a4a, auroraColor: 0xff4a64, stars: 1 },
  fog: { color: 0x3a0e1e, density: 0.0042, base: -16, falloff: 0.04 },
  palette: { ...T.palette, accent: 0xff4a64, base: 0xece6da },
});

/** Each late chapter's zone looks, in order, and its boss arena's. */
export const LATE_ENVS: Record<4 | 5 | 6, { zones: string[]; boss: string }> = {
  4: { zones: ['wilds', 'wildsCanyon', 'wildsBloom', 'wildsStorm'], boss: 'wildsChorus' },
  5: { zones: ['still', 'stillHall', 'stillVault', 'stillNegative'], boss: 'stillFrame' },
  6: { zones: ['tear', 'tearDrift', 'tearSeam', 'tearCold'], boss: 'tearCurator' },
};

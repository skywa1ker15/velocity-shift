/**
 * Halcyon at dusk (1-7 Sable, 1-10 Gatekeeper) and Halcyon stalled (the end of 1-10), derived from
 * the chapter's own presets (environment/presets.ts) so the city keeps its palette: sandstone,
 * terracotta, umber, teal and gold, under a low sun going down.
 *
 * `halcyonDusk`: the sun low in the west, long amber light, a violet sky overhead, the shade
 * cooled to teal-blue, gold lamps beginning to show.
 * `halcyonStall`: the same evening stopped: colour and motion drained (docs/campaign/02: "the
 * Stall shows as patches where colour and motion drain out"); a pale grey-blue sky, a sun that
 * no longer warms, low saturation, nothing drifting in the air.
 *
 * Registered on import (src/levels/campaign/index.ts imports this file).
 */
import { envPresets, type EnvPreset } from './presets';

const derive = (from: EnvPreset, id: string, o: Partial<EnvPreset>): EnvPreset => ({ ...from, ...o, id });
const H = envPresets.halcyon;

envPresets.halcyonDusk = derive(H, 'halcyonDusk', {
  look: {
    ...H.look,
    shade: 0x4a5f9a,
    shadeAmt: 0.46,
    structure: 0xe8c39a,
    glow: 1.15,
    skyline: { far: 0xb67a7c, near: 0x7d5363, height: 0.09, spires: 1, windows: 0.35 },
  },
  hands: { sleeve: 0x2a6f8f, glove: 0x4a3c36, trim: 0xffc46a },
  sky: {
    ...H.sky,
    top: 0x3b3f7e,
    horizon: 0xffa66b,
    bottom: 0xd9786a,
    sun: 0xffc27a,
    sunDir: [-0.78, 0.13, 0.61],
    sunGlow: 1.25,
    clouds: 0.42,
    cloudColor: 0xffb48a,
    stars: 0.12,
    aurora: 0,
  },
  fog: { color: 0xe89a7c, density: 0.0038, base: -24, falloff: 0.035 },
  light: { sun: 0xffb072, sunIntensity: 2.35, skyAmbient: 0x8f9be0, groundAmbient: 0x7a4a3c, ambient: 1.25 },
  palette: {
    base: 0xe2b98c,
    alt: 0xb9553a,
    dark: 0x4d3633,
    accent: 0xffb23a,
    glass: 0x3a9a9c,
    hazard: 0xff3b30,
  },
  motes: { color: 0xffd7a0, count: 160, rise: 0.15, size: 0.06 },
  streak: 0xffd2a8,
});

envPresets.halcyonStall = derive(H, 'halcyonStall', {
  look: {
    ...H.look,
    shade: 0x7d8a99,
    shadeAmt: 0.32,
    structure: 0xc9c4ba,
    glow: 0.55,
    skyline: { far: 0xa9adb3, near: 0x8a8f98, height: 0.09, spires: 1, windows: 0 },
  },
  hands: { sleeve: 0x2a6f8f, glove: 0x4a3c36, trim: 0xffd27a },
  sky: {
    ...H.sky,
    top: 0x8f99a8,
    horizon: 0xd8d4cc,
    bottom: 0xb9b4aa,
    sun: 0xf2ede4,
    sunDir: [-0.78, 0.13, 0.61],
    sunGlow: 0.35,
    clouds: 0.38,
    cloudColor: 0xe2dfd8,
    stars: 0,
    aurora: 0,
  },
  fog: { color: 0xc9c6bf, density: 0.0042, base: -24, falloff: 0.035 },
  light: { sun: 0xe9e4da, sunIntensity: 1.9, skyAmbient: 0xc4cad2, groundAmbient: 0x8a8580, ambient: 1.35 },
  palette: {
    base: 0xcdc6b8,
    alt: 0x9a8a80,
    dark: 0x55524f,
    accent: 0xd9cfa8,
    glass: 0x8aa2a4,
    hazard: 0xff3b30,
  },
  post: { ...H.post, saturation: -0.55, contrast: 0.04 },
  motes: { color: 0xe8e6e0, count: 0, rise: 0, size: 0.05 },
  streak: 0xe8e6e0,
});

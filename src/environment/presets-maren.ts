/**
 * Maren, the drowned archive (Chapter 2, docs/campaign/02): a vertical canal city in permanent
 * rain. Wet slate, lamplight, bioluminescent weed, hard white lightning far off; the plated zone
 * glass-still and silent.
 *
 * Material roles: base = wet slate and stone, alt = roof tile and painted timber (deep blue-grey),
 * dark = tarred timber and iron, accent = lamplight gold, glass = bioluminescent weed and sea-glass
 * (teal), hazard = signal red.
 *
 *  maren         evening rain over the roofs and canals (2-1, 2-3, 2-8)
 *  marenStacks   the drowned library: lamplit reading halls, rain through broken domes (2-2)
 *  marenPlated   inside the frozen wave: no rain, no wind, pale glass light from above (2-4)
 *  marenPumps    the pump works: sodium lamps, rust and steam, rain only at the outfalls (2-5)
 *  marenDeep     the main drain: near-dark, weed light, water falling past (2-6)
 *  marenHarbour  the lighthouse island in a storm at sea (2-7)
 *  marenVault    Voss's sealed archive: dry, still, cool white (2-9)
 *  marenStorm    the flooded amphitheatre under the worst of it (2-10)
 *  marenClear    the same, the rain stopped (2-10 after the Tidemother falls)
 *
 * Registered on import (src/levels/campaign/index.ts imports this file).
 */
import { envPresets, type EnvPreset } from './presets';

const derive = (from: EnvPreset, id: string, o: Partial<EnvPreset>): EnvPreset => ({ ...from, ...o, id });
const A = envPresets.awakening;

const RAIN = {
  count: 2600,
  color: 0xbfd3e8,
  speed: 21,
  length: 0.75,
  slant: [0.12, 0.05] as [number, number],
};

envPresets.maren = derive(A, 'maren', {
  look: {
    shade: 0x2e5f7a,
    shadeAmt: 0.5,
    structure: 0x6b7b8c,
    motif: 1,
    motifAmt: 0.55,
    lip: 0.6,
    glow: 1.35,
    skyline: { far: 0x34465c, near: 0x1f2b3b, height: 0.14, spires: 1, windows: 0.55 },
  },
  hands: { sleeve: 0xb5562e, glove: 0x2b2d33, trim: 0xffc46a },
  sky: {
    ...A.sky,
    top: 0x18233a,
    horizon: 0x56708c,
    bottom: 0x2a3a4e,
    sun: 0xc8d8ec,
    sunDir: [-0.4, 0.55, 0.7],
    sunGlow: 0.25,
    clouds: 0.92,
    cloudColor: 0x4a5c74,
    stars: 0,
    aurora: 0,
  },
  fog: { color: 0x4e6580, density: 0.0085, base: -40, falloff: 0.03 },
  light: { sun: 0xbcd0e8, sunIntensity: 1.55, skyAmbient: 0x8fb2d4, groundAmbient: 0x3a4652, ambient: 1.6 },
  palette: {
    base: 0x7d8c9c,
    alt: 0x41566e,
    dark: 0x262c35,
    accent: 0xffbf5a,
    glass: 0x2a8a86,
    hazard: 0xff4a3a,
  },
  surface: { ...A.surface, roughness: 0.45, rim: 0.35 },
  post: { ...A.post, exposure: 1.06, bloom: 0.75, saturation: -0.04, contrast: 0.08, vignette: 0.32 },
  motes: { color: 0x9fe8ff, count: 40, rise: -0.1, size: 0.05 },
  streak: 0xd8ecff,
  rain: { ...RAIN, lightning: 0.75 },
});

const M = envPresets.maren;

envPresets.marenStacks = derive(M, 'marenStacks', {
  look: { ...M.look, shade: 0x3d5a6e, shadeAmt: 0.44, structure: 0x8a7a66, motif: 2, glow: 1.5 },
  sky: { ...M.sky, top: 0x1d2638, horizon: 0x6a7a8e, clouds: 0.85 },
  fog: { color: 0x51606e, density: 0.011, base: -30, falloff: 0.05 },
  light: { sun: 0xffe2b0, sunIntensity: 1.25, skyAmbient: 0x8aa6c0, groundAmbient: 0x4a3c30, ambient: 1.7 },
  palette: { ...M.palette, base: 0x8c8172, alt: 0x5a3f2e, dark: 0x2c231d, accent: 0xffc46a },
  rain: { ...RAIN, count: 1400, lightning: 0.45 },
});

envPresets.marenPlated = derive(M, 'marenPlated', {
  look: {
    ...M.look,
    shade: 0x6fb6c4,
    shadeAmt: 0.5,
    structure: 0xa9c6cf,
    glow: 1.1,
    skyline: { far: 0x8fb4c0, near: 0x6d93a3, height: 0.12, spires: 1, windows: 0 },
  },
  sky: {
    ...M.sky,
    top: 0x6fa6b8,
    horizon: 0xd6f0f2,
    bottom: 0x9cc6cf,
    sun: 0xf2fdff,
    sunGlow: 0.6,
    clouds: 0.2,
    cloudColor: 0xdff4f6,
  },
  fog: { color: 0xa8d2da, density: 0.006, base: -60, falloff: 0.02 },
  light: { sun: 0xeafcff, sunIntensity: 1.9, skyAmbient: 0xc8eef4, groundAmbient: 0x5d7f88, ambient: 1.7 },
  palette: { ...M.palette, base: 0x9fb4bd, alt: 0x5f7f8f, glass: 0x8ff2ff },
  post: { ...M.post, saturation: -0.28, contrast: -0.02, bloom: 0.85 },
  // nothing moves in the plated zone: a few motes hang, and there is no rain
  motes: { color: 0xe8ffff, count: 120, rise: 0, size: 0.05 },
  rain: undefined,
});

envPresets.marenPumps = derive(M, 'marenPumps', {
  look: { ...M.look, shade: 0x5a4a3e, shadeAmt: 0.42, structure: 0x6e6258, motif: 4, glow: 1.6 },
  sky: { ...M.sky, top: 0x1a1d26, horizon: 0x4a4a52, clouds: 0.95 },
  fog: { color: 0x4e4a48, density: 0.012, base: -40, falloff: 0.05 },
  light: { sun: 0xffc884, sunIntensity: 1.3, skyAmbient: 0x8a96a8, groundAmbient: 0x4e3a2a, ambient: 1.65 },
  palette: { ...M.palette, base: 0x8a8580, alt: 0x8a4f32, dark: 0x2a2623, accent: 0xffa53a },
  motes: { color: 0xffe0b0, count: 90, rise: 0.4, size: 0.06 },
  rain: { ...RAIN, count: 900, lightning: 0.3 },
});

envPresets.marenDeep = derive(M, 'marenDeep', {
  look: { ...M.look, shade: 0x1f6a6a, shadeAmt: 0.55, structure: 0x3e4c58, glow: 1.8 },
  sky: { ...M.sky, top: 0x0c1420, horizon: 0x203448, bottom: 0x0e1a26, clouds: 1 },
  fog: { color: 0x1e3340, density: 0.014, base: -340, falloff: 0.008 },
  light: { sun: 0x9fc4dc, sunIntensity: 0.9, skyAmbient: 0x5f8fae, groundAmbient: 0x1f3a3a, ambient: 1.9 },
  palette: { ...M.palette, base: 0x5e6e7a, alt: 0x2f4656, dark: 0x1a2028, glass: 0x3affd6 },
  motes: { color: 0x7dffe0, count: 160, rise: -0.6, size: 0.06 },
  rain: { ...RAIN, count: 1800, speed: 24, length: 1.1, slant: [0.02, 0.02], lightning: 0 },
});

envPresets.marenHarbour = derive(M, 'marenHarbour', {
  sky: { ...M.sky, top: 0x141c30, horizon: 0x48607c, bottom: 0x1c2a3a, clouds: 1, cloudColor: 0x3a4c64 },
  fog: { color: 0x435a74, density: 0.0072, base: -30, falloff: 0.02 },
  light: { sun: 0xb6cce6, sunIntensity: 1.4, skyAmbient: 0x86aad0, groundAmbient: 0x2e3a48, ambient: 1.55 },
  rain: { ...RAIN, count: 3000, slant: [0.32, 0.1], lightning: 1 },
});

envPresets.marenVault = derive(M, 'marenVault', {
  look: { ...M.look, shade: 0x5a7a9a, shadeAmt: 0.4, structure: 0xc9ccd2, motif: 3, glow: 1.4 },
  sky: { ...M.sky, top: 0x1c2232, horizon: 0x7a8496, bottom: 0x2a3040, clouds: 0.5 },
  fog: { color: 0x6e7890, density: 0.009, base: -40, falloff: 0.05 },
  light: { sun: 0xeef3ff, sunIntensity: 1.6, skyAmbient: 0xb8c8e0, groundAmbient: 0x4a4e5a, ambient: 1.75 },
  palette: { ...M.palette, base: 0xc2c6cc, alt: 0x4e5c78, dark: 0x22262e, accent: 0x9fd8ff, glass: 0x7fe6ff },
  motes: { color: 0xdfefff, count: 140, rise: 0.1, size: 0.05 },
  rain: undefined,
});

envPresets.marenStorm = derive(M, 'marenStorm', {
  sky: { ...M.sky, top: 0x101828, horizon: 0x3e5470, bottom: 0x18222e, clouds: 1, cloudColor: 0x34465c },
  fog: { color: 0x3e5268, density: 0.008, base: -40, falloff: 0.03 },
  light: { sun: 0xaec4e0, sunIntensity: 1.35, skyAmbient: 0x7fa2c6, groundAmbient: 0x2a3440, ambient: 1.55 },
  rain: { ...RAIN, count: 3400, speed: 24, slant: [0.22, 0.14], lightning: 1 },
});

envPresets.marenClear = derive(M, 'marenClear', {
  look: { ...M.look, shade: 0x5f86a6, shadeAmt: 0.4 },
  sky: {
    ...M.sky,
    top: 0x3a5f94,
    horizon: 0xf2c79a,
    bottom: 0x8aa0b4,
    sun: 0xffe2b8,
    sunDir: [-0.7, 0.18, 0.6],
    sunGlow: 1.1,
    clouds: 0.45,
    cloudColor: 0xd9c4c0,
  },
  fog: { color: 0x9db0c2, density: 0.005, base: -40, falloff: 0.03 },
  light: { sun: 0xffe0b4, sunIntensity: 2.2, skyAmbient: 0xb4cce4, groundAmbient: 0x4a5462, ambient: 1.5 },
  motes: { color: 0xfff1d8, count: 120, rise: 0.15, size: 0.05 },
  rain: undefined,
});

/**
 * Emberlock, the Foundry of Hours (Chapter 3, docs/campaign/02): the factory world that builds the
 * Wardens. Soot-black iron and brass, molten orange light from below, sparks rising, steam; the
 * foundry clock's cool brass and verdigris high up. No rain: embers drift up instead.
 *
 * Material roles: base = riveted iron plate, alt = brass and copper, dark = soot-black girders,
 * accent = molten orange light, glass = furnace glass and slag glow, hazard = white-hot red.
 *
 *  ember          slag coast at a smoky dusk (3-1)
 *  emberHall      the intake and sorting halls: lamplit, belts and chutes (3-2, 3-4)
 *  emberYard      the rail yard under signal lamps and a red sky (3-3, 3-9)
 *  emberBellows   the bellows shafts: hot draughts, deep shadow (3-5)
 *  emberClock     inside the clock: brass, verdigris, cool daylight through the face (3-6)
 *  emberMelt      the breach: everything lit from the molten flow (3-7)
 *  emberProving   the test chamber: hard white floodlights over a dark floor (3-8)
 *  emberForge     Regent Anvil's forge (3-10)
 *  emberStill     the forge after: the clock has stopped, the fires settling (3-10 end)
 *
 * Registered on import (levels/campaign/chapter3.ts imports this file).
 */
import { envPresets, type EnvPreset } from './presets';

const derive = (from: EnvPreset, id: string, o: Partial<EnvPreset>): EnvPreset => ({ ...from, ...o, id });
const A = envPresets.awakening;

envPresets.ember = derive(A, 'ember', {
  look: {
    shade: 0x5a2e24,
    shadeAmt: 0.5,
    structure: 0x6e5a4c,
    motif: 3,
    motifAmt: 0.5,
    lip: 0.65,
    glow: 1.45,
    skyline: { far: 0x3a2220, near: 0x1e1414, height: 0.16, spires: 2, windows: 0.5 },
  },
  hands: { sleeve: 0x3a6fb5, glove: 0x2b2d33, trim: 0xffb05a },
  sky: {
    ...A.sky,
    top: 0x1c1418,
    horizon: 0xa0482a,
    bottom: 0x3a2018,
    sun: 0xffb070,
    sunDir: [0.5, 0.18, 0.6],
    sunGlow: 0.6,
    clouds: 0.75,
    cloudColor: 0x4a2c26,
    stars: 0,
    aurora: 0,
  },
  fog: { color: 0x5a3426, density: 0.0075, base: -40, falloff: 0.03 },
  light: { sun: 0xffc08a, sunIntensity: 1.7, skyAmbient: 0xc0805a, groundAmbient: 0x4a2a20, ambient: 1.55 },
  palette: {
    base: 0x7a7068,
    alt: 0xb07a3c,
    dark: 0x2a2422,
    accent: 0xff8a2a,
    glass: 0xffb347,
    hazard: 0xff3a1a,
  },
  surface: { ...A.surface, roughness: 0.6, metalness: 0.25, rim: 0.3 },
  post: { ...A.post, exposure: 1.04, bloom: 0.85, saturation: 0.04, contrast: 0.08, vignette: 0.3 },
  motes: { color: 0xffa040, count: 70, rise: 0.5, size: 0.06 },
  streak: 0xffd2a0,
});

const E = envPresets.ember;

envPresets.emberHall = derive(E, 'emberHall', {
  look: { ...E.look, shade: 0x4a3428, structure: 0x8a6a4a, motif: 4, glow: 1.55 },
  sky: { ...E.sky, top: 0x161214, horizon: 0x6a3a26, bottom: 0x2a1a14, sunGlow: 0.35 },
  fog: { color: 0x3a2620, density: 0.011, base: -40, falloff: 0.03 },
  light: { ...E.light, sunIntensity: 1.3, ambient: 1.7 },
});

envPresets.emberYard = derive(E, 'emberYard', {
  sky: {
    ...E.sky,
    top: 0x22121a,
    horizon: 0xc0502a,
    bottom: 0x3a1c16,
    sunDir: [-0.4, 0.12, 0.7],
    sunGlow: 0.8,
  },
  fog: { color: 0x6a3020, density: 0.0065, base: -40, falloff: 0.03 },
});

envPresets.emberBellows = derive(E, 'emberBellows', {
  look: { ...E.look, shade: 0x3a1e18, shadeAmt: 0.6, glow: 1.7 },
  sky: { ...E.sky, top: 0x0e0a0a, horizon: 0x4a2218, bottom: 0x1a0e0a, sunGlow: 0.2 },
  fog: { color: 0x2a1610, density: 0.014, base: -60, falloff: 0.02 },
  light: { ...E.light, sunIntensity: 1.1, ambient: 1.75 },
  motes: { color: 0xffb060, count: 110, rise: 1.2, size: 0.07 },
});

envPresets.emberClock = derive(E, 'emberClock', {
  look: { ...E.look, shade: 0x34484a, structure: 0xa08a5a, motif: 2, glow: 1.3 },
  sky: { ...E.sky, top: 0x2a3a48, horizon: 0xc8a070, bottom: 0x4a3a2a, sun: 0xfff0d0, sunGlow: 0.5 },
  fog: { color: 0x6a6050, density: 0.006, base: -40, falloff: 0.03 },
  light: { ...E.light, sun: 0xfff0d8, skyAmbient: 0xa0b0b0, ambient: 1.6 },
  palette: { ...E.palette, glass: 0x5fd0b0, accent: 0xffc060 },
  motes: { color: 0xfff0c0, count: 30, rise: 0.1, size: 0.04 },
});

envPresets.emberMelt = derive(E, 'emberMelt', {
  sky: { ...E.sky, top: 0x2a0e0a, horizon: 0xff6a2a, bottom: 0x4a1a0e, sunGlow: 1 },
  fog: { color: 0x7a2a14, density: 0.009, base: -40, falloff: 0.03 },
  light: { ...E.light, sun: 0xffa060, groundAmbient: 0x7a2a14, ambient: 1.7 },
  post: { ...E.post, bloom: 1, saturation: 0.08 },
  motes: { color: 0xffc060, count: 130, rise: 1.4, size: 0.07 },
});

envPresets.emberProving = derive(E, 'emberProving', {
  look: { ...E.look, shade: 0x2e2e34, structure: 0x5a5a60, motif: 1, glow: 1.4 },
  sky: { ...E.sky, top: 0x101014, horizon: 0x3a3030, bottom: 0x18141a, sunGlow: 0.1 },
  fog: { color: 0x242026, density: 0.01, base: -40, falloff: 0.03 },
  light: { ...E.light, sun: 0xf0f0ff, sunIntensity: 1.9, skyAmbient: 0x9090a0, ambient: 1.5 },
});

envPresets.emberForge = derive(E, 'emberForge', {
  sky: { ...E.sky, top: 0x1a0a0a, horizon: 0xd04a1e, bottom: 0x3a140c, sunGlow: 0.9 },
  fog: { color: 0x5a2014, density: 0.0085, base: -40, falloff: 0.03 },
  post: { ...E.post, bloom: 0.95, contrast: 0.1 },
  motes: { color: 0xffb050, count: 120, rise: 1, size: 0.07 },
});

envPresets.emberStill = derive(E, 'emberStill', {
  sky: { ...E.sky, top: 0x2a3444, horizon: 0xb08a6a, bottom: 0x3a2e2a, sunGlow: 0.4 },
  fog: { color: 0x5a5048, density: 0.006, base: -40, falloff: 0.03 },
  light: { ...E.light, sun: 0xffe0c0, ambient: 1.5 },
  motes: { color: 0xffd0a0, count: 25, rise: 0.15, size: 0.05 },
});

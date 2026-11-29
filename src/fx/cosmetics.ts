/**
 * Shop weapon effects and trails as the effects layer draws them. Cosmetic only.
 *
 *   effect   an aura along the weapon while it is in its own (base) form: one of the blade aura's
 *            styles (fx/BladeAura) in the effect's own colours, at a gentler strength than an
 *            Evolve form, so a power-up still reads as more than a purchase
 *   trail    the colours (and how broken or hot) of the streak a swing leaves; an Evolve form's
 *            own trail still wins while it is worn
 *
 * Public API
 *   EFFECT_LOOKS, TRAIL_LOOKS     by shop id
 *   effectLook(id), trailLook(id) one, or null
 */
import * as THREE from 'three';
import type { FormName, FormPalette } from './forms';

export interface EffectLook {
  /** Which aura style draws it. */
  style: FormName;
  palette: FormPalette;
  /** 0..1 strength (an Evolve form is 1). */
  amount: number;
}

export interface TrailLook {
  core: THREE.Color;
  body: THREE.Color;
  deep: THREE.Color;
  ink: THREE.Color;
  /** Multipliers on the stroke's dry-brush breakage and its hot edge. */
  streak: number;
  hot: number;
}

const pal = (core: number, body: number, deep: number, ink: number): FormPalette => ({
  core: new THREE.Color(core),
  body: new THREE.Color(body),
  deep: new THREE.Color(deep),
  ink: new THREE.Color(ink),
  hex: { core, body, deep, ink },
});

// prettier-ignore
export const EFFECT_LOOKS: Record<string, EffectLook> = {
  'effect-embers':    { style: 'inferno',   palette: pal(0xfff0c2, 0xff9a3c, 0x9a3412, 0x2a1208), amount: 0.55 },
  'effect-frost':     { style: 'frost',     palette: pal(0xffffff, 0xbfe9ff, 0x5aa8d8, 0x12283a), amount: 0.6 },
  'effect-static':    { style: 'lightning', palette: pal(0xffffff, 0x9fd8ff, 0x3a6cff, 0x0c1230), amount: 0.6 },
  'effect-motes':     { style: 'celestial', palette: pal(0xfff6d0, 0xffd27a, 0xb8862e, 0x2a1e08), amount: 0.5 },
  'effect-rain':      { style: 'frost',     palette: pal(0xe8f6ff, 0x7fb8e0, 0x2f5f8a, 0x0d1a28), amount: 0.65 },
  'effect-prism':     { style: 'celestial', palette: pal(0xffffff, 0xff8ad8, 0x5a6fd8, 0x1a1440), amount: 0.65 },
  'effect-ink':       { style: 'void',      palette: pal(0x9aa0ad, 0x2a2c33, 0x07070a, 0x000000), amount: 0.7 },
  'effect-stillness': { style: 'void',      palette: pal(0xffffff, 0xd8dde8, 0x8a90a0, 0x1a1c24), amount: 0.6 },
};

const tr = (core: number, body: number, deep: number, ink: number, streak = 1, hot = 1): TrailLook => ({
  core: new THREE.Color(core),
  body: new THREE.Color(body),
  deep: new THREE.Color(deep),
  ink: new THREE.Color(ink),
  streak,
  hot,
});

// prettier-ignore
export const TRAIL_LOOKS: Record<string, TrailLook> = {
  'trail-chalk':      tr(0xffffff, 0xeeeae0, 0xb8b4aa, 0x2a2a2a, 1.6, 0.3),
  'trail-gilt':       tr(0xfff6d0, 0xffc94d, 0xa8741c, 0x2a1a06, 0.6, 1.2),
  'trail-ink':        tr(0x5a5f6e, 0x15161c, 0x050507, 0x000000, 1.8, 0.2),
  'trail-heat':       tr(0xfff0c2, 0xff7a2a, 0xa02a10, 0x2a0c06, 0.8, 1.8),
  'trail-ribbon':     tr(0xffe6f2, 0xff6fae, 0x9a2a5a, 0x2a0a18, 0.2, 0.8),
  'trail-shards':     tr(0xffffff, 0x8fd3ff, 0x5a6fd8, 0x10183a, 2.2, 1.0),
  'trail-afterimage': tr(0xffffff, 0xc9d0e4, 0x6a7290, 0x14182a, 0.4, 0.6),
  'trail-woven':      tr(0xffffff, 0x9fe86a, 0xff5aa8, 0x1a1030, 1.2, 1.1),
};

export const effectLook = (id: string | null | undefined): EffectLook | null =>
  (id && EFFECT_LOOKS[id]) || null;
export const trailLook = (id: string | null | undefined): TrailLook | null => (id && TRAIL_LOOKS[id]) || null;

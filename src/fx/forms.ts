/**
 * Sword-form palettes for the effects layer: the colours of `character/SwordForms.ts` as ready
 * THREE colours, so the trail, the aura, the hit burst and the pickup all draw a form in the same
 * four tones the blade itself wears. The plain blade (`base`) wears the run's accent.
 */
import * as THREE from 'three';
import { SWORD_FORM_LOOKS } from '../character/SwordForms';
import type { SwordForm } from '../core/presentation';

export type FormName = Exclude<SwordForm, 'base'>;

export interface FormPalette {
  /** Hot core (near white), saturated body, deep shade, and the ink of its outlines and smoke. */
  core: THREE.Color;
  body: THREE.Color;
  deep: THREE.Color;
  ink: THREE.Color;
  hex: { core: number; body: number; deep: number; ink: number };
}

const make = (hex: FormPalette['hex']): FormPalette => ({
  core: new THREE.Color(hex.core),
  body: new THREE.Color(hex.body),
  deep: new THREE.Color(hex.deep),
  ink: new THREE.Color(hex.ink),
  hex,
});

export const FORM_NAMES: readonly FormName[] = ['inferno', 'void', 'lightning', 'frost', 'celestial'];

const of = (f: FormName) => {
  const l = SWORD_FORM_LOOKS[f];
  return make({ core: l.core, body: l.body, deep: l.deep, ink: l.ink });
};

export const FORM_PALETTES: Record<FormName, FormPalette> = {
  inferno: of('inferno'),
  void: of('void'),
  lightning: of('lightning'),
  frost: of('frost'),
  celestial: of('celestial'),
};

const base: FormPalette = make({ core: 0xffffff, body: 0xff9a3c, deep: 0x7a4a1c, ink: 0x0b0d14 });

/** A form's palette; for the plain blade, one built from the run's accent (a shared object: copy to keep). */
export function paletteOf(form: SwordForm, accent: THREE.Color): FormPalette {
  if (form !== 'base') return FORM_PALETTES[form];
  base.body.copy(accent);
  base.deep.copy(accent).multiplyScalar(0.45);
  return base;
}

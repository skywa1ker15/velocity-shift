/**
 * The sword's forms: one palette per form, shared by the blade itself (character layer), its slash
 * and impact effects (effects layer) and anything else that should read as "that form".
 *
 * Owner: character & sword. Fields may be added; names and existing fields stay, because the
 * effects layer reads them.
 */
import type { SwordForm } from '../core/presentation';

export interface SwordFormLook {
  name: string;
  /** Hot core (near white), saturated body, deep shade, and the ink used for outlines and smoke. */
  core: number;
  body: number;
  deep: number;
  ink: number;
}

/** `base` has no colours of its own: it wears the run's accent colour. */
export const SWORD_FORM_LOOKS: Record<Exclude<SwordForm, 'base'>, SwordFormLook> = {
  inferno: { name: 'Inferno', core: 0xfff1b0, body: 0xff7a3d, deep: 0xb3200f, ink: 0x2a0a05 },
  void: { name: 'Void', core: 0xe9d5ff, body: 0xb98cff, deep: 0x4a1d8f, ink: 0x0b0314 },
  lightning: { name: 'Lightning', core: 0xffffff, body: 0x7ff3ff, deep: 0x1f6fd6, ink: 0x06142a },
  frost: { name: 'Frost', core: 0xffffff, body: 0xa8e6ff, deep: 0x3f8fc4, ink: 0x0a1c2a },
  celestial: { name: 'Celestial', core: 0xfffbe6, body: 0xffd76a, deep: 0xd99a1e, ink: 0x2a1c05 },
};

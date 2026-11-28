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
  /** The blade itself (character layer): the flat of the blade, its bevel, and the guard metal. */
  steel: number;
  edge: number;
  metal: number;
}

/** `base` has no colours of its own: it wears the run's accent colour. */
export const SWORD_FORM_LOOKS: Record<Exclude<SwordForm, 'base'>, SwordFormLook> = {
  inferno: {
    name: 'Inferno',
    core: 0xfff1b0,
    body: 0xff7a3d,
    deep: 0xb3200f,
    ink: 0x2a0a05,
    steel: 0x4a1b14,
    edge: 0xffd28a,
    metal: 0x2a1512,
  },
  void: {
    name: 'Void',
    core: 0xe9d5ff,
    body: 0xb98cff,
    deep: 0x4a1d8f,
    ink: 0x0b0314,
    steel: 0x241046,
    edge: 0xd9bcff,
    metal: 0x150a26,
  },
  lightning: {
    name: 'Lightning',
    core: 0xffffff,
    body: 0x7ff3ff,
    deep: 0x1f6fd6,
    ink: 0x06142a,
    steel: 0xbfeaff,
    edge: 0xffffff,
    metal: 0x16345e,
  },
  frost: {
    name: 'Frost',
    core: 0xffffff,
    body: 0xa8e6ff,
    deep: 0x3f8fc4,
    ink: 0x0a1c2a,
    steel: 0x8fd4f2,
    edge: 0xf2fbff,
    metal: 0x2f6f9c,
  },
  celestial: {
    name: 'Celestial',
    core: 0xfffbe6,
    body: 0xffd76a,
    deep: 0xd99a1e,
    ink: 0x2a1c05,
    steel: 0xfff4d2,
    edge: 0xffe08a,
    metal: 0xc98f1c,
  },
};

/**
 * How long the blade takes to change from one form to another (seconds), and the point in that
 * animation (0..1) at which the old shape has folded away and the new one starts to unfold.
 */
export const TRANSFORM_SECONDS = 0.5;
export const TRANSFORM_SWAP = 0.5;

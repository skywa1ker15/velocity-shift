/**
 * Slash profiles: the shape each attack draws, and how it scales with the attack's strength.
 *
 * Pure data and arithmetic (no three.js, no DOM), so the rules can be unit-tested:
 *  - horizontal: a wide sweeping arc, fat in the middle;
 *  - vertical:   a narrow descending cut with a hot edge;
 *  - diagonal:   a wedge that starts heavy and thins out;
 *  - running:    a long draw-cut that starts before the blade and runs on after it;
 *  - aerial:     a circular sweep that closes round the view.
 * Strength 1 is clean and quick; 2 is larger, with one echo and a brighter edge; 3 is the largest,
 * with two echoes, and carries the sword form's full treatment.
 */
import type { Strength, SwordForm } from '../core/presentation';

/** The five attacks, in the order of `Slash` in gameplay/Sword.ts. */
export const SLASH_KINDS = ['horizontal', 'vertical', 'diagonal', 'running', 'aerial'] as const;
export type SlashKind = (typeof SLASH_KINDS)[number];

export interface SlashProfile {
  /** Thickness at the belly, as a multiple of the base stroke width. */
  width: number;
  /** Where the belly sits along the stroke (0 start .. 1 end), and how sharply it tapers. */
  belly: number;
  taper: number;
  /** How far the stroke runs outside the cutting window, as a share of it: before and after. */
  lead: number;
  follow: number;
  /** How far out the tip is drawn, relative to the blade. */
  reach: number;
  /** Turns of a circle the stroke closes into round the view's centre (0: it follows the blade). */
  ring: number;
  /** How hot the cutting edge burns and how broken the dry-brush body is (0..1 each). */
  hot: number;
  streak: number;
}

export const SLASH_PROFILES: Record<SlashKind, SlashProfile> = {
  horizontal: {
    width: 1.15,
    belly: 0.5,
    taper: 0.55,
    lead: 0.12,
    follow: 0.3,
    reach: 1.1,
    ring: 0,
    hot: 0.4,
    streak: 0.7,
  },
  vertical: {
    width: 0.5,
    belly: 0.36,
    taper: 1.3,
    lead: 0.1,
    follow: 0.38,
    reach: 1.16,
    ring: 0,
    hot: 1,
    streak: 0.25,
  },
  diagonal: {
    width: 0.85,
    belly: 0.32,
    taper: 0.85,
    lead: 0.12,
    follow: 0.3,
    reach: 1.1,
    ring: 0,
    hot: 0.6,
    streak: 0.6,
  },
  running: {
    width: 0.95,
    belly: 0.62,
    taper: 0.5,
    lead: 0.34,
    follow: 0.6,
    reach: 1.3,
    ring: 0,
    hot: 1,
    streak: 1,
  },
  aerial: {
    width: 0.55,
    belly: 0.5,
    taper: 0.4,
    lead: 0.1,
    follow: 0.3,
    reach: 1.1,
    ring: 0.86,
    hot: 0.6,
    streak: 0.5,
  },
};

// fangs: the Twin Fangs' trail, one per cut and one per hand: lighter than any sword stroke (thin,
// short, quick to fade), a sharp belly early in the cut and a long thin tail.
export const FANG_PROFILE: SlashProfile = {
  width: 0.42,
  belly: 0.38,
  taper: 0.9,
  lead: 0.1,
  follow: 0.45,
  reach: 0.62,
  ring: 0,
  hot: 0.7,
  streak: 0.35,
};
/** fangs: seconds a Fangs trail lingers after its cut (a light sword stroke lingers 0.22). */
export const FANG_LINGER = 0.14;

/** What one swing draws: the profile scaled by strength, reach and form. */
export interface SlashShape {
  profile: SlashProfile;
  /** Overall size (stroke length and width together). */
  scale: number;
  /** Stroke thickness on top of `scale`. */
  width: number;
  /** Echo strokes drawn after the main one (0, 1 or 2). */
  echoes: number;
  /** Seconds between the main stroke and each echo. */
  echoDelay: number;
  /** Edge heat (0..2): how much of the stroke burns white. */
  edge: number;
  /** Seconds the stroke lingers after the swing before it has faded. */
  linger: number;
  /** How fast the stroke's body thins out behind the blade (smaller holds longer). */
  tail: number;
  /** Form treatment in the trail shader: 0 none (the run's accent), 1 inferno .. 5 celestial. */
  form: number;
}

export const FORM_INDEX: Record<SwordForm, number> = {
  base: 0,
  inferno: 1,
  void: 2,
  lightning: 3,
  frost: 4,
  celestial: 5,
};

const SCALE = [0, 0.92, 1.2, 1.42];
const WIDTH = [0, 0.9, 1.08, 1.15];
const LINGER = [0, 0.22, 0.3, 0.4];
const TAIL = [0, 1.9, 1.25, 0.95];

/**
 * The stroke for one swing. `reachAdd` is the extra reach in metres from abilities (the arc is
 * drawn as far as the blade cuts); a special swing in the Lightning form is the long Energy Blade.
 */
export function slashShape(kind: number, strength: Strength, form: SwordForm, reachAdd = 0): SlashShape {
  const profile = SLASH_PROFILES[SLASH_KINDS[kind] ?? 'horizontal'];
  const reach = 1 + Math.min(0.7, Math.max(0, reachAdd) * 0.22);
  const long = strength === 3 && form === 'lightning' ? 1.75 / SCALE[3] : 1;
  return {
    profile,
    scale: SCALE[strength] * Math.max(reach, long),
    width: WIDTH[strength],
    echoes: strength - 1,
    echoDelay: strength === 3 ? 0.035 : 0.045,
    edge: Math.min(2, profile.hot + (strength - 1) * 0.5),
    linger: LINGER[strength],
    tail: TAIL[strength],
    form: FORM_INDEX[form],
  };
}

/** The exponent that moves the belly of sin(pi * u^e) to `belly` (0.5 leaves it in the middle). */
export function bellyExponent(belly: number) {
  const b = Math.min(0.9, Math.max(0.1, belly));
  return Math.log(0.5) / Math.log(b);
}

/** Stroke thickness envelope along the stroke (0..1): 0 at both points, 1 at the belly. */
export function envelope(u: number, p: SlashProfile) {
  const x = Math.min(1, Math.max(0, u));
  return Math.pow(Math.sin(Math.PI * Math.pow(x, bellyExponent(p.belly))), p.taper);
}

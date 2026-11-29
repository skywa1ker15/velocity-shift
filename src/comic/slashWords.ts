/**
 * Slash lettering vocabulary: the sound words that appear with sword attacks.
 *
 * Original onomatopoeia written for this game, grouped by what the blade did: a swing through air
 * (by strength), a blow on something (by what it was made of, or a guardian), and the sword forms'
 * own voices for special attacks. Light words are short and plain, heavy ones carry an
 * exclamation mark, and form words say what the form is. No character catchphrases or signature
 * sounds from any franchise.
 */
import type { BreakMat, Strength, SwordForm, TargetRole } from '../core/presentation';

/** How a slash word is animated: a light flick, a heavy cut-in, a special slammed down on a burst. */
export type LetterTreatment = 'swish' | 'cleave' | 'slam';

export interface SlashWordRequest {
  /** A swing that met nothing, or a blow that landed. */
  kind: 'swing' | 'hit';
  strength: Strength;
  form: SwordForm;
  mat?: BreakMat;
  role?: TargetRole;
  // fangs: optional. Another weapon's own voice (absent: the sword). For the Fangs, `glance`
  // asks for the ring of a blade turned aside by a shield, armour, stone or metal.
  weapon?: 'fangs';
  glance?: boolean;
}

export interface SlashLetter {
  /** Shares the comic director's sequence, so a bigger moment can replace it by number. */
  seq: number;
  tick: number;
  word: string;
  /** 1 light, 2 heavy, 3 special: size, weight and treatment follow it. */
  tier: Strength;
  form: SwordForm;
  treatment: LetterTreatment;
  kind: 'swing' | 'hit';
  /** The callout or letter still on screen that this one replaces. */
  replaces?: number;
}

export const TREATMENT: Record<Strength, LetterTreatment> = { 1: 'swish', 2: 'cleave', 3: 'slam' };

/** A swing through air. */
export const SWING_WORDS: Record<1 | 2, readonly string[]> = {
  1: ['FWIP', 'SWISH', 'SHFF', 'WHIP', 'FFT', 'SWIP'],
  2: ['WHOOSH!', 'VWIP!', 'FWOOSH!', 'SHWAA!', 'WHUM!'],
};

/** A blow landing, by what was hit. */
export const HIT_WORDS: Record<BreakMat | 'guardian', Record<1 | 2, readonly string[]>> = {
  wood: { 1: ['TOK', 'THWAK', 'CHOK', 'SNAP'], 2: ['KRAK!', 'SPLINTER!', 'THWOK!', 'KA-CHOK!'] },
  stone: { 1: ['CHNK', 'TCHAK', 'KLAK', 'GRIT'], 2: ['KRUNCH!', 'GRAKK!', 'KRA-KOOM!', 'RUBBLE!'] },
  metal: { 1: ['TING', 'KLANG', 'SHNG', 'TANG'], 2: ['KLANNG!', 'SKREE!', 'CLASH!', 'SHEAR!'] },
  glass: { 1: ['TINK', 'KSSH', 'PLINK', 'TSS'], 2: ['KRSSH!', 'SHATTER!', 'KSSHAA!', 'SPRAY!'] },
  energy: { 1: ['ZMM', 'BZT', 'VMM', 'FZZ'], 2: ['VZAAM!', 'ZWORP!', 'BZZAK!', 'SURGE!'] },
  guardian: { 1: ['SHNK', 'SLIT', 'SHKT', 'TSAK'], 2: ['SLASH!', 'CLEAVE!', 'SHRAKK!', 'SUNDER!'] },
};

/**
 * The sword forms. `special` is what a power-up swing says (large, with a burst behind it);
 * `plain` is the form's quieter voice on ordinary swings of an equipped form.
 */
export const FORM_WORDS: Record<
  Exclude<SwordForm, 'base'>,
  { special: readonly string[]; plain: readonly string[] }
> = {
  inferno: {
    special: ['FWOOM!', 'SEAR!', 'KA-FLAAM!', 'SCORCH!', 'BLAZE!'],
    plain: ['HSST', 'FWUF', 'CRKL'],
  },
  void: {
    special: ['VWORP!', 'NNNULL!', 'UNMAKE!', 'VOOOM!', 'RIFT!'],
    plain: ['VMP', 'HUSH', 'NNG'],
  },
  lightning: {
    special: ['ZZAKK!', 'KRA-ZAP!', 'ZAP!', 'THUNDR!', 'BZZAAT!'],
    plain: ['ZT', 'BZZ', 'TZAK'],
  },
  frost: {
    special: ['KRISSS!', 'SHIVER!', 'FREEZE!', 'KSSHHK!', 'RIME!'],
    plain: ['TSSK', 'KRIK', 'FSST'],
  },
  celestial: {
    special: ['SHIIING!', 'RADIANT!', 'HALO!', 'AURUM!', 'DAWN!'],
    plain: ['TIIN', 'SHING', 'GLINT'],
  },
};

// fangs: the Twin Fangs' words: quick paired bites in the air, short sharp nicks on a hit, a hard
// cross on the Crossfall, and the thin ring of a glance.
export const FANG_WORDS = {
  swing: ['SHK-SHK', 'FWIT', 'TSIK', 'SNIK', 'FT-FT', 'SWIK'],
  hit: ['NIK', 'TCHK', 'SKT', 'SHIK', 'KTT'],
  /** The Crossfall (heavy: they exclaim). */
  cross: ['CROSSFALL!', 'X-SHUNK!', 'KRISS!', 'SHAKK!'],
  glance: ['TING', 'PLINK', 'TINK', 'SKREE'],
} as const;

/** A special swing with no form (never reached in play: specials come from sword power-ups). */
const PLAIN_SPECIAL = ['SLASH!', 'SHRAAAK!', 'KA-SHING!'];

/** The words a request may draw from, in order of preference. */
export function slashPool(r: SlashWordRequest): readonly string[] {
  // fangs: the Twin Fangs speak for themselves (a power-up's special voice is still the form's)
  if (r.weapon === 'fangs' && r.strength !== 3) {
    if (r.glance) return FANG_WORDS.glance;
    if (r.strength === 2) return FANG_WORDS.cross;
    return r.kind === 'hit' ? FANG_WORDS.hit : FANG_WORDS.swing;
  }
  if (r.strength === 3) return r.form === 'base' ? PLAIN_SPECIAL : FORM_WORDS[r.form].special;
  const tier = r.strength as 1 | 2;
  const plain =
    r.kind === 'hit'
      ? HIT_WORDS[r.role === 'guardian' ? 'guardian' : (r.mat ?? 'stone')][tier]
      : SWING_WORDS[tier];
  // an equipped form colours ordinary light swings with its own voice
  if (r.form !== 'base' && tier === 1) return [...FORM_WORDS[r.form].plain, ...plain];
  return plain;
}

/** Every slash word there is (tests: originality, no repeats across lists that would read as one). */
export function allSlashWords(): string[] {
  const out: string[] = [...SWING_WORDS[1], ...SWING_WORDS[2], ...PLAIN_SPECIAL];
  for (const m of Object.values(HIT_WORDS)) out.push(...m[1], ...m[2]);
  for (const f of Object.values(FORM_WORDS)) out.push(...f.special, ...f.plain);
  for (const l of Object.values(FANG_WORDS)) out.push(...l); // fangs:
  return out;
}

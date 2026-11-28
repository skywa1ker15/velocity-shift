/**
 * The comic lettering vocabulary: original sound words and callouts, by category and intensity.
 *
 * Tier 1 is a small aside, tier 2 a clear reaction, tier 3 a big moment, tier 4 a page-stopper.
 * Words are generic onomatopoeia and exclamations written for this game; no character catchphrases
 * or signature sounds from any franchise.
 */
export type ComicCategory = 'jump' | 'speed' | 'smash' | 'slash' | 'trick' | 'cascade' | 'land';
export type Tier = 1 | 2 | 3 | 4;

export const WORDS: Record<ComicCategory, Record<Tier, readonly string[]>> = {
  jump: {
    1: ['HOP!', 'SPRING!', 'BOING!'],
    2: ['SOARING!', 'AIRBORNE!', 'LIFT-OFF!'],
    3: ['WOW!', 'SKY HIGH!', 'FLYING!'],
    4: ['INSANE!', 'ORBITAL!', 'STRATOSPHERE!'],
  },
  speed: {
    1: ['ZIP!', 'ZING!'],
    2: ['ZOOM!', 'VROOM!', 'ZWOOP!'],
    3: ['WHOOSH!', 'BLAZING!', 'FWOOOM!'],
    4: ['LIGHTSPEED!', 'SUPERSONIC!', 'VELOCITY!'],
  },
  smash: {
    1: ['KRAK!', 'THUD!', 'POK!'],
    2: ['SMASH!', 'CRUNCH!', 'BASH!'],
    3: ['CRASH!', 'KA-BLAM!', 'WRECKED!'],
    4: ['DEMOLITION!', 'KA-BOOOM!', 'TOTAL CHAOS!'],
  },
  slash: {
    1: ['SHNK!', 'SWISH!', 'TSING!'],
    2: ['SLASH!', 'SLICE!', 'SHING!'],
    3: ['BAM!', 'CLEAVE!', 'SHRAAAK!'],
    4: ['PERFECT!', 'FLAWLESS!', 'RIBBONS!'],
  },
  trick: {
    1: ['NICE!', 'SMOOTH!', 'CLEAN!'],
    2: ['SICK!', 'SLICK!', 'STYLISH!'],
    3: ['UNREAL!', 'WICKED!', 'NO WAY!'],
    4: ['LEGENDARY!', 'MASTERFUL!', 'OFF THE CHARTS!'],
  },
  cascade: {
    1: ['CLATTER!', 'TUMBLE!'],
    2: ['TIMBER!', 'DOMINOES!', 'KER-RASH!'],
    3: ['KRA-KA-KRASH!', 'AVALANCHE!', 'BRING IT DOWN!'],
    4: ['CATACLYSM!', 'ALL OF IT!', 'KA-THRA-BOOM!'],
  },
  land: {
    1: ['THMP!', 'TOK!'],
    2: ['THOOM!', 'WHUMP!', 'KRUNCH!'],
    3: ['KA-THOOM!', 'IMPACT!', 'BOOM!'],
    4: ['METEOR!', 'EARTHSHAKER!', 'SHOCKWAVE!'],
  },
};

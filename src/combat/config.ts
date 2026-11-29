/**
 * Combat tuning: Integrity, difficulty and the rules every enemy shares (metres, seconds).
 * Per-kind numbers live with each kind (combat/kinds/*).
 */
import type { Difficulty } from '../campaign/contract';

/** Integrity pips (docs/campaign/07). */
export const INTEGRITY_MAX = 5;

/** No attack is ever telegraphed for less than this, on any difficulty. */
export const MIN_TELL = 0.4;

export interface DifficultyTuning {
  /** Multiplies every wind-up (the result is never below MIN_TELL). */
  tell: number;
  /** Multiplies the pause an enemy takes between its attacks. */
  cooldown: number;
  /** Pips a normal and a heavy hit cost. */
  light: number;
  heavy: number;
  /** Seconds without damage before one pip returns. */
  regenDelay: number;
  /** Seconds of invulnerability after a hit. */
  invuln: number;
  /** Seconds between two enemies being allowed to start an attack. */
  tokenGap: number;
  // wiring: how far ahead an attack is aimed at a moving runner (0: at where they are; 1: at where
  // they will be if they keep going), and how hard a rush still bends toward them (rad/s).
  lead: number;
  home: number;
  // ch1-polish: how hard a group presses. `melee`: how many enemies may attack in melee at once
  // (never more than TOKENS.melee). `engage`: multiplies the wait between an enemy closing in and
  // its first attack. `recover`: multiplies the pause after each attack (the runner's opening).
  melee: number;
  engage: number;
  recover: number;
  /**
   * ch1-polish: how fast a rush is delivered (its speed times this, its time divided by it: the
   * same ground covered, sooner). The wind-up, the warning, is not touched. Bosses keep their own.
   */
  rush: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyTuning> = {
  story: {
    tell: 1.4,
    cooldown: 1.5,
    light: 1,
    heavy: 1,
    regenDelay: 3,
    invuln: 1.2,
    tokenGap: 0.7,
    lead: 0.5,
    home: 0.4,
    melee: 1,
    engage: 1.4,
    recover: 1.2,
    rush: 0.85,
  },
  // progression: Standard pressed harder (playtest note: small fights were too easy). Wind-ups,
  // their markers, rush speeds and Integrity's rules are unchanged, so every attack reads and is
  // dodged exactly as before, and so is the opening after each attack; enemies commit sooner after
  // closing in, and a second attacker may start a little sooner after the first. The rest of the
  // difficulty comes from the encounters themselves (levels/campaign/encounters.ts).
  standard: {
    tell: 1,
    cooldown: 0.7,
    light: 1,
    heavy: 2,
    regenDelay: 5,
    invuln: 0.8,
    tokenGap: 0.18,
    lead: 1,
    home: 0.9,
    melee: 2,
    engage: 0.75,
    recover: 1,
    rush: 1,
  },
  hard: {
    tell: 0.8,
    cooldown: 0.7,
    light: 1,
    heavy: 3,
    regenDelay: 5,
    invuln: 0.6,
    tokenGap: 0.16,
    lead: 1,
    home: 1.3,
    melee: 2,
    engage: 0.5,
    recover: 0.85,
    rush: 1.4,
  },
};

/** Fairness: how many enemies may be winding up or delivering an attack at once. */
export const TOKENS = { melee: 2, ranged: 1 } as const;
export type TokenKind = keyof typeof TOKENS;

/** Enemies that think at once; the rest hold and wait their turn (docs/campaign/07, Budget). */
export const THINK_BUDGET = 8;

/** A defeated enemy stays published this long (phase 'dead') so its break-apart can play. */
export const CORPSE_TIME = 2.5;

/** Leash: the runner this far from a fight's floors (flat, or in height) for LEASH_TIME: enemies go home. */
export const LEASH = 14;
export const LEASH_HEIGHT = 9;
export const LEASH_TIME = 3;

/** Senses are sampled this often per enemy (ticks), staggered by id. */
export const SENSE_EVERY = 6;
/** The runner is heard only while moving at least this fast, or swinging. */
export const NOISE_SPEED = 4;

/** Blow weights against poise, and knockback speeds (m/s, divided by the kind's mass). */
export const IMPACT = { light: 1, heavy: 2 } as const;
// wiring: poise. After a stagger an enemy cannot be staggered again for STAGGER_GUARD seconds
// (blows still hurt it), and staggers that come close together get shorter, so a fast blade
// cannot hold an enemy in place for ever.
export const STAGGER_GUARD = 0.85;
export const STAGGER_FADE = 0.6;
/** The lead an attack may take on a moving runner: at most this far ahead, this far off the direct line. */
export const LEAD_MAX = 5;
export const LEAD_ANGLE = 1.0;
export const KNOCK = { light: 1.5, heavy: 6 } as const;
export const POISE_DECAY = 1;

/** The sword's damage (docs/campaign/07: a Stalker takes two light hits). */
export const EDGE_DAMAGE = { light: 1, heavy: 2 } as const;

/** Weapon switch (docs/campaign/04): a quarter of a second, never in the middle of a swing. */
export const SWITCH_TIME = 0.25;

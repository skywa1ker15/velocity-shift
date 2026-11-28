/**
 * The comic director: decides when a moment deserves comic lettering, how loud, and what it says.
 *
 * It scores what the runner does (jump distance and airtime, sustained speed, destruction in a
 * short window, sword combos, chains of different moves, prop cascades, hard landings), maps each
 * score onto four tiers (an aside, a reaction, a big moment, a page-stopper) and lets an event
 * through only when it is fresh:
 *
 *  - every category has a cooldown after it speaks;
 *  - fatigue: a category that keeps speaking needs ever bigger moments (its minimum tier rises
 *    with each callout and falls back as time passes), so the same small action is not praised
 *    over and over, and players are pushed toward bigger moves;
 *  - a global gap between callouts, which only a higher tier may break (it replaces the last);
 *  - the same word never comes back within the last several callouts.
 *
 * Slash lettering (the words that appear with sword attacks, see slashWords.ts) is governed here
 * too, through `slashWord()`: it shares the global gap, the word memory and the sequence numbers,
 * and it knows how long the last callout stays on screen, so a slash word and a callout never
 * stack. Whichever is bigger replaces the other; equal or smaller waits. Not every slash is
 * lettered: light swings speak only now and then.
 *
 * Pure and deterministic: time is the simulation tick, the word choice comes from a seeded rng,
 * and it never touches rendering. Presentation (ComicLayer) and other effects (impact frames,
 * hit-stop, in-world sprites, owned by the VFX side) subscribe to its `comic` event.
 */
import { makeRng } from '../core/math';
import { Emitter } from '../core/events';
import { WORDS, type ComicCategory, type Tier } from './words';
import { slashPool, TREATMENT, type SlashLetter, type SlashWordRequest } from './slashWords';

export type { ComicCategory, Tier } from './words';
export type V3 = [number, number, number];

/** How a callout should be animated (the layer maps it to a treatment). */
export type ComicStyle = 'soar' | 'streak' | 'slam' | 'slice' | 'pop' | 'quake';
/** Ink and colour scheme. */
export type ComicHue = 'hot' | 'cool' | 'acid' | 'ink' | 'pop';

export interface ComicEvent {
  seq: number;
  /** Simulation tick it fired on. */
  tick: number;
  category: ComicCategory;
  tier: Tier;
  word: string;
  /** Small caption under the word (a distance, a combo count). */
  sub?: string;
  /** World point the lettering belongs to (null: a screen-space callout, e.g. speed). */
  anchor: V3 | null;
  /** Direction of the action on screen-relevant ground (xz), for slanting and trails. */
  dir: [number, number];
  style: ComicStyle;
  hue: ComicHue;
  /** Raw score that crossed the threshold (for tuning and tests). */
  score: number;
  /** This one replaced a smaller callout that was still on screen. */
  replaces?: number;
  /** Suggestions for the VFX side: a one-frame impact panel, and a hit-stop length. */
  impactFrame: boolean;
  hitStopMs: number;
}

export interface ComicEvents {
  comic: ComicEvent;
}

/** What the director needs from the runner each tick. */
export interface ComicSample {
  tick: number;
  grounded: boolean;
  /** Horizontal speed (m/s). */
  speed: number;
  pos: V3;
  vel: V3;
  wallRunning: boolean;
  dashing: boolean;
}

export type Move =
  'jump' | 'doubleJump' | 'dash' | 'wallRun' | 'wallJump' | 'slide' | 'vault' | 'airCut' | 'wallCut';

const HZ = 120;

/** Thresholds and governance (seconds, metres, m/s). Exported for tests and tuning. */
export const COMIC_TUNING = {
  /** Long jump score = dist / 7 + air × 0.7 + air tricks × 0.6. */
  jumpTiers: [2.2, 3.0, 4.2, 6.0],
  /** Sustained speed: [m/s, seconds held] for tiers 2..4. */
  speedTiers: [
    [15.5, 0.8],
    [19, 0.6],
    [24, 0.5],
  ] as [number, number][],
  /** Speed must drop under this for this long before it can speak again. */
  speedRearm: [11, 1.5] as [number, number],
  /** Breaks within the window (s): counts for tiers 1..4 (tier 1 only after a quiet spell). */
  smashWindow: 2.5,
  smashTiers: [1, 3, 5, 8],
  smashQuiet: 4,
  /** Sword: score = combo + air 1 + wall 1.5; tiers 1..4. */
  slashTiers: [1, 3, 5, 8],
  /** Trick chain score = distinct moves + 0.35 × all moves; it ends after `chainGap` s of nothing. */
  trickTiers: [3.4, 4.4, 5.6, 7.2],
  chainGap: 1.2,
  /** Cascade pieces for tiers 1..4. */
  cascadeTiers: [2, 3, 5, 8],
  /** Landing speed (m/s) for tiers 2..4. */
  landTiers: [16, 22, 28],
  cooldown: { jump: 2.5, speed: 9, smash: 1.6, slash: 1.4, trick: 3, cascade: 2, land: 4 } as Record<
    ComicCategory,
    number
  >,
  /**
   * Fatigue: +1 per callout that tops the category's last one, +1.5 for one that does not; −1 per
   * `fatigueDecay` s. The minimum tier is 1 + floor(f / fatigueStep).
   */
  fatigueDecay: 12,
  fatigueStep: 1,
  /** Seconds between any two callouts (a higher tier may break it). */
  gap: 0.5,
  /** Words remembered to avoid repeats. */
  wordMemory: 8,
  /** Seconds a callout stays on screen, by tier (the lettering layer uses the same numbers). */
  hold: [0, 0.8, 1.05, 1.4, 1.85],
  /** Slash lettering: seconds on screen and the minimum time between two slash words, by strength. */
  letterHold: [0, 0.5, 0.7, 0.95],
  letterCooldown: [0, 0.8, 0.55, 0.45],
  /**
   * Not every slash is lettered: [n, of] = the first n of every `of` requests speak. A light
   * swing through air speaks one time in three; a special always does.
   */
  letterEvery: {
    swing: [
      [0, 1],
      [1, 3],
      [1, 2],
      [1, 1],
    ],
    hit: [
      [0, 1],
      [2, 3],
      [1, 1],
      [1, 1],
    ],
  } as Record<'swing' | 'hit', [number, number][]>,
};

const STYLE: Record<ComicCategory, ComicStyle> = {
  jump: 'soar',
  speed: 'streak',
  smash: 'slam',
  slash: 'slice',
  trick: 'pop',
  cascade: 'quake',
  land: 'slam',
};
const HUE: Record<ComicCategory, ComicHue> = {
  jump: 'cool',
  speed: 'acid',
  smash: 'hot',
  slash: 'ink',
  trick: 'pop',
  cascade: 'hot',
  land: 'ink',
};

const tierOf = (score: number, th: readonly number[]): Tier | 0 => {
  let t = 0;
  for (let i = 0; i < th.length; i++) if (score >= th[i]) t = i + 1;
  return t as Tier | 0;
};

export class ComicDirector {
  readonly events = new Emitter<ComicEvents>();
  /** Everything emitted, newest last (bounded). */
  readonly history: ComicEvent[] = [];
  /** Slash words that got through, newest last (bounded). */
  readonly letters: SlashLetter[] = [];
  private rng: () => number;
  private seq = 0;
  private tick = 0;
  /** The last thing lettered (a callout or a slash word): its number, tier and time on screen. */
  private last: { seq: number; tier: number } | null = null;
  private lastAt = -1e9;
  private lastUntil = -1e9;
  private lastIsLetter = false;
  private letterAt = -1e9;
  private letterCount = { swing: [0, 0, 0, 0], hit: [0, 0, 0, 0] };
  private cool = new Map<ComicCategory, number>();
  private fatigue = new Map<ComicCategory, { f: number; at: number; tier: number }>();
  private words: string[] = [];
  // jump
  private airborne = false;
  private takeoff: V3 | null = null;
  private takeoffTick = 0;
  private airTricks = 0;
  // speed
  private fastSince: number[] = [-1, -1, -1];
  private speedArmed = true;
  private slowSince = -1;
  private speedTier = 0;
  // smash
  private smashes: number[] = [];
  private smashTierHit = 0;
  private lastSmash = -1e9;
  // trick chain
  private chain: Move[] = [];
  private chainAt = -1e9;
  private chainPos: V3 = [0, 0, 0];

  constructor(seed = 1) {
    this.rng = makeRng((seed ^ 0xc0ffee1) >>> 0);
  }

  private get t() {
    return this.tick / HZ;
  }

  // ----- inputs -----------------------------------------------------------------------------------

  /** Once per simulation tick. */
  sample(s: ComicSample) {
    if (s.tick < this.tick) this.reset();
    this.tick = s.tick;
    const t = this.t;
    // take-off and landing (the land event also calls landed(); whichever comes first counts)
    if (!s.grounded && !s.wallRunning && !this.airborne) {
      this.airborne = true;
      this.takeoff = [...s.pos];
      this.takeoffTick = s.tick;
      this.airTricks = 0;
    } else if (s.grounded && this.airborne) this.finishAir(s.pos);
    // sustained speed (not a dash's burst)
    const T = COMIC_TUNING;
    T.speedTiers.forEach(([v], i) => {
      if (s.speed >= v && !s.dashing) {
        if (this.fastSince[i] < 0) this.fastSince[i] = t;
      } else this.fastSince[i] = -1;
    });
    if (!this.speedArmed) {
      if (s.speed < T.speedRearm[0]) {
        if (this.slowSince < 0) this.slowSince = t;
        else if (t - this.slowSince >= T.speedRearm[1]) {
          this.speedArmed = true;
          this.speedTier = 0;
        }
      } else this.slowSince = -1;
    }
    let st = 0;
    T.speedTiers.forEach(([, hold], i) => {
      if (this.fastSince[i] >= 0 && t - this.fastSince[i] >= hold) st = i + 2;
    });
    if (st > this.speedTier) {
      const dir = flat(s.vel);
      if (this.fire('speed', st as Tier, s.speed, null, dir, `${Math.round(s.speed * 3.6)} KM/H`)) {
        this.speedTier = st;
        this.speedArmed = false;
        this.slowSince = -1;
      }
    }
    // a trick chain ends after a quiet spell on the ground
    if (this.chain.length && s.grounded && t - this.chainAt > T.chainGap) this.endChain();
  }

  /** A movement action happened (from MoveEvents). */
  move(m: Move, pos: V3) {
    const t = this.t;
    if (t - this.chainAt > COMIC_TUNING.chainGap && this.chain.length) this.endChain();
    this.chain.push(m);
    this.chainAt = t;
    this.chainPos = [...pos];
    if (this.airborne && m !== 'slide') this.airTricks++;
  }

  /** The runner landed (MoveEvents.land): `speed` is the impact speed. */
  landed(pos: V3, speed: number) {
    if (this.airborne) this.finishAir(pos);
    const tier = tierOf(speed, COMIC_TUNING.landTiers);
    if (tier) this.fire('land', (tier + 1) as Tier, speed, [pos[0], pos[1] + 0.4, pos[2]], [0, 0]);
  }

  /** Something broke. `combo` is the sword chain (sim combo count); `air` / `wall` how it was cut. */
  broke(b: {
    by: 'sword' | 'body' | 'chain';
    pos: V3;
    combo?: number;
    air?: boolean;
    wall?: boolean;
    dir?: [number, number];
  }) {
    const T = COMIC_TUNING;
    const t = this.t;
    const dir = b.dir ?? [0, 1];
    if (b.by === 'sword') {
      if (b.air) this.move('airCut', b.pos);
      if (b.wall) this.move('wallCut', b.pos);
      const score = (b.combo ?? 1) + (b.air ? 1 : 0) + (b.wall ? 1.5 : 0);
      const tier = tierOf(score, T.slashTiers);
      // a lone plain cut is only an aside when nothing else is going on
      if (tier)
        this.fire(
          'slash',
          tier as Tier,
          score,
          [...b.pos],
          dir,
          (b.combo ?? 1) > 1 ? `x${b.combo}` : undefined,
        );
      return;
    }
    // smashes (body or chain reaction) counted in a rolling window
    this.smashes = this.smashes.filter((s) => t - s <= T.smashWindow);
    if (!this.smashes.length) this.smashTierHit = 0;
    const quiet = t - this.lastSmash >= T.smashQuiet;
    this.smashes.push(t);
    this.lastSmash = t;
    const n = this.smashes.length;
    let tier = tierOf(n, T.smashTiers);
    if (tier === 1 && !quiet) tier = 0;
    if (tier > this.smashTierHit) {
      if (this.fire('smash', tier as Tier, n, [...b.pos], dir, n > 1 ? `${n} DOWN` : undefined))
        this.smashTierHit = tier;
    }
  }

  /** A prop group finished coming apart. */
  cascade(count: number, pos: V3, dir: [number, number]) {
    const tier = tierOf(count, COMIC_TUNING.cascadeTiers);
    if (tier) this.fire('cascade', tier as Tier, count, [...pos], dir, `${count} PIECES`);
  }

  /**
   * A sword attack asks for a word. Returns the lettering if the moment gets through the shared
   * governance (cadence, cooldown, the gap after the last callout, anything bigger still on
   * screen), else null. A word that gets through counts as the last thing said, so callouts obey
   * the gap after it in turn.
   */
  slashWord(r: SlashWordRequest): SlashLetter | null {
    const T = COMIC_TUNING;
    const t = this.t;
    const tier = r.strength;
    // cadence: light attacks are lettered only now and then
    const n = this.letterCount[r.kind][tier]++;
    const [speak, of] = T.letterEvery[r.kind][tier];
    if (n % of >= speak) return null;
    // before the run starts the clock stands still: only the cadence applies, and nothing is timed
    const timed = this.tick > 0;
    // the shared stage: inside the gap, or while the last thing is still up, only something bigger
    let replaces: number | undefined;
    if (timed) {
      if (t - this.letterAt < T.letterCooldown[tier]) return null;
      if (this.last && (t - this.lastAt < T.gap || t < this.lastUntil)) {
        if (tier <= this.last.tier) return null;
        replaces = this.last.seq;
      }
    }
    const letter: SlashLetter = {
      seq: ++this.seq,
      tick: this.tick,
      word: this.pick(slashPool(r)),
      tier,
      form: r.form,
      treatment: TREATMENT[tier],
      kind: r.kind,
    };
    if (replaces !== undefined) letter.replaces = replaces;
    if (timed) {
      this.last = { seq: letter.seq, tier };
      this.lastAt = t;
      this.lastUntil = t + T.letterHold[tier];
      this.lastIsLetter = true;
      this.letterAt = t;
    }
    this.letters.push(letter);
    if (this.letters.length > 32) this.letters.shift();
    return letter;
  }

  reset() {
    this.tick = 0;
    this.last = null;
    this.lastAt = -1e9;
    this.lastUntil = -1e9;
    this.lastIsLetter = false;
    this.letterAt = -1e9;
    this.letterCount = { swing: [0, 0, 0, 0], hit: [0, 0, 0, 0] };
    this.cool.clear();
    this.fatigue.clear();
    this.airborne = false;
    this.takeoff = null;
    this.fastSince = [-1, -1, -1];
    this.speedArmed = true;
    this.speedTier = 0;
    this.smashes = [];
    this.smashTierHit = 0;
    this.lastSmash = -1e9;
    this.chain = [];
    this.chainAt = -1e9;
  }

  // ----- scoring ----------------------------------------------------------------------------------

  private finishAir(pos: V3) {
    this.airborne = false;
    const from = this.takeoff;
    this.takeoff = null;
    if (!from) return;
    const dist = Math.hypot(pos[0] - from[0], pos[2] - from[2]);
    const air = (this.tick - this.takeoffTick) / HZ;
    const score = dist / 7 + air * 0.7 + this.airTricks * 0.6;
    // a long air chain of tricks is the trick chain's moment, not the jump's
    if (this.airTricks >= 3) return;
    const tier = tierOf(score, COMIC_TUNING.jumpTiers);
    if (tier)
      this.fire(
        'jump',
        tier as Tier,
        score,
        [pos[0], pos[1] + 1.6, pos[2]],
        flat([pos[0] - from[0], 0, pos[2] - from[2]]),
        `${Math.round(dist)} M`,
      );
  }

  private endChain() {
    const c = this.chain;
    this.chain = [];
    const distinct = new Set(c).size;
    const score = distinct + 0.35 * c.length;
    const tier = tierOf(score, COMIC_TUNING.trickTiers);
    if (tier)
      this.fire(
        'trick',
        tier as Tier,
        score,
        [this.chainPos[0], this.chainPos[1] + 1.4, this.chainPos[2]],
        [0, 0],
        `${c.length}-MOVE CHAIN`,
      );
  }

  /** Apply the governance rules; emit if the moment gets through. */
  private fire(
    category: ComicCategory,
    tier: Tier,
    score: number,
    anchor: V3 | null,
    dir: [number, number],
    sub?: string,
  ): boolean {
    const T = COMIC_TUNING;
    const t = this.t;
    const fat = this.fatigue.get(category);
    // a cooling category speaks again only to escalate (a burst building up)
    if ((this.cool.get(category) ?? -1e9) > t && (!fat || tier <= fat.tier)) return false;
    // fatigue raises the bar
    const f = fat ? Math.max(0, fat.f - (t - fat.at) / T.fatigueDecay) : 0;
    const minTier = 1 + Math.floor(f / T.fatigueStep);
    if (tier < minTier) return false;
    // the global gap: only something bigger may cut in
    // (a slash word still on screen holds the stage the same way: only a bigger callout cuts in)
    let replaces: number | undefined;
    if (t - this.lastAt < T.gap || (this.lastIsLetter && t < this.lastUntil)) {
      if (!this.last || tier <= this.last.tier) return false;
      replaces = this.last.seq;
    }
    const ev: ComicEvent = {
      seq: ++this.seq,
      tick: this.tick,
      category,
      tier,
      word: this.word(category, tier),
      sub,
      anchor,
      dir,
      style: STYLE[category],
      hue: HUE[category],
      score: Math.round(score * 100) / 100,
      impactFrame: tier >= 3,
      hitStopMs: tier === 4 ? 70 : tier === 3 ? 40 : 0,
    };
    if (replaces !== undefined) ev.replaces = replaces;
    this.cool.set(category, t + T.cooldown[category]);
    this.fatigue.set(category, { f: f + (fat && tier <= fat.tier ? 1.5 : 1), at: t, tier });
    this.last = { seq: ev.seq, tier };
    this.lastAt = t;
    this.lastUntil = t + T.hold[tier];
    this.lastIsLetter = false;
    this.history.push(ev);
    if (this.history.length > 64) this.history.shift();
    this.events.emit('comic', ev);
    return true;
  }

  private word(c: ComicCategory, tier: Tier): string {
    return this.pick(WORDS[c][tier]);
  }

  /** A word from `list` that has not been used lately (callouts and slash words share the memory). */
  private pick(list: readonly string[]): string {
    const fresh = list.filter((w) => !this.words.includes(w));
    // all used lately: the one used longest ago
    const w = fresh.length
      ? fresh[Math.min(fresh.length - 1, Math.floor(this.rng() * fresh.length))]
      : list.reduce((a, b) => (this.words.lastIndexOf(a) <= this.words.lastIndexOf(b) ? a : b));
    this.words.push(w);
    if (this.words.length > COMIC_TUNING.wordMemory) this.words.shift();
    return w;
  }
}

function flat(v: V3): [number, number] {
  const l = Math.hypot(v[0], v[2]);
  return l > 1e-6 ? [v[0] / l, v[2] / l] : [0, 1];
}

/**
 * Who has the middle of the screen in an endless run. One message at a time: of everything that
 * wants it, the most important is shown, and the rest wait for a moment or are dropped.
 *
 *   a fall · danger · the wrong way · choosing a door · a lesson · a title · praise · comic words
 *
 * Falls, the wrong way, doors and lessons are states of the run, so they come back by themselves
 * once something above them has passed. Call-outs (danger, titles, praise) are moments: each is on
 * for its time, may wait a little for its turn, and is then out of date. Comic words never wait:
 * they show only while nobody has the middle.
 *
 * Pure (it is given the time), and presentation only: nothing here reaches the simulation.
 */
export type Tone = 'flow' | 'close' | 'shift' | 'evolve' | 'synergy' | 'rare' | 'fade';

/** From the most important down. */
const ORDER = ['fall', 'danger', 'wrong', 'doors', 'lesson', 'title', 'praise'] as const;
export type Owner = (typeof ORDER)[number];

/** Seconds a call-out is on screen (as long as its animation in hud.css). */
export const CALL_TIME: Record<Tone, number> = {
  shift: 2.4,
  synergy: 2.4,
  fade: 2.2,
  evolve: 1.7,
  rare: 1.5,
  flow: 1.1,
  close: 1.1,
};
/** Seconds a call-out may wait for its turn. */
const WAIT = { danger: 4, title: 3, praise: 1 } as const;
/** Seconds one can be read before another of its own kind takes its place. */
const LEAST = 0.8;

export interface Call {
  tone: Tone;
  /** It says what to do right now, whatever its colours. */
  urgent?: boolean;
}
const kindOf = (c: Call) =>
  c.urgent || c.tone === 'fade' ? 'danger' : c.tone === 'shift' ? 'title' : 'praise';
/** Does `a` come before `b`? */
const before = (a: Owner, b: Owner) => ORDER.indexOf(a) < ORDER.indexOf(b);

/** What the run itself wants to say. */
export interface Scene {
  wrong: boolean;
  doors: boolean;
  lesson: boolean;
}

export class Stage<T extends Call> {
  owner: Owner | null = null;
  /** The call-out showing now. */
  call: T | null = null;
  private age = 0;
  private waiting: T | null = null;
  private waited = 0;
  private fall = 0;

  offer(c: T) {
    // (one waits at a time: the more important, else the newer)
    if (this.waiting && before(kindOf(this.waiting), kindOf(c))) return;
    this.waiting = c;
    this.waited = 0;
  }
  /** The runner fell: the caption has `seconds`, and what was being said is out of date. */
  fell(seconds: number) {
    this.call = this.waiting = null;
    this.fall = seconds;
  }
  clear() {
    this.fell(0);
    this.owner = null;
  }

  step(dt: number, s: Scene) {
    this.fall = Math.max(0, this.fall - dt);
    const state: Owner | null =
      this.fall > 0 ? 'fall' : s.wrong ? 'wrong' : s.doors ? 'doors' : s.lesson ? 'lesson' : null;
    const allowed = (c: T) => !state || before(kindOf(c), state);
    if (this.call && ((this.age += dt) >= CALL_TIME[this.call.tone] || !allowed(this.call))) this.call = null;
    const w = this.waiting;
    if (w) {
      const turn =
        !this.call ||
        before(kindOf(w), kindOf(this.call)) ||
        (kindOf(w) === kindOf(this.call) && this.age >= LEAST);
      if (turn && allowed(w)) {
        this.call = w;
        this.age = 0;
        this.waiting = null;
      } else if ((this.waited += dt) >= WAIT[kindOf(w)]) this.waiting = null;
    }
    this.owner = this.call ? kindOf(this.call) : state;
  }
}

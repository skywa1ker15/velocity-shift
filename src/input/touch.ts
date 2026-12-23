/**
 * What fingers on the glass mean. No DOM and no clock of its own: it is fed touches (by identifier, in
 * CSS pixels and milliseconds) and works out presses, steering and looking. TouchInput.ts feeds it.
 *
 * The screen is two halves. The steering thumb gets a stick that appears where it lands: side to side
 * steers, pulling back brakes, pushing on sprints. Running forward needs no thumb at all. The other
 * thumb drags to look, flicks down to slide and flicks up to dash. A tap on either half jumps, so one
 * thumb is enough. A sideways flick is a fast look and never a dash: a dash always goes the way the
 * runner faces, so it would only add a wild turn to one nobody asked for.
 *
 * A flick acts as soon as the finger has gone far enough, not when it lifts. A tap acts when it lifts,
 * or after HOLD_MS if the finger is still down and has not moved, so a slow press is never a late jump.
 */
import type { Action } from './bindings';

export const TOUCH = {
  /** A still finger is a jump after this long. */
  holdMs: 100,
  /** A finger lifted sooner than this was a tap, if it stayed near where it landed. */
  tapMs: 240,
  /** … this near (px). A thumb rolls as it taps, so it is generous. */
  tapSlop: 20,
  /** Movement below this is a thumb at rest (px). */
  jitter: 8,
  /** A flick: this far (px), mostly up or down, within this time. */
  flick: 26,
  flickMs: 180,
  /** A short flick still counts once the finger has lifted. */
  flickShort: 15,
  /** After a flick the finger must rest this long before it can flick again (it never comes back as the other flick). */
  restMs: 90,
  /** Jump stays held this long after a tap (the whole rise: a tap is always a full jump). */
  jumpHoldMs: 380,
  /** Slide stays held at least this long after a flick, or until the finger lifts. */
  slideHoldMs: 620,
  /** The stick: no effect inside `dead`, all the way over at `full` (px). */
  dead: 7,
  full: 46,
  /** Pulled back this far the runner stops; this far, they back up (and brake hardest in the air). */
  stop: 34,
  back: 62,
  /** Pushed on this far: sprint. */
  sprint: 52,
  /** Where the steering half ends, as a part of the width. */
  split: 0.44,
} as const;

export type TouchPress = 'jump' | 'slide' | 'dash';

export interface TouchSink {
  press(a: TouchPress): void;
  /** Turn the view by this many pixels of drag. */
  look(dx: number, dy: number): void;
}

interface Finger {
  id: number;
  steer: boolean;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
  /** The furthest it has been from where it landed. */
  far: number;
  /** It has jumped, slid or dashed already. */
  used: boolean;
  /** Its slide or jump is held for as long as it stays down. */
  holds: 'jump' | 'slide' | null;
  looking: boolean;
  /** Waiting for the finger to rest after a flick. */
  spent: boolean;
  /** Where it was over the last moments: [t, x, y] …, oldest first. */
  trail: number[];
}

export class TouchGestures {
  /** Steering: right positive, forward positive (1 with no thumb on the stick). */
  steerX = 0;
  steerZ = 1;
  sprint = false;
  /** The steering half is on the right (for left-handed players). */
  swap = false;
  private fingers = new Map<number, Finger>();
  private jumpUntil = -1;
  private slideUntil = -1;
  private t = 0;

  constructor(private sink: TouchSink) {}

  /** The stick to draw, while a thumb is on it. */
  get stick(): { x0: number; y0: number; x: number; y: number } | null {
    for (const f of this.fingers.values()) if (f.steer) return f;
    return null;
  }
  /** A thumb is turning the view. */
  get looking(): boolean {
    for (const f of this.fingers.values()) if (f.looking) return true;
    return false;
  }
  get jumpHeld(): boolean {
    return this.t < this.jumpUntil || this.holding('jump');
  }
  get slideHeld(): boolean {
    return this.t < this.slideUntil || this.holding('slide');
  }
  private holding(a: 'jump' | 'slide') {
    for (const f of this.fingers.values()) if (f.holds === a) return true;
    return false;
  }

  /** A finger lands. `width`: of the screen. */
  down(id: number, x: number, y: number, t: number, width: number) {
    this.step(t);
    const left = x < width * (this.swap ? 1 - TOUCH.split : TOUCH.split);
    let steer = this.swap ? !left : left;
    // (one stick is enough: a second finger on that half may still tap, flick and look)
    if (steer && this.stick) steer = false;
    this.fingers.set(id, {
      id,
      steer,
      x0: x,
      y0: y,
      t0: t,
      x,
      y,
      far: 0,
      used: false,
      holds: null,
      looking: false,
      spent: false,
      trail: [t, x, y],
    });
  }

  move(id: number, x: number, y: number, t: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    const dx = x - f.x,
      dy = y - f.y;
    f.x = x;
    f.y = y;
    f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0));
    // (only now: after a slow frame a whole flick comes as one late move, and is no finger held still)
    this.step(t);
    if (f.steer) {
      this.setStick(f);
      return;
    }
    f.trail.push(t, x, y);
    while (f.trail.length > 3 && t - f.trail[0] > TOUCH.flickMs) f.trail.splice(0, 3);
    if (f.spent && this.rested(f, t)) {
      f.spent = false;
      f.trail = [t, x, y];
    }
    if (!f.spent && this.flicked(f, TOUCH.flick)) return;
    if (f.looking) this.sink.look(dx, f.spent || t - f.t0 < TOUCH.flickMs ? 0 : dy);
    else if (Math.abs(x - f.x0) >= TOUCH.jitter || (f.far >= TOUCH.jitter && t - f.t0 > TOUCH.flickMs)) {
      // sideways it can only be a look: all of it counts, from where the finger landed
      f.looking = true;
      this.sink.look(x - f.x0, 0);
    }
  }

  /** The finger lifts: this is where a quick tap acts. */
  up(id: number, t: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.step(t);
    this.fingers.delete(id);
    if (f.steer) this.centre();
    if (f.used || t - f.t0 > TOUCH.tapMs) return;
    if (!f.steer && this.flicked(f, TOUCH.flickShort)) return;
    if (f.far <= TOUCH.tapSlop) this.jump(t);
  }

  /** The system took the touch away: let go, and do nothing with it. */
  cancel(id: number) {
    const f = this.fingers.get(id);
    this.fingers.delete(id);
    if (f?.steer) this.centre();
  }

  /** Fingers the browser no longer reports were lifted without a word. */
  keep(ids: readonly number[]) {
    for (const id of [...this.fingers.keys()]) if (!ids.includes(id)) this.cancel(id);
  }

  /** Let go of everything. Fingers still on the glass count for nothing until they land again. */
  reset() {
    this.fingers.clear();
    this.jumpUntil = this.slideUntil = -1;
    this.centre();
  }

  /** Time passes: a finger that stays put becomes a jump. */
  step(t: number) {
    this.t = Math.max(this.t, t);
    for (const f of this.fingers.values()) {
      if (f.steer || f.used || f.looking || f.far >= TOUCH.jitter || t - f.t0 < TOUCH.holdMs) continue;
      f.used = true;
      f.holds = 'jump';
      this.jump(t);
    }
  }

  private jump(t: number) {
    // a jump ends a slide, wherever that slide's finger is
    this.slideUntil = -1;
    for (const f of this.fingers.values()) if (f.holds === 'slide') f.holds = null;
    this.jumpUntil = t + TOUCH.jumpHoldMs;
    this.sink.press('jump');
  }

  /** Has it just gone `least` px, mostly up or down? Then that is a slide or a dash. */
  private flicked(f: Finger, least: number): boolean {
    const dx = f.x - f.trail[1],
      dy = f.y - f.trail[2];
    if (Math.abs(dy) < least || Math.abs(dy) < 1.3 * Math.abs(dx)) return false;
    f.used = true;
    f.spent = true;
    if (dy > 0) {
      f.holds = 'slide';
      this.slideUntil = f.trail[f.trail.length - 3] + TOUCH.slideHoldMs;
      this.sink.press('slide');
    } else {
      f.holds = null;
      this.sink.press('dash');
    }
    return true;
  }

  private rested(f: Finger, t: number) {
    const tr = f.trail;
    let far = 0,
      from = t;
    for (let i = tr.length - 3; i >= 0 && t - from < TOUCH.restMs; i -= 3) {
      far = Math.max(far, Math.hypot(tr[i + 1] - f.x, tr[i + 2] - f.y));
      from = tr[i];
    }
    return far < TOUCH.jitter && t - from >= TOUCH.restMs;
  }

  private setStick(f: Finger) {
    // the stick is dragged along by a thumb that goes further than it can lean
    const reach = TOUCH.full + 14;
    if (f.x - f.x0 > reach) f.x0 = f.x - reach;
    else if (f.x0 - f.x > reach) f.x0 = f.x + reach;
    if (f.y - f.y0 > TOUCH.back + 14) f.y0 = f.y - TOUCH.back - 14;
    else if (f.y0 - f.y > TOUCH.sprint + 14) f.y0 = f.y + TOUCH.sprint + 14;
    const dx = f.x - f.x0,
      dy = f.y - f.y0;
    const lean = Math.max(0, Math.abs(dx) - TOUCH.dead) / (TOUCH.full - TOUCH.dead);
    this.steerX = Math.sign(dx) * Math.min(1, lean);
    this.steerZ = dy < TOUCH.stop ? 1 : dy < TOUCH.back ? 0 : -1;
    this.sprint = -dy > TOUCH.sprint;
  }
  private centre() {
    this.steerX = 0;
    this.steerZ = 1;
    this.sprint = false;
  }
}

/** What to do for each action on glass, as a hint shows it (null: there is nothing to do, or no way to). */
export const GESTURES: Partial<Record<Action, string>> = {
  forward: 'Left thumb',
  left: 'Left thumb',
  right: 'Left thumb',
  back: 'Pull back',
  jump: 'Tap',
  slide: 'Swipe down',
  dash: 'Swipe up',
  sprint: 'Push forward',
  attack: 'Sword button',
  sword: 'Sword button',
  surge: 'Surge button',
  pause: 'Pause button',
};
/** The same, with the thumbs swapped if the player has them so. */
export const gestureName = (a: string, swap = false): string | null => {
  const g = GESTURES[a as Action] ?? null;
  return g && swap ? g.replace('Left', 'Right') : g;
};

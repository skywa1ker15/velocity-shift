/**
 * Touch: the browser's touch events, turned into the same latched presses and stick that the keyboard
 * and the gamepad use (InputManager.ts). What a finger means is in touch.ts, the help with steering in
 * assist.ts.
 *
 * It also decides whether glass is what the player is using, which the names of controls follow.
 */
import type { Simulation } from '../gameplay/Simulation';
import type { InputFrame } from '../movement/types';
import { SteerAssist } from './assist';
import type { InputManager } from './InputManager';
import { TouchGestures } from './touch';

/** Radians per pixel of drag at look speed 1: across half a phone is about a third of a turn. */
const LOOK = 0.0058;

export interface TouchHost {
  playing(): boolean;
  /** Touch came into use, or something else did. */
  changed(on: boolean): void;
  /** A finger lifted: the kind of moment in which a browser lets sound start. */
  gesture(): void;
}

export class TouchInput {
  readonly gestures: TouchGestures;
  readonly assistant = new SteerAssist();
  private on = false;

  constructor(
    el: EventTarget,
    private input: InputManager,
    private host: TouchHost,
    private clock: () => number = () => performance.now(),
  ) {
    this.gestures = new TouchGestures({
      press: (a) => input.touchPress(a),
      look: (dx, dy) => {
        const k = LOOK * input.settings.touchLook;
        input.turn(-dx * k, -dy * k * 0.7 * (input.settings.invertY ? -1 : 1));
      },
    });
    const opts = { passive: false } as const;
    el.addEventListener('touchstart', this.onStart as EventListener, opts);
    el.addEventListener('touchmove', this.onMove as EventListener, opts);
    el.addEventListener('touchend', this.onEnd as EventListener, opts);
    el.addEventListener('touchcancel', this.onCancel as EventListener, opts);
    // which device is in use: a finger anywhere, a real mouse (not the clicks made up from taps) or a key
    window.addEventListener('touchstart', () => this.use(true), { capture: true, passive: true });
    window.addEventListener('touchend', () => this.host.gesture(), { capture: true, passive: true });
    for (const k of ['pointerdown', 'pointermove'] as const)
      window.addEventListener(k, (e) => (e as PointerEvent).pointerType === 'mouse' && this.use(false));
    window.addEventListener('keydown', (e) => e.isTrusted && this.use(false));
    window.addEventListener('blur', () => this.release());
  }

  /** Touch is the device in use. */
  get inUse() {
    return this.on;
  }
  use(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    if (!on) this.release();
    this.host.changed(on);
  }

  /** Let go of everything (pause, a call, another window). */
  release() {
    this.gestures.reset();
    this.write();
  }

  /** Once per rendered frame, before the ticks. */
  poll() {
    this.gestures.swap = this.input.settings.touchSwap;
    this.gestures.step(this.clock());
    this.write();
  }

  /** Every tick, on the frame of input just sampled. */
  assist(inp: InputFrame, sim: Simulation, dt: number) {
    if (!this.on) return;
    const turn = this.assistant.step(inp, sim, this.input.settings.touchAssist, this.gestures.looking, dt);
    if (turn) this.input.turn(turn, 0);
  }

  private write() {
    const g = this.gestures,
      t = this.input.touch;
    t.on = this.on;
    t.x = g.steerX;
    t.z = g.steerZ;
    t.sprint = g.sprint;
    t.jump = g.jumpHeld;
    t.slide = g.slideHeld;
  }

  // ----- the browser's events -----------------------------------------------------------------------
  private onStart = (e: TouchEvent) => {
    if (!this.host.playing()) return;
    // (no scrolling, selecting, magnifying or made-up mouse clicks during play)
    if (e.cancelable) e.preventDefault();
    this.use(true);
    this.tidy(e);
    for (const t of Array.from(e.changedTouches))
      this.gestures.down(t.identifier, t.clientX, t.clientY, this.time(e), window.innerWidth);
    this.write();
  };
  private onMove = (e: TouchEvent) => {
    if (!this.host.playing()) return;
    if (e.cancelable) e.preventDefault();
    for (const t of Array.from(e.changedTouches))
      this.gestures.move(t.identifier, t.clientX, t.clientY, this.time(e));
    this.write();
  };
  private onEnd = (e: TouchEvent) => {
    if (this.host.playing() && e.cancelable) e.preventDefault();
    for (const t of Array.from(e.changedTouches)) this.gestures.up(t.identifier, this.time(e));
    this.tidy(e);
    this.write();
  };
  private onCancel = (e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) this.gestures.cancel(t.identifier);
    this.tidy(e);
    this.write();
  };
  /** A system gesture can swallow the end of a touch: whatever is no longer on the glass is let go. */
  private tidy(e: TouchEvent) {
    this.gestures.keep(Array.from(e.touches, (t) => t.identifier));
  }
  /** When it happened, not when a busy page got round to it. */
  private time(e: TouchEvent) {
    const now = this.clock();
    return e.timeStamp > 0 && e.timeStamp <= now && now - e.timeStamp < 1000 ? e.timeStamp : now;
  }
}

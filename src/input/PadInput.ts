/**
 * The gamepad: read once per rendered frame, before the simulation's ticks.
 *
 * In play its buttons go into the InputManager as codes of their own ('Pad0' …), so presses are latched
 * and the hold / toggle modes work exactly as they do for keys. In the menus they move the focus. The
 * rules (dead zone, curve, buttons, timing) are in pad.ts.
 *
 * It also decides which device the player is using, which the button names on screen follow.
 */
import type { Settings } from '../settings/settings';
import type { InputManager } from './InputManager';
import {
  AxisGate,
  bindable,
  buzzFor,
  choosePad,
  deadZone,
  DeviceSwitch,
  PAD,
  padActionOrder,
  PadLook,
  padStyleOf,
  isPressed,
  Repeater,
  stickDir,
  type Buzz,
  type Dir,
  type PadAction,
  type PadStyle,
} from './pad';

/** What the player sees of the pad (in the UI store). */
export interface PadUi {
  /** The pad is the device in use: names on screen are its buttons. */
  on: boolean;
  style: PadStyle;
  /** Not laid out the standard way: names may not match its buttons. */
  odd: boolean;
  /** It was unplugged during a run. */
  lost: boolean;
}

/** What the pad drives outside play. */
export interface PadHost {
  screen(): 'title' | 'menu' | 'play' | 'busy';
  start(): void;
  pause(): void;
  /** Start, in a menu: resume, or begin the run. */
  go(): void;
  move(dir: Dir): void;
  select(): void;
  back(): void;
  tab(step: 1 | -1): void;
  /** Scroll by this many pixels. */
  scroll(px: number): void;
  /** A button with an action of its own on this screen (retry). True if there was one. */
  shortcut(a: PadAction): boolean;
  /** Keep the focus somewhere the player can see. */
  keepFocus(): void;
  /** The device or the pad changed. */
  changed(p: PadUi): void;
}

interface PadState {
  id: string;
  down: boolean[];
  /** Which axes to believe, on a pad that is not laid out the standard way (null: all of them). */
  gates: AxisGate[] | null;
}

export class PadInput {
  /** Index of the pad in use (-1: none). */
  private active = -1;
  private pads = new Map<number, PadState>();
  private device = new DeviceSwitch();
  private look = new PadLook();
  private repeat = new Repeater();
  private dir: Dir | null = null;
  private capture: ((button: number | null) => void) | null = null;
  private ui: PadUi = { on: false, style: 'xbox', odd: false, lost: false };
  private readonly left = { x: 0, y: 0 };
  private readonly right = { x: 0, y: 0 };
  private lastScreen = 'title';
  /** Presses that choose something are ignored for a moment after a run ends. */
  private guard = 0;
  private buzzUntil = 0;
  private buzzForce = 0;

  constructor(
    private input: InputManager,
    private host: PadHost,
  ) {
    const keys = (e: Event) => e.isTrusted && this.used(() => this.device.press('keys', now()));
    window.addEventListener('keydown', (e) => {
      if (this.capture && e.code === 'Escape') this.endCapture(null);
      // (a key still held is not a new press, but it is still in use)
      if (e.repeat) this.used(() => this.device.move('keys', 0, now()));
      else keys(e);
    });
    window.addEventListener('mousedown', keys, true);
    document.addEventListener('mousemove', (e) => {
      const d = Math.abs(e.movementX) + Math.abs(e.movementY);
      if (d > 0) this.used(() => this.device.move('keys', d, now()));
    });
  }

  /** The pad is the device in use. */
  get inUse() {
    return this.device.device === 'pad' && this.active >= 0;
  }
  /** A press before the game had loaded started it: that pad is the device in use. */
  stepIn() {
    const list = read();
    const pad = list.find((p) => p.buttons.some((b) => b.pressed)) ?? list[0];
    if (!pad || this.inUse) return;
    this.state(pad, false);
    this.take(pad);
    this.used(() => this.device.press('pad', now()));
  }
  /** Something else is in use now (a finger on the screen). */
  standDown() {
    this.used(() => this.device.press('keys', now()));
  }
  private get settings(): Settings {
    return this.input.settings;
  }

  private used(note: () => void) {
    note();
    this.report({ on: this.inUse });
  }
  private report(p: Partial<PadUi>) {
    const next = { ...this.ui, ...p };
    if ((Object.keys(next) as (keyof PadUi)[]).every((k) => next[k] === this.ui[k])) return;
    this.ui = next;
    this.host.changed(next);
  }

  // ----- once per rendered frame ----------------------------------------------------------------
  poll(dt: number) {
    const screen = this.host.screen();
    if (screen !== this.lastScreen) {
      if (this.lastScreen === 'play' && screen === 'menu') this.guard = 0.5;
      this.lastScreen = screen;
    }
    this.guard = Math.max(0, this.guard - dt);
    const list = read();
    this.forget(list);

    // every pad's buttons, then whose turn it is
    const pressed = new Map<number, number[]>();
    const seen = list.map((pad) => {
      const st = this.state(pad, screen === 'title');
      const edges: number[] = [];
      const ups: number[] = [];
      pad.buttons.forEach((b, i) => {
        const was = !!st.down[i];
        const is = b.pressed || isPressed(b.value, was);
        if (is === was) return;
        st.down[i] = is;
        (is ? edges : ups).push(i);
      });
      if (pad.index === this.active) for (const i of ups) this.input.padUp(i);
      pressed.set(pad.index, edges);
      st.gates?.forEach((g, i) => g.step(pad.axes[i] ?? 0, dt));
      const push = Math.max(this.push(pad, st, 0), this.push(pad, st, 2));
      return { index: pad.index, pressed: edges.length > 0, busy: push > 0.4 || st.down.includes(true) };
    });
    const turn = choosePad(this.active, seen);
    if (turn !== this.active) this.take(list.find((p) => p.index === turn)!);
    const pad = list.find((p) => p.index === this.active);
    if (!pad) {
      this.input.padStick(0, 0);
      return;
    }
    const me = seen.find((p) => p.index === this.active)!;
    if (me.pressed) this.used(() => this.device.press('pad', now()));
    else if (me.busy) this.used(() => this.device.move('pad', 99, now()));

    const st = this.pads.get(pad.index)!;
    const zone = this.settings.padDeadzone;
    deadZone(axis(pad, st, 0), axis(pad, st, 1), zone, this.left);
    deadZone(axis(pad, st, 2), axis(pad, st, 3), zone, this.right);
    const edges = pressed.get(pad.index)!;
    if (this.capture || this.input.capturing) {
      this.catchButton(edges);
      return;
    }
    if (screen === 'play') this.play(edges, dt);
    else {
      this.input.padStick(0, 0);
      this.look.reset();
      if (screen === 'title') {
        if (edges.length) this.host.start();
      } else if (screen === 'menu') this.menu(edges, st, dt);
    }
  }

  private play(edges: number[], dt: number) {
    if (edges.includes(PAD.start)) {
      this.host.pause();
      return;
    }
    for (const i of edges) this.input.padDown(i);
    this.input.padStick(this.left.x, -this.left.y);
    const s = this.settings;
    this.look.step(this.right.x, this.right.y, dt, s.padLook, s.padInvertY);
    if (this.look.yaw || this.look.pitch) this.input.turn(this.look.yaw, this.look.pitch);
  }

  private menu(edges: number[], st: PadState, dt: number) {
    if (this.inUse) this.host.keepFocus();
    const pad = (['up', 'down', 'left', 'right'] as const).find((d) => st.down[PAD[d]]);
    this.dir = pad ?? stickDir(this.left.x, this.left.y, this.dir);
    const go = this.repeat.step(this.dir, dt);
    if (go) this.host.move(go);
    if (this.right.y) this.host.scroll(this.right.y * 900 * dt);
    for (const i of edges) {
      if (i === PAD.start) this.host.go();
      else if (i === PAD.lb) this.host.tab(-1);
      else if (i === PAD.rb) this.host.tab(1);
      else if (this.guard > 0) continue;
      else if (i === PAD.a) this.host.select();
      else if (i === PAD.b) this.host.back();
      else {
        const a = padActionOrder.find((k) => this.input.padBindings[k].includes(i));
        if (!a || !this.host.shortcut(a)) continue;
      }
      return; // (one thing at a time: the screen may be another one now)
    }
  }

  // ----- pads coming and going --------------------------------------------------------------------
  private state(pad: Gamepad, fresh: boolean): PadState {
    let st = this.pads.get(pad.index);
    if (!st || st.id !== pad.id) {
      // Browsers show a pad only once a button is pressed. On the title that press starts the game;
      // anywhere else it must not choose whatever happens to have the focus.
      st = {
        id: pad.id,
        down: fresh ? [] : pad.buttons.map((b) => b.pressed || isPressed(b.value, false)),
        gates: pad.mapping === 'standard' ? null : pad.axes.map(() => new AxisGate()),
      };
      this.pads.set(pad.index, st);
      this.report({ lost: false });
    }
    return st;
  }

  private take(pad: Gamepad) {
    this.input.releasePad();
    this.active = pad.index;
    this.look.reset();
    this.report({ style: padStyleOf(pad.id), odd: pad.mapping !== 'standard' });
  }

  private forget(list: Gamepad[]) {
    for (const index of [...this.pads.keys()]) {
      if (list.some((p) => p.index === index && p.id === this.pads.get(index)!.id)) continue;
      this.pads.delete(index);
      if (index !== this.active) continue;
      const mine = this.inUse;
      this.active = -1;
      this.input.releasePad();
      this.endCapture(null);
      if (mine) {
        if (this.host.screen() === 'play') {
          this.host.pause();
          this.report({ lost: true });
        }
        this.device.press('keys', now());
      }
      this.report({ on: false });
    }
  }
  /** A run is on again: the message about the lost pad has done its work. */
  clearLost() {
    this.report({ lost: false });
  }

  private push(pad: Gamepad, st: PadState, i: number) {
    return Math.hypot(axis(pad, st, i), axis(pad, st, i + 1));
  }

  // ----- choosing buttons ---------------------------------------------------------------------------
  /** The next button pressed (null: the player thought better of it, with Start or Esc). */
  captureNext(): Promise<number | null> {
    this.endCapture(null);
    return new Promise((resolve) => (this.capture = resolve));
  }
  cancelCapture() {
    this.endCapture(null);
  }
  private endCapture(b: number | null) {
    const c = this.capture;
    this.capture = null;
    c?.(b);
  }
  private catchButton(edges: number[]) {
    if (!edges.length) return;
    // waiting for a key instead: with only a pad in hand, any button is the way out
    if (!this.capture) this.input.cancelCapture(true);
    else if (edges.includes(PAD.start)) this.endCapture(null);
    else if (bindable(edges[0])) this.endCapture(edges[0]);
  }

  // ----- vibration ------------------------------------------------------------------------------------
  /** A short shake, if the player wants one and is playing on the pad. `force`: 0..1. */
  buzz(kind: Buzz, motion: number, force = 1) {
    if (!this.inUse || this.host.screen() !== 'play') return;
    const e = buzzFor(kind, this.settings, motion, force);
    if (!e) return;
    // a weaker shake never cuts a stronger one short
    const t = now(),
      power = Math.max(e.strong, e.weak);
    if (t < this.buzzUntil && power < this.buzzForce) return;
    this.buzzUntil = t + e.ms / 1000 - 0.03;
    this.buzzForce = power;
    const m = this.motor();
    try {
      if (m?.playEffect)
        m.playEffect('dual-rumble', {
          startDelay: 0,
          duration: e.ms,
          strongMagnitude: e.strong,
          weakMagnitude: e.weak,
        })?.catch?.(() => {});
      else m?.pulse?.(power, e.ms)?.catch?.(() => {});
    } catch {
      /* no motors, or the browser will not drive them */
    }
  }
  /** Still at once (pause, the end of a run). */
  still() {
    if (this.buzzUntil <= 0) return;
    this.buzzUntil = 0;
    try {
      const m = this.motor();
      if (m?.reset) m.reset()?.catch?.(() => {});
      else m?.pulse?.(0, 1)?.catch?.(() => {});
    } catch {
      /* as above */
    }
  }
  private motor(): any {
    const pad: any = read().find((p) => p.index === this.active);
    return pad?.vibrationActuator ?? pad?.hapticActuators?.[0];
  }
}

const axis = (pad: Gamepad, st: PadState, i: number) =>
  st.gates && !st.gates[i]?.live ? 0 : (pad.axes[i] ?? 0);

const now = () => performance.now() / 1000;

/** The pads the browser shows (some browsers refuse the call on an unsafe page: then none). */
function read(): Gamepad[] {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
  } catch {
    return [];
  }
}

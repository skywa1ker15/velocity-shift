/**
 * Keyboard + mouse input.
 *
 * - Mouse look is applied the moment the event arrives (per rendered frame, never smoothed).
 * - Actions are sampled once per simulation tick; presses are latched so a tap that starts and
 *   ends between two ticks is never lost.
 * - A gamepad's buttons come in as codes of their own ('Pad0' …) and its sticks add to the keys and
 *   the mouse (PadInput.ts reads it), so everything can be used at once.
 * - Uses Pointer Lock with raw (unadjusted) mouse movement where the browser supports it.
 */
import type { InputFrame } from '../movement/types';
import type { Action, Bindings } from './bindings';
import { usesCtrl } from './bindings';
import { defaultPadBindings, type PadAction, type PadBindings } from './pad';
import type { Settings } from '../settings/settings';

const BASE_SENS = 0.0011; // radians per pixel at sensitivity 1 (≈ 18 cm per full turn at 800 DPI)
const PITCH_LIMIT = (89 * Math.PI) / 180;

export class InputManager {
  yaw = Math.PI;
  pitch = 0;
  /** Gameplay input is only read while enabled (not in menus / paused). */
  enabled = false;
  locked = false;
  /** Play was started from a gamepad, so the pointer is free: a click takes it for the mouse. */
  lockFree = false;
  padBindings: PadBindings = defaultPadBindings;
  onLockChange: (locked: boolean) => void = () => {};
  onAction: (a: Action, down: boolean) => void = () => {};

  private down = new Set<string>();
  private pressed: Record<'jump' | 'dash' | 'slide' | 'attack' | 'sword' | 'surge', boolean> = {
    surge: false,
    jump: false,
    dash: false,
    slide: false,
    attack: false,
    sword: false,
  };
  private sprintLatch = false;
  private slideLatch = false;
  private stick = { x: 0, z: 0 };
  /** What the thumbs hold now, while touch is in use (TouchInput.ts writes it). */
  readonly touch = { on: false, x: 0, z: 1, sprint: false, jump: false, slide: false };
  private capture: ((code: string) => void) | null = null;
  private frame: InputFrame = {
    moveX: 0,
    moveZ: 0,
    yaw: 0,
    pitch: 0,
    jumpHeld: false,
    jumpPressed: false,
    sprint: false,
    burst: false,
    slideHeld: false,
    slidePressed: false,
    dashPressed: false,
    attackPressed: false,
    swordPressed: false,
    surgePressed: false,
  };

  constructor(
    private el: HTMLElement,
    public bindings: Bindings,
    public settings: Settings,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLock);
    document.addEventListener('pointerlockerror', this.onLock);
    window.addEventListener('blur', this.releaseAll);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLock);
    document.removeEventListener('pointerlockerror', this.onLock);
    window.removeEventListener('blur', this.releaseAll);
  }

  // ----- pointer lock -------------------------------------------------------------------
  async requestLock() {
    if (document.pointerLockElement === this.el) return;
    try {
      // raw input: bypasses OS mouse acceleration
      await (this.el.requestPointerLock as any)({ unadjustedMovement: true });
    } catch {
      try {
        await this.el.requestPointerLock();
      } catch {
        /* user gesture missing or lock denied: stay unlocked, the game shows "click to resume" */
      }
    }
    // Ctrl+W would close the tab mid-slide: lock the keyboard when possible (Chromium, fullscreen)
    if (usesCtrl(this.bindings))
      (navigator as any).keyboard?.lock?.(['KeyW', 'KeyR', 'KeyT', 'KeyN']).catch(() => {});
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private onLock = () => {
    const locked = document.pointerLockElement === this.el;
    if (locked !== this.locked) {
      this.locked = locked;
      this.lockFree = false;
      if (!locked) this.releaseAll();
      this.onLockChange(locked);
    }
  };

  // ----- events -------------------------------------------------------------------------
  private actionOf(code: string): Action | null {
    if (code.startsWith('Pad')) {
      const n = Number(code.slice(3));
      for (const a in this.padBindings) if (this.padBindings[a as PadAction].includes(n)) return a as Action;
      return null;
    }
    const b = this.bindings;
    for (const a in b) if (b[a as Action].includes(code)) return a as Action;
    return null;
  }

  private press(code: string) {
    if (this.capture) {
      const c = this.capture;
      this.capture = null;
      c(code);
      return true;
    }
    if (this.down.has(code)) return !!this.actionOf(code);
    this.down.add(code);
    const a = this.actionOf(code);
    if (!a) return false;
    if (this.enabled) {
      if (a === 'jump') this.pressed.jump = true;
      else if (a === 'dash') this.pressed.dash = true;
      else if (a === 'attack') this.pressed.attack = true;
      else if (a === 'sword') this.pressed.sword = true;
      else if (a === 'surge') this.pressed.surge = true;
      else if (a === 'slide') {
        this.pressed.slide = true;
        if (this.settings.slideMode === 'toggle') this.slideLatch = !this.slideLatch;
      } else if (a === 'sprint' && this.settings.sprintMode === 'toggle')
        this.sprintLatch = !this.sprintLatch;
    }
    this.onAction(a, true);
    return true;
  }

  private release(code: string) {
    if (!this.down.delete(code)) return;
    const a = this.actionOf(code);
    if (a) this.onAction(a, false);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) {
      if (this.enabled && this.actionOf(e.code)) e.preventDefault();
      return;
    }
    // with the pointer free there is no lock for Esc to end, so it pauses here
    if (e.code === 'Escape' && this.enabled && this.lockFree) this.onAction('pause', true);
    const used = this.press(e.code);
    if (this.enabled && (used || e.code === 'Tab' || e.code === 'Space')) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => this.release(e.code);
  private onMouseDown = (e: MouseEvent) => {
    if (this.enabled && this.lockFree) void this.requestLock();
    // left click is reserved for UI while rebinding; in play it only counts once the pointer is locked
    if (this.capture ? e.button !== 0 : this.enabled && this.locked)
      this.press('Mouse' + ([0, 2, 1, 3, 4][e.button] ?? e.button));
  };
  private onMouseUp = (e: MouseEvent) => this.release('Mouse' + ([0, 2, 1, 3, 4][e.button] ?? e.button));

  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked || !this.enabled) return;
    const s = BASE_SENS * this.settings.sensitivity;
    this.turn(-e.movementX * s, -e.movementY * s * (this.settings.invertY ? -1 : 1));
  };

  /** Turn the view by this many radians (mouse or stick). */
  turn(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch += pitch;
    if (this.pitch > PITCH_LIMIT) this.pitch = PITCH_LIMIT;
    else if (this.pitch < -PITCH_LIMIT) this.pitch = -PITCH_LIMIT;
  }

  // ----- gamepad --------------------------------------------------------------------------
  padDown(button: number) {
    this.press('Pad' + button);
  }
  padUp(button: number) {
    this.release('Pad' + button);
  }
  /** The move stick: right and forward, after its dead zone. */
  padStick(x: number, z: number) {
    this.stick.x = x;
    this.stick.z = z;
  }
  // ----- touch ------------------------------------------------------------------------------
  /** A press made on glass, latched like any other. */
  touchPress(a: 'jump' | 'slide' | 'dash' | 'attack' | 'surge') {
    if (this.enabled) this.pressed[a] = true;
  }

  /** Let go of everything held on the pad (it was unplugged, or another one took over). */
  releasePad() {
    for (const c of [...this.down]) if (c.startsWith('Pad')) this.release(c);
    this.padStick(0, 0);
  }

  private releaseAll = () => {
    this.down.clear();
    this.padStick(0, 0);
    this.pressed.jump =
      this.pressed.dash =
      this.pressed.slide =
      this.pressed.attack =
      this.pressed.sword =
      this.pressed.surge =
        false;
    this.slideLatch = false;
  };

  // ----- sampling -----------------------------------------------------------------------
  private isDown(a: Action): boolean {
    const codes = this.bindings[a];
    for (let i = 0; i < codes.length; i++) if (this.down.has(codes[i])) return true;
    const pad = this.padBindings[a as PadAction];
    if (pad) for (let i = 0; i < pad.length; i++) if (this.down.has('Pad' + pad[i])) return true;
    return false;
  }

  /** Build the input for one simulation tick and consume latched presses. */
  sample(): InputFrame {
    const f = this.frame;
    if (!this.enabled) {
      f.moveX = f.moveZ = 0;
      f.jumpHeld = f.jumpPressed = f.sprint = f.slideHeld = f.slidePressed = f.dashPressed = false;
      f.attackPressed = f.swordPressed = f.surgePressed = false;
      f.yaw = this.yaw;
      f.pitch = this.pitch;
      return f;
    }
    f.moveZ = clampUnit((this.isDown('forward') ? 1 : 0) - (this.isDown('back') ? 1 : 0) + this.stick.z);
    f.moveX = clampUnit((this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0) + this.stick.x);
    const t = this.touch;
    if (t.on) {
      f.moveZ = clampUnit(f.moveZ + t.z);
      f.moveX = clampUnit(f.moveX + t.x);
    }
    f.yaw = this.yaw;
    f.pitch = this.pitch;
    f.jumpHeld = this.isDown('jump') || (t.on && t.jump);
    f.jumpPressed = this.pressed.jump;
    f.dashPressed = this.pressed.dash;
    f.slidePressed = this.pressed.slide;
    f.attackPressed = this.pressed.attack;
    f.swordPressed = this.pressed.sword;
    f.surgePressed = this.pressed.surge;
    // full pace is always on; the sprint key is the stamina-limited sprint above it
    f.sprint = true;
    f.burst = this.settings.sprintMode === 'toggle' ? this.sprintLatch : this.isDown('sprint');
    if (t.on && t.sprint) f.burst = true;
    f.slideHeld = this.settings.slideMode === 'hold' ? this.isDown('slide') : this.slideLatch;
    if (t.on && t.slide) f.slideHeld = true;
    this.pressed.jump =
      this.pressed.dash =
      this.pressed.slide =
      this.pressed.attack =
      this.pressed.sword =
      this.pressed.surge =
        false;
    return f;
  }

  /** Toggle-mode sprint ends when stamina runs out. */
  clearSprintLatch() {
    this.sprintLatch = false;
  }

  /** Toggle-mode slide ends when the slide itself ends. */
  clearSlideLatch() {
    this.slideLatch = false;
  }

  setLook(yaw: number, pitch = 0) {
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** Rebinding: resolves with the next key or mouse button pressed. */
  captureNext(): Promise<string> {
    return new Promise((resolve) => {
      this.capture = resolve;
    });
  }
  /** `tell`: whoever is waiting hears it as Esc (the pad backs out of choosing a key). */
  cancelCapture(tell = false) {
    const c = this.capture;
    this.capture = null;
    if (tell) c?.('Escape');
  }
  /** Waiting for a key to bind. */
  get capturing() {
    return !!this.capture;
  }
}

const clampUnit = (v: number) => (v > 1 ? 1 : v < -1 ? -1 : v);

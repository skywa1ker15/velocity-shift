/**
 * Gamepad rules as pure functions and small classes: the stick's dead zone and curve, the look's turn
 * speed, which button does what, menu repeat timing, and which device the player is using. Nothing here
 * reads the browser: PadInput.ts does that.
 */
import type { Action } from './bindings';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

// ----- buttons ----------------------------------------------------------------------------------
/** Button numbers of the browser's standard gamepad layout. */
export const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  view: 8,
  start: 9,
  ls: 10,
  rs: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** Actions a pad button can be given. Moving and looking are the sticks'; Start always pauses. */
export type PadAction = Extract<
  Action,
  'jump' | 'slide' | 'dash' | 'attack' | 'sword' | 'sprint' | 'surge' | 'restart'
>;
export type PadBindings = Record<PadAction, number[]>;

export const padActionOrder: PadAction[] = [
  'jump',
  'slide',
  'dash',
  'attack',
  'sword',
  'sprint',
  'surge',
  'restart',
];

/**
 * Jump, slide, dash and attack each sit on a shoulder or trigger, so none of them takes a thumb off
 * the look stick; the first three are on the face buttons as well, where players expect them.
 */
export const defaultPadBindings: PadBindings = {
  jump: [PAD.a, PAD.lb],
  slide: [PAD.b, PAD.lt],
  dash: [PAD.x, PAD.rb],
  attack: [PAD.rt],
  sword: [PAD.y],
  sprint: [PAD.ls],
  surge: [PAD.rs],
  restart: [PAD.view],
};

/** Can this button be given an action? (Start is kept for the pause menu, so it can always be reached.) */
export const bindable = (b: unknown): b is number =>
  typeof b === 'number' && Number.isInteger(b) && b >= 0 && b <= 15 && b !== PAD.start;

/** Pad buttons from a save: each action repaired on its own, and no button left on two actions. */
export function sanitizePadBindings(raw: unknown): PadBindings {
  const out = {} as PadBindings;
  const used = new Set<number>();
  const broken: PadAction[] = [];
  for (const a of padActionOrder) {
    const v = raw && typeof raw === 'object' ? (raw as any)[a] : undefined;
    if (!Array.isArray(v) || !v.every(bindable)) {
      broken.push(a);
      out[a] = [];
      continue;
    }
    out[a] = [...new Set(v)].filter((b) => !used.has(b)).slice(0, 2);
    for (const b of out[a]) used.add(b);
  }
  // a damaged or missing action takes its default back, less anything the player has put elsewhere
  for (const a of broken) out[a] = defaultPadBindings[a].filter((b) => !used.has(b));
  return out;
}

/** Give `button` to an action's slot, taking it off whichever actions had it. */
export function rebindPad(b: PadBindings, action: PadAction, slot: number, button: number) {
  const next = structuredClone(b);
  const taken = padActionOrder.filter((a) => a !== action && next[a].includes(button));
  for (const a of taken) next[a] = next[a].filter((x) => x !== button);
  next[action][slot] = button;
  next[action] = next[action].filter((x, i, arr) => x !== undefined && arr.indexOf(x) === i);
  return { next, taken };
}

/** A pressed button stays pressed until it is let well up, so a resting finger does not chatter. */
export const isPressed = (value: number, was: boolean) => value > (was ? 0.25 : 0.4);

// ----- names --------------------------------------------------------------------------------------
export type PadStyle = 'xbox' | 'ps';

/** Which names a pad's buttons go by, from the id the browser gives it. */
export const padStyleOf = (id: string): PadStyle =>
  /playstation|dualshock|dualsense|054c|sony|\bps[345]\b/i.test(id) ? 'ps' : 'xbox';

const XBOX = 'A B X Y LB RB LT RT VIEW MENU LS RS ↑ ↓ ← →'.split(' ');
const PS = '✕ ○ □ △ L1 R1 L2 R2 CREATE OPTIONS L3 R3 ↑ ↓ ← →'.split(' ');

export function padLabel(button: number | undefined, style: PadStyle): string {
  if (button === undefined) return '—';
  return (style === 'ps' ? PS : XBOX)[button] ?? `B${button}`;
}

// ----- sticks -------------------------------------------------------------------------------------
/** The rim of a worn stick falls short of 1: from here out counts as all the way over. */
const RIM = 0.93;

/**
 * Radial dead zone: the length of the push is rescaled from the zone's edge to the rim, and its
 * direction kept, so there is no snap to an axis and no jump at the edge.
 */
export function deadZone(x: number, y: number, zone: number, out = { x: 0, y: 0 }) {
  const len = Math.hypot(x, y);
  if (!(len > zone)) {
    out.x = out.y = 0;
    return out;
  }
  const k = Math.min(1, (len - zone) / Math.max(0.05, RIM - zone)) / len;
  out.x = x * k;
  out.y = y * k;
  return out;
}

/**
 * Pads that are not laid out the standard way may keep a trigger where a stick should be. It rests at
 * one end, which must not spin the view: an axis only counts once it has rested near its middle, and
 * stops counting if it stays pinned at an end.
 */
export class AxisGate {
  live = false;
  private middle = 0;
  private end = 0;
  step(v: number, dt: number) {
    this.middle = Math.abs(v) < 0.3 ? this.middle + dt : 0;
    this.end = Math.abs(v) > 0.97 ? this.end + dt : 0;
    if (this.middle > 0.3) this.live = true;
    else if (this.end > 1.5) this.live = false;
  }
}

/** Fine near the centre, quick near the rim. 0..1 in, 0..1 out. */
export const lookCurve = (m: number) => m * (0.3 + 0.7 * m * m);

/** Radians per second at full push and look speed 1, before the boost. */
const YAW_SPEED = 3.1,
  PITCH_SPEED = 1.9;
/** Held at the rim, the turn grows by this much over this long. */
const BOOST = 0.7,
  BOOST_TIME = 0.35,
  BOOST_FROM = 0.97;

/** The look stick over time. Everything is per second, so the frame rate does not change the turn. */
export class PadLook {
  yaw = 0;
  pitch = 0;
  private boost = 0;

  /** `x`, `y`: the stick after its dead zone (y down). Leaves the turn to add in `yaw` and `pitch`. */
  step(x: number, y: number, dt: number, speed: number, invertY: boolean) {
    const m = Math.min(1, Math.hypot(x, y));
    this.yaw = this.pitch = 0;
    const was = this.boost;
    if (m >= BOOST_FROM) this.boost = Math.min(1, was + dt / BOOST_TIME);
    else this.boost = 0;
    if (m <= 0) return;
    // the area under the boost's ramp, so a slow frame turns as far as the quick ones it stands for
    const ramp = Math.min(dt, (1 - was) * BOOST_TIME);
    const boosted = m >= BOOST_FROM ? ((was + this.boost) / 2) * ramp + (dt - ramp) : 0;
    const k = (lookCurve(m) / m) * speed;
    this.yaw = -x * k * YAW_SPEED * (dt + BOOST * boosted);
    this.pitch = -y * k * PITCH_SPEED * dt * (invertY ? -1 : 1);
  }
  reset() {
    this.boost = 0;
  }
}

// ----- menus --------------------------------------------------------------------------------------
export type Dir = 'up' | 'down' | 'left' | 'right';

/** The way a stick is pushed in a menu. `was` keeps it there until it is clearly let go. */
export function stickDir(x: number, y: number, was: Dir | null): Dir | null {
  if (Math.hypot(x, y) < (was ? 0.35 : 0.55)) return null;
  // (the way already held is favoured, so a push near a diagonal does not wander between two)
  const k = was === 'left' || was === 'right' ? 1.4 : was ? 1 / 1.4 : 1;
  if (Math.abs(x) * k > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

/** A held direction: once at once, then after a pause at an even rate, then faster (long sliders). */
export class Repeater {
  private dir: Dir | null = null;
  private held = 0;
  private next = 0;

  step(dir: Dir | null, dt: number): Dir | null {
    if (dir !== this.dir) {
      this.dir = dir;
      this.held = 0;
      this.next = 0.38;
      return dir;
    }
    if (!dir) return null;
    this.held += Math.min(dt, 0.1); // (on a slow frame a tap must not count as holding)
    if (this.held < this.next) return null;
    this.next = this.held + (this.held > 1.6 ? 0.04 : 0.11);
    return dir;
  }
}

// ----- which device -------------------------------------------------------------------------------
export type Device = 'keys' | 'pad';

/**
 * The device in use, for the button names on screen. A press switches at once. A movement (mouse,
 * stick) only does once the other device has been quiet for a moment and the movement is a real one:
 * a knocked desk or a drifting stick changes nothing, and using both at once does not flicker.
 */
export class DeviceSwitch {
  device: Device = 'keys';
  private last = -1e9;
  private moved = 0;
  private movedAt = -1e9;

  press(d: Device, t: number) {
    this.device = d;
    this.last = t;
    this.moved = 0;
  }
  /** `amount`: pixels of mouse travel; a pushed stick counts as plenty. */
  move(d: Device, amount: number, t: number) {
    if (d === this.device) {
      this.last = t;
      return;
    }
    if (t - this.last < 0.6 || t - this.movedAt > 0.3) this.moved = 0;
    this.movedAt = t;
    this.moved += amount;
    if (t - this.last >= 0.6 && this.moved >= 24) this.press(d, t);
  }
}

/** Two pads: the last one used wins. A button does it at once; a stick only while the other rests. */
export function choosePad(
  active: number,
  pads: { index: number; pressed: boolean; busy: boolean }[],
): number {
  const now = pads.find((p) => p.index === active);
  if (now?.pressed) return active;
  const other = pads.find((p) => p.index !== active && (p.pressed || (p.busy && !now?.busy)));
  return other ? other.index : active;
}

// ----- vibration ------------------------------------------------------------------------------------
export type Buzz = 'land' | 'dash' | 'surge' | 'lunge' | 'caught' | 'grind';

/** Slow and quick motor strength (0..1) and length in ms, before the player's own strength. */
const BUZZ: Record<Buzz, [number, number, number]> = {
  land: [0.5, 0.25, 110],
  dash: [0.15, 0.4, 90],
  surge: [0.35, 0.35, 260],
  lunge: [0.6, 0.3, 220],
  caught: [0.7, 0.5, 320],
  grind: [0.04, 0.16, 140],
};

export interface BuzzSettings {
  padRumble: boolean;
  padRumbleAmount: number;
}

/** What to send to the motors, or null for nothing. `motion`: the comfort settings' intensity. */
export function buzzFor(kind: Buzz, s: BuzzSettings, motion: number, force = 1) {
  const k = s.padRumble ? s.padRumbleAmount * clamp(motion, 0, 1) * clamp(force, 0, 1) : 0;
  if (k < 0.04) return null;
  const [strong, weak, ms] = BUZZ[kind];
  return { strong: strong * k, weak: weak * k, ms };
}

/** The gamepad's rules: sticks, buttons, menu timing, which device is in use, and what a save may hold. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defaultBindings } from '../../src/input/bindings';
import { InputManager } from '../../src/input/InputManager';
import {
  AxisGate,
  bindable,
  buzzFor,
  choosePad,
  deadZone,
  defaultPadBindings,
  DeviceSwitch,
  isPressed,
  lookCurve,
  PAD,
  padActionOrder,
  padLabel,
  PadLook,
  padStyleOf,
  rebindPad,
  Repeater,
  sanitizePadBindings,
  stickDir,
} from '../../src/input/pad';
import { clearProgress, defaultSave, sanitizeSave } from '../../src/save/SaveSystem';
import { defaultSettings, sanitizeSettings } from '../../src/settings/settings';
import { nearest, type Box } from '../../src/ui/menuNav';

describe('sticks', () => {
  test('the dead zone is round, starts from nothing at its edge, and keeps the direction', () => {
    expect(deadZone(0.1, 0.1, 0.15)).toEqual({ x: 0, y: 0 });
    // (a square zone would have let this through on neither axis, a cross-shaped one on both)
    expect(Math.hypot(...Object.values(deadZone(0.11, 0.11, 0.15)))).toBeLessThan(0.02);
    const v = deadZone(0.3, -0.4, 0.15);
    expect(v.y / v.x).toBeCloseTo(-4 / 3, 6);
    expect(deadZone(0, 0.151, 0.15).y).toBeLessThan(0.01);
  });
  test('the rim counts as all the way, and never more', () => {
    expect(deadZone(0.94, 0, 0.15).x).toBeCloseTo(1, 9);
    const c = deadZone(1, 1, 0.15); // (square-gated sticks reach past 1 in the corners)
    expect(Math.hypot(c.x, c.y)).toBeCloseTo(1, 6);
    expect(deadZone(NaN, 0, 0.15)).toEqual({ x: 0, y: 0 });
  });
  test('an odd pad: a trigger resting at one end is not taken for a stick, a stick is', () => {
    const g = new AxisGate();
    const run = (v: number, s: number) => {
      for (let i = 0; i < s * 60; i++) g.step(v, 1 / 60);
      return g.live;
    };
    expect(run(-1, 1)).toBe(false);
    run(0, 0.1); // the trigger squeezed: through the middle and back
    expect(run(-1, 1)).toBe(false);
    expect(run(0.02, 0.5)).toBe(true);
    expect(run(1, 1)).toBe(true); // a turn held for a second
    expect(run(-1, 2)).toBe(false); // some browsers say 0 until a trigger is first touched
  });
  test('the look curve is fine at first and reaches full speed', () => {
    expect(lookCurve(0)).toBe(0);
    expect(lookCurve(1)).toBeCloseTo(1, 9);
    expect(lookCurve(0.3)).toBeLessThan(0.15);
    for (let m = 0; m < 1; m += 0.05) expect(lookCurve(m + 0.05)).toBeGreaterThan(lookCurve(m));
  });

  const turn = (fps: number, seconds: number, x: number, y = 0, speed = 1, inv = false) => {
    const look = new PadLook();
    let yaw = 0,
      pitch = 0;
    for (let i = 0; i < Math.round(fps * seconds); i++) {
      look.step(x, y, 1 / fps, speed, inv);
      yaw += look.yaw;
      pitch += look.pitch;
    }
    return { yaw, pitch };
  };
  test('the turn is the same at any frame rate, boost included', () => {
    for (const x of [0.4, 1]) {
      const at240 = turn(240, 1, x).yaw;
      for (const fps of [10, 30, 60, 144]) expect(turn(fps, 1, x).yaw).toBeCloseTo(at240, 1);
    }
  });
  test('right turns right, up looks up, invert flips only up and down, and full push gathers speed', () => {
    expect(turn(60, 0.5, 0.5).yaw).toBeLessThan(0);
    expect(turn(60, 0.5, 0, -0.5).pitch).toBeGreaterThan(0);
    expect(turn(60, 0.5, 0, -0.5, 1, true).pitch).toBeLessThan(0);
    expect(turn(60, 0.5, 0.5, 0, 1, true).yaw).toBeLessThan(0);
    expect(turn(60, 0.5, 0.5, 0, 2).yaw).toBeCloseTo(2 * turn(60, 0.5, 0.5).yaw, 6);
    expect(turn(60, 1, 1).yaw / turn(60, 0.05, 1).yaw).toBeGreaterThan(24);
  });
});

describe('buttons', () => {
  test('every action has a button, none twice; the four main ones need no thumb off the look stick', () => {
    const all = padActionOrder.flatMap((a) => defaultPadBindings[a]);
    expect(new Set(all).size).toBe(all.length);
    expect(all.every(bindable)).toBe(true);
    const fingers: number[] = [PAD.lb, PAD.rb, PAD.lt, PAD.rt];
    for (const a of ['jump', 'slide', 'dash', 'attack'] as const)
      expect(defaultPadBindings[a].some((b) => fingers.includes(b))).toBe(true);
  });
  test('Start cannot be bound', () => expect(bindable(PAD.start)).toBe(false));
  test('a button given to another action is taken off the first', () => {
    const { next, taken } = rebindPad(defaultPadBindings, 'dash', 0, PAD.a);
    expect(taken).toEqual(['jump']);
    expect(next.jump).toEqual([PAD.lb]);
    expect(next.dash).toEqual([PAD.a, PAD.rb]);
    expect(defaultPadBindings.jump).toEqual([PAD.a, PAD.lb]);
    // an empty second slot, and the same button twice on one action
    expect(rebindPad(defaultPadBindings, 'attack', 1, PAD.up).next.attack).toEqual([PAD.rt, PAD.up]);
    expect(rebindPad(defaultPadBindings, 'jump', 1, PAD.a).next.jump).toEqual([PAD.a]);
  });
  test('a trigger does not chatter around its threshold', () => {
    expect(isPressed(0.35, false)).toBe(false);
    expect(isPressed(0.45, false)).toBe(true);
    expect(isPressed(0.35, true)).toBe(true);
    expect(isPressed(0.2, true)).toBe(false);
  });
  test('names follow the pad', () => {
    expect(padStyleOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padStyleOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe(
      'ps',
    );
    expect(padStyleOf('Something else')).toBe('xbox');
    expect(padLabel(PAD.lb, 'xbox')).toBe('LB');
    expect(padLabel(PAD.lb, 'ps')).toBe('L1');
    expect(padLabel(undefined, 'ps')).toBe('—');
  });
});

describe('menus', () => {
  test('a held direction moves once, waits, then repeats; letting go stops it', () => {
    const r = new Repeater();
    const run = (d: 'down' | null, s: number) => {
      let n = 0;
      for (let i = 0; i < Math.round(s * 60); i++) if (r.step(d, 1 / 60)) n++;
      return n;
    };
    expect(run('down', 0.3)).toBe(1);
    expect(run('down', 0.4)).toBeGreaterThanOrEqual(2);
    expect(run(null, 1)).toBe(0);
    expect(run('down', 0.1)).toBe(1);
  });
  test('a stick has to be pushed clearly, and holds its direction near a diagonal', () => {
    expect(stickDir(0.4, 0, null)).toBe(null);
    expect(stickDir(0.7, 0.1, null)).toBe('right');
    expect(stickDir(0.4, 0, 'right')).toBe('right');
    expect(stickDir(0.6, 0.65, 'right')).toBe('right');
    expect(stickDir(0, -0.9, 'right')).toBe('up');
  });
  test('the nearest control in a direction, for any layout', () => {
    const box = (left: number, top: number, w = 100, h = 20): Box => ({
      left,
      top,
      right: left + w,
      bottom: top + h,
    });
    // a 3 x 2 grid with a wide button under it
    const g = [box(0, 0), box(110, 0), box(220, 0), box(0, 30), box(110, 30), box(220, 30), box(0, 60, 320)];
    expect(nearest(g[1], g, 'down')).toBe(4);
    expect(nearest(g[1], g, 'right')).toBe(2);
    expect(nearest(g[2], g, 'right')).toBe(-1);
    expect(nearest(g[4], g, 'up')).toBe(1);
    expect(nearest(g[5], g, 'down')).toBe(6);
    expect(nearest(g[0], g, 'up')).toBe(-1);
    // neighbours that overlap a little, and a column well over to the side
    expect(nearest(box(0, 0), [box(90, 0), box(210, 0)], 'right')).toBe(0);
    expect(nearest(box(0, 0), [box(500, 30), box(0, 300)], 'down')).toBe(0);
  });
});

describe('which device', () => {
  test('a press switches at once; small or passing movements do not', () => {
    const d = new DeviceSwitch();
    d.press('pad', 10);
    expect(d.device).toBe('pad');
    d.move('keys', 500, 10.2); // straight after a button: the other hand on the mouse
    expect(d.device).toBe('pad');
    d.move('keys', 5, 12);
    d.move('keys', 5, 13); // a desk knocked now and then
    expect(d.device).toBe('pad');
    d.move('keys', 15, 14);
    d.move('keys', 15, 14.1);
    expect(d.device).toBe('keys');
  });
  test('stick and mouse together do not flicker', () => {
    const d = new DeviceSwitch();
    d.press('pad', 0);
    let changes = 0,
      was = d.device;
    for (let t = 0.7; t < 5; t += 1 / 60) {
      d.move('pad', 99, t);
      d.move('keys', 30, t);
      if (d.device !== was) changes++;
      was = d.device;
    }
    expect(changes).toBe(0);
  });
  test('of two pads the last one used wins', () => {
    const p = (index: number, pressed = false, busy = pressed) => ({ index, pressed, busy });
    expect(choosePad(-1, [p(0), p(1)])).toBe(-1);
    expect(choosePad(0, [p(0), p(1, true)])).toBe(1);
    expect(choosePad(0, [p(0, false, true), p(1, false, true)])).toBe(0);
    expect(choosePad(0, [p(0), p(1, false, true)])).toBe(1);
    expect(choosePad(0, [p(0, true), p(1, true)])).toBe(0);
  });
});

describe('vibration', () => {
  test('follows its switch, its strength and the comfort settings, and stays short', () => {
    const on = { padRumble: true, padRumbleAmount: 1 };
    const full = buzzFor('caught', on, 1)!;
    expect(full.ms).toBeLessThanOrEqual(350);
    expect(buzzFor('caught', on, 0.4)!.strong).toBeCloseTo(full.strong * 0.4, 6);
    expect(buzzFor('caught', on, 1.5)!.strong).toBeLessThanOrEqual(1);
    expect(buzzFor('caught', on, 0)).toBe(null);
    expect(buzzFor('caught', { ...on, padRumble: false }, 1)).toBe(null);
    expect(buzzFor('caught', { ...on, padRumbleAmount: 0 }, 1)).toBe(null);
  });
});

describe('saves', () => {
  test('an old save gets the defaults', () => {
    const s = sanitizeSave({ version: 6, settings: { fov: 100 } });
    expect(s.settings.padLook).toBe(defaultSettings.padLook);
    expect(s.padBindings).toEqual(defaultPadBindings);
    expect(sanitizePadBindings(undefined)).toEqual(defaultPadBindings);
  });
  test('damaged parts are repaired one by one', () => {
    const s = sanitizeSettings({ padLook: 99, padDeadzone: NaN, padRumble: 'yes', padInvertY: true });
    expect([s.padLook, s.padDeadzone, s.padRumble, s.padInvertY]).toEqual([3, 0.15, true, true]);
    const b = sanitizePadBindings({
      jump: 'A',
      dash: [PAD.lb],
      sword: [PAD.start],
      surge: [],
      attack: [7, 7],
    });
    expect(b.dash).toEqual([PAD.lb]);
    expect(b.jump).toEqual([PAD.a]); // (its default, less the button the player moved to dash)
    expect(b.sword).toEqual(defaultPadBindings.sword);
    expect(b.surge).toEqual([]); // cleared on purpose
    expect(b.attack).toEqual([PAD.rt]);
  });
  test('no button is left on two actions', () => {
    const b = sanitizePadBindings({ jump: [0, 4], slide: [0, 6] });
    expect(b.slide).toEqual([6]);
  });
  test('resetting progress keeps the buttons', () => {
    const s = defaultSave();
    s.padBindings = rebindPad(s.padBindings, 'jump', 0, PAD.y).next;
    expect(clearProgress(s).padBindings.jump[0]).toBe(PAD.y);
  });
});

describe('in play', () => {
  let input: InputManager;
  beforeEach(() => {
    const target = { addEventListener() {}, removeEventListener() {} };
    vi.stubGlobal('window', target);
    vi.stubGlobal('document', target);
    input = new InputManager(target as any, structuredClone(defaultBindings), { ...defaultSettings });
    input.enabled = true;
  });
  afterEach(() => vi.unstubAllGlobals());

  test('a tap that starts and ends between two ticks is not lost, and counts once', () => {
    input.padDown(PAD.lb);
    input.padUp(PAD.lb);
    const f = { ...input.sample() };
    expect([f.jumpPressed, f.jumpHeld]).toEqual([true, false]);
    expect(input.sample().jumpPressed).toBe(false);
  });
  test('holding works on either of an action’s buttons, and hold / toggle as on the keyboard', () => {
    input.padDown(PAD.lt);
    expect(input.sample().slideHeld).toBe(true);
    input.padUp(PAD.lt);
    expect(input.sample().slideHeld).toBe(false);
    input.settings = { ...defaultSettings, slideMode: 'toggle', sprintMode: 'toggle' };
    input.padDown(PAD.b);
    input.padUp(PAD.b);
    input.padDown(PAD.ls);
    input.padUp(PAD.ls);
    const f = input.sample();
    expect([f.slideHeld, f.burst]).toEqual([true, true]);
  });
  test('the stick is analogue, and lets go with everything else', () => {
    input.padStick(0.25, 0.5);
    input.padDown(PAD.a);
    expect(input.sample()).toMatchObject({ moveX: 0.25, moveZ: 0.5, jumpHeld: true });
    input.releasePad();
    expect(input.sample()).toMatchObject({ moveX: 0, moveZ: 0, jumpHeld: false });
  });
  test('looking stops at straight up and down', () => {
    input.turn(0.5, 9);
    expect(input.pitch).toBeLessThan(Math.PI / 2);
    expect(input.yaw).toBeCloseTo(Math.PI + 0.5, 6);
  });
});

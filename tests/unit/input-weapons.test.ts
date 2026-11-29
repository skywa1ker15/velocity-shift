/**
 * Campaign input, added without changing the existing game's: weapon slot keys 1..7 and the
 * alternate attack are bound and sampled, and the controls page of the existing game lists exactly
 * what it listed before.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  actionOrder,
  campaignActions,
  defaultBindings,
  findConflicts,
  sanitizeBindings,
  weaponSlotOf,
  type Action,
} from '../../src/input/bindings';
import { InputManager } from '../../src/input/InputManager';
import type { Settings } from '../../src/settings/settings';

describe('campaign bindings', () => {
  it('the existing actions and their order are untouched', () => {
    expect(actionOrder).toEqual([
      'forward',
      'back',
      'left',
      'right',
      'jump',
      'sprint',
      'slide',
      'dash',
      'attack',
      'sword',
      'surge',
      'restart',
      'pause',
    ]);
    expect(defaultBindings.attack).toEqual(['Mouse0', 'KeyF']);
    expect(defaultBindings.slide).toEqual(['KeyC', 'Mouse1']);
    for (const a of campaignActions) expect(actionOrder).not.toContain(a);
  });

  it('adds the alternate attack and weapon slots 1..7 on keys nothing else uses', () => {
    expect(campaignActions).toHaveLength(8);
    for (let n = 1; n <= 7; n++) {
      const a = `weapon${n}` as Action;
      expect(defaultBindings[a]).toEqual([`Digit${n}`]);
      expect(weaponSlotOf(a)).toBe(n);
    }
    expect(weaponSlotOf('attack')).toBe(0);
    for (const a of campaignActions)
      for (const code of defaultBindings[a]) expect(findConflicts(defaultBindings, code, a)).toEqual([]);
  });

  it('fills the new actions into bindings saved before they existed', () => {
    const old: Record<string, string[]> = {};
    for (const a of actionOrder) old[a] = [...defaultBindings[a]];
    old.attack = ['KeyJ'];
    const b = sanitizeBindings(old);
    expect(b.attack).toEqual(['KeyJ']);
    expect(b.alt).toEqual(defaultBindings.alt);
    expect(b.weapon3).toEqual(['Digit3']);
  });
});

describe('InputManager samples the campaign inputs', () => {
  const handlers: Record<string, ((e: unknown) => void)[]> = {};
  const target = {
    addEventListener: (t: string, fn: (e: unknown) => void) => (handlers[t] ??= []).push(fn),
    removeEventListener: () => {},
  };
  const saved = { window: (globalThis as any).window, document: (globalThis as any).document };
  let im: InputManager;
  const fire = (type: string, e: Record<string, unknown>) =>
    (handlers[type] ?? []).forEach((fn) => fn({ preventDefault() {}, repeat: false, ...e }));

  beforeAll(() => {
    (globalThis as any).window = target;
    (globalThis as any).document = { ...target, pointerLockElement: null };
    im = new InputManager(target as unknown as HTMLElement, sanitizeBindings(null), {
      sensitivity: 1,
      invertY: false,
      sprintMode: 'hold',
      slideMode: 'hold',
    } as Settings);
    im.enabled = true;
  });
  afterAll(() => {
    (globalThis as any).window = saved.window;
    (globalThis as any).document = saved.document;
  });

  it('a weapon key gives its slot for exactly one tick', () => {
    fire('keydown', { code: 'Digit3' });
    expect(im.sample().weaponSlot).toBe(3);
    expect(im.sample().weaponSlot).toBe(0);
    fire('keyup', { code: 'Digit3' });
    fire('keydown', { code: 'Digit7' });
    fire('keyup', { code: 'Digit7' }); // a tap between two ticks is not lost
    expect(im.sample().weaponSlot).toBe(7);
  });

  it('the alternate attack is pressed once and held while down; attack reports held too', () => {
    fire('keydown', { code: 'KeyZ' });
    let f = im.sample();
    expect([f.altPressed, f.altHeld]).toEqual([true, true]);
    f = im.sample();
    expect([f.altPressed, f.altHeld]).toEqual([false, true]);
    fire('keyup', { code: 'KeyZ' });
    expect(im.sample().altHeld).toBe(false);
    fire('keydown', { code: 'KeyF' });
    f = im.sample();
    expect([f.attackPressed, f.attackHeld]).toEqual([true, true]);
    f = im.sample();
    expect([f.attackPressed, f.attackHeld]).toEqual([false, true]);
    fire('keyup', { code: 'KeyF' });
  });

  it('reads nothing while input is disabled', () => {
    im.enabled = false;
    fire('keydown', { code: 'Digit2' });
    fire('keydown', { code: 'KeyZ' });
    const f = im.sample();
    expect([f.weaponSlot, f.altPressed, f.altHeld, f.attackHeld]).toEqual([0, false, false, false]);
    im.enabled = true;
    fire('keyup', { code: 'Digit2' });
    fire('keyup', { code: 'KeyZ' });
    expect(im.sample().weaponSlot).toBe(0);
  });
});

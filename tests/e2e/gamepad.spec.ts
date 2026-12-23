/**
 * The game played on a gamepad alone. `navigator.getGamepads` is faked, so this proves the game's side
 * only. Pointer lock is NOT allowed for here (no `__vsAllowUnlocked`): a pad must not need it.
 */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU, runBegins } from './helpers';

let errors: string[] = [];
const A = 0,
  B = 1,
  RB = 5,
  START = 9,
  UP = 12,
  DOWN = 13,
  LEFT = 14,
  RIGHT = 15;

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
  await page.addInitScript(() => {
    const w = window as any;
    w.__pads = [null, null];
    w.__buzz = 0;
    w.__plug = (
      i: number,
      id = 'Xbox Wireless Controller (STANDARD GAMEPAD)',
      mapping = 'standard',
      axes = [0, 0, 0, 0],
    ) => {
      w.__pads[i] = {
        id,
        mapping,
        index: i,
        connected: true,
        timestamp: 0,
        axes,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
        vibrationActuator: { playEffect: async () => void w.__buzz++, reset: async () => {} },
      };
    };
    w.__press = (i: number, b: number, on: boolean) =>
      (w.__pads[i].buttons[b] = { pressed: on, touched: on, value: on ? 1 : 0 });
    navigator.getGamepads = () => w.__pads;
  });
  await page.goto(TO_MENU);
  await page.waitForSelector(TITLE, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.updateSettings({ preset: 'low' }));
});
test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

const SHOTS = process.env.PAD_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
/** Rendered frames, however slow the machine is. */
const frames = (page: Page, n = 2) =>
  page.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r));
  }, n);
const hold = async (page: Page, b: number, on: boolean, pad = 0) => {
  await page.evaluate(([p, b, on]) => (window as any).__press(p, b, on), [pad, b, on] as const);
  await frames(page);
};
const tap = async (page: Page, b: number, pad = 0) => {
  await hold(page, b, true, pad);
  await hold(page, b, false, pad);
  await frames(page);
};
const stick = async (page: Page, axes: number[], pad = 0) => {
  await page.evaluate(([p, a]) => ((window as any).__pads[p].axes = a), [pad, axes] as const);
  await frames(page);
};
const plug = (page: Page, i = 0, id?: string, mapping?: string, axes?: number[]) =>
  page.evaluate(([i, id, m, a]) => (window as any).__plug(i, id, m, a), [i, id, mapping, axes] as const);
const get = <T>(page: Page, f: (g: any) => T): Promise<T> =>
  page.evaluate(`(${f.toString()})(window.__vs)`) as Promise<T>;
const focused = (page: Page) => page.evaluate(() => document.activeElement?.textContent ?? '');
/** Move down until the control with this text has the focus. */
const goTo = async (page: Page, text: string | RegExp, dir = DOWN) => {
  for (let i = 0; i < 40; i++) {
    const at = (await focused(page)).trim();
    if (typeof text === 'string' ? at.includes(text) : text.test(at)) return;
    // (the menu's list is two columns wide: change column now and then)
    const beside =
      i % 8 === 7 && (await page.evaluate(() => !!document.activeElement?.closest('.menu-list')));
    await tap(page, beside ? (i % 16 === 7 ? RIGHT : LEFT) : dir);
  }
  throw new Error(`never reached "${text}"; at "${await focused(page)}"`);
};
/** The first press anywhere on the title. */
const toMenu = async (page: Page) => {
  await plug(page);
  await tap(page, A);
  await page.waitForSelector('.menu');
  await frames(page, 3);
};

test('title to menu to a run and back, with nothing but the pad', async ({ page }) => {
  test.setTimeout(300_000);
  await shot(page, 'title');
  await toMenu(page);
  await expect(page.locator('.btn.play')).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-device', 'pad');
  await expect(page.locator('.btn.play')).toHaveCSS('outline-style', 'solid');
  await shot(page, 'menu');

  await tap(page, A);
  await runBegins(page);
  await expect(page.locator('.start-line')).toContainText('L STICK');
  await shot(page, 'start');
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();

  // the stick runs, a shoulder jumps, the other stick looks; the tap ends before the next tick can see it
  await stick(page, [0, -1, 0, 0]);
  await page.waitForFunction(() => (window as any).__vs.debugEndless().distance > 4, null, {
    timeout: 60_000,
  });
  await page.evaluate(() => {
    const g = (window as any).__vs;
    (window as any).__jumps = 0;
    g.sim.player.events.on('jump', () => (window as any).__jumps++);
  });
  await tap(page, 4);
  await page.waitForFunction(() => (window as any).__jumps > 0, null, { timeout: 20_000 });
  await stick(page, [0, 0, 0, 0]);
  await shot(page, 'hud');
  const yaw = await get(page, (g) => g.input.yaw);
  await stick(page, [0, 0, 0.6, -0.5]);
  await frames(page, 6);
  await stick(page, [0, 0, 0, 0]);
  expect(await get(page, (g) => g.input.yaw)).toBeLessThan(yaw);
  expect(await get(page, (g) => g.input.pitch)).toBeGreaterThan(0);

  // Start pauses; the pad stays in charge of the menu and does not shake
  await tap(page, START);
  await page.waitForSelector('.pause');
  await frames(page, 3);
  await expect(page.locator('.pause .primary')).toBeFocused();
  await shot(page, 'pause');

  // Settings: to Controls with the shoulders, then a slider and a switch
  await goTo(page, 'Settings');
  await tap(page, A);
  await page.waitForSelector('.settings');
  await tap(page, RB);
  await tap(page, RB);
  await expect(page.locator('.tabs .on')).toHaveText('Controls');
  const row = (name: string) => page.locator('.set-row', { hasText: name });
  const slider = row('Stick look speed').locator('input');
  for (let i = 0; i < 20 && !(await slider.evaluate((e) => e === document.activeElement)); i++)
    await tap(page, DOWN);
  await tap(page, RIGHT);
  await tap(page, RIGHT);
  await tap(page, LEFT);
  expect(await get(page, (g) => g.settings.padLook)).toBeCloseTo(1.05, 5);
  await tap(page, DOWN);
  await tap(page, DOWN);
  await tap(page, A);
  expect(await get(page, (g) => g.settings.padInvertY)).toBe(true);
  await shot(page, 'settings');
  await tap(page, B);
  await page.waitForSelector('.pause');

  // resume without a click, pause again, and leave: the question starts on its safe answer
  await tap(page, START);
  await page.waitForSelector('.pause', { state: 'detached' });
  expect(await get(page, (g) => g.debugState().mode)).toBe('playing');
  await tap(page, START);
  await page.waitForSelector('.pause');
  await page.waitForTimeout(600);
  await goTo(page, 'Return to Main Menu');
  await tap(page, A);
  await frames(page, 3);
  expect(await focused(page)).toBe('Stay');
  await tap(page, B);
  await expect(page.locator('.confirm')).toHaveCount(0);
  await goTo(page, 'Return to Main Menu');
  await tap(page, A);
  await frames(page, 3);
  await goTo(page, 'Yes, leave', LEFT);
  await tap(page, A);
  await page.waitForSelector('.menu');
});

test('every menu can be reached, seen and left; button names follow the device and the pad', async ({
  page,
}) => {
  test.setTimeout(420_000);
  await toMenu(page);
  for (const [name, open] of [
    ['Courses', '.lv-grid'],
    ['Achievements', '.grid.ach'],
    ['Settings', '.settings'],
    ['Controls', '.binds'],
    ['About', '.credits'],
  ]) {
    await goTo(page, name);
    await tap(page, A);
    await page.waitForSelector(open);
    await frames(page, 3);
    // the focus is somewhere on the new screen, moves, and B leaves
    const inside = () => page.evaluate(() => !!document.activeElement?.closest('.panel'));
    expect(await inside(), name).toBe(true);
    await tap(page, DOWN);
    expect(await inside(), name).toBe(true);
    await shot(page, 'screen-' + name.toLowerCase());
    if (name === 'Achievements') {
      await tap(page, RB);
      await page.waitForSelector('.cos-row');
      await tap(page, DOWN);
      expect(await page.evaluate(() => !!document.activeElement?.closest('.cos-row'))).toBe(true);
      await shot(page, 'screen-cosmetics');
    }
    await tap(page, B);
    await expect(page.locator('.panel')).toHaveCount(0);
    await frames(page, 3);
    expect(await page.evaluate(() => !!document.activeElement?.closest('.menu')), name).toBe(true);
  }

  // Data: down through everything to Back, which brings the hidden rows into view on the way
  await goTo(page, 'Settings');
  await tap(page, A);
  await tap(page, 4); // round to the last tab
  await expect(page.locator('.tabs .on')).toHaveText('Data');
  await goTo(page, 'Reset progress…');
  await tap(page, A);
  await frames(page, 3);
  expect(await focused(page)).toBe('Cancel');
  await tap(page, B);
  await page.waitForSelector('.settings');
  await goTo(page, /\bBack$/); // (not "Back up online")
  await tap(page, A);
  await expect(page.locator('.panel')).toHaveCount(0);

  // remap: X (dash) becomes jump's; dash is told, and keeps its shoulder. Start changes nothing
  await goTo(page, 'Controls');
  await tap(page, A);
  await page.waitForSelector('[data-bind=jump-0]');
  await page.locator('[data-bind=jump-0]').evaluate((e) => (e as HTMLElement).focus());
  await tap(page, A);
  await expect(page.locator('.key.capturing')).toHaveCount(1);
  await shot(page, 'capture');
  await tap(page, START);
  await expect(page.locator('.key.capturing')).toHaveCount(0);
  await tap(page, A);
  await tap(page, 2);
  await expect(page.locator('[data-bind=jump-0]')).toHaveText('X');
  await expect(page.locator('.fine.warn')).toContainText('removed from: Dash');
  expect(await get(page, (g) => g.save.data.padBindings.dash)).toEqual([5]);

  // a second pad takes over with its own names, and the keyboard takes them back
  await plug(page, 1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)');
  await frames(page);
  await tap(page, UP, 1);
  await expect(page.locator('[data-bind=jump-1]')).toHaveText('L1');
  await expect(page.locator('[data-bind=sword-0] svg')).toHaveCount(1);
  await shot(page, 'controls-ps');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-device', 'keys');
  await expect(page.locator('.pad-legend')).toHaveCount(0);
});

test('unplugged in a run: a pause with a reason; back in, it carries on. An unusual pad is spoken of', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await toMenu(page);
  await tap(page, A);
  await runBegins(page);
  await stick(page, [0, -1, 0, 0]);
  await hold(page, RB, true); // a dash shakes the pad
  await page.waitForFunction(() => (window as any).__buzz > 0, null, { timeout: 20_000 });
  await page.evaluate(() => ((window as any).__pads[0] = null));
  await page.waitForSelector('.pad-lost');
  await shot(page, 'unplugged');
  expect(await get(page, (g) => g.input.sample().moveZ)).toBe(0);
  const buzz = await page.evaluate(() => (window as any).__buzz);

  // an odd pad with a trigger where a stick should be, resting at one end: the view must not spin
  await plug(page, 0, 'Generic USB Joystick', '', [0, 0, -1, 0]);
  await frames(page);
  await expect(page.locator('.pad-lost')).toHaveCount(0);
  await tap(page, A);
  await page.waitForSelector('.pause', { state: 'detached' });
  await expect(page.locator('.toast')).toContainText('Unusual gamepad');
  const yaw = await get(page, (g) => g.input.yaw);
  await frames(page, 6);
  expect(await get(page, (g) => g.input.yaw)).toBeCloseTo(yaw, 6);
  expect(buzz).toBeGreaterThan(0);
  // the keyboard still pauses, though there is no pointer lock for Esc to end
  await page.keyboard.press('Escape');
  await page.waitForSelector('.pause');
});

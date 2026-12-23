/** Phones and tablets: a run played with nothing but touches, in the browser. */
import { devices, expect, test, type CDPSession, type Page } from '@playwright/test';
import { TITLE, TO_MENU, runBegins } from './helpers';

// (emulated by hand: a named phone would bring its own browser along)
const phone = (width: number, height: number) => ({
  viewport: { width, height },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
  userAgent: devices['Pixel 7'].userAgent,
});

let errors: string[] = [];
let glass: CDPSession;

/** Fingers on the glass now, by identifier. */
const fingers = new Map<number, { id: number; x: number; y: number }>();
const send = (type: 'touchStart' | 'touchMove') =>
  glass.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] });
const down = (id: number, x: number, y: number) => (fingers.set(id, { id, x, y }), send('touchStart'));
const move = (id: number, x: number, y: number) => (fingers.set(id, { id, x, y }), send('touchMove'));
/** (an end names the finger that lifts; the others stay where they are) */
const up = (id: number) => {
  const lifted = fingers.get(id)!;
  fingers.delete(id);
  return glass.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [lifted] });
};

test.beforeEach(async ({ page, context }) => {
  errors = [];
  fingers.clear();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
  glass = await context.newCDPSession(page);
  // what each press did, however long a slow frame is
  await page.addInitScript(() => ((window as any).__did = []));
  await page.goto(TO_MENU);
  await page.waitForSelector(TITLE, { timeout: 90_000 });
});
test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

const state = (page: Page) =>
  page.evaluate(() => {
    const v = (window as any).__vs;
    return {
      ...v.debugState(),
      steer: v.input.touch.x,
      tier: v.renderer.tierName,
      did: (window as any).__did,
    };
  });
/** A run on a known route, held still where its first straight is, with every move written down. */
async function start(page: Page) {
  await page.tap('.title');
  await page.waitForSelector('.menu');
  await page.evaluate(() => {
    const v = (window as any).__vs;
    v.evoSeed = 5;
    void v.startEndless(1);
  });
  await runBegins(page);
  await page.evaluate(() => {
    const v = (window as any).__vs,
      did = (window as any).__did;
    v.sim.player.events.on('jump', () => did.push('jump'));
    v.sim.player.events.on('slideStart', () => did.push('slide'));
  });
}
const did = (page: Page, what: string) =>
  page.waitForFunction((w) => (window as any).__did.includes(w), what, { timeout: 30_000 });
const back = (page: Page) =>
  page.evaluate(() => {
    const v = (window as any).__vs;
    v.sim.restartFromCheckpoint();
    v.placeCamera();
  });

test.describe('on its side', () => {
  test.use(phone(844, 390));

  test('a run with thumbs alone: start, steer, jump, slide, pause, a setting, the end, and again', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await expect(page.locator('.title')).toContainText(/tap/i);
    await start(page);
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    expect((await state(page)).tier).toBe('phone');
    // it runs by itself
    await page.waitForFunction(() => (window as any).__vs.debugEndless().distance > 2, null, {
      timeout: 60_000,
    });

    // a flick down slides while the finger is still on the glass
    await page.waitForFunction(() => {
      const pl = (window as any).__vs.sim.player;
      return pl.grounded && pl.speed > 7;
    });
    // (a finger does not wait for the page between one move and the next)
    await Promise.all([down(3, 640, 180), ...[1, 2, 3, 4].map((i) => move(3, 640, 180 + i * 16))]);
    await did(page, 'slide');
    await up(3);
    await back(page);

    // the left thumb leans the stick over while the right one taps
    await down(1, 130, 260);
    await move(1, 180, 262);
    await expect.poll(async () => (await state(page)).steer).toBeGreaterThan(0.8);
    await expect(page.locator('.t-stick')).toHaveCSS('opacity', '1');
    await down(2, 620, 200);
    await up(2);
    await did(page, 'jump');
    expect((await state(page)).steer).toBeGreaterThan(0.8);
    await up(1);
    await expect.poll(async () => (await state(page)).steer).toBe(0);

    // pause, change something, carry on
    await page.tap('.t-pause');
    await page.waitForSelector('.pause-card, .btn.primary');
    expect((await state(page)).mode).toBe('paused');
    await page.getByRole('button', { name: 'Settings', exact: true }).tap();
    await page.getByRole('button', { name: 'Controls', exact: true }).tap();
    await expect(page.getByText('Mouse sensitivity')).toHaveCount(0);
    await page.getByRole('switch').first().tap();
    expect(await page.evaluate(() => (window as any).__vs.settings.touchSwap)).toBe(true);
    await page.getByRole('switch').first().tap();
    // every button is big enough for a thumb
    const small = await page.$$eval('.btn', (els) =>
      els
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width && (r.height < 43.5 || r.width < 43.5))
        .map((r) => [r.width, r.height]),
    );
    expect(small).toEqual([]);
    await page.getByRole('button', { name: /Back/ }).tap();
    await page.getByRole('button', { name: 'Resume' }).tap();
    await expect.poll(async () => (await state(page)).mode).toBe('playing');

    // the end, and straight into another
    const over = () =>
      page.evaluate(() => {
        const v = (window as any).__vs;
        v.endless.lives = 1;
        if (!v.sim.dead) v.sim.kill('fade');
      });
    await over();
    await page.waitForSelector('.endless-results', { timeout: 60_000 });
    await page.getByRole('button', { name: /run again/i }).tap();
    await page.waitForFunction(
      () => {
        const v = (window as any).__vs;
        return ['ready', 'playing'].includes(v.debugEndless()?.mode) && v.debugEndless().falls === 0;
      },
      null,
      { timeout: 90_000 },
    );
  });
});

test.describe('upright', () => {
  test.use(phone(390, 844));

  test('it starts and runs upright, nothing hangs off the sides, and turning the phone pauses', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const wide = () =>
      page.evaluate(() => {
        const w = document.documentElement;
        return w.scrollWidth <= w.clientWidth;
      });
    await start(page);
    await page.waitForFunction(() => (window as any).__vs.debugEndless().distance > 2, null, {
      timeout: 60_000,
    });
    expect(await wide()).toBe(true);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await state(page)).mode).toBe('paused');
    await page.getByRole('button', { name: 'Resume' }).tap();
    await expect.poll(async () => (await state(page)).mode).toBe('playing');
  });
});

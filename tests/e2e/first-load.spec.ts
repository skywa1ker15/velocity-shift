/** The title on a slow or broken connection: it is up before the game, and a press on it is kept. */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU, runBegins } from './helpers';
import { ROUTE_GEN } from '../../src/endless/sector';
import { encodeChallenge } from '../../src/share/challenge';

const PHYSICS = /\.wasm$/;
const mode = (page: Page) => page.evaluate(() => (window as any).__vs?.mode);
/** Hold the physics back until told. */
async function holdPhysics(page: Page) {
  let let_go = () => {};
  const held = new Promise<void>((r) => (let_go = r));
  await page.route(PHYSICS, async (route) => {
    await held;
    await route.continue();
  });
  return let_go;
}

test('a click before the game has loaded is kept, and the run starts by itself', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
  const release = await holdPhysics(page);
  await page.goto('/');
  await expect(page.locator('.title')).toContainText('Still loading');
  await page.mouse.click(640, 300);
  await expect(page.locator('.title')).toContainText('Your run starts by itself');
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('game');
  await page.waitForFunction(() => (window as any).__vs);
  expect(await mode(page)).toBe('idle');
  release();
  await runBegins(page);
  // no second click: the mouse and the sound came with the first
  expect(await page.evaluate(() => document.pointerLockElement?.id)).toBe('game');
  expect(await page.evaluate(() => (window as any).__vs.audio.ctx.state)).toBe('running');
  // the menu's world was left out: it comes when the menu does
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  await page.waitForFunction(() => (window as any).__vs.menuSim);
  expect(errors).toEqual([]);
});

test('an early press leads where it should: the Menu button, ?menu, and Esc on the way', async ({ page }) => {
  let release = await holdPhysics(page);
  await page.goto('/');
  await page.click('.title-menu');
  await expect(page.locator('.title')).toContainText('The menu opens');
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  release();
  await page.waitForSelector('.menu', { timeout: 60_000 });

  await page.unroute(PHYSICS);
  release = await holdPhysics(page);
  await page.goto(TO_MENU);
  await page.waitForSelector('.title');
  await page.keyboard.press('Enter');
  await expect(page.locator('.title')).toContainText('The menu opens');
  release();
  await page.waitForSelector('.menu', { timeout: 60_000 });

  await page.unroute(PHYSICS);
  release = await holdPhysics(page);
  await page.goto('/');
  await page.waitForSelector('.title');
  await page.mouse.click(640, 300);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  // Esc: the mouse is free, and a browser does not give it again without a press
  await page.evaluate(() => {
    const w = window as any;
    w.__lock = Element.prototype.requestPointerLock;
    Element.prototype.requestPointerLock = () => Promise.reject(new Error('no press'));
    document.exitPointerLock();
  });
  release();
  // the mouse was let go: the run is laid out and waits for a click
  await page.waitForSelector('.run-ask', { timeout: 90_000 });
  await page.evaluate(() => (Element.prototype.requestPointerLock = (window as any).__lock));
  await page.click('.run-ask .primary');
  await runBegins(page);
});

test('a gamepad button before the game has loaded starts the run, on the pad', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'Xbox', mapping: 'standard', index: 0, connected: true, axes: [0, 0, 0, 0], buttons };
    (window as any).__press = (on: boolean) => (buttons[0] = { pressed: on, touched: on, value: +on });
    navigator.getGamepads = () => [pad] as any;
  });
  const release = await holdPhysics(page);
  await page.goto('/');
  await page.waitForSelector('.title');
  await page.evaluate(() => (window as any).__press(true));
  await expect(page.locator('.title')).toContainText('Your run starts by itself');
  await page.evaluate(() => (window as any).__press(false));
  release();
  await runBegins(page);
  await expect(page.locator('html')).toHaveAttribute('data-device', 'pad');
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('an early tap starts the run, with touch controls', async ({ page }) => {
    const release = await holdPhysics(page);
    await page.goto('/');
    await expect(page.locator('.title')).toContainText(/tap to play/i);
    await page.tap('.title .logo');
    await expect(page.locator('.title')).toContainText('Your run starts by itself');
    release();
    await runBegins(page);
    expect(await page.evaluate(() => (window as any).__vs.touch.inUse)).toBe(true);
    await expect(page.locator('.t-pause')).toBeVisible();
  });
});

test('physics that never arrives is told, and trying again works, on a challenge link too', async ({
  page,
}) => {
  await page.route(PHYSICS, (route) => route.abort());
  await page.goto('/');
  await page.waitForSelector('.title');
  await page.mouse.click(640, 300);
  const told = page.locator('[data-notice=load-failed]');
  await expect(told).toContainText('did not finish loading', { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
  await page.unroute(PHYSICS);
  await told.getByRole('button', { name: 'Try again' }).click();
  await page.waitForSelector(TITLE, { timeout: 90_000 });

  await page.route(PHYSICS, (route) => route.abort());
  await page.goto('/?c=nonsense');
  await expect(told).toBeVisible({ timeout: 30_000 });
  await page.unroute(PHYSICS);
  await told.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('[data-ready=link-bad]')).toBeVisible({ timeout: 60_000 });
});

test('a challenge link opens on its challenge, and one click runs that route', async ({ page }) => {
  const code = encodeChallenge({ gen: ROUTE_GEN, seed: 7, doors: ['safe'], distance: 120, style: 0 });
  await page.goto('/?c=' + code);
  const card = page.locator('.route-card');
  await expect(card).toContainText('120 m', { timeout: 60_000 });
  await expect(page.locator('.title')).toHaveCount(0);
  await card.locator('.primary').click();
  await runBegins(page);
  expect(await page.evaluate(() => (window as any).__vs.endless.seed)).toBe(7);
});

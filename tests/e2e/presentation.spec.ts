/** The presentation contract (core/presentation.ts): simulation events reach the bus the layers listen on. */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU } from './helpers';

async function boot(page: Page) {
  await page.goto(TO_MENU);
  await page.waitForSelector(TITLE, { timeout: 90_000 });
  await page.evaluate(() => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset: 'low', unlockAll: true, tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

test('presentation bus: slashes, hits, breaks, moves and sword forms are announced', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('awakening'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugManual = true;
    g.debugSlash = true;
    const before = g.debugPresentation();
    let cuts = 0;
    for (let i = 0; i < 400 && cuts < 2; i++) cuts = g.debugStep(12).cuts;
    const played = g.debugPresentation();
    // a sword power-up transforms the blade; when it is forced to end the blade returns
    g.sim.evo.grantPower('burst');
    g.debugStep(2);
    const powered = g.debugPresentation();
    g.sim.evo.power.burst = 0;
    g.debugStep(2);
    const after = g.debugPresentation();
    const worn = g.debugForm('frost');
    return { before, played, powered, after, worn, cuts };
  });
  expect(r.before.form).toBe('base');
  expect(r.cuts).toBeGreaterThanOrEqual(2);
  expect(r.played.counts.slash).toBeGreaterThanOrEqual(2);
  expect(r.played.counts.hit).toBeGreaterThanOrEqual(2);
  expect(r.played.counts.destroy).toBe(r.played.counts.hit);
  expect(r.played.counts.move).toBeGreaterThan(0);
  expect(r.powered.form).toBe('inferno');
  expect(r.powered.counts.power).toBeGreaterThanOrEqual(1);
  expect(r.after.form).toBe('base');
  expect(r.after.counts.swordForm).toBeGreaterThanOrEqual(2);
  expect(r.worn).toBe('frost');
});

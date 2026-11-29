/**
 * Combat layer, in a real browser: the existing game is untouched by it. A course has no combat
 * layer, the campaign's weapon keys (1..7, alternate attack) are bound but do nothing there, and
 * the sword still answers its own key through the real input path.
 *
 * (There is nothing to look at yet: enemies are drawn by the enemy presentation layer, and no
 * campaign zone is in the build. The combat simulation itself is covered by tests/sim/combat-*.)
 */
import { expect, test, type Page } from '@playwright/test';

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
  await page.addInitScript(() => {
    (window as any).__vsAllowUnlocked = true;
  });
});

test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

async function boot(page: Page) {
  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate(() => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset: 'low', tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

const snap = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__vs;
    return {
      mode: g.debugState().mode,
      combat: g.sim.combat,
      swordPhase: g.sim.sword.phase,
      slashes: g.sim.stats.slashes,
      pos: g.debugState().pos as number[],
    };
  });

test('a course has no combat layer; the campaign keys are bound and do nothing; the sword still works', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.hud');

  const bindings = await page.evaluate(() => (window as any).__vs.input.bindings);
  expect(bindings.weapon1).toEqual(['Digit1']);
  expect(bindings.weapon7).toEqual(['Digit7']);
  expect(bindings.alt).toEqual(['KeyZ', 'Mouse2']);
  expect(bindings.attack).toEqual(['Mouse0', 'KeyF']);

  const before = await snap(page);
  expect(before.mode).toBe('playing');
  expect(before.combat).toBeNull();
  expect(before.swordPhase).toBe(0);

  // weapon slots and the alternate attack: nothing happens on a course
  for (const key of ['Digit1', 'Digit2', 'Digit5', 'Digit7', 'KeyZ']) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  const after = await snap(page);
  expect(after.mode).toBe('playing');
  expect(after.swordPhase).toBe(0);
  expect(after.slashes).toBe(0);
  expect(after.combat).toBeNull();

  // the sword's own key still swings it, through the real input path
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => (window as any).__vs.sim.stats.slashes === 1, undefined, {
    timeout: 30_000,
  });
  expect((await snap(page)).slashes).toBe(1);
});

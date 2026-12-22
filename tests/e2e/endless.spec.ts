/** The endless run in the browser: menu, ready card, HUD, the change of sector, lives and the result. */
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
  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.updateSettings({ preset: 'low' }));
  await page.click('.title');
  await page.waitForSelector('.menu');
});

test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

const SHOTS = process.env.ENDLESS_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const run = (page: Page) => page.evaluate(() => (window as any).__vs.debugEndless());

test('Play starts an endless run; the gate leads into the next sector with everything carried over', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await shot(page, 'menu');
  await expect(page.locator('.btn.play')).toContainText('Endless Run');
  await page.click('.btn.play');
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await shot(page, 'ready');
  // from here on a fixed run: the autopilot does not get through every one with upgrades in play
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.evoSeed = 5;
    void g.startEndless(1);
  });
  await page.waitForSelector('.ready-card', { state: 'detached' });
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.endless-where');
  await expect(page.locator('.lives i.on')).toHaveCount(3);

  // the real keyboard moves the runner and the distance counts
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window as any).__vs.debugEndless().distance > 8, null, {
    timeout: 60_000,
  });
  await page.keyboard.up('KeyW');
  await shot(page, 'hud');

  // the autopilot takes the runner to the gate
  await page.evaluate(() => (window as any).__vs.debugBot(null, 240));
  const before = await run(page);
  expect(before.sector).toBe(1);
  expect(before.distance).toBeGreaterThan(400);
  await page.waitForFunction(
    () => {
      const e = (window as any).__vs.debugEndless();
      return e.sector === 2 && !e.shifting;
    },
    null,
    { timeout: 120_000 },
  );
  const after = await run(page);
  expect(after.mode).toBe('playing');
  expect(after.distance).toBeGreaterThanOrEqual(before.distance);
  expect(after.seconds).toBeGreaterThanOrEqual(before.seconds);
  expect(after.look).not.toBe(before.look);
  await expect(page.locator('.endless-where')).toContainText('Sector 2');
  await page.waitForTimeout(700);
  await shot(page, 'sector2');
});

test('turning back warns; three falls end the run; the result is kept and a new run starts from it', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.evaluate(() => (window as any).__vs.startEndless(7));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.endless-where');
  await page.evaluate(() => (window as any).__vs.debugAdvance(4, { moveZ: 1 }));
  // face the way back and run
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.input.setLook(g.input.yaw + Math.PI, 0);
  });
  await page.keyboard.down('KeyW');
  await page.waitForSelector('.wrongway', { timeout: 60_000 });
  await shot(page, 'wrongway');
  await page.keyboard.up('KeyW');

  // (the Fade may have caught them on the way back already)
  for (;;) {
    await page.waitForFunction(
      () => !(window as any).__vs.sim.dead || (window as any).__vs.debugEndless().lives === 0,
      null,
      { timeout: 30_000 },
    );
    const { lives } = await run(page);
    if (!lives) break;
    await page.evaluate(() => {
      const g = (window as any).__vs;
      if (!g.sim.dead) g.sim.kill('fade');
    });
    const left = (await run(page)).lives;
    if (left) await expect(page.locator('.lives i.on')).toHaveCount(left, { timeout: 30_000 });
    if (left === 1) await shot(page, 'caught');
  }
  await page.waitForSelector('.endless-results', { timeout: 60_000 });
  if (SHOTS) await page.waitForTimeout(1500);
  await shot(page, 'result');
  await expect(page.locator('.endless-results .record')).toHaveText('First run');
  const kept = await page.evaluate(() => {
    const g = (window as any).__vs;
    return { e: g.save.data.endless, runs: g.save.data.totals.runs, deaths: g.save.data.totals.deaths };
  });
  expect(kept.e.runs).toBe(1);
  expect(kept.e.best).toBeGreaterThan(10);
  expect(kept.runs).toBe(1);
  expect(kept.deaths).toBe(3);

  await page.click('text=Run Again');
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  expect((await run(page)).lives).toBe(3);
  await page.click('.ready-card .ghost');
  await page.waitForSelector('.menu');
  await expect(page.locator('.btn.play')).toContainText('Best');
  // leaving before running a step is not a run
  expect(await page.evaluate(() => (window as any).__vs.save.data.endless.runs)).toBe(1);

  // a course afterwards is an ordinary course
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.hud');
  await expect(page.locator('.endless-where')).toHaveCount(0);
});

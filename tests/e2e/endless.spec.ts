/** The endless run in the browser: menu, start, HUD, the change of sector, lives and the result. */
import { expect, test, type Page } from '@playwright/test';
import { TO_MENU, runBegins } from './helpers';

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
  await page.goto(TO_MENU);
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
  // one click, and no card in the way: the Fade waits for the first step
  await runBegins(page);
  await expect(page.locator('.start-line')).toContainText('Move to start');
  await shot(page, 'start');
  // from here on a fixed run: the autopilot does not get through every one with upgrades in play
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.evoSeed = 5;
    void g.startEndless(1);
  });
  await page.waitForSelector('.endless-where', { state: 'detached' });
  await runBegins(page);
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
  expect(before.distance).toBeGreaterThan(150);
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
  await runBegins(page);
  // (well past the first lesson, by the autopilot: there is a way back to run)
  await page.evaluate(() => (window as any).__vs.debugBot(null, 7));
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
  await runBegins(page);
  expect((await run(page)).lives).toBe(3);
  await page.keyboard.press('KeyP');
  await page.click('text=Return to Main Menu');
  await page.click('text=Yes, leave');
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

test('the daily run: one route a day, the best try races as a ghost, and the HUD keeps to what matters', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const g = <T>(f: () => T) => page.evaluate(f);
  await expect(page.locator('[data-menu=daily]')).toContainText('New route');
  await expect(page.locator('[data-menu=race]')).toHaveCount(0);
  await page.click('[data-menu=daily]');
  await runBegins(page);
  await expect(page.locator('.start-line')).toContainText('the same for everyone');
  const first = await g(() => ({
    seed: (window as any).__vs.endless.seed,
    day: (window as any).__vs.endless.day,
  }));

  // real frames: the run records itself
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window as any).__vs.debugEndless().distance > 15, null, {
    timeout: 60_000,
  });
  // the score and the lives stay up; the Fade while it is far off, the clock and the gauges step aside
  const seen = (sel: string) =>
    page.evaluate((s) => {
      let k = 1;
      for (let e = document.querySelector(s); e; e = e.parentElement) k *= +getComputedStyle(e).opacity;
      return k;
    }, sel);
  for (const s of ['.timer', '.speed', '.fade-meter', '.dash'])
    await expect.poll(() => seen(s), { message: s, timeout: 20_000 }).toBeLessThan(0.05);
  for (const s of ['.lives', '[data-endless=distance]']) expect(await seen(s), s).toBeGreaterThan(0.9);

  // a surge is announced
  await g(() => (window as any).__vs.endless.enterPhase('warn'));
  await expect(page.locator('.callout.fade')).toContainText('The Fade surges', { ignoreCase: true });
  await expect.poll(() => seen('.fade-meter'), { timeout: 10_000 }).toBeGreaterThan(0.9);
  await page.keyboard.up('KeyW');
  await g(() => {
    const v = (window as any).__vs;
    v.endless.lives = 1;
    if (!v.sim.dead) v.sim.kill('fade');
  });
  await page.waitForSelector('.endless-results', { timeout: 60_000 });
  await expect(page.locator('[data-endless=day]')).toContainText('Your best today');

  // the next try: the same route, with the first one running it
  await page.click('text=Run Again');
  await runBegins(page);
  expect(
    await g(() => ({ seed: (window as any).__vs.endless.seed, day: (window as any).__vs.endless.day })),
  ).toEqual(first);
  await g(() => (window as any).__vs.input.setLook((window as any).__vs.input.yaw, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window as any).__vs.sim.stats.started, null, { timeout: 30_000 });
  await page.keyboard.up('KeyW');
  await page.waitForFunction(() => (window as any).__vs.ghost.group.visible, null, { timeout: 30_000 });
  await shot(page, 'ghost');

  // leaving keeps the better run, and it can be raced from the menu
  await g(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  await expect(page.locator('[data-menu=daily]')).toContainText('Today');
  await page.click('[data-menu=race]');
  await runBegins(page);
  await expect(page.locator('.start-line')).toContainText('Your ghost');
  expect(await g(() => (window as any).__vs.endless.seed)).toBe(first.seed);
  expect(await g(() => (window as any).__vs.rival[0].length)).toBeGreaterThan(100);
});

test('a first visit: one click on the title and you are running; the way to the menu stays open', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.updateSettings({ preset: 'low' }));
  await page.click('.title');
  await runBegins(page);
  await expect(page.locator('.start-line')).toContainText('Move to start');
  await page.keyboard.down('KeyW');
  await page.waitForSelector('.start-line', { state: 'detached', timeout: 60_000 });
  // the first move the route asks for is named, with its key
  await page.waitForSelector('.prompt.coach kbd', { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyP');
  await expect(page.locator('.pause')).toBeVisible();

  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  if (await page.locator('.title-menu').count()) await page.click('.title-menu');
  else await page.click('.title');
  await page.waitForSelector('.menu');
});

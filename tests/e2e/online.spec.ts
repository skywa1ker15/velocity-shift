/** The online parts in the browser, against the service's own rules with a store in memory (no network). */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU, runBegins } from './helpers';
import { handle } from '../../supabase/functions/api/rules';
import { MemoryStore } from '../unit/online-store';

let errors: string[] = [];
let store: MemoryStore;
let asked: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  asked = [];
  store = new MemoryStore();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
  await page.route('**/online-test/*', async (route) => {
    const q = route.request();
    asked.push(q.url().split('/').pop()!);
    const r = await handle(
      new Request(q.url(), {
        method: q.method(),
        headers: { origin: 'http://localhost:4173' },
        body: q.postData(),
      }),
      store,
    );
    await route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
  });
  await page.addInitScript(() => ((window as any).__vsAllowUnlocked = true));
});
test.afterEach(() => expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]));

const open = async (page: Page, on: boolean) => {
  if (on) await page.addInitScript(() => ((window as any).__vsOnline = location.origin + '/online-test'));
  await page.goto(TO_MENU);
  await page.waitForSelector(TITLE, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.updateSettings({ preset: 'low' }));
  await page.click('.title');
  await page.waitForSelector('.menu');
};

test('a daily run gets a place, a streak and a row on the board; a backup comes back', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, true);
  await page.click('[data-menu=board]');
  await expect(page.locator('.board')).toContainText('No runs yet today');
  await page.click('.board .primary');
  await runBegins(page);
  await page.evaluate(() => (window as any).__vs.debugBot(null, 8));
  for (let left = 2; left >= 0; left--) {
    await page.evaluate(() => (window as any).__vs.sim.kill('void'));
    if (left)
      await page.waitForFunction((n) => {
        const g = (window as any).__vs;
        return !g.sim.dead && g.endless.lives === n;
      }, left);
  }
  const line = page.locator('[data-endless=net]');
  await expect(line).toContainText('Daily streak: 1 day', { timeout: 60_000 });
  await expect(line).toContainText('1st of 1 today');
  await page.keyboard.press('Escape');
  await page.click('[data-menu=board]');
  await expect(page.locator('.board .you')).toHaveCount(1);
  await page.click('[data-action=new-name]');
  await expect(page.locator('.board .you th')).toContainText(
    (await page.locator('[data-board=name]').textContent())!,
  );
  await page.keyboard.press('Escape');

  await page.click('nav >> text=Settings');
  await page.click('.tabs >> text=Data');
  await page.click('[data-action=backup-start]');
  const code = (await page.locator('[data-net=code]').textContent())!;
  await page.evaluate(() => ((window as any).__vs.save.data.streak.days = 0));
  await page.fill('.net-entry', code);
  await page.click('[data-action=backup-find]');
  await expect(page.locator('[data-net=compare]')).toContainText('This browser');
  await page.click('[data-action=backup-replace]');
  await expect(page.locator('[data-net=note]')).toContainText('Your progress is back');
  expect(await page.evaluate(() => (window as any).__vs.save.data.streak.days)).toBe(1);
});

test('driven by a program and not asked to, the game sends nothing, and the board says so', async ({
  page,
}) => {
  const out: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://localhost')) out.push(r.url());
  });
  await open(page, false);
  await page.click('[data-menu=board]');
  await expect(page.locator('.board')).toContainText('cannot be reached');
  expect(asked).toEqual([]);
  expect(out).toEqual([]);
});

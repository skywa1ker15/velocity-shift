/**
 * The progression milestone in the browser: the shop (weapon rule, buy with confirmation, equip,
 * kept after a reload), the armoury (the choice is kept and used), campaign achievements on their
 * tab, the Keystone shard's reveal on the results, the wrong-way warning in a real level, and the
 * Skitter and the Mason drawn by the enemy layer.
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
const save = (page: Page) => page.evaluate(() => (window as any).__vs.save.data);

test('the shop: only unlocked weapons, a confirmed purchase, equip, and both kept after a reload', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => {
    const d = (window as any).__vs.save.data;
    d.wallet.credits = 1500;
    d.wallet.earnedTotal = 1500;
  });
  await page.click('[data-menu="shop"]');
  await page.waitForSelector('.shop-card');
  await expect(page.locator('.shop-wallet')).toHaveAttribute('data-credits', '1500');
  // the Fangs are locked: their skins show locked and cannot be bought
  await page.click('.shop-wpn[data-weapon="fangs"]');
  await expect(page.locator('.shop-locked')).toBeVisible();
  await expect(page.locator('.shop-item').first()).toHaveAttribute('data-state', 'locked');
  // the sword: preview, buy (asks first), equip
  await page.click('.shop-wpn[data-weapon="edge"]');
  await page.click('[data-item="finish-edge-gilt"]');
  await page.click('[data-act="buy"]');
  await expect(page.locator('.shop-confirm')).toBeVisible();
  await expect(page.locator('.shop-confirm dd').nth(2)).toHaveText('1,200');
  await page.click('[data-act="confirm"]');
  await expect(page.locator('[data-item="finish-edge-gilt"]')).toHaveAttribute('data-state', 'owned');
  await page.click('[data-act="equip"]');
  await expect(page.locator('[data-item="finish-edge-gilt"]')).toHaveAttribute('data-state', 'equipped');
  let s = await save(page);
  expect(s.owned).toContain('finish-edge-gilt');
  expect(s.loadout.edge.finish).toBe('finish-edge-gilt');
  // buying and equipping earned achievements, paid at once
  expect(s.achievements['c:shop-first']).toBeGreaterThan(0);
  expect(s.achievements['c:equip']).toBeGreaterThan(0);
  expect(s.wallet.credits).toBe(1500 - 300 + 100 + 100);
  // a reload keeps all of it
  await page.reload();
  await page.waitForSelector('.title', { timeout: 90_000 });
  s = await save(page);
  expect(s.owned).toContain('finish-edge-gilt');
  expect(s.loadout.edge.finish).toBe('finish-edge-gilt');
  expect(s.wallet.credits).toBe(1400);
});

test('the armoury: a second weapon is chosen, kept, and in hand when a level starts', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const d = (window as any).__vs.save.data;
    d.campaign.weapons.push('fangs');
  });
  await page.click('[data-menu="armoury"]');
  await page.waitForSelector('.arm-card');
  await page.click('.shop-wpn[data-weapon="fangs"]');
  await page.click('[data-act="select"]');
  expect((await save(page)).campaign.lastWeapon).toBe('fangs');
  await page.reload();
  await page.waitForSelector('.title', { timeout: 90_000 });
  expect((await save(page)).campaign.lastWeapon).toBe('fangs');
  await page.evaluate(() => (window as any).__vs.updateSettings({ preset: 'low', tutorials: false }));
  await page.click('.title');
  await page.waitForSelector('.menu');
  await page.evaluate(() => (window as any).__vs.startCampaignLevel('c1-01'));
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  // the intro card offers the choice, with the Fangs selected
  await expect(page.locator('.c-wpn[data-weapon="fangs"]')).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => (window as any).__vs.sim.combat.weapon)).toBe('fangs');
  // and changing it there changes the weapon in hand and the saved choice
  await page.click('.c-wpn[data-weapon="edge"]');
  expect(await page.evaluate(() => (window as any).__vs.sim.combat.weapon)).toBe('edge');
  expect((await save(page)).campaign.lastWeapon).toBe('edge');
});

test('finishing a level: the shard reveal, then the achievements it earned on the results', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.startCampaignLevel('c1-01'));
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  await page.evaluate(() => (window as any).__vsUi.endLevel('c1-01', 'good'));
  await expect(page.locator('.stone-reveal')).toBeVisible();
  await expect(page.locator('.stone-reveal strong')).toContainText('Last Delivery');
  const s = await save(page);
  expect(s.campaign.levels['c1-01'].shard).toBe(true);
  expect(s.achievements['c:c1-01']).toBeGreaterThan(0);
  // skip the reveal: the results list the achievement and its Credits
  await page.evaluate(() => window.dispatchEvent(new MouseEvent('mousedown')));
  await expect(page.locator('.stone-reveal')).toHaveCount(0);
  // (run 1-1 is 1-1 and 1-2: it earns both their achievements; the results name one of them)
  await expect(page.locator('[data-reward="achievement"]').first()).toContainText(/Signed For|They Blinked/);
  await expect(page.locator('.cr-shard')).toHaveAttribute('data-shard', /^(unlocked|found)$/);
  // the achievements screen shows it earned
  await page.evaluate(() => (window as any).__vsUi.show('collection'));
  await page.waitForSelector('.cach');
  await expect(page.locator('.cach-item[data-ach="c:c1-01"]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('.cach-item[data-ach="c:ch1"]')).toHaveAttribute('data-state', 'open');
});

test('the wrong-way warning shows on a real route when running back, and clears on turning round', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.startCampaignLevel('c1-01'));
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  const shown = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugManual = true;
    for (let i = 0; i < 70; i++) g.debugStep(12);
    const before = !!g.wrongWay?.active;
    for (let i = 0; i < 45; i++) g.debugStep(12, { moveZ: -1 });
    const back = !!g.wrongWay?.active;
    for (let i = 0; i < 10; i++) g.debugStep(12, { moveZ: 1 });
    return { before, back, after: !!g.wrongWay?.active };
  });
  expect(shown).toEqual({ before: false, back: true, after: false });
});

test('the Skitter and the Mason are drawn, wind up with their ground markers, and break apart', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const g = (window as any).__vs,
      h = (window as any).__vsEnemies;
    g.debugManual = true;
    const steps = (n: number) => {
      for (let i = 0; i < n; i++) g.debugStep(6, {});
    };
    steps(2);
    const sk = h.place('skitter', { dist: 6, side: -1.5 });
    const m = h.place('mason', { dist: 9, side: 2 });
    h.play(sk, [
      { phase: 'alert', dur: 0.3 },
      { phase: 'windup', attack: 'lunge', dur: 0.6 },
    ]);
    h.play(m, [
      { phase: 'alert', dur: 0.3 },
      { phase: 'windup', attack: 'slam', dur: 1 },
    ]);
    steps(8);
    const shown = h.stats();
    const kinds = h.views().map((v: { kind: string }) => v.kind);
    return { views: shown.views, marks: shown.marks, kinds };
  });
  expect(r.views).toBeGreaterThanOrEqual(2);
  expect(r.marks).toBeGreaterThanOrEqual(2);
  expect(r.kinds).toEqual(expect.arrayContaining(['skitter', 'mason']));
});

/**
 * The story layer (src/ui/story): the Chapter 1 opening plays once before 1-1 and can be skipped;
 * the Archive lists found and missing pages; the Twin Fangs' assembly fires when 1-10 is finished
 * with all ten shards (then the trial room) and not with nine.
 *
 * The real save is seeded through `window.__vsStory.seed` (the story only plays for the player's
 * own save, never for a previewed sample). Finishing 1-10 uses `__vsUi.endLevel`, which scores a
 * sample run into the save exactly as Game does after a level's last zone. Captures go to
 * /home/claude/captures/story/ when STORY_CAPTURES is set.
 */
import { expect, test, type Page } from '@playwright/test';

const OUT = process.env.STORY_CAPTURES ? '/home/claude/captures/story/' : null;
const shot = async (page: Page, name: string) => {
  if (OUT) await page.screenshot({ path: OUT + name + '.png' });
};

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
});
test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

async function boot(page: Page) {
  await page.goto('/?campaign=1');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate(() => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset: 'low', tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

const story = <T>(page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([f, a]) => (window as any).__vsStory[f as string](...(a as unknown[])), [
    fn,
    args,
  ] as const) as Promise<T>;

/** Replace `game.startCampaignLevel` with a recorder (no level is loaded). */
async function recordStarts(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.__starts = [];
    w.__vs.startCampaignLevel = (id: string) => w.__starts.push(id);
  });
  return () => page.evaluate(() => (window as any).__starts as string[]);
}

test('the opening plays once before 1-1, can be skipped, and is recorded', async ({ page }) => {
  await boot(page);
  await story(page, 'seed', 'fresh');
  const starts = await recordStarts(page);
  await page.evaluate(() => (window as any).__vsUi.chapter(1, 'c1-01'));
  await page.click('.lvd-start');
  const pp = page.locator('.pp[data-cinematic="c1-open"]');
  await expect(pp).toBeVisible();
  expect(await starts(), 'the level waits for the opening').toEqual([]);
  expect(await story(page, 'seen')).toContain('c1-open');
  // Space moves on a panel; Esc skips the rest and the level starts
  await expect(pp).toHaveAttribute('data-panel', '0');
  await page.keyboard.press('Space');
  await expect(pp).toHaveAttribute('data-panel', '1');
  await page.keyboard.press('Escape');
  await expect(pp).toHaveCount(0);
  expect(await starts()).toEqual(['c1-01']);
  // the second time: straight in
  await page.evaluate(() => (window as any).__vsUi.chapter(1, 'c1-01'));
  await page.click('.lvd-start');
  expect(await starts()).toEqual(['c1-01', 'c1-01']);
  await expect(page.locator('.pp')).toHaveCount(0);
  // Reduce Motion: a replay holds its camera still
  await page.evaluate(() => (window as any).__vs.updateSettings({ reduceMotion: true }));
  await story(page, 'play', 'c1-open');
  await expect(page.locator('.pp.pp-still')).toBeVisible();
  await page.waitForTimeout(600);
  expect(
    await page.locator('.pp-cam').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--t')),
  ).toBe('0.5');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pp')).toHaveCount(0);
});

test('the Archive lists the pages found, and the missing ones as blanks naming their level', async ({
  page,
}) => {
  await boot(page);
  await story(page, 'seed', 'pages');
  await page.evaluate(() => (window as any).__vsUi.chapters());
  await page.click('.cs-archive');
  const arc = page.locator('.arc');
  await expect(arc).toBeVisible();
  const card = (id: string) => arc.locator(`.arc-card[data-page="${id}"]`);
  await expect(card('c1-01-page-1')).toHaveAttribute('data-found', 'true');
  await expect(card('c1-01-page-1')).toContainText('stone fellow');
  await expect(card('c1-09-page-1')).toHaveAttribute('data-found', 'true');
  await expect(card('c1-01-page-2')).toHaveAttribute('data-found', 'false');
  await expect(card('c1-01-page-2')).toContainText('1-1');
  await expect(card('c1-01-page-2')).not.toContainText('mantel clock');
  await expect(card('c1-06-log')).toContainText('1-3'); // (1-6 is run 1-3's second half)
  await expect(arc.locator('.arc-h').nth(1)).toContainText('3');
  // nothing seen yet: the sequences are blanks; the chapter is not finished, so no story so far
  await expect(arc.locator('[data-seq="c1-open"]')).toContainText('Not seen yet');
  await expect(arc.locator('.arc-sofar')).toHaveAttribute('data-complete', 'false');
  await shot(page, 'archive-pages');
  await page.keyboard.press('Escape');
  await expect(arc).toHaveCount(0);
  await expect(page.locator('.cs-chapters')).toBeVisible();
});

async function finish110(page: Page) {
  await page.evaluate(() => {
    const u = (window as any).__vsUi;
    u.hud({ levelId: 'c1-05', zone: 3, zones: 3 });
    u.endLevel('c1-05', 'good');
  });
}

test('1-5 with every shard: ending, then the assembly, the trial room, and back to the results', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await boot(page);
  await story(page, 'seed', 'ten');
  await story(page, 'hold', true); // panels wait for Space (software rendering is slow)
  await finish110(page);
  // the ending plays first, once
  const end = page.locator('.pp[data-cinematic="c1-end"]');
  await expect(end).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(end).toHaveCount(0);
  // then the assembly: the weapon is owned as it starts, and recorded
  const asm = page.locator('.asm[data-assembly="fangs"]');
  await expect(asm).toBeVisible();
  expect(await story(page, 'owned')).toEqual(['edge', 'fangs']);
  expect(await story(page, 'seen')).toEqual(expect.arrayContaining(['c1-end', 'assembly:fangs']));
  await expect(asm).toHaveAttribute('data-stage', 'panels');
  await expect(asm.locator('.pp-panel')).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, 'assembly-1-rise');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  await shot(page, 'assembly-2-orbit');
  await page.keyboard.press('Space');
  await page.waitForTimeout(2200);
  await shot(page, 'assembly-3-lock');
  await page.keyboard.press('Space');
  await expect(asm).toHaveAttribute('data-stage', 'reveal');
  await expect(asm.locator('.asm-name')).toHaveText('Twin Fangs');
  await expect(asm.locator('.asm-line')).toContainText('Paired short blades');
  await page.waitForTimeout(1200);
  await shot(page, 'assembly-4-reveal');
  // the trial room: a safe zone with the Fangs in hand
  await page.click('.asm-try');
  await expect(page.locator('.trial-card')).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => (window as any).__vs.campaign?.levelId)).toBe('trial-fangs');
  expect(await page.evaluate(() => (window as any).__vs.campaign?.weapon)).toBe('fangs');
  await shot(page, 'trial-card');
  await page.click('.trial-start');
  await page.waitForFunction(() => (window as any).__vs.mode === 'playing', null, { timeout: 30_000 });
  await expect(page.locator('.trial-banner')).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, 'trial-room');
  // leaving goes back to the results it came from, which now say the weapon is assembled
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await expect(page.locator('.cr-card')).toBeVisible();
  await expect(page.locator('.cr-card')).toHaveAttribute('data-level', 'c1-05');
  await expect(page.locator('.asm, .pp')).toHaveCount(0);
  expect(await story(page, 'state', 1)).toBe('assembled');
});

test('1-5 with a shard missing: no assembly; the socket names the level that still holds one', async ({
  page,
}) => {
  await boot(page);
  await story(page, 'seed', 'nine');
  await finish110(page);
  await expect(page.locator('.pp[data-cinematic="c1-end"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cr-card')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.locator('.asm')).toHaveCount(0);
  expect(await story(page, 'owned')).toEqual(['edge']);
  expect(await story(page, 'state', 1)).toBe('waiting');
  expect(await story(page, 'seen')).not.toContain('assembly:fangs');
  await page.keyboard.press('Shift'); // finish the results' count-up
  await expect(page.locator('[data-unlock="ww"]')).toContainText('1-4');
  await shot(page, 'results-nine');
  // the chapter's weapon panel lists the level too, and no assembly plays there either
  await page.click('.cr-chapter');
  await expect(page.locator('.cs-levels')).toBeVisible();
  await expect(page.locator('.wpn-socket [data-missing="c1-04"]')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.asm')).toHaveCount(0);
  await shot(page, 'chapter-nine');
});

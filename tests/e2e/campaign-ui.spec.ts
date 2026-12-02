/**
 * The campaign interface (src/ui/campaign): the hidden-by-default entry, chapter select, level
 * select with its four level states, the weapon panel, the results screen fed a sample outcome,
 * the campaign settings (difficulty, export and import by code, typed reset) and the HUD additions.
 *
 * Sample progress and outcomes come from the `window.__vsUi` debug hook (src/ui/campaign/debug.ts),
 * which previews them without touching the stored save. The level runtime is not part of this
 * build, so `game.startCampaignLevel` is replaced by a recorder to prove it is what gets called.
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

async function boot(page: Page, query = '?campaign=1') {
  await page.goto('/' + query);
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate(() => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset: 'low', tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

/** Replace `game.startCampaignLevel` with a recorder; returns a reader for the ids it was given. */
async function recordStarts(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.__starts = [];
    w.__vs.startCampaignLevel = (id: string) => w.__starts.push(id);
  });
  return () => page.evaluate(() => (window as any).__starts as string[]);
}

const preview = (page: Page, p: { save?: string | null; built?: string | string[] | null } | null) =>
  page.evaluate((x) => (window as any).__vsUi.preview(x), p);

/**
 * Wait for the screens' one-off entrance animations (a frame rises 14px as it opens) to finish,
 * so boxes are measured where they come to rest. Under software rendering a frame can take
 * seconds, so a fixed wait is not enough. Endless animations (the locked cards' sheen) are skipped.
 */
const settle = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );

/** Nothing on the page is wider than the window, and the named boxes sit inside it. */
async function expectFits(page: Page, selectors: string[]) {
  await settle(page);
  const r = await page.evaluate((sels) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return {
      pageWide: document.documentElement.scrollWidth - vw,
      boxes: sels.map((s) => {
        const b = document.querySelector(s)?.getBoundingClientRect();
        return b
          ? { s, ok: b.left >= -0.5 && b.top >= -0.5 && b.right <= vw + 0.5 && b.bottom <= vh + 0.5 }
          : { s, ok: false };
      }),
    };
  }, selectors);
  expect(r.pageWide, 'horizontal overflow of the page').toBeLessThanOrEqual(1);
  for (const b of r.boxes) expect(b.ok, `${b.s} is inside the window`).toBe(true);
}

/**
 * Open a sample outcome on the results screen and watch its card from the moment React puts it on
 * the page: under software rendering a frame can take seconds, so a later look could find the
 * reveal already over. With `skip`, a key press or a click is sent as soon as the card is there,
 * and the time until the card shows everything is returned.
 */
const openOutcome = (page: Page, name: string, skip: 'key' | 'click' | null = null) =>
  page.evaluate(
    ([name, skip]) =>
      new Promise<{ o: any; doneAtOpen: boolean; doneAfterMs: number | null }>((resolve) => {
        const old = document.querySelector('.cr-card');
        let o: any = null;
        let card: Element | null = null;
        let t0 = 0;
        let doneAtOpen = false;
        const mo = new MutationObserver(() => {
          if (!card) {
            const c = document.querySelector('.cr-card');
            if (!c || c === old || !o) return;
            card = c;
            t0 = performance.now();
            doneAtOpen = c.classList.contains('is-done');
            if (!skip) {
              mo.disconnect();
              resolve({ o, doneAtOpen, doneAfterMs: null });
              return;
            }
            if (skip === 'key') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
            else window.dispatchEvent(new MouseEvent('mousedown'));
          }
          if (card.classList.contains('is-done')) {
            mo.disconnect();
            resolve({ o, doneAtOpen, doneAfterMs: performance.now() - t0 });
          }
        });
        mo.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        });
        o = (window as any).__vsUi.outcome(name);
      }),
    [name, skip] as const,
  );

/** Text that is cut short (ellipsis) or boxes that scroll, inside `root`. */
const clipped = (page: Page, root: string, textSel: string, scrollSel: string[]) =>
  page.evaluate(
    ([root, textSel, scrollSel]) => {
      const r = document.querySelector(root as string)!;
      const cut = Array.from(r.querySelectorAll<HTMLElement>(textSel as string))
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.textContent);
      const scroll = (scrollSel as string[])
        .map((s) => ({ s, e: r.querySelector<HTMLElement>(s) }))
        .filter((x) => x.e && x.e.scrollHeight > x.e.clientHeight + 1)
        .map((x) => x.s);
      return { cut, scroll };
    },
    [root, textSel, scrollSel] as const,
  );

test('the campaign is released; ?campaign=0 still hides it, leaving the menu as it was', async ({ page }) => {
  await boot(page, '');
  await expect(page.locator('[data-menu="campaign"]')).toBeVisible();
  await boot(page, '?campaign=0');
  await expect(page.locator('[data-menu="campaign"]')).toHaveCount(0);
  await expect(page.locator('.menu nav')).not.toContainText(/campaign|trials/i);
  await expect(page.locator('.menu-list >> text=Level Select')).toBeVisible();
  await expect(page.locator('.btn.play')).toContainText(/Play|Continue/);

  // "Credits" is the currency now: the page about who made the game is About
  await expect(page.locator('.menu-list')).not.toContainText('Credits');
  await page.click('nav >> text=About');
  await expect(page.locator('.credits')).toBeVisible();
  await expect(page.locator('.panel h2')).toHaveText('About');
  await page.keyboard.press('Escape');

  // the course select keeps its name, and no campaign setting shows
  await page.click('text=Level Select');
  await expect(page.locator('.panel h2')).toHaveText('Level Select');
  await expect(page.locator('.lv-card')).toHaveCount(10);
  await page.keyboard.press('Escape');
  await page.click('nav >> text=Settings');
  await page.click('.tabs >> text=Gameplay');
  await expect(page.locator('.cset-diff')).toHaveCount(0);
  await page.click('.tabs >> text=Data');
  await expect(page.locator('[data-action="reset-campaign"]')).toHaveCount(0);
  await expect(page.locator('[data-action="export-code"]')).toHaveCount(0);
  // the reset is the one it always was: two clicks, no typed word
  await page.click('[data-action="reset-all"]');
  await expect(page.locator('[data-action="reset-confirm"]')).toHaveText('Yes, delete everything');
  await expect(page.locator('.cset-typed')).toHaveCount(0);
  await page.click('.set-row >> text=Cancel');
  await expect(page.locator('[data-action="reset-all"]')).toHaveText('Reset progress…');
  await page.keyboard.press('Escape');

  // the hook can turn it on and off without a reload
  await page.evaluate(() => (window as any).__vsUi.campaign(true));
  await expect(page.locator('[data-menu="campaign"]')).toBeVisible();
  await page.evaluate(() => (window as any).__vsUi.campaign(false));
  await expect(page.locator('[data-menu="campaign"]')).toHaveCount(0);
});

test('navigation: menu, Trials, chapter select and level select, by keyboard and mouse', async ({ page }) => {
  await boot(page);
  // the campaign is the front door; the nine courses are the Trials, unchanged
  const entry = page.locator('[data-menu="campaign"]');
  await expect(entry).toBeVisible();
  await expect(entry).toBeFocused();
  await expect(entry).toContainText('Campaign');
  await page.click('[data-menu="trials"]');
  await expect(page.locator('.panel h2')).toHaveText('Trials');
  await expect(page.locator('.lv-card')).toHaveCount(10);
  await expect(page.locator('.lv-card.locked')).toHaveCount(8);
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).toBeVisible();

  // Enter on the focused Campaign entry opens chapter select
  await page.locator('[data-menu="campaign"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cs-chapters')).toBeVisible();
  await expect(page.locator('.ch-card')).toHaveCount(6);

  // the real build: chapter 1 is open with all ten levels built, so it carries no build note
  const ch1 = page.locator('.ch-card[data-chapter="1"]');
  await expect(ch1).toHaveAttribute('data-state', 'open');
  await expect(ch1).not.toContainText(/in this build/);
  await expect(page.locator('.cs-continue')).toContainText('1-1 · Last Delivery');

  // a build with only part of a chapter: the card says how many of its levels are in
  await preview(page, { built: ['c1-01', 'c1-02'] });
  await expect(page.locator('.ch-card[data-chapter="1"]')).toContainText(/2 of 5 levels are in this build/);

  // a build with no campaign level: chapter 1 says so plainly, the rest are locked silhouettes
  await preview(page, { built: [] });
  await expect(page.locator('.ch-card[data-chapter="1"]')).toHaveAttribute('data-state', 'coming');
  await expect(page.locator('.ch-card[data-chapter="1"]')).toContainText('Not yet available');
  await expect(page.locator('.ch-card[data-chapter="1"]')).toContainText('not in this build yet');
  await expect(page.locator('.ch-card.is-locked')).toHaveCount(5);
  await expect(page.locator('.ch-card.is-locked').first()).toBeDisabled();
  await expect(page.locator('.ch-card.is-locked .ch-lock').first()).toBeVisible();
  await expect(page.locator('.ch-card.is-locked').first()).toContainText('Not in this build yet');
  await expect(page.locator('.cs-continue')).toHaveCount(0); // nothing to continue into
  await expect(page.locator('.credits-badge')).toContainText('0');

  // late in a campaign with everything built: five chapters open, the sixth waits on the fifth
  await preview(page, { save: 'late', built: 'all' });
  await expect(page.locator('.ch-card[data-state="complete"]')).toHaveCount(4);
  await expect(page.locator('.ch-card[data-chapter="5"]')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('.ch-card[data-chapter="6"]')).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('.ch-card[data-chapter="6"]')).toContainText(
    'Finish Chapter 5 · The Still to open',
  );
  await expect(page.locator('.ch-card[data-chapter="1"]')).toContainText('5/5');
  await expect(page.locator('.cs-continue')).toContainText('5-4');
  await expectFits(page, ['.cs-head', '.ch-grid', '.ch-card[data-chapter="6"]']);

  // the grid moves by position: right, down, left, up
  await page.locator('.ch-card[data-chapter="1"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.ch-card[data-chapter="2"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.ch-card[data-chapter="5"]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.ch-card[data-chapter="4"]')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.ch-card[data-chapter="1"]')).toBeFocused();
  await page.keyboard.press('d'); // W A S D move it too
  await expect(page.locator('.ch-card[data-chapter="2"]')).toBeFocused();

  // Enter opens the chapter; its next level would be 2-1, but chapter 2 is finished: first level selected
  await page.keyboard.press('Enter');
  await expect(page.locator('.cs-levels')).toBeVisible();
  await expect(page.locator('.cs-levels h2')).toHaveText('Undertow');
  await expect(page.locator('.lvr')).toHaveCount(5);
  await expect(page.locator('.lvr.is-sel')).toHaveAttribute('data-level', 'c2-01');
  // arrows walk the list and select as they go; right reaches the Replay button
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.lvr.is-sel')).toHaveAttribute('data-level', 'c2-02');
  await expect(page.locator('.lvd')).toHaveAttribute('data-level', 'c2-02');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.lvd-start')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.lvr:focus')).toHaveCount(1);

  // Escape steps back out: level select, chapter select, menu
  await page.keyboard.press('Escape');
  await expect(page.locator('.cs-chapters')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).toBeVisible();

  // the mouse: the Continue button goes straight to the next level's chapter with it selected
  await page.click('[data-menu="campaign"]');
  await page.click('.cs-continue');
  await expect(page.locator('.cs-levels h2')).toHaveText('The Still');
  await expect(page.locator('.lvr.is-sel')).toHaveAttribute('data-level', 'c5-04');
  await page.click('.cs-back');
  await expect(page.locator('.cs-chapters')).toBeVisible();
  await page.click('.cs-back');
  await expect(page.locator('.menu')).toBeVisible();
});

test('level select: the four level states, the next level, replay, and Start calls game.startCampaignLevel', async ({
  page,
}) => {
  await boot(page);
  const starts = await recordStarts(page);
  // two levels done; 1-3 and 1-5 built, 1-4 not
  await preview(page, { save: 'early', built: ['c1-01', 'c1-02', 'c1-03', 'c1-05'] });
  await page.evaluate(() => (window as any).__vsUi.chapter(1));
  await expect(page.locator('.cs-levels')).toBeVisible();

  const state = (id: string) => page.locator(`.lvr[data-level="${id}"]`);
  await expect(state('c1-01')).toHaveAttribute('data-state', 'done');
  await expect(state('c1-02')).toHaveAttribute('data-state', 'done');
  await expect(state('c1-03')).toHaveAttribute('data-state', 'open');
  await expect(state('c1-04')).toHaveAttribute('data-state', 'unbuilt');
  await expect(state('c1-05')).toHaveAttribute('data-state', 'locked');
  // what the screen shows is what the rules say
  const shown = await page.evaluate(() =>
    Object.fromEntries(
      Array.from(document.querySelectorAll<HTMLElement>('.lvr')).map((e) => [
        e.dataset.level,
        e.dataset.state,
      ]),
    ),
  );
  expect(shown).toEqual(await page.evaluate(() => (window as any).__vsUi.states(1)));

  // the four states look different: each has its own plate
  const looks = await page.evaluate(() =>
    ['c1-01', 'c1-03', 'c1-05', 'c1-04'].map((id) => {
      const c = getComputedStyle(document.querySelector(`.lvr[data-level="${id}"]`)!);
      return `${c.backgroundColor}|${c.backgroundImage.slice(0, 24)}|${c.borderTopStyle}|${c.boxShadow.slice(0, 30)}`;
    }),
  );
  expect(new Set(looks).size).toBe(4);
  await expect(state('c1-01')).toContainText('Done');
  await expect(state('c1-05')).toContainText('Locked');
  await expect(state('c1-04')).toContainText('Not yet available');

  // the next level is marked, selected and focused; its details offer Start
  await expect(page.locator('.lvr.is-next')).toHaveCount(1);
  await expect(state('c1-03')).toHaveClass(/is-next/);
  await expect(state('c1-03')).toHaveClass(/is-sel/);
  await expect(state('c1-03')).toBeFocused();
  await expect(state('c1-03')).toContainText('Next');
  const detail = page.locator('.lvd');
  await expect(detail).toHaveAttribute('data-level', 'c1-03');
  await expect(detail).toContainText('Market of Echoes');
  await expect(detail).toContainText('Run: Combat into traversal');
  await expect(detail).toContainText(
    'Destroy the five stasis anchors, then reset the three array junctions.',
  );
  await expect(detail).toContainText('16–21 min');
  await expect(detail).toContainText('4/10'); // difficulty
  await expect(detail.locator('.lvd-checks .shard').first()).toContainText('Missing');
  await expect(detail.locator('.lvd-earn')).toContainText('First completion');
  await expect(detail.locator('.lvd-earn .total')).toContainText('2,970');
  await expect(page.locator('.lvd-start')).toHaveText(/Start/);

  // Enter on the next level starts it through the game
  await page.keyboard.press('Enter');
  expect(await starts()).toEqual(['c1-03']);

  // a finished level: best time, best rank, shard found, and Replay
  await state('c1-01').click();
  await expect(detail).toHaveAttribute('data-level', 'c1-01');
  expect(await starts()).toEqual(['c1-03']); // the first click only selects
  await expect(detail.locator('.lvd-state')).toContainText('Done');
  await expect(detail.locator('.lvd-facts')).toContainText(/\d\d:\d\d\.\d\d/);
  await expect(detail.locator('.lvd-facts .rank-plate')).toHaveText(/^(D|C|B|A|S|S\+)$/);
  await expect(detail.locator('.lvd-checks .shard').first()).toContainText('Held');
  await expect(page.locator('.lvd-start')).toHaveText(/Replay/);
  await page.click('.lvd-start');
  expect(await starts()).toEqual(['c1-03', 'c1-01']);
  // a second click on the selected row starts it too
  await state('c1-01').click();
  expect(await starts()).toEqual(['c1-03', 'c1-01', 'c1-01']);

  // locked and not-yet-available levels can be read but never started
  await state('c1-05').click();
  await expect(detail).toHaveAttribute('data-level', 'c1-05');
  await expect(page.locator('.lvd-start')).toHaveCount(0);
  await expect(page.locator('.lvd-why')).toContainText('Locked. Finish 1-4 · Sable to open it.');
  await state('c1-05').click();
  await state('c1-04').click();
  await expect(page.locator('.lvd-why')).toContainText('Not yet available');
  await expect(page.locator('.lvd-start')).toHaveCount(0);
  await state('c1-04').click();
  await page.keyboard.press('Enter');
  expect(await starts()).toEqual(['c1-03', 'c1-01', 'c1-01']);

  // the weapon panel: not assembled, and the levels that still hold shards
  const wpn = page.locator('.wpn');
  await expect(wpn).toHaveAttribute('data-state', 'locked');
  await expect(wpn).toContainText('Twin Fangs');
  await expect(wpn.locator('.slot.held')).toHaveCount(2); // (finishing a level holds its shard)
  await expect(wpn.locator('.slot.missing')).toHaveCount(3);

  // chapter finished with two shards out: the weapon waits, and a missing slot leads to its level
  await preview(page, { save: 'waiting', built: 'two-chapters' });
  await expect(wpn).toHaveAttribute('data-state', 'waiting');
  await expect(wpn).toContainText('Waiting on shards');
  await expect(wpn.locator('.slot.missing')).toHaveCount(2);
  await wpn.locator('[data-missing="c1-04"]').click();
  await expect(detail).toHaveAttribute('data-level', 'c1-04');
  await expect(state('c1-04')).toBeFocused();
  await expect(page.locator('.lv-note.done')).toContainText('Chapter complete');
  await expect(page.locator('.credits-badge')).toContainText(/\d,\d{3}/);

  // every shard held: assembled
  await preview(page, { save: 'assembled', built: 'two-chapters' });
  await expect(wpn).toHaveAttribute('data-state', 'assembled');
  await expect(wpn.locator('.slot.held')).toHaveCount(5);
  await expect(wpn).toContainText('Assembled');
});

for (const [w, h] of [
  [1280, 720],
  [1920, 1080],
] as const) {
  test(`layout at ${w}x${h}: nothing overflows, with the longest names and descriptions`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await boot(page);
    await preview(page, { save: 'late', built: 'all' });

    await page.evaluate(() => (window as any).__vsUi.chapters());
    await expect(page.locator('.ch-card')).toHaveCount(6);
    await expectFits(page, [
      '.cs-frame',
      '.cs-head',
      '.ch-grid',
      ...[1, 2, 3, 4, 5, 6].map((c) => `.ch-card[data-chapter="${c}"]`),
    ]);
    // chapter names, places and descriptions are whole (the longest name is chapter 3's)
    const cards = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('.ch-card')).map((card) => {
        const box = card.getBoundingClientRect();
        const inside = (sel: string) =>
          Array.from(card.querySelectorAll<HTMLElement>(sel)).every((e) => {
            const b = e.getBoundingClientRect();
            return (
              b.left >= box.left - 0.5 &&
              b.right <= box.right + 0.5 &&
              b.top >= box.top - 0.5 &&
              b.bottom <= box.bottom + 0.5
            );
          });
        const desc = card.querySelector<HTMLElement>('.ch-desc');
        return {
          id: card.dataset.chapter,
          textInside: inside(
            '.ch-name, .ch-place, .ch-tag, .ch-desc, .ch-why, .ch-meters, .ch-weapon b, .ch-status',
          ),
          descCut: desc ? desc.scrollHeight > desc.clientHeight + 1 : false,
        };
      }),
    );
    for (const c of cards) {
      expect(c.textInside, `chapter ${c.id}: text stays inside its card`).toBe(true);
      expect(c.descCut, `chapter ${c.id}: description is not cut`).toBe(false);
    }

    // level select, on the levels with the longest name, description, objective and optional objective
    for (const [chapter, id] of [
      // (overhaul phase 7: five runs a chapter; the longest of each, from campaign/levels.ts)
      [5, 'c5-04'], // the longest name
      [2, 'c2-04'], // the longest description
      [2, 'c2-05'], // the longest objective
      [1, 'c1-02'], // the longest optional objective and kind
    ] as const) {
      await page.evaluate(([c, l]) => (window as any).__vsUi.chapter(c, l), [chapter, id] as const);
      await expect(page.locator('.lvd')).toHaveAttribute('data-level', id);
      await expectFits(page, ['.cs-frame', '.lv-cols', '.lvr-list', '.wpn', '.lvd', '.lvd-go']);
      const c = await clipped(
        page,
        '.cs-levels',
        '.lvr-name strong, .lvr-name span, .cs-title h2, .wpn-form',
        ['.lvd-body'],
      );
      expect(c.cut, `${id}: names cut short`).toEqual([]);
      expect(c.scroll, `${id}: the detail panel does not need to scroll`).toEqual([]);
    }

    // results, on the busiest outcomes
    for (const name of [
      'chapter-waiting',
      'chapter-weapon',
      'longest-name',
      'longest-objective',
      'missed',
      'last',
    ]) {
      await page.evaluate((n) => (window as any).__vsUi.outcome(n), name);
      await expect(page.locator('.cr-card')).toBeVisible();
      await page.keyboard.press('Shift'); // finish the reveal
      await expect(page.locator('.cr-card.is-done')).toBeVisible();
      await expectFits(page, ['.cr-card', '.cr-foot', '.cr-head']);
      const c = await clipped(page, '.cs-outcome', '.cr-id h2, .cr-lines li span, .cr-next .sub', [
        '.cr-cols',
      ]);
      expect(c.cut, `${name}: text cut short`).toEqual([]);
      expect(c.scroll, `${name}: the results card does not need to scroll`).toEqual([]);
    }
  });
}

test('results: a sample outcome is shown in full, counts up once, can be skipped, and its buttons work', async ({
  page,
}) => {
  await boot(page);
  const starts = await recordStarts(page);
  await preview(page, { built: 'all' });
  const { o, doneAtOpen } = await openOutcome(page, 'first');
  expect(doneAtOpen, 'the reveal starts from the beginning').toBe(false);
  const card = page.locator('.cr-card');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('data-level', 'c1-03');

  // level and chapter, straight away; the buttons work from the first moment
  await expect(card.locator('.cr-head')).toContainText(
    'Chapter 1 · Dead Air · 1-3 · Run: Combat into traversal',
  );
  await expect(card.locator('.cr-head h2')).toHaveText('Market of Echoes');
  await expect(card.locator('.cr-stamp')).toContainText('Complete');
  await expect(card.locator('.cr-stamp')).toContainText('First clear · Standard');
  await expect(card.locator('.cr-next')).toBeEnabled();

  // the reveal runs by itself to the end (nothing pressed), and ends on the real numbers
  await expect(card).toHaveClass(/is-done/, { timeout: 12_000 });
  const fmt = (n: number) => n.toLocaleString('en-US');
  await expect(card.locator('.cr-rank .rank-plate')).toHaveText(o.rank);
  await expect(card.locator('.cr-score b')).toHaveText(String(o.score.score));
  await expect(card.locator('.cr-parts li')).toHaveCount(5);
  await expect(card.locator('.cr-parts')).toContainText('Time');
  await expect(card.locator('.cr-parts')).toContainText('Objectives');
  await expect(card.locator('.cr-tip')).toContainText(o.score.tip);
  await expect(card.locator('.cr-time')).toContainText('Par');
  await expect(card.locator('.cr-time')).toContainText('First time');
  await expect(card.locator('.cr-tally')).toContainText('Enemies defeated');
  await expect(card.locator('.cr-tally')).toContainText('Objects destroyed');
  await expect(card.locator('.cr-shard')).toHaveAttribute('data-shard', 'found');
  await expect(card.locator('.cr-shard')).toContainText('Seeker: found');
  await expect(card.locator('.cr-objs li')).toHaveCount(4); // two objectives, secrets, pages
  await expect(card.locator('.cr-lines li')).toHaveCount(o.rewards.length);
  await expect(card.locator('.cr-lines li').first()).toContainText('+' + fmt(o.rewards[0].credits));
  await expect(card.locator('.cr-sum .earned')).toContainText('+' + fmt(o.credits));
  await expect(card.locator('.cr-sum .balance')).toContainText(fmt(o.balance));
  await expect(card.locator('[data-unlock="next"]')).toContainText('1-4 · Sable');
  await expect(card.locator('.cr-shop')).toBeEnabled();
  await expect(card.locator('.cr-shop')).toContainText('Shop');

  // a new outcome plays its own reveal; any key finishes it at once
  const byKey = await openOutcome(page, 'missed', 'key');
  const missed = byKey.o;
  expect(byKey.doneAtOpen, 'a new outcome starts its own reveal').toBe(false);
  expect(byKey.doneAfterMs!, 'a key press finishes the reveal at once').toBeLessThan(1500);
  // (finishing unlocks the shard; what was missed is its Seeker find)
  await expect(card.locator('.cr-shard')).toHaveAttribute('data-shard', 'unlocked');
  await expect(card.locator('.cr-shard')).toHaveAttribute('data-seeker', 'missed');
  await expect(card).toHaveClass(/is-done/);
  await expect(card.locator('.cr-sum .balance')).toContainText(fmt(missed.balance));
  await expect(card.locator('.cr-shard .hint')).toContainText(missed.shardHint);
  await expect(card.locator('.cr-shard')).toContainText('Unlocked');

  // what a chapter's last level unlocks
  const byClick = await openOutcome(page, 'chapter-waiting', 'click');
  expect(byClick.doneAfterMs!, 'a click finishes the reveal at once').toBeLessThan(1500);
  await page.mouse.click(5, 5); // a real click on the page is harmless once it is over
  await expect(card).toHaveClass(/is-done/);
  await expect(card.locator('[data-unlock="ch"]')).toContainText('Chapter 1 complete');
  await expect(card.locator('[data-unlock="open"]')).toContainText('Chapter 2 opened');
  await expect(card.locator('[data-unlock="ww"]')).toContainText('Twin Fangs waits for its shards');
  await expect(card.locator('[data-unlock="ww"]')).toContainText('1-2, 1-4');
  await expect(card.locator('[data-reward="boss"]')).toContainText('+600');
  await expect(card.locator('[data-reward="chapter"]')).toContainText('+1,000');
  await page.evaluate(() => (window as any).__vsUi.outcome('chapter-weapon'));
  await page.keyboard.press('Shift');
  await expect(card.locator('[data-unlock="w"]')).toContainText('Twin Fangs: ready to assemble');
  await page.evaluate(() => (window as any).__vsUi.outcome('story'));
  await page.keyboard.press('Shift');
  await expect(card.locator('.cr-score')).toContainText('not recorded');
  await expect(card.locator('.cr-stamp')).toContainText('Story');

  // the next level is not in this build: it says so, and Next cannot be pressed
  await preview(page, { built: ['c1-01', 'c1-02', 'c1-03'] });
  await page.evaluate(() => (window as any).__vsUi.outcome('next-unbuilt'));
  await page.keyboard.press('Shift');
  await expect(card.locator('.cr-next')).toBeDisabled();
  await expect(card.locator('.cr-next')).toContainText('not yet available');
  await expect(card.locator('[data-unlock="next"]')).toContainText('not out yet');
  await expect(card.locator('.cr-replay')).toBeFocused();

  // the buttons: Next and Replay start levels through the game; Chapter goes to level select
  await preview(page, { save: 'early', built: 'all' });
  await page.evaluate(() => (window as any).__vsUi.finish('c1-03', 'good'));
  await expect(card.locator('.cr-next')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await starts()).toEqual(['c1-04']);
  await page.click('.cr-replay');
  expect(await starts()).toEqual(['c1-04', 'c1-03']);
  await page.keyboard.press('KeyN');
  expect(await starts()).toEqual(['c1-04', 'c1-03', 'c1-04']);
  await page.click('.cr-chapter');
  await expect(page.locator('.cs-levels')).toBeVisible();
  // the level just finished is done on the list, and the one it opened is next
  await expect(page.locator('.lvr[data-level="c1-03"]')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('.lvr.is-next')).toHaveAttribute('data-level', 'c1-04');
  await expect(page.locator('.lvr.is-sel')).toHaveAttribute('data-level', 'c1-04');
});

test('settings: difficulty, export and import by code, and reset behind a typed confirmation', async ({
  page,
}) => {
  await boot(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const save = () =>
    page.evaluate(() => {
      const d = (window as any).__vs.save.data;
      return {
        credits: d.wallet.credits,
        difficulty: d.campaign.difficulty,
        campaignLevels: Object.keys(d.campaign.levels).length,
        trials: Object.keys(d.levels).length,
        hudScale: d.settings.hudScale,
      };
    });
  const stored = () =>
    page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('velocity-shift.save') ?? '{}');
      return {
        credits: d.wallet?.credits,
        difficulty: d.campaign?.difficulty,
        trials: Object.keys(d.levels ?? {}).length,
      };
    });

  // some real progress to move about: a Trial record, a campaign level and Credits, and a setting
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.updateSettings({ hudScale: 1.2 });
    g.save.record('awakening').completions = 1;
    g.save.data.campaign.levels['c1-01'] = {
      done: true,
      completions: 1,
      bestTime: 300,
      bestScore: 700,
      bestRank: 'B',
      shard: true,
      objectives: [],
      secrets: [],
      pages: [],
      layout: 1,
    };
    g.save.data.wallet.credits = 777;
    g.save.data.wallet.earnedTotal = 777;
    g.save.flush();
  });

  // ----- difficulty: three choices, one line each, saved
  await page.click('nav >> text=Settings');
  await page.click('.tabs >> text=Gameplay');
  const opts = page.locator('.cset-diff-opt');
  await expect(opts).toHaveCount(3);
  await expect(opts.nth(0)).toContainText('Story');
  await expect(opts.nth(1)).toContainText('Standard');
  await expect(opts.nth(2)).toContainText('Hard');
  for (let i = 0; i < 3; i++)
    expect((await opts.nth(i).locator('span').innerText()).length).toBeGreaterThan(20);
  await expect(page.locator('.cset-diff-opt.on')).toHaveAttribute('data-difficulty', 'standard');
  await page.click('[data-difficulty="hard"]');
  await expect(page.locator('.cset-diff-opt.on')).toHaveAttribute('data-difficulty', 'hard');
  expect((await save()).difficulty).toBe('hard');
  await expect.poll(async () => (await stored()).difficulty).toBe('hard');

  // ----- export: a code appears, and is copied
  await page.click('.tabs >> text=Data');
  await page.click('[data-action="export-code"]');
  const box = page.locator('textarea[aria-label="Your progress code"]');
  await expect(box).toHaveValue(/^VS5\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/);
  const code = await box.inputValue();
  await expect(page.locator('.cset-note.ok')).toContainText(/Progress code (copied|ready)/);
  expect(code).toBe(await page.evaluate(() => (window as any).__vs.save.exportCode()));

  // ----- import a damaged code, and something that is not a code: a clear refusal, nothing changed
  const entry = page.locator('textarea[aria-label="Progress code to import"]');
  await expect(page.locator('[data-action="import-code"]')).toBeDisabled();
  await entry.fill(code.slice(0, -6));
  await page.click('[data-action="import-code"]');
  await page.click('[data-action="import-confirm"]');
  await expect(page.locator('.cset-note.fail')).toContainText('damaged');
  await expect(page.locator('.cset-note.fail')).toContainText('Nothing was changed');
  await entry.fill('hello there');
  await page.click('[data-action="import-code"]');
  await page.click('[data-action="import-confirm"]');
  await expect(page.locator('.cset-note.fail')).toContainText('not a progress code');
  expect(await save()).toMatchObject({ credits: 777, difficulty: 'hard', campaignLevels: 1, trials: 1 });

  // ----- reset the campaign only: nothing happens until RESET is typed
  await page.click('[data-action="reset-campaign"]');
  const confirm = page.locator('[data-action="reset-confirm"]');
  await expect(confirm).toBeDisabled();
  await page.fill('.cset-typed', 'RESE');
  await expect(confirm).toBeDisabled();
  await page.click('[data-action="reset-cancel"]'); // cancelling leaves everything
  expect((await save()).credits).toBe(777);
  await page.click('[data-action="reset-campaign"]');
  await page.fill('.cset-typed', 'reset'); // case does not matter
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.locator('.cset-note.ok')).toContainText('Campaign progress reset');
  // the campaign is gone; the Trials, the difficulty setting and settings are kept
  expect(await save()).toMatchObject({
    credits: 0,
    campaignLevels: 0,
    trials: 1,
    difficulty: 'hard',
    hudScale: 1.2,
  });
  await expect.poll(async () => (await stored()).credits).toBe(0);

  // ----- import the code made before the reset: everything it held is back, and it is stored
  await entry.fill('  ' + code.slice(0, 40) + '\n' + code.slice(40) + ' '); // white space is forgiven
  await page.click('[data-action="import-code"]');
  await expect(page.locator('.cset-confirm')).toContainText('Replace the progress in this browser?');
  await page.click('[data-action="import-confirm"]');
  await expect(page.locator('.cset-note.ok')).toContainText('Progress imported');
  expect(await save()).toMatchObject({
    credits: 777,
    campaignLevels: 1,
    trials: 1,
    difficulty: 'hard',
    hudScale: 1.2,
  });
  await expect.poll(async () => (await stored()).credits).toBe(777);
  // a code can be typed as well as pasted: the menu's W/S focus keys do not eat the letters
  await entry.click();
  await page.keyboard.type('ws-VS');
  await expect(entry).toHaveValue('ws-VS');
  await expect(entry).toBeFocused();
  await entry.fill('');

  // ----- reset everything: the Trials go too; settings stay
  await page.click('[data-action="reset-all"]');
  await page.fill('.cset-typed', 'RESET');
  await page.keyboard.press('Enter'); // Enter in the box confirms once the word is right
  await expect(page.locator('.cset-note.ok')).toContainText('All progress reset');
  expect(await save()).toMatchObject({
    credits: 0,
    campaignLevels: 0,
    trials: 0,
    difficulty: 'hard',
    hudScale: 1.2,
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).toBeVisible();

  // ----- and the imported save survives a reload (import again, then refresh)
  await page.evaluate((c) => (window as any).__vs.save.importCode(c), code);
  await page.reload();
  await page.waitForSelector('.title', { timeout: 90_000 });
  expect(await save()).toMatchObject({ credits: 777, campaignLevels: 1, trials: 1, difficulty: 'hard' });
});

for (const vp of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 600 },
]) {
  test(`HUD additions at ${vp.width}x${vp.height}: fed by the bridge, clear of the hand zone and of each other`, async ({
    page,
  }) => {
    await page.setViewportSize(vp);
    await boot(page);
    await page.evaluate(() => (window as any).__vs.loadLevel('training'));
    await page.waitForSelector('.ready-card', { timeout: 90_000 });
    await page.click('.ready-card .primary');
    await page.waitForSelector('.hud');
    await page.evaluate(() => (window as any).__vs.debugAdvance(1.2, { moveZ: 1 }));

    // on a course there is no campaign HUD at all
    await expect(page.locator('.c-vitals, .c-where, .c-caption')).toHaveCount(0);

    // a zone starts: Integrity as five pips, zone progress, the objective line, the shard, the weapon
    const ui = (fn: string) => page.evaluate((f) => new Function('u', f)((window as any).__vsUi), fn);
    await ui(`u.hud({ levelId: 'c1-03', zone: 2, zones: 4, goals: [
      { id: 'anchors', label: 'Destroy five stasis anchors', kind: 'destroy', tag: 'a', count: 5 } ] }, { integrity: 5 })`);
    await expect(page.locator('.c-pips i')).toHaveCount(5);
    await expect(page.locator('.c-pips i.on')).toHaveCount(5);
    await expect(page.locator('.c-where')).toContainText('Market of Echoes');
    await expect(page.locator('.c-zone')).toContainText('ZONE 2/4');
    await expect(page.locator('.c-zone-ticks i')).toHaveCount(4);
    await expect(page.locator('.c-obj')).toContainText('Destroy five stasis anchors');
    await expect(page.locator('.c-obj-count')).toHaveText('0/5');
    await expect(page.locator('.c-shard')).toHaveClass(/is-none/);
    // the enemy-view layer flies a collected shard to this attribute
    await expect(page.locator('[data-vs-shard-counter]')).toHaveCount(1);
    await expect(page.locator('.c-weapon')).toContainText('Shift Edge');

    // events move it: damage, a goal, the shard, a weapon switch
    await ui(`u.emit('integrity', { type: 'damage', pips: 3, max: 5 })`);
    await expect(page.locator('.c-pips i.on')).toHaveCount(3);
    await expect(page.locator('.c-pips i.lost')).toHaveCount(2);
    await expect(page.locator('.c-integrity')).toHaveAttribute('aria-valuenow', '3');
    await ui(`u.emit('integrity', { type: 'heal', pips: 4, max: 5 })`);
    await expect(page.locator('.c-pips i.back')).toHaveCount(1);
    await expect(page.locator('.c-pips i.lost')).toHaveCount(0);
    await ui(`u.emit('campaign', { type: 'goal', id: 'anchors', done: 3, of: 5 })`);
    await expect(page.locator('.c-obj-count')).toHaveText('3/5');
    await ui(`u.emit('campaign', { type: 'shard' })`);
    await expect(page.locator('.c-shard')).toHaveClass(/is-found/);
    await ui(`u.emit('weapon', { type: 'switch', from: 'edge', to: 'gauntlets' })`);
    await expect(page.locator('.c-weapon')).toContainText('Rift Gauntlets');
    // nothing in the campaign HUD loops an animation (changes animate once)
    const looping = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.c-vitals *, .c-where *'))
        .map((e) => getComputedStyle(e).animationIterationCount)
        .filter((n) => n === 'infinite'),
    );
    expect(looping).toEqual([]);

    // captions: one at a time, speaker and line; the second waits for the first
    await ui(`u.emit('campaign', { type: 'comms', cue: { id: 'a', who: 'dess',
      text: 'Kite, the guardians are moving. Do not stand where one is looking. I will talk you through it now.' } })`);
    await ui(`u.emit('campaign', { type: 'comms', cue: { id: 'b', who: 'sable', text: 'Stop running.' } })`);
    await expect(page.locator('.c-caption')).toHaveCount(1);
    await expect(page.locator('.c-caption .c-who')).toHaveText('Dess');
    await expect(page.locator('.c-caption .c-line')).toContainText('the guardians are moving');

    // layout: outside the hand zone, inside the window, clear of the rest of the HUD
    const rect = (sel: string) =>
      page.evaluate((s) => {
        const b = document.querySelector(s)?.getBoundingClientRect();
        return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
      }, sel);
    type Box = { x: number; y: number; w: number; h: number };
    const overlap = (a: Box, b: Box) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const hands: Box = { x: vp.width * 0.18, y: vp.height * 0.55, w: vp.width * 0.64, h: vp.height * 0.45 };
    const mine = ['.c-vitals', '.c-where', '.c-caption'];
    const others = ['.hud-tc', '.speed', '.dash', '.indicators', '.sword-chip', '.cp'];
    const boxes: Record<string, Box> = {};
    for (const s of [...mine, ...others]) {
      const b = await rect(s);
      expect(b, s + ' is on screen').not.toBeNull();
      boxes[s] = b!;
    }
    for (const s of mine) {
      const b = boxes[s];
      expect(overlap(b, hands), s + ' overlaps the hand zone').toBe(false);
      expect(b.x, s).toBeGreaterThanOrEqual(0);
      expect(b.y, s).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w, s).toBeLessThanOrEqual(vp.width + 0.5);
      expect(b.y + b.h, s).toBeLessThanOrEqual(vp.height + 0.5);
      for (const o of others) expect(overlap(b, boxes[o]), `${s} overlaps ${o}`).toBe(false);
    }
    expect(overlap(boxes['.c-caption'], boxes['.c-where']), 'caption overlaps the objective block').toBe(
      false,
    );
    expect(overlap(boxes['.c-caption'], boxes['.c-vitals']), 'caption overlaps Integrity').toBe(false);
    // the centre lane, where the game's own call-outs and prompts appear, stays free of captions
    const lane: Box = { x: vp.width * 0.5 - 60, y: 0, w: 120, h: vp.height };
    expect(overlap(boxes['.c-caption'], lane), 'caption reaches the call-out lane').toBe(false);

    // the second caption follows the first; they are never on screen together
    await expect(page.locator('.c-caption .c-who')).toHaveText('Sable', { timeout: 12_000 });
    await expect(page.locator('.c-caption')).toHaveCount(1);
    await expect(page.locator('.c-caption')).toHaveCount(0, { timeout: 8_000 });

    // a fight's first seconds are kept clear of captions
    await ui(`u.emit('fight', { type: 'start', id: 'f1' })`);
    await ui(`u.emit('campaign', { type: 'comms', cue: { id: 'c', who: 'dess', text: 'Behind you.' } })`);
    await page.waitForTimeout(1500);
    await expect(page.locator('.c-caption')).toHaveCount(0);
    await expect(page.locator('.c-caption .c-who')).toHaveText('Dess', { timeout: 6_000 });

    // goals done: the exit is open; and with no combat layer at all the pips still stand
    await ui(`u.emit('campaign', { type: 'goals-done' })`);
    await expect(page.locator('.c-obj')).toContainText('Exit open');
    await ui(`u.hud({ levelId: 'c1-01', zone: 1, zones: 3 }, null)`);
    await expect(page.locator('.c-pips i.on')).toHaveCount(5);
    await expect(page.locator('.c-where')).toContainText('Last Delivery');
    await expect(page.locator('.c-obj')).toContainText(
      'Deliver the parcel, then clear the three courts to raise the aqueduct gate.',
    );

    // the level is left: every campaign addition goes
    await ui(`u.hud(null)`);
    await expect(page.locator('.c-vitals, .c-where, .c-caption')).toHaveCount(0);
  });
}

test('the campaign level cards: loading names the chapter and level; the intro card starts and goes back', async ({
  page,
}) => {
  await boot(page);
  await preview(page, { save: 'early', built: 'all' });
  await page.evaluate(() => (window as any).__vsUi.show('loading', 'c1-03'));
  await expect(page.locator('.c-loading')).toContainText('Chapter 1 · Dead Air · 1-3');
  await expect(page.locator('.c-loading h2')).toHaveText('Market of Echoes');
  await page.evaluate(() => (window as any).__vsUi.show('ready', 'c1-03'));
  const card = page.locator('.c-ready .ready-card');
  await expect(card).toContainText('Market of Echoes');
  await expect(card).toContainText('Destroy the five stasis anchors, then reset the three array junctions.');
  await expect(card).toContainText('Break 150 objects');
  await expect(card.locator('.primary')).toHaveText('Start');
  await expect(card.locator('.primary')).toBeFocused();
  // Back returns to the level's chapter with the level selected
  await page.keyboard.press('Escape');
  await expect(page.locator('.cs-levels')).toBeVisible();
  await expect(page.locator('.lvr.is-sel')).toHaveAttribute('data-level', 'c1-03');
  // a course still gets its own card
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await expect(page.locator('.c-ready')).toHaveCount(0);
  await expect(page.locator('.ready-card .targets')).toBeVisible();
});

test('the real level: Start in level select runs 1-1, the HUD follows the runtime, and finishing it scores the save and shows its results', async ({
  page,
}) => {
  test.setTimeout(600_000);
  await boot(page);
  await page.evaluate(() => (window as any).__vsUi.chapter(1, 'c1-01'));
  await expect(page.locator('.lvd')).toHaveAttribute('data-level', 'c1-01');
  await page.click('.lvd-start');
  await page.waitForSelector('.c-ready .ready-card', { timeout: 90_000 });
  await expect(page.locator('.c-ready .ready-card')).toContainText('Last Delivery');
  await page.click('.c-ready .ready-card .primary');
  await page.waitForSelector('.hud');

  // the HUD additions read what the runtime writes to ui.campaign
  const where = page.locator('.c-where');
  await expect(where).toContainText('Last Delivery');
  const zones: number = await page.evaluate(() => (window as any).__vs.debugCampaign().zones);
  await expect(page.locator('.c-zone')).toContainText(`ZONE 1/${zones}`);
  await expect(page.locator('[data-vs-shard-counter]')).toHaveCount(1);
  await expect(page.locator('.c-weapon')).toContainText('Shift Edge');
  await expect(page.locator('.c-pips i')).toHaveCount(5);
  await expect(page.locator('.c-obj')).toBeVisible();

  // to the last zone, and the zone autopilot finishes it (it drives the simulation by hand, so
  // the frame loop stops ticking it; frames keep rendering)
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  await page.evaluate((n) => (window as any).__vs.debugCampaignJump(n - 1), zones);
  await expect(page.locator('.c-zone')).toContainText(`ZONE ${zones}/${zones}`);
  const s = await page.evaluate(() => (window as any).__vs.debugCampaignBot(200));
  expect(s.finished).toBe(true);

  // Game scores the run into the save, sets ui.campaign.outcome and shows 'campaignResults'
  const card = page.locator('.cr-card');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toHaveAttribute('data-level', 'c1-01');
  const saved = await page.evaluate(() => {
    const d = (window as any).__vs.save.data;
    return { done: d.campaign.levels['c1-01']?.done, credits: d.wallet.credits };
  });
  expect(saved.done).toBe(true);
  expect(saved.credits).toBeGreaterThan(0);
  await page.keyboard.press('Shift'); // finish the reveal
  await expect(card).toHaveClass(/is-done/);
  await expect(card.locator('.cr-sum .balance')).toContainText(saved.credits.toLocaleString('en-US'));
  // and back to the chapter, where 1-1 is done
  await card.locator('.cr-chapter').dispatchEvent('click'); // the level still renders behind: no waiting for a still frame
  await expect(page.locator('.cs-levels')).toBeVisible();
  await expect(page.locator('.lvr[data-level="c1-01"]')).toHaveAttribute('data-state', 'done');
  expect(await page.evaluate(() => (window as any).__vs.debugCampaign())).toBeNull();
});

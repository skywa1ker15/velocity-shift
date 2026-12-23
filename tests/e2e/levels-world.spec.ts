/**
 * The composed world and comic lettering in the real game (production build, real browser).
 * Screenshots go to test-results/world-variety/ (WORLD_SHOTS overrides) for a person to look at; a
 * curated set is kept in docs/world-variety/screens/. The assertions check what
 * can be checked: the plan exists and differs per level, lettering appears for real moments,
 * respects Reduce Motion, and nothing logs an error.
 */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU } from './helpers';
import { mkdirSync } from 'node:fs';

const SHOTS = process.env.WORLD_SHOTS ?? 'test-results/world-variety';
mkdirSync(SHOTS, { recursive: true });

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
  await page.goto(TO_MENU);
  await page.waitForSelector(TITLE, { timeout: 90_000 });
  await page.evaluate(() => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset: 'low', unlockAll: true, tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}
async function startLevel(page: Page, id: string) {
  await page.evaluate((l) => (window as any).__vs.loadLevel(l), id);
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  // dispatched straight to the button: on some cards the card's own layout sits over it for a moment
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });
}
const world = (page: Page) => page.evaluate(() => (window as any).__vs.debugWorld());
/** Stand at checkpoint k (a fraction of the course when k < 1), hold still and let frames settle. */
async function warp(page: Page, k: number) {
  const r = await page.evaluate((kk) => {
    const g = (window as any).__vs;
    const n = g.sim.data.checkpoints.length;
    const at = g.debugWarp(kk < 1 ? kk * (n - 1) : kk);
    g.debugFrozen = true;
    return at;
  }, k);
  await page.waitForTimeout(1200);
  return r;
}
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 82 });

test('every course is a different journey: composed districts, landmarks and props', async ({ page }) => {
  test.setTimeout(900_000);
  await boot(page);
  const plans: Record<string, string> = {};
  for (const id of ['awakening', 'verticality', 'momentum', 'breakpoint', 'inkfalls', 'core']) {
    const t0 = Date.now();
    await startLevel(page, id);
    console.log(id, 'started in', Date.now() - t0, 'ms');
    const w = await world(page);
    expect(w.plan, id).not.toBeNull();
    expect(w.plan.stretches.length, id).toBeGreaterThan(10);
    expect(w.plan.landmarks.length, id).toBeGreaterThanOrEqual(3);
    expect(w.plan.groups, id).toBeGreaterThanOrEqual(12);
    plans[id] = w.plan.stretches.map((s: { district: string }) => s.district).join(',');
    for (const f of [0.3, 0.62, 0.86]) {
      const at = await warp(page, f);
      const t1 = Date.now();
      await shot(page, `world-${id}-cp${at.k}`);
      console.log(id, 'cp', at.k, 'shot in', Date.now() - t1, 'ms');
    }
    const st = await page.evaluate(() => (window as any).__vs.debugState());
    expect(st.mode).toBe('playing');
    expect(st.render.calls, `${id} draw calls`).toBeLessThan(400);
    console.log(id, 'draw calls', st.render.calls, 'triangles', st.render.triangles);
  }
  // no two courses walk the same sequence of places
  const seqs = Object.values(plans);
  expect(new Set(seqs).size).toBe(seqs.length);
});

test('comic lettering: every treatment and tier, then real moments from play', async ({ page }) => {
  test.setTimeout(600_000);
  await boot(page);
  await startLevel(page, 'breakpoint');
  await warp(page, 0.2);
  // the treatments, one at a time, captured mid-animation
  for (const [cat, tier, word] of [
    ['jump', 3, 'SOARING!'],
    ['speed', 3, 'WHOOSH!'],
    ['smash', 3, 'KRAK!'],
    ['slash', 2, 'SLASH!'],
    ['trick', 3, 'UNREAL!'],
    ['cascade', 4, 'KA-THRA-BOOM!'],
    ['smash', 1, 'POK!'],
  ] as [string, number, string][]) {
    await page.evaluate(([c, t, w]) => (window as any).__vs.debugComic(c, t, w), [cat, tier, word] as const);
    await page.waitForTimeout(320);
    const live = (await world(page)).live;
    expect(
      live.some((l: { word: string }) => l.word === word),
      word,
    ).toBe(true);
    await shot(page, `comic-${cat}-t${tier}`);
    await page.waitForTimeout(1900); // let it finish
  }
  expect((await world(page)).live).toHaveLength(0);

  // real moments: stand before a destructible set piece and let the autopilot run it with the blade,
  // rendering every step, until the director speaks
  const groups = await page.evaluate(() => (window as any).__vs.debugWorldGroups());
  const cps = await page.evaluate(() =>
    (window as any).__vs.sim.data.checkpoints.map((c: { p: number[] }) => c.p),
  );
  const targets = groups.filter((g: { setPiece: string | null }) => g.setPiece).concat(groups);
  let got = 0;
  for (const g of targets.slice(0, 6)) {
    if (got >= 2) break;
    // the checkpoint 8..70 m before it
    let best = -1,
      bd = 1e9;
    cps.forEach((c: number[], i: number) => {
      const d = Math.hypot(c[0] - g.p[0], c[2] - g.p[2]);
      if (d > 8 && d < 70 && d < bd && i > 0) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) continue;
    await warp(page, best);
    await page.evaluate(() => {
      (window as any).__vs.debugSlash = true;
      (window as any).__vs.debugManual = true;
    });
    const before = (await world(page)).comic.length;
    for (let i = 0; i < 90; i++) {
      await page.evaluate(() => (window as any).__vs.debugStep(8));
      const w = await world(page);
      if (w.comic.length > before) {
        // let the lettering play in for a few frames, then capture it
        for (let j = 0; j < 4; j++) await page.evaluate(() => (window as any).__vs.debugStep(8));
        const ev = (await world(page)).comic.at(-1);
        await shot(page, `comic-live-${ev.category}-t${ev.tier}-${got}`);
        got++;
        break;
      }
    }
    await page.evaluate(() => {
      (window as any).__vs.debugManual = false;
    });
  }
  expect(got, 'the director spoke during play').toBeGreaterThan(0);
  const w = await world(page);
  console.log('comic history', JSON.stringify(w.comic.map((e: any) => [e.category, e.tier, e.word, e.sub])));
  // governance held: never two callouts closer than the gap unless escalating
  const evs = w.comic as { tick: number; tier: number }[];
  for (let i = 1; i < evs.length; i++)
    if (evs[i].tick - evs[i - 1].tick < 60 && evs[i].tick >= evs[i - 1].tick)
      expect(evs[i].tier).toBeGreaterThan(evs[i - 1].tier);
});

test('Reduce Motion: lettering only fades, and the panel frame never shows', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  await page.evaluate(() => (window as any).__vs.updateSettings({ reduceMotion: true }));
  await startLevel(page, 'faceted');
  await warp(page, 0.4);
  await page.evaluate(() => (window as any).__vs.debugComic('cascade', 4, 'ALL OF IT!'));
  await page.waitForTimeout(300);
  expect(await page.locator('.comic-layer.cx-calm').count()).toBe(1);
  expect(await page.locator('.cx-frame.cx-frame-on').count()).toBe(0);
  const anim = await page.evaluate(
    () => getComputedStyle(document.querySelector('.cx-live .cx-inner')!).animationName,
  );
  expect(anim).toBe('cx-fade');
  await shot(page, 'comic-reduce-motion-t4');
});

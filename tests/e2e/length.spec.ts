/**
 * The Chapter 1 length pass in the real game: every zone the pass added or changed starts, draws
 * without errors and plays under the zone autopilot within the low preset's budget (draw calls,
 * triangles), sampled along the whole zone.
 *
 * With LENGTH_SHOTS=<dir>: gameplay-camera screenshots along those zones too, and the samples
 * written to <dir>/perf.json. LENGTH_ONLY=c1-04:1,c1-10:0 narrows it; LENGTH_STEP sets the seconds
 * of play between samples (default 6).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.LENGTH_SHOTS;
/** level: the zones (0-based) the length pass added or changed. */
const ZONES: Record<string, number[]> = {
  'c1-02': [0, 1, 2],
  'c1-04': [1, 3, 4],
  'c1-05': [0, 1, 2, 3],
  'c1-06': [1, 2],
  'c1-07': [0, 1, 2],
  'c1-09': [0, 2, 3, 4],
  'c1-10': [0],
};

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
    const g = (window as any).__vs;
    g.evoSeed = 1;
    g.updateSettings({ preset: 'low', unlockAll: true, tutorials: false });
    g.debugCampaignAny = true;
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

/** Overhaul phase 1: an old level is half of a run; returns where its zones start in the run. */
async function startLevel(page: Page, old: string) {
  const { run: id, first } = await page.evaluate((l) => (window as any).__vs.debugSourceLevel(l), old);
  const ok = await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id);
  expect(ok).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  return first as number;
}

test('the lengthened zones play and stay within the low preset budget', async ({ page }) => {
  test.setTimeout(5_400_000);
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  await boot(page);
  const perf: Record<string, unknown> = {};
  const only = process.env.LENGTH_ONLY?.split(',');
  const STEP = Number(process.env.LENGTH_STEP ?? 6);
  for (const [level, zs] of Object.entries(ZONES)) {
    const wanted = zs.filter((z) => !only || only.includes(level) || only.includes(`${level}:${z}`));
    if (!wanted.length) continue;
    const first = await startLevel(page, level);
    for (const z of wanted) {
      await page.evaluate(async (n) => {
        const g = (window as any).__vs;
        await g.debugCampaignJump(n);
        g.debugFrozen = true;
      }, z + first);
      await page.waitForTimeout(1200);
      const samples: { t: number; calls: number; triangles: number }[] = [];
      for (let k = 0; k < 30; k++) {
        const st = await page.evaluate(() => {
          const c = (window as any).__vs.debugCampaign();
          return { finished: c.finished, t: c.zoneTime };
        });
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => (window as any).__vs.debugState().render);
        samples.push({ t: Math.round(st.t * 10) / 10, calls: r.calls, triangles: r.triangles });
        if (SHOTS)
          await page.screenshot({
            path: `${SHOTS}/${level}-z${z + 1}-${String(k).padStart(2, '0')}.jpg`,
            type: 'jpeg',
            quality: 75,
          });
        if (st.finished) break;
        const done = await page.evaluate((sec) => (window as any).__vs.debugCampaignBot(sec).finished, STEP);
        if (done) break;
      }
      const maxCalls = Math.max(...samples.map((x) => x.calls)),
        maxTriangles = Math.max(...samples.map((x) => x.triangles));
      perf[`${level}/z${z + 1}`] = { maxCalls, maxTriangles, samples };
      expect(maxCalls, `${level} zone ${z + 1}`).toBeLessThan(350);
      expect(maxTriangles, `${level} zone ${z + 1}`).toBeLessThan(350_000);
    }
    await page.evaluate(() => (window as any).__vs.quitToMenu());
    await page.waitForSelector('.menu');
  }
  if (SHOTS) writeFileSync(`${SHOTS}/perf.json`, JSON.stringify(perf, null, 2));
});

/**
 * Chapter 1, levels 1-3 to 1-6 (and the density pass on 1-1 and 1-2) in the real game: each level
 * starts, its first zone builds and draws without errors, and the zone autopilot makes progress
 * along it on the low preset within the draw-call budget.
 *
 * With CH1A_SHOTS=<dir> the capture test also runs: gameplay-camera screenshots along every zone
 * (main line, and the shard route where the zone holds the shard), and the draw calls and
 * triangles measured on the low preset (written to <dir>/perf.json). CH1A_ONLY=c1-03,c1-04:1
 * narrows it to levels or single zones; CH1A_STEP sets the seconds between shots (default 5).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.CH1A_SHOTS;
const LEVELS = ['c1-03', 'c1-04', 'c1-05', 'c1-06', 'c1-01', 'c1-02'];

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

/** Overhaul phase 1: an old level is half of a run; start the run at that level's first zone. */
async function sourceStart(page: Page, id: string) {
  return page.evaluate((l) => (window as any).__vs.debugSourceLevel(l), id) as Promise<{
    run: string;
    first: number;
  }>;
}

async function startLevel(page: Page, old: string) {
  const { run: id, first } = await sourceStart(page, old);
  const ok = await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id);
  expect(ok).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  if (first > 0) await page.evaluate((n) => (window as any).__vs.debugCampaignJump(n), first);
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  return first;
}

test('levels 1-3 to 1-6 start, draw, and their first zone plays', async ({ page }) => {
  test.setTimeout(600_000);
  await boot(page);
  for (const id of ['c1-03', 'c1-04', 'c1-05', 'c1-06']) {
    const first = await startLevel(page, id);
    const s0 = await page.evaluate(() => (window as any).__vs.debugCampaign());
    expect(s0.levelId).toBe((await sourceStart(page, id)).run);
    expect(s0.zone).toBe(first);
    expect(s0.zones).toBeGreaterThanOrEqual(3);
    expect(s0.universe).toBe('anime');
    await page.waitForTimeout(800);
    const s = await page.evaluate(() => (window as any).__vs.debugCampaignBot(25));
    expect(s.zoneTime).toBeGreaterThan(5);
    const r = await page.evaluate(() => (window as any).__vs.debugState().render);
    expect(r.calls).toBeLessThan(350);
    expect(r.triangles).toBeLessThan(350_000);
    await page.evaluate(() => (window as any).__vs.quitToMenu());
    await page.waitForSelector('.menu');
  }
});

test('captures: every zone from the gameplay camera, and its draw calls and triangles', async ({ page }) => {
  test.skip(!SHOTS, 'set CH1A_SHOTS=<dir> to take captures');
  test.setTimeout(3_600_000);
  mkdirSync(SHOTS!, { recursive: true });
  await boot(page);
  const perf: Record<string, unknown> = {};
  const only = process.env.CH1A_ONLY;
  for (const level of LEVELS) {
    if (only && !only.split(',').some((o) => o.split(':')[0] === level)) continue;
    await startLevel(page, level);
    const zones = (await page.evaluate(() => (window as any).__vs.debugCampaign())).zones;
    for (let z = 0; z < zones; z++) {
      if (only && !only.split(',').some((o) => o === level || o === `${level}:${z}`)) continue;
      const hasShard = await page.evaluate(async (n) => {
        const g = (window as any).__vs;
        await g.debugCampaignJump(n);
        return !!g.sim.data.campaign.shard;
      }, z);
      const samples: { route: string; t: number; calls: number; triangles: number }[] = [];
      const routes = process.env.CH1A_ROUTES?.split(',') ?? (hasShard ? ['main', 'shard'] : ['main']);
      for (const route of routes) {
        await page.evaluate(
          async ([n, r]) => {
            const g = (window as any).__vs;
            g.campaignRoute = r;
            await g.debugCampaignJump(n);
            g.debugFrozen = true;
          },
          [z, route] as const,
        );
        await page.waitForTimeout(1500);
        const STEP = Number(process.env.CH1A_STEP ?? 5);
        for (let k = 0; k < 40; k++) {
          const st = await page.evaluate(() => {
            const c = (window as any).__vs.debugCampaign();
            return { finished: c.finished, t: c.zoneTime };
          });
          await page.waitForTimeout(600);
          const r = await page.evaluate(() => (window as any).__vs.debugState().render);
          samples.push({ route, t: Math.round(st.t * 10) / 10, calls: r.calls, triangles: r.triangles });
          await page.screenshot({
            path: `${SHOTS}/${level}-z${z + 1}-${route === 'shard' ? 'shard-' : ''}${String(k).padStart(2, '0')}.jpg`,
            type: 'jpeg',
            quality: 78,
          });
          if (st.finished) break;
          const done = await page.evaluate(
            (sec) => (window as any).__vs.debugCampaignBot(sec).finished,
            STEP,
          );
          if (done) break;
        }
      }
      await page.evaluate(() => ((window as any).__vs.campaignRoute = 'main'));
      perf[`${level}/z${z + 1}`] = {
        maxCalls: Math.max(...samples.map((x) => x.calls)),
        maxTriangles: Math.max(...samples.map((x) => x.triangles)),
        samples,
      };
    }
    await page.evaluate(() => (window as any).__vs.quitToMenu());
    await page.waitForSelector('.menu');
  }
  writeFileSync(
    `${SHOTS}/perf${only ? '-' + only.replace(/[:,]/g, '_') : ''}.json`,
    JSON.stringify(perf, null, 2),
  );
});

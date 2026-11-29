/**
 * Campaign levels in the real game (production build, real browser): a level starts at its first
 * zone, the zone autopilot reaches the exit, the runner shifts to the next zone calmly with the
 * run's state carried, and restart and quit work. The campaign has no menu yet, so the level is
 * started through the debug handle.
 *
 * With LEVEL_SHOTS=<dir> the capture test also runs: gameplay-camera screenshots along every zone
 * of every built level, and the draw calls and triangles measured on the low preset
 * (written to <dir>/perf.json), next to the heaviest course for comparison.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.LEVEL_SHOTS;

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
    (window as any).__vs.updateSettings({ preset: 'low', unlockAll: true, tutorials: false });
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

const campaign = (page: Page) => page.evaluate(() => (window as any).__vs.debugCampaign());

async function startLevel(page: Page, id: string) {
  const ok = await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id);
  expect(ok).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  // the autopilot drives the simulation by hand from here on; frames keep rendering
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
}

test('a campaign level starts, shifts between zones carrying the run, restarts and quits', async ({
  page,
}) => {
  await boot(page);
  // the campaign stays invisible: nothing in the menus leads to it
  expect(await page.locator('.menu').innerText()).not.toMatch(/campaign/i);
  expect(await campaign(page)).toBeNull();

  await startLevel(page, 'c1-01');
  let s = await campaign(page);
  expect(s.levelId).toBe('c1-01');
  expect(s.zone).toBe(0);
  expect(s.zones).toBeGreaterThanOrEqual(3);
  expect(s.simId).toBe('c1-01/z1');
  expect(s.universe).toBe('anime');
  expect(s.shard).toBe(false);

  // the shard route through the first zone: the cracked wall, the shard, a page, then the exit
  s = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.campaignRoute = 'shard';
    return g.debugCampaignBot(150);
  });
  expect(s.finished).toBe(true);
  expect(s.runtime.shard).toBe(true);
  const zone1 = s.zoneTime;
  expect(zone1).toBeGreaterThan(20);

  // the shift: calm (no lens flash at any point), and it ends in the next zone with the run carried
  let maxFlash = 0;
  for (let i = 0; i < 80; i++) {
    const r = await page.evaluate(() => {
      const g = (window as any).__vs;
      return { flash: g.renderer.universeFx.flash, c: g.debugCampaign() };
    });
    maxFlash = Math.max(maxFlash, r.flash);
    s = r.c;
    if (s.zone === 1 && !s.shifting && s.veil === 0) break;
    await page.waitForTimeout(150);
  }
  expect(s.zone).toBe(1);
  expect(s.simId).toBe('c1-01/z2');
  expect(s.shifting).toBe(false);
  expect(maxFlash).toBe(0);
  expect(s.shard).toBe(true);
  expect(s.pages.length).toBeGreaterThanOrEqual(1);
  // the level's clock carried over, and the shift itself did not count
  expect(s.seconds).toBeGreaterThanOrEqual(zone1);
  expect(s.seconds).toBeLessThan(zone1 + 0.5);
  expect(s.mode).toBe('playing');
  // the courses' save is untouched: no record was made for a zone
  const records = await page.evaluate(() => Object.keys((window as any).__vs.save.data.levels));
  expect(records.filter((k: string) => k.startsWith('c1-'))).toEqual([]);

  // death: back at the zone's last checkpoint, still in this zone, still carrying the shard
  s = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugCampaignBot(8);
    const cp = g.sim.checkpoint;
    g.sim.kill('void');
    g.debugAdvance(0.5);
    const c = g.debugCampaign();
    return { ...c, cpBefore: cp, dead: g.sim.dead };
  });
  expect(s.zone).toBe(1);
  expect(s.dead).toBe(false);
  expect(s.checkpoint).toBe(s.cpBefore);
  expect(s.falls).toBe(1);
  expect(s.shard).toBe(true);

  // restart: the level starts again from its first zone with nothing carried
  await page.evaluate(() => (window as any).__vs.restartLevel());
  await page.waitForFunction(
    () => {
      const c = (window as any).__vs.debugCampaign();
      return c && c.zone === 0 && !c.shifting && c.simId === 'c1-01/z1';
    },
    undefined,
    { timeout: 60_000 },
  );
  s = await campaign(page);
  expect(s.shard).toBe(false);
  expect(s.seconds).toBeLessThan(1);
  expect(s.falls).toBe(0);

  // quit: back to the menu, the campaign run gone, and a course loads as it always did
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  expect(await campaign(page)).toBeNull();
  await page.evaluate(() => (window as any).__vs.loadLevel('awakening'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  expect(await page.evaluate(() => (window as any).__vs.debugState().level)).toBe('awakening');
  expect(await campaign(page)).toBeNull();
});

test('finishing the last zone produces the level result', async ({ page }) => {
  await boot(page);
  await startLevel(page, 'c1-01');
  const zones = (await campaign(page)).zones;
  await page.evaluate((n) => (window as any).__vs.debugCampaignJump(n - 1), zones);
  let s = await page.evaluate(() => (window as any).__vs.debugCampaignBot(200));
  expect(s.finished).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.debugCampaign()?.result, undefined, {
    timeout: 30_000,
  });
  s = await campaign(page);
  expect(s.result.levelId).toBe('c1-01');
  expect(s.result.seconds).toBeGreaterThan(10);
  expect(s.mode).toBe('results');
});

// ----- captures and measurements (only with LEVEL_SHOTS set) -------------------------------------
const LEVELS = ['c1-01', 'c1-02'];

test('captures: every zone from the gameplay camera, and its draw calls and triangles', async ({ page }) => {
  test.skip(!SHOTS, 'set LEVEL_SHOTS=<dir> to take captures');
  test.setTimeout(1_500_000);
  mkdirSync(SHOTS!, { recursive: true });
  await boot(page);
  const perf: Record<string, unknown> = {};
  const only = process.env.LEVEL_ONLY;
  for (const level of LEVELS) {
    if (only && !only.split(',').some((o) => o.split(':')[0] === level)) continue;
    await startLevel(page, level);
    const zones = (await campaign(page)).zones;
    for (let z = 0; z < zones; z++) {
      if (only && !only.split(',').some((o) => o === level || o === `${level}:${z}`)) continue;
      // the main line, then (where the zone holds the shard) the shard route as well
      const hasShard = await page.evaluate(async (n) => {
        const g = (window as any).__vs;
        await g.debugCampaignJump(n);
        return !!g.sim.data.campaign.shard;
      }, z);
      const samples: { route: string; t: number; calls: number; triangles: number }[] = [];
      for (const route of hasShard ? ['main', 'shard'] : ['main']) {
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
        const STEP = Number(process.env.LEVEL_STEP ?? 5);
        for (let k = 0; k < 26; k++) {
          const st = await page.evaluate(() => {
            const c = (window as any).__vs.debugCampaign();
            return { finished: c.finished, t: c.zoneTime };
          });
          await page.waitForTimeout(650);
          const r = await page.evaluate(() => (window as any).__vs.debugState().render);
          samples.push({ route, t: Math.round(st.t * 10) / 10, calls: r.calls, triangles: r.triangles });
          await page.screenshot({
            path: `${SHOTS}/${level}-z${z + 1}-${route === 'shard' ? 'shard-' : ''}${String(k).padStart(2, '0')}.jpg`,
            type: 'jpeg',
            quality: 80,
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
  // the existing courses, measured the same way (at checkpoints along each)
  if (!only || process.env.LEVEL_COURSES) {
    for (const id of ['awakening', 'momentum', 'breakpoint', 'inkfalls', 'core', 'shiftpoint']) {
      await page.evaluate((l) => (window as any).__vs.loadLevel(l), id);
      await page.waitForSelector('.ready-card', { timeout: 90_000 });
      await page.locator('.ready-card .primary').dispatchEvent('click');
      await page.waitForSelector('.hud', { timeout: 60_000 });
      const n = await page.evaluate(() => (window as any).__vs.sim.data.checkpoints.length);
      const samples: { k: number; calls: number; triangles: number }[] = [];
      for (let k = 0; k < n; k += Math.max(1, Math.floor(n / 8))) {
        await page.evaluate((kk) => {
          const g = (window as any).__vs;
          g.debugWarp(kk);
          g.debugFrozen = true;
        }, k);
        await page.waitForTimeout(900);
        const r = await page.evaluate(() => (window as any).__vs.debugState().render);
        samples.push({ k, calls: r.calls, triangles: r.triangles });
      }
      perf[`course/${id}`] = {
        maxCalls: Math.max(...samples.map((x) => x.calls)),
        maxTriangles: Math.max(...samples.map((x) => x.triangles)),
        samples,
      };
      await page.evaluate(() => (window as any).__vs.quitToMenu());
      await page.waitForSelector('.menu');
    }
  }
  writeFileSync(
    `${SHOTS}/perf${only ? '-' + only.replace(/[:,]/g, '_') : ''}.json`,
    JSON.stringify(perf, null, 2),
  );
});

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
  // Chapter 1 is released: the main menu leads to the campaign
  expect(await page.locator('.menu').innerText()).toMatch(/campaign/i);
  expect(await campaign(page)).toBeNull();

  // only a level the save has opened may start: 1-2 waits for 1-1
  expect(await page.evaluate(() => (window as any).__vs.startCampaignLevel('c1-02'))).toBe(false);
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

  // the shift: calm (no lens flash at any point), and it ends in the next zone with the run carried,
  // already in the chapter's look (no universe front still sweeping in, the sky in its own colours)
  let maxFlash = 0,
    fronts = 0;
  for (let i = 0; i < 80; i++) {
    const r = await page.evaluate(() => {
      const g = (window as any).__vs;
      return { flash: g.renderer.universeFx.flash, front: g.multiverse.shifting, c: g.debugCampaign() };
    });
    maxFlash = Math.max(maxFlash, r.flash);
    if (r.front) fronts++;
    s = r.c;
    if (s.zone === 1 && !s.shifting && s.veil === 0) break;
    await page.waitForTimeout(150);
  }
  expect(s.zone).toBe(1);
  expect(s.simId).toBe('c1-01/z2');
  expect(s.shifting).toBe(false);
  expect(maxFlash).toBe(0);
  // (overhaul phase 5: a level of Chapter 1 shifts among the chapter's own looks, so a universe
  // front may sweep in; it never flashes)
  void fronts;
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

  // the restart left the first run unfinished: the shard it picked up was banked in the save, and
  // the new run's zone shows it as taken (not drawn, not picked up again)
  const kept = await page.evaluate(() => (window as any).__vs.save.data.campaign.levels['c1-01']);
  expect(kept.shard).toBe(true);
  expect(kept.done).toBe(false);
  expect(await page.evaluate(() => (window as any).__vs.sim.data.campaign.shard.taken)).toBe(true);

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
  // the last zone's fight was fought, and the level was completed into the save
  // (run 1-1 ends with 1-2's Orchard Court: five Stalkers)
  expect(s.result.enemies.standard).toBe(5);
  expect(s.result.weaponsUsed).toContain('edge');
  expect(s.outcome).toBeTruthy();
  expect(s.outcome.time.par).toBeGreaterThan(100);
  expect(['D', 'C', 'B', 'A', 'S', 'S+']).toContain(s.outcome.rank);
  const rec = await page.evaluate(() => (window as any).__vs.save.data.campaign.levels['c1-01']);
  expect(rec.done).toBe(true);
  // written through to storage at once
  const stored = await page.evaluate(() =>
    Object.keys(localStorage).some((k) => (localStorage.getItem(k) ?? '').includes('"c1-01"')),
  );
  expect(stored).toBe(true);
  // and 1-2 is open now
  expect(await page.evaluate(() => (window as any).__vs.startCampaignLevel('c1-02'))).toBe(true);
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

// ----- the wiring captures: real autopilot play of 1-2 (only with WIRING_SHOTS set) ----------------
const WSHOTS = process.env.WIRING_SHOTS;

test('wiring captures: 1-2 played by the autopilot, and a five-Stalker fight measured on low', async ({
  page,
}) => {
  test.skip(!WSHOTS, 'set WIRING_SHOTS=<dir> to take the wiring captures');
  test.setTimeout(900_000);
  mkdirSync(WSHOTS!, { recursive: true });
  await boot(page);
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugCampaignAny = true;
    // the shard route where a zone has one (the clock court's tower), the main line elsewhere
    g.campaignRoute = 'shard';
  });
  await startLevel(page, 'c1-02');
  const shot = async (name: string) => {
    // let a few frames draw what the simulation now holds
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${WSHOTS}/${name}.jpg`, type: 'jpeg', quality: 82 });
  };
  const bot = (sec: number, stop?: string) =>
    page.evaluate(([s2, st]) => (window as any).__vs.debugCampaignBot(s2, st), [sec, stop] as const);
  const log: string[] = [];
  for (let z = 0; z < 3; z++) {
    if (z > 0) {
      // the zone shift: just before the exit, then the next zone as it arrives
      await shot(`c1-02-z${z}-shift-before`);
      await bot(30);
      await page.waitForFunction((zz) => (window as any).__vs.debugCampaign()?.zone === zz, z, {
        timeout: 30_000,
      });
      await page.waitForFunction(() => !(window as any).__vs.debugCampaign()?.shifting, undefined, {
        timeout: 30_000,
      });
      await page.waitForTimeout(400);
      await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
      await shot(`c1-02-z${z + 1}-shift-after`);
      log.push(`z${z + 1} arrives: universe ${(await campaign(page)).universe}`);
    }
    // to the court; the statues in it before the fight
    await bot(120, 'fight');
    // a moment into the court, the statues turning on the runner
    await bot(0.5);
    await shot(`c1-02-z${z + 1}-court`);
    log.push(
      `z${z + 1} court: ${JSON.stringify(await page.evaluate(() => (window as any).__vs.debugEnemies().map((e: any) => e.phase)))}`,
    );
    const stops = ['windup', 'hit', 'defeat'];
    let s;
    for (const st of stops) {
      s = await bot(30, st);
      if (!s.stopped) continue;
      await shot(`c1-02-z${z + 1}-${st}`);
      if (st === 'windup')
        log.push(
          `z${z + 1} windup: ${JSON.stringify(await page.evaluate(() => (window as any).__vs.debugEnemies().filter((e: any) => e.phase === 'windup')))}`,
        );
    }
    if (z === 0 || z === 2) {
      s = await bot(30, 'trap');
      if (s.stopped) await shot(`c1-02-z${z + 1}-trap`);
      log.push(`z${z + 1} trap: ${s.stopped}`);
    }
    if (z === 1) {
      s = await bot(120, 'shard');
      if (s.stopped) await shot('c1-02-z2-shard');
    }
    s = await bot(120, 'exit');
    log.push(`z${z + 1} near the exit: ${s.stopped}, shard ${s.shard}`);
    if (z === 2) {
      s = await bot(60);
      log.push(`level finished: ${s.finished}`);
    }
  }
  writeFileSync(`${WSHOTS}/log.txt`, log.join('\n') + '\n');

  // 1-1's shard in the bakery cellar, as the shard route comes up to it
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  await startLevel(page, 'c1-01');
  const near = await bot(150, 'shardNear');
  if (near.stopped) await shot('c1-01-z1-shard-before');
  await bot(10, 'shard');
  await shot('c1-01-z1-shard-taken');

  // performance on low: the five-Stalker court, played in real time by the autopilot
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  await startLevel(page, 'c1-02');
  await page.evaluate(async () => {
    const g = (window as any).__vs;
    g.campaignRoute = 'main';
    await g.debugCampaignJump(2);
    // up to the court's door, then real time
    g.debugCampaignBot(120, 'fight');
    g.debugFrozen = false;
    g.debugAuto = true;
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.evaluate(() => {
    const w = window as any;
    w.__frames = 0;
    const f = () => {
      w.__frames++;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const metric = async () => {
    const m = await cdp.send('Performance.getMetrics');
    const get = (n: string) => m.metrics.find((x: { name: string }) => x.name === n)?.value ?? 0;
    return { script: get('ScriptDuration'), task: get('TaskDuration') };
  };
  await page.waitForTimeout(1500);
  const m0 = await metric();
  const f0 = await page.evaluate(() => (window as any).__frames);
  const samples: { calls: number; triangles: number; alive: number }[] = [];
  for (let k = 0; k < 10; k++) {
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const g = (window as any).__vs;
      return { ...g.debugState().render, alive: g.debugEnemies().filter((e: any) => e.alive).length };
    });
    samples.push({ calls: r.calls, triangles: r.triangles, alive: r.alive });
  }
  const m1 = await metric();
  const f1 = await page.evaluate(() => (window as any).__frames);
  const frames = Math.max(1, f1 - f0);
  const perf = {
    frames,
    scriptMsPerFrame: ((m1.script - m0.script) * 1000) / frames,
    taskMsPerFrame: ((m1.task - m0.task) * 1000) / frames,
    maxCalls: Math.max(...samples.map((x) => x.calls)),
    maxTriangles: Math.max(...samples.map((x) => x.triangles)),
    samples,
  };
  writeFileSync(`${WSHOTS}/perf-five-stalkers.json`, JSON.stringify(perf, null, 2));
  await page.evaluate(() => ((window as any).__vs.debugAuto = false));
});

test('a level started while another is still loading plays; the replaced load never ends it', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => ((window as any).__vs.debugCampaignAny = true));
  // (player report: after playing further on, a finished level in another chapter would not start.
  // A load that was left half way ended the next level when it gave up, and said "Locked")
  const r = await page.evaluate(async () => {
    const g = (window as any).__vs;
    const first = g.startCampaignLevel('c2-02');
    await new Promise((res) => setTimeout(res, 300));
    g.quitToMenu();
    const second = await g.startCampaignLevel('c1-01');
    const firstOk = await first;
    await new Promise((res) => setTimeout(res, 2500));
    return { firstOk, second, mode: g.mode, level: g.campaign?.levelId };
  });
  expect(r.firstOk).toBe(false);
  expect(r.second).toBe(true);
  expect(r.mode).toBe('ready');
  expect(r.level).toBe('c1-01');
  await expect(page.locator('.toast', { hasText: 'Locked' })).toHaveCount(0);
});

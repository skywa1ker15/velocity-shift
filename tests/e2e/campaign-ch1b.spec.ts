/**
 * ch1b: 1-8 Lockdown and 1-9 The Long Stair in the real game (production build, real browser).
 * The junction core is attacked and the hall's waves run; the stacks slide; a zone of each level
 * plays to its exit under the autopilot without errors.
 *
 * With CH1B_SHOTS=<dir>: captures from the gameplay camera along every zone of both levels (and
 * their shard routes), each new mechanic in action, and the draw calls and triangles on the low
 * preset (written to <dir>/perf.json).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.CH1B_SHOTS;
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
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
  await page.evaluate(() => ((window as any).__vs.debugCampaignAny = true));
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
  expect(await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id)).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  base = first;
  if (first > 0) await page.evaluate((n) => (window as any).__vs.debugCampaignJump(n), first);
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  return first;
}

/** (zone numbers are the old level's: `base` is where it starts in its run) */
let base = 0;
const jump = (page: Page, z: number, route: 'main' | 'shard' = 'main') =>
  page.evaluate(
    async ([n, r]) => {
      const g = (window as any).__vs;
      g.campaignRoute = r;
      await g.debugCampaignJump(n);
      g.debugFrozen = true;
      return g.debugCampaign();
    },
    [z + base, route] as const,
  );
const bot = (page: Page, sec: number, stop?: string) =>
  page.evaluate(([s, st]) => (window as any).__vs.debugCampaignBot(s, st), [sec, stop] as const);

test('1-8: the junction core is besieged and the waves run; 1-9: the stacks slide', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  await startLevel(page, 'c1-08');
  let s = await jump(page, 1);
  expect(s.simId).toBe(`c1-04/z${base + 2}`);
  const core0 = await page.evaluate(() => (window as any).__vs.sim.combat.defended[0]);
  expect(core0.health).toBe(core0.max);
  await bot(page, 25);
  const st = await page.evaluate(() => {
    const cb = (window as any).__vs.sim.combat;
    return { core: cb.defended[0], w1: cb.fightState('c1-08-w1'), defeated: cb.defeated.standard };
  });
  expect(st.w1).not.toBe('idle');
  expect(st.core.lowest).toBeLessThan(st.core.max);
  expect(st.defeated).toBeGreaterThan(2);
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');

  await startLevel(page, 'c1-09');
  s = await jump(page, 1);
  expect(s.simId).toBe(`c1-05/z${base + 2}`);
  const pos = () =>
    page.evaluate(() =>
      (window as any).__vs.sim.entities
        .filter((e: any) => e.def.type === 'structure' && e.def.loop)
        .map((e: any) => +e.p.x.toFixed(2)),
    );
  const a = await pos();
  await bot(page, 2);
  const b = await pos();
  expect(a.length).toBeGreaterThanOrEqual(7);
  expect(a.some((x: number, i: number) => x !== b[i])).toBe(true);
  // the zone plays to its exit
  s = await bot(page, 120);
  expect(s.finished).toBe(true);
});

const LEVELS = ['c1-08', 'c1-09'];
test('captures: every zone, the new mechanics in action, draw calls and triangles on low', async ({
  page,
}) => {
  test.skip(!SHOTS, 'set CH1B_SHOTS=<dir> to take captures');
  test.setTimeout(2_400_000);
  mkdirSync(SHOTS!, { recursive: true });
  await boot(page);
  const perf: Record<string, unknown> = {};
  const shot = async (name: string) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 80 });
  };
  const only = process.env.CH1B_ONLY;
  for (const level of LEVELS) {
    if (only && !only.includes(level)) continue;
    await startLevel(page, level);
    const zones = (await page.evaluate(() => (window as any).__vs.debugCampaign())).zones;
    for (let z = 0; z < zones; z++) {
      const has = await page.evaluate(async (n) => {
        const g = (window as any).__vs;
        await g.debugCampaignJump(n);
        return !!g.sim.data.campaign.shard;
      }, z);
      const samples: { route: string; t: number; calls: number; triangles: number }[] = [];
      for (const route of has ? ['main', 'shard'] : ['main']) {
        await jump(page, z, route as 'main' | 'shard');
        await page.waitForTimeout(1200);
        for (let k = 0; k < 30; k++) {
          const c = await page.evaluate(() => (window as any).__vs.debugCampaign());
          await page.waitForTimeout(600);
          const r = await page.evaluate(() => (window as any).__vs.debugState().render);
          samples.push({
            route,
            t: Math.round(c.zoneTime * 10) / 10,
            calls: r.calls,
            triangles: r.triangles,
          });
          await page.screenshot({
            path: `${SHOTS}/${level}-z${z + 1}-${route === 'shard' ? 'shard-' : ''}${String(k).padStart(2, '0')}.jpg`,
            type: 'jpeg',
            quality: 78,
          });
          if (c.finished) break;
          const done = await page.evaluate(
            (sec) => (window as any).__vs.debugCampaignBot(sec).finished,
            Number(process.env.CH1B_STEP ?? 4),
          );
          if (done) break;
        }
      }
      perf[`${level}/z${z + 1}`] = {
        maxCalls: Math.max(...samples.map((x) => x.calls)),
        maxTriangles: Math.max(...samples.map((x) => x.triangles)),
        samples,
      };
    }
    // ----- the mechanics, staged on the real game ---------------------------------------------------
    if (level === 'c1-08') {
      await jump(page, 1);
      await bot(page, 20, 'fight');
      await bot(page, 3.5);
      await shot('mech-c1-08-wave1');
      await bot(page, 20, 'windup');
      await shot('mech-c1-08-core-attacked');
      await jump(page, 1);
      await bot(page, 20, 'fight');
      await bot(page, 30, 'trap');
      await shot('mech-c1-08-trap');
      // the vent: the shard route waits out two waves and drops onto the sinking plate
      await jump(page, 1, 'shard');
      await page.evaluate(() => {
        const g = (window as any).__vs;
        const off = g.sim.events.on(
          'event',
          (e: any) => e.name === 'fight:c1-08-w2:clear' && (g.__vent = true),
        );
        g.__ventOff = off;
      });
      for (let i = 0; i < 60; i++) {
        await bot(page, 2);
        if (await page.evaluate(() => (window as any).__vs.__vent)) break;
      }
      await bot(page, 2.2);
      await shot('mech-c1-08-vent-open');
      await bot(page, 1.2);
      await shot('mech-c1-08-vent-shard');
      await jump(page, 0);
      await bot(page, 30, 'fight');
      await bot(page, 4);
      await shot('mech-c1-08-yard');
    } else {
      // a patrol walking its round, seen from the door; a row of stacks closing
      await jump(page, 1, 'shard');
      await bot(page, 1.2);
      await shot('mech-c1-09-patrol-1');
      await bot(page, 1.5);
      await shot('mech-c1-09-patrol-2');
      await jump(page, 1);
      await bot(page, 30, 'fight');
      await bot(page, 2);
      await shot('mech-c1-09-patrol-fight');
      await jump(page, 0);
      await bot(page, 60, 'fight');
      await bot(page, 1);
      await shot('mech-c1-09-landing-fight');
      await jump(page, 3, 'shard');
      await bot(page, 40, 'shardNear');
      await shot('mech-c1-09-lift-car');
    }
    await page.evaluate(() => (window as any).__vs.quitToMenu());
    await page.waitForSelector('.menu');
  }
  writeFileSync(`${SHOTS}/perf${only ? '-' + only : ''}.json`, JSON.stringify(perf, null, 2));
});

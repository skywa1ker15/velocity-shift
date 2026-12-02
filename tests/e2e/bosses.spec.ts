/**
 * The Chapter 1 bosses in the real game (production build, real browser): 1-7's chase and duel and
 * 1-10's Gatekeeper are played by the zone autopilot through the real zone runtime, with the boss
 * views, their tells, the boss bar and the name card on screen. No console errors throughout.
 *
 * With BOSS_SHOTS=<dir> the capture test also runs: Sable's figure from several sides, the chase,
 * the duel's tells, the Gatekeeper's intro, each phase, the run up its arm, the spine, the freeze,
 * and the draw calls and triangles of every boss zone on the low preset (<dir>/perf.json).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.BOSS_SHOTS;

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

async function startLevel(page: Page, old: string, z = 0) {
  const { run: id, first } = await sourceStart(page, old);
  const zone = first + z;
  const ok = await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id);
  expect(ok).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  if (zone > 0) await page.evaluate((n) => (window as any).__vs.debugCampaignJump(n), zone);
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
}

/** Let the autopilot play `sec` seconds (stopping where asked). */
const bot = (page: Page, sec: number, stop?: string) =>
  page.evaluate(([s, st]) => (window as any).__vs.debugCampaignBot(s, st), [sec, stop] as const);

/** The boss's published state and what its presentation is drawing. */
const boss = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__vs;
    const e = (g.sim?.combat?.enemies ?? []).find((x: any) => x.boss);
    const b = e?.boss;
    return {
      kind: e?.kind ?? null,
      alive: e?.alive ?? false,
      phase: b?.phase ?? -1,
      mode: b?.mode ?? '',
      attack: e?.attack ?? '',
      enemyPhase: e?.phase ?? '',
      next: b?.next ?? '',
      view: (window as any).__vsBosses?.debug() ?? null,
    };
  });

/** Play until `pred` holds over the boss state (in steps of `step` seconds), up to `max` seconds. */
async function playUntil(page: Page, pred: string, max: number, step = 0.25) {
  return page.evaluate(
    ([p, m, st]) => {
      const g = (window as any).__vs;
      const f = new Function('e', 'b', 'g', 'return ' + p) as (e: any, b: any, g: any) => boolean;
      const look = () => {
        const e = (g.sim?.combat?.enemies ?? []).find((x: any) => x.boss);
        return e ? f(e, e.boss, g) : false;
      };
      for (let t = 0; t < m; t += st) {
        if (look()) return true;
        const r = g.debugCampaignBot(st);
        if (r?.finished) return look();
      }
      return look();
    },
    [pred, max, step] as const,
  );
}

test('1-7: the chase runs her line with the meter up, the duel ends at half and she leaves', async ({
  page,
}) => {
  test.setTimeout(600_000);
  await boot(page);
  await startLevel(page, 'c1-07', 1);
  // the chase: she runs ahead, the bar is her distance
  expect(await playUntil(page, "b.mode === 'chase' && b.chase && b.chase.gap > 0", 20)).toBe(true);
  await page.waitForTimeout(400);
  let s = await boss(page);
  expect(s.kind).toBe('sable');
  expect(s.view.sables).toBe(1);
  await expect(page.locator('.boss-bar .boss-meter.chase')).toBeVisible();
  const chase = await bot(page, 80);
  expect(chase.finished).toBe(true);
  // the duel
  await page.evaluate(() => (window as any).__vs.debugCampaignJump(2));
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  expect(await playUntil(page, "e.phase === 'windup'", 40, 0.05)).toBe(true);
  await page.waitForTimeout(300);
  s = await boss(page);
  expect(s.view.marks).toBeGreaterThan(0);
  await expect(page.locator('.boss-bar .boss-name')).toHaveText('Sable');
  const duel = await bot(page, 160);
  expect(duel.finished).toBe(true);
  expect(duel.integrity).toBeGreaterThan(0);
});

test('1-10: the Gatekeeper wakes with its name card, is beaten in three phases and freezes', async ({
  page,
}) => {
  test.setTimeout(900_000);
  await boot(page);
  await startLevel(page, 'c1-10', 1);
  expect(await playUntil(page, "b.mode === 'intro'", 40)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.locator('.boss-card')).toBeVisible();
  await expect(page.locator('.boss-card-text b')).toHaveText('The Gatekeeper');
  // the card is skippable
  await page.keyboard.press('KeyQ');
  await expect(page.locator('.boss-card')).toHaveCount(0);
  for (const ph of [1, 2]) expect(await playUntil(page, `b.phase >= ${ph}`, 120)).toBe(true);
  expect(await playUntil(page, "b.mode === 'fallen' || !e.alive", 150)).toBe(true);
  const s = await boss(page);
  expect(s.view.gatekeepers).toBe(1);
  expect(s.view.counts['event:stall'] ?? 0).toBe(1);
  expect(s.view.counts['intro'] ?? 0).toBe(1);
  const end = await bot(page, 60);
  expect(end.finished).toBe(true);
});

// chapter 2 (maren)
test('2-10: the Tidemother wakes with its name card; each phase zone is played out and it goes under', async ({
  page,
}) => {
  test.setTimeout(900_000);
  await boot(page);
  // phase one: the intakes
  await startLevel(page, 'c2-10', 1);
  expect(await playUntil(page, "b.mode === 'intro'", 40)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.locator('.boss-card')).toBeVisible();
  await expect(page.locator('.boss-card-text b')).toHaveText('The Tidemother');
  await page.keyboard.press('KeyQ');
  await expect(page.locator('.boss-card')).toHaveCount(0);
  const s1 = await boss(page);
  expect(s1.kind).toBe('tidemother');
  expect(s1.next).toMatch(/^Cut the three intake hoses/); // (phase 3 adds how to reach them)
  // it fires its beam at the runner while they run the tiers
  expect(await playUntil(page, "e.attack === 'beam' && e.phase === 'windup'", 40)).toBe(true);
  expect(await playUntil(page, "b.mode === 'under' || !e.alive", 120)).toBe(true);
  const end = await bot(page, 60);
  expect(end.finished).toBe(true);
});

// chapter 3 (emberlock)
test('3-10: Regent Anvil wakes with his name card; he slams shockwaves and each phase zone is played out', async ({
  page,
}) => {
  test.setTimeout(900_000);
  await boot(page);
  // phase one: the press ring
  await startLevel(page, 'c3-10', 1);
  expect(await playUntil(page, "b.mode === 'intro'", 40)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.locator('.boss-card')).toBeVisible();
  await expect(page.locator('.boss-card-text b')).toHaveText('Regent Anvil');
  await page.keyboard.press('KeyQ');
  await expect(page.locator('.boss-card')).toHaveCount(0);
  const s1 = await boss(page);
  expect(s1.kind).toBe('anvil');
  expect(s1.next).toMatch(/^Break the three press-plate locks/);
  // he raises the maul for a shockwave while the runner runs the ring
  expect(await playUntil(page, "e.attack === 'wave' && e.phase === 'windup'", 40)).toBe(true);
  expect(await playUntil(page, "b.mode === 'under' || !e.alive", 120)).toBe(true);
  const end = await bot(page, 60);
  expect(end.finished).toBe(true);
});

// ----- captures and measurements (only with BOSS_SHOTS set) ----------------------------------------
test('captures: the bosses, their tells and moments, and each boss zone measured on low', async ({
  page,
}) => {
  test.skip(!SHOTS, 'set BOSS_SHOTS=<dir> to take captures');
  test.setTimeout(2_400_000);
  mkdirSync(SHOTS!, { recursive: true });
  const shot = async (name: string, wait = 450) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 84 });
  };
  const perf: Record<string, unknown> = {};
  const measure = async (key: string) => {
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => (window as any).__vs.debugState().render);
    const p = (perf[key] ??= { maxCalls: 0, maxTriangles: 0, samples: [] }) as any;
    p.maxCalls = Math.max(p.maxCalls, r.calls);
    p.maxTriangles = Math.max(p.maxTriangles, r.triangles);
    p.samples.push({ calls: r.calls, triangles: r.triangles });
  };
  /** Turn the view to the boss (its chest, `up` metres over its feet) before a shot. */
  const faceBoss = (up = 8) =>
    page.evaluate((u) => {
      const g = (window as any).__vs;
      const e = g.sim.combat.enemies.find((x: any) => x.boss);
      if (!e) return;
      const p = g.sim.player.pos;
      const dx = e.pos.x - p.x,
        dy = e.pos.y + u - (p.y + 1.6),
        dz = e.pos.z - p.z;
      g.input.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    }, up);
  await boot(page);
  await page.evaluate(() => (window as any).__vs.updateSettings({ hideHud: false }));

  // ===== 1-7 ============================================================================================
  await startLevel(page, 'c1-07', 0);
  for (let k = 0; k < 4; k++) {
    await measure('c1-07/z1');
    await bot(page, 8);
  }
  await page.evaluate(() => (window as any).__vs.debugCampaignJump(1));
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  await playUntil(page, "b.mode === 'chase' && b.chase && b.chase.gap > 4", 20);
  await shot('chase-01-start');
  for (let k = 0; k < 7; k++) {
    await bot(page, 5.5);
    await measure('c1-07/z2');
    await shot(`chase-${String(k + 2).padStart(2, '0')}`);
  }
  await page.evaluate(() => (window as any).__vs.debugCampaignJump(2));
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  await measure('c1-07/z3');
  // her figure, posed, from several sides (in the glasshouse, in front of the runner)
  await bot(page, 3);
  const poses: [string, Record<string, unknown>][] = [
    ['front', { turn: 0 }],
    ['three-quarter', { turn: 0.8 }],
    ['side', { turn: Math.PI / 2 }],
    ['back', { turn: Math.PI }],
    ['run', { turn: 1.2, speed: 10, act: 'run', mode: 'chase' }],
    ['dash-windup', { turn: 0.5, phase: 'windup', attack: 'dash', k: 0.8 }],
    ['leap', { turn: 0.6, phase: 'windup', attack: 'leap', k: 0.9 }],
    ['flurry', { turn: -0.4, phase: 'attack', attack: 'flurry', k: 0.3 }],
  ];
  for (const [name, o] of poses) {
    await page.evaluate((oo) => {
      const g = (window as any).__vs;
      g.input.setLook(g.input.yaw, -0.12);
      return (window as any).__vsBosses.sable({ dist: 2.7, ...oo });
    }, o);
    await shot(`sable-${name}`, 300);
  }
  await page.evaluate(() => (window as any).__vsBosses.clear());
  // the duel's tells
  let n = 0;
  for (let k = 0; k < 6 && n < 5; k++) {
    if (await playUntil(page, "e.phase === 'windup' && e.phaseT > e.phaseDur * 0.5", 25, 0.03)) {
      const a = (await boss(page)).attack;
      await shot(`duel-tell-${++n}-${a}`, 250);
      await measure('c1-07/z3');
      await bot(page, 0.6);
    }
  }
  await playUntil(page, "b.mode === 'yield' || b.mode === 'leaving'", 120);
  await shot('duel-yield', 200);

  // ===== 1-10 ===========================================================================================
  await page.evaluate(() => (window as any).__vs.quitToMenu());
  await page.waitForSelector('.menu');
  await startLevel(page, 'c1-10', 0);
  for (let k = 0; k < 4; k++) {
    await measure('c1-10/z1');
    await bot(page, 7);
  }
  await page.evaluate(() => (window as any).__vs.debugCampaignJump(1));
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  await shot('gk-01-approach');
  await playUntil(page, "b.mode === 'intro' && b.modeT > 1.0", 40, 0.1);
  await shot('gk-02-intro-card', 200);
  await measure('c1-10/z2');
  // phase one: a stomp's tell, a sweep's
  const tells = new Set<string>();
  for (let k = 0; k < 12 && tells.size < 3; k++) {
    if (
      await playUntil(page, "b.phase === 0 && e.phase === 'windup' && e.phaseT > e.phaseDur * 0.6", 30, 0.05)
    ) {
      const a = (await boss(page)).attack;
      if (!tells.has(a)) {
        tells.add(a);
        await faceBoss(4);
        await shot(`gk-03-phase1-tell-${a}`, 200);
        await measure('c1-10/z2');
      }
      await bot(page, 0.5);
    } else break;
  }
  // phase two: the slam, the arm at rest, running up it
  await playUntil(page, 'b.phase === 1', 120);
  await shot('gk-04-phase2-roar', 200);
  await playUntil(
    page,
    "b.phase === 1 && e.attack === 'slam' && e.phase === 'windup' && e.phaseT > e.phaseDur * 0.6",
    60,
    0.05,
  );
  await faceBoss(6);
  await shot('gk-05-phase2-slam-tell', 200);
  await playUntil(page, "b.phase === 1 && b.mode === 'rest'", 30, 0.05);
  await shot('gk-06-phase2-arm-rest', 200);
  let armShots = 0;
  for (let k = 0; k < 40 && armShots < 3; k++) {
    const up = await page.evaluate(() => {
      const g = (window as any).__vs;
      g.debugCampaignBot(0.2);
      const e = g.sim.combat.enemies.find((x: any) => x.boss);
      return { y: g.sim.player.pos.y - e.pos.y, rest: e.boss.mode === 'rest', phase: e.boss.phase };
    });
    if (up.y > 2.5 + armShots * 3) {
      await shot(`gk-07-arm-run-${++armShots}`, 200);
      await measure('c1-10/z2');
    }
    if (up.phase !== 1) break;
  }
  // phase three: a rope, the kneel, the spine
  await playUntil(page, 'b.phase === 2', 160);
  await shot('gk-08-phase3-roar', 200);
  await playUntil(page, "b.mode === 'stagger'", 80, 0.1);
  await shot('gk-09-phase3-bell-stagger', 200);
  let spineShots = 0;
  for (let k = 0; k < 60 && spineShots < 3; k++) {
    const up = await page.evaluate(() => {
      const g = (window as any).__vs;
      g.debugCampaignBot(0.2);
      const e = g.sim.combat.enemies.find((x: any) => x.boss);
      return { y: g.sim.player.pos.y - e.pos.y, mode: e.boss.mode };
    });
    if (up.y > 3 + spineShots * 4) {
      await shot(`gk-10-spine-${++spineShots}`, 200);
      await measure('c1-10/z2');
    }
    if (up.mode === 'fall' || up.mode === 'fallen') break;
  }
  await playUntil(page, "b.mode === 'fall'", 120, 0.1);
  await bot(page, 1.2);
  await shot('gk-11-fall', 200);
  await playUntil(page, "b.mode === 'fallen' || !e.alive", 20, 0.1);
  await bot(page, 0.6);
  await faceBoss(14);
  await shot('gk-12-freeze', 300);
  await bot(page, 40);
  await page.evaluate(() => (window as any).__vs.debugCampaignJump(2));
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
  await shot('stall-01');
  // behind: the colossus frozen in its fall over the crown
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.input.setLook(g.input.yaw + Math.PI, 0.3);
  });
  await shot('stall-00-behind', 600);
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.input.setLook(g.input.yaw + Math.PI, 0);
  });
  for (let k = 0; k < 4; k++) {
    await measure('c1-10/z3');
    await bot(page, 6);
  }
  await shot('stall-02');
  writeFileSync(`${SHOTS}/perf.json`, JSON.stringify(perf, null, 2));
});

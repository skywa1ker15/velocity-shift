/**
 * The Twin Fangs in the real game (production build, real browser): granted in a campaign level
 * through the debug hook, switched to and from the sword inside the rack's quarter second, cut
 * with, and drawn by the first-person body; the sword is untouched on the courses.
 *
 * With FANGS_SHOTS=<dir> the capture test also runs: the pair beside the sword, the carry pose,
 * each hand's stroke, the flurry, Crossfall through an enemy, a glance off a Bulwark's shield, the
 * switch sequence, the third-person runner and a power-up, plus the triangle and draw budgets.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.FANGS_SHOTS;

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
    // wiring: only levels the save has opened may start; tests may start any built level
    (window as any).__vs.debugCampaignAny = true;
  });
  await page.click('.title');
  await page.waitForSelector('.menu');
}

async function startLevel(page: Page, id: string) {
  const ok = await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id);
  expect(ok).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugFrozen = true;
    // the render loop waits: each step below renders exactly one frame of its own length
    g.debugManual = true;
    // a test driver: tick the simulation with campaign input, then render one frame of that length
    (window as any).__fangsStep = (n: number, o: Record<string, unknown> = {}, hold = false) => {
      const g = (window as any).__vs;
      for (let i = 0; i < n; i++) {
        g.sim.tick({
          moveX: (o.moveX as number) ?? 0,
          moveZ: (o.moveZ as number) ?? 0,
          yaw: g.input.yaw,
          pitch: g.input.pitch,
          jumpHeld: false,
          jumpPressed: false,
          sprint: true,
          burst: false,
          slideHeld: false,
          slidePressed: false,
          dashPressed: false,
          attackPressed: !!o.attack && i === 0,
          swordPressed: !!o.sword && i === 0,
          surgePressed: false,
          attackHeld: hold,
          altPressed: !!o.alt && i === 0,
          altHeld: false,
          weaponSlot: i === 0 ? ((o.slot as number) ?? 0) : 0,
        });
        g.world.tick(g.sim);
        g.campaign?.tick();
      }
      g.debugFrozen = true;
      g.inManual = true;
      g.frame(1, Math.max(n, 1) / 120);
      g.inManual = false;
      return (window as any).__vsChar.weapon();
    };
  });
}

const step = (page: Page, n: number, o: Record<string, unknown> = {}, hold = false) =>
  page.evaluate(([n, o, hold]) => (window as any).__fangsStep(n, o, hold), [n, o, hold] as const);

test('the Fangs: granted in a campaign level, switched to and from the sword, cut with, drawn in first person', async ({
  page,
}) => {
  await boot(page);
  await startLevel(page, 'c1-02');
  let w = await step(page, 1);
  expect(w.shown).toBe('edge');
  expect(w.rack.owned).toEqual(['edge']);
  // the debug hook puts the Fangs on the rack and asks for them
  expect(await page.evaluate(() => (window as any).__vsChar.grant('fangs'))).toBe(true);
  w = await step(page, 1);
  expect(w.rack.pending).toBe('fangs');
  // a quarter of a second later they are in hand, and both blades are on show
  w = await step(page, 31);
  expect(w.rack.current).toBe('fangs');
  expect(w.rack.pending).toBeNull();
  expect(w.shown).toBe('fangs');
  expect(w.fangs.lines).toHaveLength(2);
  // a cut: the right hand first, then the left
  w = await step(page, 4, { attack: true });
  expect(w.fangs.phase).toBe('cut');
  expect(w.fangs.hand).toBe(1);
  w = await step(page, 10, { attack: true });
  expect(w.fangs.hand).toBe(-1);
  // back to the sword: it comes out drawn
  await step(page, 40);
  w = await step(page, 32, { slot: 1 });
  expect(w.rack.current).toBe('edge');
  expect(w.shown).toBe('edge');
  const sword = await page.evaluate(() => (window as any).__vsChar.sword());
  expect(sword.shown).toBe(true);
});

test('a course has no rack: the sword is all the body shows', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.hud');
  const w = await page.evaluate(() => (window as any).__vsChar.weapon());
  expect(w.shown).toBe('edge');
  expect(w.rack).toBeNull();
  expect(w.fangs).toBeNull();
  expect(await page.evaluate(() => (window as any).__vsChar.grant('fangs'))).toBe(false);
});

// ----- captures (only with FANGS_SHOTS set) ------------------------------------------------------
test('captures: the Fangs from every side, in the hands, in action', async ({ page }) => {
  test.skip(!SHOTS, 'set FANGS_SHOTS=<dir> to take captures');
  test.setTimeout(600_000);
  mkdirSync(SHOTS!, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });
  await boot(page);
  await startLevel(page, 'c1-02');
  await page.evaluate(() => (window as any).__vsChar.grant('fangs'));
  await step(page, 40);

  // budgets
  const stats = await page.evaluate(() => (window as any).__vsChar.stats());
  writeFileSync(`${SHOTS}/stats.json`, JSON.stringify(stats, null, 2));

  // the pair beside the sword, from several angles, on a plain card
  await page.evaluate(() => (window as any).__vsChar.hideBody(true));
  for (const [name, yaw, pitch] of [
    ['armoury-front', 0, 0],
    ['armoury-side', Math.PI / 2, 0],
    ['armoury-back', Math.PI, 0],
    ['armoury-three-quarter', 0.7, -0.35],
  ] as const) {
    await page.evaluate(
      ([yaw, pitch]) =>
        (window as any).__vsChar.show('armoury', { dist: 1.05, yaw, pitch, y: -0.02, backdrop: 0x2a3040 }),
      [yaw, pitch],
    );
    await step(page, 1);
    await shot(name);
  }
  await page.evaluate(() =>
    (window as any).__vsChar.show('fangs', { dist: 0.55, yaw: 0.35, pitch: -0.2, backdrop: 0xd8d2c4 }),
  );
  await step(page, 1);
  await shot('fangs-pair-close');
  // the third-person runner holding the Fangs
  for (const [name, o] of [
    ['runner-carry-back', { yaw: Math.PI + 0.4, fangs: ['idle', 1, 0] }],
    ['runner-carry-front', { yaw: 0.5, fangs: ['idle', 1, 0] }],
    ['runner-cut', { yaw: 0.4, fangs: ['cut', 1, 0.35] }],
    ['runner-cross', { yaw: 0.6, fangs: ['cross', 1, 0.6] }],
  ] as const) {
    await page.evaluate(
      (o) =>
        (window as any).__vsChar.show('runner', {
          dist: 3.4,
          y: -0.9,
          weapon: 'fangs',
          backdrop: 0x2a3040,
          ...o,
        }),
      o,
    );
    await step(page, 1);
    await shot(name);
  }
  await page.evaluate(() => {
    (window as any).__vsChar.clear();
    (window as any).__vsChar.hideBody(false);
  });

  // the carry pose, standing and running
  await step(page, 60);
  await shot('carry-idle');
  await step(page, 50, { moveZ: 1 });
  await shot('carry-run');
  await step(page, 60);

  // each hand's stroke: wind-up, cut, follow-through
  const stroke = async (hand: string) => {
    await step(page, 2); // wind-up (the first cut presses this tick)
    await shot(`${hand}-1-windup`);
    await step(page, 6);
    await shot(`${hand}-2-cut`);
    await step(page, 9);
    await shot(`${hand}-3-follow`);
  };
  await page.evaluate(() => (window as any).__fangsStep(1, { attack: true }));
  await stroke('right');
  await page.evaluate(() => (window as any).__fangsStep(1, { attack: true }));
  await stroke('left');
  await step(page, 80);

  // the flurry
  await step(page, 1, { attack: true }, true);
  await step(page, 40, {}, true);
  await shot('flurry-1');
  await step(page, 5, {}, true);
  await shot('flurry-2');
  await step(page, 5, {}, true);
  await shot('flurry-3');
  await step(page, 80);

  // Crossfall through a Stalker in 1-2 (a statue five metres ahead)
  const ahead = (d: number) =>
    page.evaluate((d) => {
      const g = (window as any).__vs;
      const p = g.sim.player.pos;
      const y = g.input.yaw;
      return [p.x - Math.sin(y) * d, p.y, p.z - Math.cos(y) * d, y];
    }, d);
  let [x, y, z, yaw] = await ahead(5);
  await page.evaluate(
    ([x, y, z, yaw]) => (window as any).__vsChar.spawn('stalker', x, y, z, yaw + Math.PI),
    [x, y, z, yaw],
  );
  await step(page, 20);
  await shot('crossfall-0-before');
  await step(page, 1, { alt: true });
  await step(page, 12);
  await shot('crossfall-1-crossed');
  // to the moment it passes through the target, then just after
  const cross = () => page.evaluate(() => (window as any).__vs.sim.combat.rack.weaponOf('fangs').cross);
  let c = await cross();
  const toPass = Math.max(1, Math.round((c.passT - c.t) * 120) - 1);
  await step(page, toPass);
  await shot('crossfall-2-xcut');
  await step(page, 4);
  await shot('crossfall-3-through');
  c = await cross();
  expect(c.struck).toBe(true);
  await step(page, 10);
  await shot('crossfall-4-after');
  await step(page, 120);

  // a glance off a Bulwark's raised shield
  [x, y, z, yaw] = await ahead(1.7);
  await page.evaluate(
    ([x, y, z, yaw]) => (window as any).__vsChar.spawn('bulwark', x, y, z, yaw + Math.PI, false),
    [x, y, z, yaw],
  );
  for (let i = 0; i < 12; i++) await step(page, 10);
  await step(page, 1, { attack: true });
  await step(page, 6);
  await shot('glance-1-cut');
  await step(page, 3);
  await shot('glance-2-after');
  const fx = await page.evaluate(() => (window as any).__vs.fx.debug().fangs);
  writeFileSync(`${SHOTS}/fx.json`, JSON.stringify(fx, null, 2));
  // get clear of it
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.sim.combat.runner.invuln = 1e9;
  });
  await step(page, 60, { moveZ: -1 });

  // sword → Fangs → sword
  await step(page, 1, { slot: 1 });
  for (let i = 0; i < 5; i++) {
    await step(page, 6);
    await shot(`switch-to-sword-${i}`);
  }
  await step(page, 40);
  await shot('switch-sword-in-hand');
  await step(page, 1, { slot: 2 });
  for (let i = 0; i < 5; i++) {
    await step(page, 6);
    await shot(`switch-to-fangs-${i}`);
  }
  await step(page, 40);

  // a power-up running: the Fangs glow in its colour
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.sim.evo.power.burst = 8;
  });
  await step(page, 60);
  await shot('power-burst-carry');
  await step(page, 1, { attack: true });
  await step(page, 6);
  await shot('power-burst-cut');
  const tint = await page.evaluate(() => (window as any).__vsChar.weapon().fangs.tint);
  expect(tint).not.toBeNull();
});

/**
 * Interface tests (Phase C): the HUD stays out of the first-person hand zone and never overlaps
 * itself, sword feedback follows the sword, the results card fits the window with nothing
 * floating over its statistics, and the menus lay out on small screens and work from the keyboard.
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

async function boot(page: Page, patch: Record<string, unknown> = {}) {
  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate((p) => {
    (window as any).__vs.evoSeed = 1; // Evolve layouts stay the same run to run
    (window as any).__vs.updateSettings({ preset: 'low', tutorials: false, ...p });
  }, patch);
  await page.click('.title');
  await page.waitForSelector('.menu');
}
async function startLevel(page: Page, id: string) {
  await page.evaluate((l) => (window as any).__vs.loadLevel(l), id);
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.click('.ready-card .primary');
  await page.waitForSelector('.hud');
}

type Box = { x: number; y: number; w: number; h: number };
async function boxes(page: Page, selectors: string[]): Promise<Record<string, Box | null>> {
  return page.evaluate((sels) => {
    const out: Record<string, Box | null> = {};
    for (const s of sels) {
      const el = document.querySelector(s);
      if (!el) {
        out[s] = null;
        continue;
      }
      const r = el.getBoundingClientRect();
      out[s] = { x: r.x, y: r.y, w: r.width, h: r.height };
    }
    return out;
  }, selectors);
}
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const vp of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 600 },
]) {
  test(`HUD clears the hand zone and never overlaps itself at ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await boot(page);
    await startLevel(page, 'training');
    await page.evaluate(() => (window as any).__vs.debugAdvance(1.5, { moveZ: 1 }));
    await page.waitForTimeout(300);

    const sels = ['.hud-tl', '.hud-tc', '.speed', '.dash', '.indicators', '.sword-chip'];
    const b = await boxes(page, sels);
    for (const s of sels) expect(b[s], s + ' is on screen').not.toBeNull();

    // the first-person hands fill the bottom-centre: no readout may sit there
    const hands: Box = { x: vp.width * 0.18, y: vp.height * 0.55, w: vp.width * 0.64, h: vp.height * 0.45 };
    for (const s of sels) expect(overlap(b[s]!, hands), s + ' overlaps the hand zone').toBe(false);

    // and the HUD's own pieces do not collide
    for (let i = 0; i < sels.length; i++)
      for (let j = i + 1; j < sels.length; j++) {
        if (sels[i] === '.hud-tr' || sels[j] === '.hud-tr') continue;
        expect(overlap(b[sels[i]]!, b[sels[j]]!), `${sels[i]} overlaps ${sels[j]}`).toBe(false);
      }
    // all of it inside the window
    for (const s of sels) {
      const r = b[s]!;
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(vp.width + 0.5);
    }
  });
}

test('sword chip follows the sword; breaking an object shows the hit marker and a tally', async ({
  page,
}) => {
  await boot(page);
  await startLevel(page, 'awakening');
  await expect(page.locator('.sword-chip')).not.toHaveClass(/drawn/);
  await expect(page.locator('.sword-chip')).toContainText('STOWED');

  // X draws the blade by hand, X again sheathes it
  await page.evaluate(() => (window as any).__vs.debugAdvance(0.05, { sword: true }));
  await expect(page.locator('.sword-chip')).toHaveClass(/drawn/);
  await page.evaluate(() => (window as any).__vs.debugAdvance(0.6));
  await expect(page.locator('.sword-chip')).toContainText('DRAWN');
  await page.evaluate(() => (window as any).__vs.debugAdvance(0.05, { sword: true }));
  await page.evaluate(() => (window as any).__vs.debugAdvance(0.6));
  await expect(page.locator('.sword-chip')).toContainText('STOWED');

  // let the autopilot swing until something is cut
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugSlash = true;
    g.debugBot(null, 25);
    g.debugFrozen = false;
  });
  // the marker is an absolutely positioned, self-fading overlay: assert it is rendered, not its box
  await expect(page.locator('.hitmark')).toHaveClass(/cut|smash|bullseye/, { timeout: 10_000 });
  await expect(page.locator('.hitmark .call')).toContainText(/CUT|SMASH/);
  const tally = await page.locator('.sword-chip .tally b').innerText();
  expect(Number(tally)).toBeGreaterThan(0);
});

test('results: card fits the window, achievements sit inside it, nothing floats over the stats', async ({
  page,
}) => {
  await boot(page);
  await startLevel(page, 'training');
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugAdvance(0.5, { moveZ: 1 });
    g.sim.player.reset(0, -12.9, 691, Math.PI);
    g.input.setLook(Math.PI, 0);
  });
  await page.keyboard.down('KeyW');
  await page.waitForSelector('.results', { timeout: 30_000 });
  await page.keyboard.up('KeyW');
  // a pile of notifications arrives with the results
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.announce([
      { name: 'One', desc: 'First test achievement' },
      { name: 'Two', desc: 'Second test achievement' },
    ]);
  });
  await page.keyboard.press('Shift'); // any key skips the staged reveal
  await page.waitForTimeout(500);

  const card = (await boxes(page, ['.res-card']))['.res-card']!;
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.h).toBeLessThanOrEqual(720 + 0.5);
  const clipped = await page.evaluate(() => {
    const el = document.querySelector('.res-card') as HTMLElement;
    const body = document.querySelector('.res-body') as HTMLElement;
    return { card: el.scrollHeight - el.clientHeight, body: body.scrollHeight - body.clientHeight };
  });
  expect(clipped.card).toBeLessThanOrEqual(1);
  expect(clipped.body).toBeLessThanOrEqual(1);

  // achievement toasts are suppressed while the results card is up (they are listed inside it)
  const visibleMajor = await page.locator('.toast.major:visible').count();
  expect(visibleMajor).toBe(0);
  await expect(page.locator('.fresh-item').first()).toBeVisible(); // First Steps, a real one
  // any toast that is visible must not cover the card
  const toasts = await page.locator('.toast:visible').evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
  for (const t of toasts) expect(overlap(t, card)).toBe(false);

  // the footer actions all exist; Next is offered because Awakening is open
  await expect(page.locator('.res-foot >> text=Retry')).toBeVisible();
  await expect(page.locator('.res-foot >> text=Next')).toBeEnabled();
  await expect(page.locator('.res-foot >> text=Level Select')).toBeVisible();
  await expect(page.locator('.res-foot >> text=Main Menu')).toBeVisible();
});

// A real run has dozens of checkpoints: the card must still fit the window and every button work.
for (const [w, h] of [
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
] as const) {
  test(`results after a long run at ${w}x${h}: the card and all four buttons are on screen and work (mouse and keys)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h });
    await boot(page);
    const finish = async () => {
      await page.evaluate(() => {
        const g = (window as any).__vs;
        g.debugAdvance(0.5, { moveZ: 1 });
        // as after a full course: 38 checkpoint splits
        g.sim.stats.splits = Array.from({ length: 39 }, (_, i) => i * 5.25);
        g.sim.player.reset(0, -12.9, 691, Math.PI);
        g.input.setLook(Math.PI, 0);
      });
      await page.keyboard.down('KeyW');
      await page.waitForSelector('.results', { timeout: 30_000 });
      await page.keyboard.up('KeyW');
      await page.keyboard.press('Shift');
      await page.waitForTimeout(450);
    };
    await startLevel(page, 'training');
    await finish();
    const b = await boxes(page, ['.res-card', '.res-foot', '.rating', '.splits-sec']);
    const card = b['.res-card']!,
      foot = b['.res-foot']!;
    expect(card.y).toBeGreaterThanOrEqual(0);
    expect(card.y + card.h).toBeLessThanOrEqual(h + 0.5);
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.w).toBeLessThanOrEqual(w + 0.5);
    expect(foot.y + foot.h).toBeLessThanOrEqual(h + 0.5);
    await expect(page.locator('.split-chips li')).toHaveCount(40);
    // every button is inside the window and clickable
    for (const label of ['Retry', 'Next', 'Level Select', 'Main Menu']) {
      const btn = page.locator(`.res-foot >> text=${label}`);
      await expect(btn).toBeVisible();
      const r = (await btn.boundingBox())!;
      expect(r.y + r.height, label).toBeLessThanOrEqual(h);
      expect(r.x + r.width, label).toBeLessThanOrEqual(w);
    }
    // from laptop height up nothing in the body needs scrolling
    if (h >= 864) {
      const over = await page.evaluate(() => {
        const body = document.querySelector('.res-body') as HTMLElement;
        return body.scrollHeight - body.clientHeight;
      });
      expect(over).toBeLessThanOrEqual(1);
    }
    // Level Select (mouse)
    await page.click('.res-foot >> text=Level Select');
    await expect(page.locator('.lv-card').first()).toBeVisible();
    // Main Menu (Esc)
    await startLevel(page, 'training');
    await finish();
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu')).toBeVisible();
    // Retry (mouse) starts a fresh run
    await startLevel(page, 'training');
    await finish();
    await page.click('.res-foot >> text=Retry');
    await page.waitForSelector('.hud');
    expect((await page.evaluate(() => (window as any).__vs.debugState())).runTime).toBe(0);
    // Next (N key) loads the next course
    await finish();
    await page.keyboard.press('KeyN');
    await page.waitForSelector('.ready-card', { timeout: 90_000 });
    await expect(page.locator('.ready-card')).toContainText(/AWAKENING/i);
  });
}

test('level select: locked cards say what unlocks them; arrows move focus; Escape goes back', async ({
  page,
}) => {
  await boot(page);
  await page.click('[data-menu="trials"]'); // the nine courses are the Trials now
  await expect(page.locator('.lv-card')).toHaveCount(10);
  const locked = page.locator('.lv-card.locked');
  await expect(locked).toHaveCount(8);
  await expect(locked.nth(0)).toContainText('Finish THE AWAKENING to unlock');
  await expect(locked.nth(1)).toContainText('Finish VERTICALITY to unlock');
  await expect(locked.nth(2)).toContainText('Finish MOMENTUM to unlock');
  await expect(locked.nth(6)).toContainText('Finish BLOCKFALL to unlock');
  await expect(locked.nth(7)).toContainText('Finish CORRUPTED CORE to unlock');
  await expect(locked.nth(7)).toContainText('Finish CORRUPTED CORE to unlock');
  await expect(locked.nth(0).locator('.lock')).toBeVisible();

  const first = page.locator('.lv-card').first();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.lv-card').nth(1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(first).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).toBeVisible();
});

for (const vp of [
  { width: 844, height: 390 },
  { width: 390, height: 844 },
]) {
  test(`menus lay out without horizontal overflow at ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await boot(page);
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    expect(await noOverflow()).toBe(true);
    const col = (await boxes(page, ['.menu-col']))['.menu-col']!;
    expect(col.x).toBeGreaterThanOrEqual(0);
    expect(col.x + col.w).toBeLessThanOrEqual(vp.width + 0.5);
    // every menu entry is reachable on screen (the column fits, or it scrolls as a page, never clips)
    await expect(page.locator('.menu-list .btn').last()).toBeVisible();
    await page.click('[data-menu="trials"]'); // the nine courses are the Trials now
    await expect(page.locator('.lv-card').first()).toBeVisible();
    expect(await noOverflow()).toBe(true);
    await page.keyboard.press('Escape');
    await page.evaluate((l) => (window as any).__vs.loadLevel(l), 'awakening');
    await page.waitForSelector('.ready-card', { timeout: 90_000 });
    const ready = (await boxes(page, ['.ready-card']))['.ready-card']!;
    expect(ready.x + ready.w).toBeLessThanOrEqual(vp.width + 0.5);
    await expect(page.locator('.ready-card .primary')).toBeVisible();
  });
}

test('multiverse: a shift completes mid-run without touching the simulation or leaking resources', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.mvSeed = 7;
  });
  await startLevel(page, 'awakening');
  const info = await page.evaluate(() => (window as any).__vs.multiverse.describe());
  expect(info.seed).toBe(7);
  expect(info.plan.shifts.length).toBeGreaterThan(0);
  expect(info.here).toBe(info.plan.home);

  // the same inputs with and without shifts must leave the player in exactly the same place
  const run = async (shift: boolean) =>
    page.evaluate(async (shift) => {
      const g = (window as any).__vs;
      g.restartLevel();
      g.multiverse.snap(g.multiverse.plan.home);
      g.debugAdvance(0.4, { moveZ: 1 });
      const others = g.multiverse.plan.shifts.map((s: any) => s.to);
      if (shift) g.debugShift(others[0]);
      g.debugAdvance(1.2, { moveZ: 1, jump: true });
      const p = g.sim.player;
      return [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, g.sim.runTime];
    }, shift);
  const plain = await run(false);
  const shifted = await run(true);
  expect(shifted).toEqual(plain);

  // let several shifts run to completion and check nothing accumulates
  const mem = () =>
    page.evaluate(() => {
      const s = (window as any).__vs.renderer.stats;
      return { geometries: s.geometries, textures: s.textures };
    });
  const before = await mem();
  const home = info.plan.home;
  const other = info.plan.shifts[0].to;
  for (let i = 0; i < 6; i++) {
    await page.evaluate((to) => (window as any).__vs.debugShift(to), i % 2 ? home : other);
    await page.waitForFunction(() => !(window as any).__vs.multiverse.describe().shifting, null, {
      timeout: 60_000,
    });
  }
  const after = await mem();
  expect(after.geometries).toBeLessThanOrEqual(before.geometries + 2);
  expect(after.textures).toBeLessThanOrEqual(before.textures + 2);
  expect((await page.evaluate(() => (window as any).__vs.multiverse.describe())).here).toBe(home);
});

test('multiverse: every universe renders on a level, and a shift between each pair of neighbours completes', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.mvSeed = 3;
    g.mvManual = true; // drive the universes by hand
    g.multiverse.enabled = false;
  });
  await startLevel(page, 'awakening');
  const ids: string[] = await page.evaluate(async () => {
    const g = (window as any).__vs;
    return g.universeIds();
  });
  expect(ids.length).toBeGreaterThanOrEqual(6);
  for (const id of ids) {
    await page.evaluate((u) => (window as any).__vs.multiverse.snap(u), id);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => (window as any).__vs.multiverse.describe().here)).toBe(id);
    expect(await page.evaluate(() => document.documentElement.dataset.universe)).toBe(id);
  }
  // chain shifts through the whole library; any shader error fails the test through the console check
  // (each shift uses the next transition kind, so all seven run)
  for (const [i, id] of ids.entries()) {
    await page.evaluate(([u, k]) => (window as any).__vs.debugShift(u, k), [id, i % 7] as const);
    await page.waitForFunction(
      () =>
        (window as any).__vs.multiverse.describe().blend > 0.9 ||
        !(window as any).__vs.multiverse.describe().shifting,
      null,
      {
        timeout: 60_000,
      },
    );
  }
});

test('multiverse: entering a universe is announced under the timer without covering the HUD or the hands', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.mvSeed = 5;
    g.mvManual = true;
    g.multiverse.enabled = false;
  });
  await startLevel(page, 'training');
  await page.evaluate(() => (window as any).__vs.debugShift('neon', 0));
  const callout = page.locator('.callout.shift');
  await expect(callout).toContainText('Neon District', { timeout: 30_000 });
  const b = await boxes(page, ['.callout', '.hud-tc', '.hud-tl', '.speed', '.sword-chip']);
  for (const other of ['.hud-tc', '.hud-tl', '.speed', '.sword-chip'])
    expect(overlap(b['.callout']!, b[other]!), '.callout overlaps ' + other).toBe(false);
  const hands: Box = { x: 1280 * 0.18, y: 720 * 0.55, w: 1280 * 0.64, h: 720 * 0.45 };
  expect(overlap(b['.callout']!, hands)).toBe(false);
  // the theme follows the universe the camera is in
  expect(await page.evaluate(() => document.documentElement.dataset.universe)).toBe('neon');
  await expect(callout).toHaveCount(0, { timeout: 10_000 });
});

test('comfort: a master Motion intensity slider sits beside the individual controls and applies at once', async ({
  page,
}) => {
  await boot(page);
  await page.click('text=Settings');
  await page.click('.tabs >> text=Comfort');
  const row = (label: string) => page.locator('.settings .set-row', { hasText: label }).first();
  await expect(row('Motion intensity')).toBeVisible();
  await expect(row('Head bob')).toBeVisible();
  await expect(row('Arm and body sway')).toBeVisible();
  await expect(row('Camera shake')).toBeVisible();
  const slider = row('Motion intensity').locator('input[type=range]');
  await slider.fill('0.5');
  const got = await page.evaluate(() => (window as any).__vs.settings.motionIntensity);
  expect(got).toBeCloseTo(0.5);
  // the individual slider keeps its own value
  const bob = await page.evaluate(() => (window as any).__vs.settings.headBob);
  expect(bob).toBe(1);
});

// ----- art direction: cel effects, impact, call-outs ----------------------------------------------
test('cel effects: the sprite sheet paints its sprites in three tones (paint, a shade band, a hot core)', async ({
  page,
}) => {
  await boot(page);
  const s = await page.evaluate(async () => {
    const g = (window as any).__vs;
    const img = new Image();
    img.src = g.debugSpriteSheet();
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const cell = (i: number) => {
      const d = x.getImageData((i % 8) * 128, Math.floor(i / 8) * 128, 128, 128).data;
      let paint = 0,
        shade = 0,
        core = 0,
        ink = 0;
      for (let k = 0; k < d.length; k += 4) {
        if (d[k + 3] < 200) continue;
        const r = d[k],
          gr = d[k + 1],
          b = d[k + 2];
        if (r < 60) ink++;
        else if (gr > 230 && b > 230) paint++;
        else if (gr > 100 && gr < 160 && b > 230) shade++;
        else if (gr > 230 && b < 40) core++;
      }
      return { paint, shade, core, ink };
    };
    return {
      w: img.width,
      h: img.height,
      puff: cell(0),
      star: cell(4),
      flash: cell(16),
      fireball: cell(17),
      smoke: cell(18),
      flame: cell(20),
      crescent: cell(23),
      shock: cell(25),
      hex: cell(26),
      spikes: cell(27),
    };
  });
  expect([s.w, s.h]).toEqual([1024, 512]);
  // every one is drawn and inked
  for (const k of [
    'puff',
    'star',
    'flash',
    'fireball',
    'smoke',
    'flame',
    'crescent',
    'shock',
    'hex',
    'spikes',
  ] as const)
    expect(s[k].ink, k).toBeGreaterThan(50);
  // the explosion: a white-hot flash, then fire with a core inside dark smoke
  expect(s.flash.core).toBeGreaterThan(400);
  expect(s.fireball.core).toBeGreaterThan(300);
  expect(s.fireball.shade).toBeGreaterThan(300);
  expect(s.smoke.shade).toBeGreaterThan(s.smoke.core);
  expect(s.flame.core).toBeGreaterThan(100);
  expect(s.flame.shade).toBeGreaterThan(100);
  // dust has a shaded underside; an impact star has a hot heart
  expect(s.puff.shade).toBeGreaterThan(300);
  expect(s.puff.paint).toBeGreaterThan(300);
  expect(s.star.core).toBeGreaterThan(100);
});

test('destruction has impact, and never fills the view: a breached wall throws a cel explosion, flame and a dust wave sized to the distance', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.updateSettings({ unlockAll: true, tutorials: false }));
  await startLevel(page, 'momentum');
  const r = await page.evaluate(() => {
    const g = (window as any).__vs;
    const bs = g.sim.data.breakables;
    const i = bs.findIndex((b: any) => b.kind === 'wall');
    const w = bs[i];
    const yaw = Math.PI + (w.yaw ?? 0);
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    g.debugFxHold = true;
    g.debugFxStep(5); // clear anything already playing
    g.sim.player.reset(w.p[0] - fx * 2.6, w.p[1] + 0.05, w.p[2] - fz * 2.6, yaw);
    g.input.setLook(yaw, 0);
    g.debugAdvance(0.05, {});
    g.debugAdvance(0.4, { attack: true });
    const pl = g.sim.player;
    const eye = [pl.pos.x, pl.pos.y + pl.height * 0.9, pl.pos.z];
    const live = g.debugFx().map((s: any) => ({
      sprite: s.sprite,
      final: s.size * s.grow,
      dist: Math.hypot(s.p[0] - eye[0], s.p[1] - eye[1], s.p[2] - eye[2]),
    }));
    return { broken: g.sim.broken[i], live };
  });
  expect(r.broken).toBe(true);
  const of = (id: number) => r.live.filter((s: { sprite: number }) => s.sprite === id);
  expect(of(16).length).toBeGreaterThanOrEqual(2); // explosions
  expect(of(25).length).toBeGreaterThanOrEqual(1); // the dust wave
  expect(of(20).length).toBeGreaterThanOrEqual(3); // flame
  // an explosion at full size is under half as wide as it is far away (about a third of the view)
  for (const b of of(16))
    expect(b.final, 'explosion size against distance').toBeLessThanOrEqual(b.dist * 0.5);
  for (const f of of(20)) expect(f.final).toBeLessThanOrEqual(Math.max(0.3, f.dist * 0.36));
});

test('HUD: a power-up call-out and a checkpoint split on screen together do not overlap', async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => (window as any).__vs.updateSettings({ unlockAll: true, tutorials: false }));
  // hold the universe still: a shift announces itself in the same call-out line
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.mvManual = true;
    g.multiverse.enabled = false;
  });
  await startLevel(page, 'awakening');
  await page.evaluate(() => {
    const g = (window as any).__vs;
    const c = g.sim.data.checkpoints[2];
    g.sim.player.reset(c.p[0], c.p[1] + 0.05, c.p[2] - 2.5, c.yaw);
    g.input.setLook(c.yaw, 0);
    g.debugAdvance(0.5, { moveZ: 1 });
    g.sim.evo.grantPower('blade');
  });
  // Both banners live 1.7 s of wall-clock time. Under software rendering a frame can take a third
  // of a second, so separate Playwright round trips could outlast them: wait, settle and measure
  // inside the page, in one go, while both are on screen.
  const b = await page.evaluate(
    () =>
      new Promise<Record<string, { x: number; y: number; w: number; h: number } | null>>((res, rej) => {
        const sels = ['.cp-text', '.callout.evolve b'];
        const t0 = performance.now();
        let both = 0;
        const tick = () => {
          const els = sels.map((q) => document.querySelector(q));
          const now = performance.now();
          if (els.every(Boolean)) {
            if (!both) both = now;
            // let the call-out's entrance settle (as the old fixed 350 ms wait did)
            if (now - both >= 350) {
              const out: Record<string, { x: number; y: number; w: number; h: number } | null> = {};
              els.forEach((el, i) => {
                const r = el!.getBoundingClientRect();
                out[sels[i]] = { x: r.x, y: r.y, w: r.width, h: r.height };
              });
              return res(out);
            }
          } else both = 0;
          if (now - t0 > 20_000) return rej(new Error('the two banners were never on screen together'));
          requestAnimationFrame(tick);
        };
        tick();
      }),
  );
  expect(b['.cp-text']).not.toBeNull();
  expect(b['.callout.evolve b']).not.toBeNull();
  expect(overlap(b['.cp-text']!, b['.callout.evolve b']!)).toBe(false);
  // the lettering is the comic plate: outlined, tilted
  const style = await page.evaluate(() => {
    const el = document.querySelector('.callout.evolve b')!;
    const cs = getComputedStyle(el);
    return { stroke: cs.webkitTextStrokeWidth, transform: cs.transform };
  });
  expect(parseFloat(style.stroke)).toBeGreaterThanOrEqual(4);
  expect(style.transform).not.toBe('none');
});

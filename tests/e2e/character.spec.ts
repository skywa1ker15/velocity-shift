/**
 * Character layer (src/character): the sword's forms and transformation, the CharacterView the
 * effects layer reads, and the triangle / draw-call budgets of the rebuilt models.
 */
import { expect, test, type Page } from '@playwright/test';
import { TITLE, TO_MENU } from './helpers';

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

test('character: sword forms transform, the blade line is published, budgets hold', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('awakening'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });

  const r = await page.evaluate(() => {
    const g = (window as any).__vs;
    const dbg = (window as any).__vsChar;
    const view = g.pctx.character;
    g.debugManual = true;
    g.debugStep(12, {});
    const stowed = dbg.sword();
    // draw the sword and let it settle
    g.debugStep(1, { sword: true });
    for (let i = 0; i < 6; i++) g.debugStep(12, {});
    const drawn = dbg.sword();
    // CharacterView: form, progress and a world-space blade line near the eye
    const eye = g.pctx.eye;
    const line = { ok: false, baseDist: 0, tipDist: 0, len: 0 };
    {
      const V = eye.constructor;
      const a = new V(),
        b = new V();
      line.ok = view.bladeLine(a, b);
      line.baseDist = a.distanceTo(g.pctx.camera.position);
      line.tipDist = b.distanceTo(g.pctx.camera.position);
      line.len = a.distanceTo(b);
    }
    const before = { form: view.swordForm, t: view.transformT };
    // transform: a quarter of a second in it is mid-way, after a second it has settled
    g.debugForm('inferno');
    g.debugStep(18, {});
    const mid = { form: view.swordForm, t: view.transformT };
    for (let i = 0; i < 8; i++) g.debugStep(12, {});
    const after = { form: view.swordForm, t: view.transformT };
    // and back to the base blade, animated too
    g.debugForm('base');
    g.debugStep(12, {});
    const back = { form: view.swordForm, t: view.transformT };
    for (let i = 0; i < 8; i++) g.debugStep(12, {});
    const home = { form: view.swordForm, t: view.transformT };
    // every form can be worn
    const worn: string[] = [];
    for (const f of ['void', 'lightning', 'frost', 'celestial', 'base']) {
      g.debugForm(f);
      for (let i = 0; i < 6; i++) g.debugStep(12, {});
      worn.push(view.swordForm + ':' + view.transformT);
    }
    // a stroke plays through without trouble
    g.debugStep(1, { attack: true });
    for (let i = 0; i < 8; i++) g.debugStep(6, {});
    // the debug showcase puts a figure in the scene and takes it away again
    const kids = g.pctx.scene.children.length;
    dbg.show('guardian', { dist: 4 });
    g.debugStep(2, {});
    const shown = g.pctx.scene.children.length - kids;
    dbg.clear();
    const cleared = g.pctx.scene.children.length - kids;
    return { stowed, drawn, line, before, mid, after, back, home, worn, shown, cleared, stats: dbg.stats() };
  });

  expect(r.stowed.shown).toBe(false);
  expect(r.drawn.shown).toBe(true);
  expect(r.line.ok).toBe(true);
  // the blade is within arm's reach of the eye and about its own length long
  expect(r.line.baseDist).toBeLessThan(1.2);
  expect(r.line.tipDist).toBeLessThan(1.8);
  expect(r.line.len).toBeGreaterThan(0.5);
  expect(r.line.len).toBeLessThan(1.3);
  expect(r.before).toEqual({ form: 'base', t: 1 });
  expect(r.mid.form).toBe('inferno');
  expect(r.mid.t).toBeGreaterThan(0.1);
  expect(r.mid.t).toBeLessThan(0.9);
  expect(r.after).toEqual({ form: 'inferno', t: 1 });
  expect(r.back.form).toBe('base');
  expect(r.back.t).toBeLessThan(1);
  expect(r.home).toEqual({ form: 'base', t: 1 });
  expect(r.worn).toEqual(['void:1', 'lightning:1', 'frost:1', 'celestial:1', 'base:1']);
  expect(r.shown).toBe(1);
  expect(r.cleared).toBe(0);

  // budgets: first-person rig (both arms, lower body, the sword in any form) and the runner
  const s = r.stats;
  const rig = s.arms.triangles + s.lowerBody.triangles;
  for (const f of ['base', 'inferno', 'void', 'lightning', 'frost', 'celestial']) {
    expect(s['sword:' + f].draws).toBe(1);
    expect(rig + s['sword:' + f].triangles, f).toBeLessThan(9300);
  }
  expect(s.firstPerson.draws).toBeLessThanOrEqual(13);
  expect(s.runner.triangles).toBeLessThan(6100);
  expect(s.guardian.triangles).toBeLessThan(2200);
  expect(s.target.triangles).toBeLessThan(1400);
  expect(errors).toEqual([]);
});

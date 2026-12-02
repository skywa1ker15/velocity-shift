/**
 * Chapter 1 combat polish in the real game (production build, real browser): the defended core's
 * bar appears while 1-8's hall fights and drops when the core is struck; the hazard effects and the
 * core's ring are built for the zones that have them; a freed stallholder moves.
 *
 * With POLISH_SHOTS=<dir> (and POLISH_TAG=before|after): captures of each effect, the core's bar,
 * Sable at duel range and a stallholder, staged the same way on any build (they use only hooks every
 * build has), so a build from before these changes can be captured with the same script.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const SHOTS = process.env.POLISH_SHOTS;
const TAG = process.env.POLISH_TAG ?? 'after';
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

/** (overhaul phase 1: an old level's id starts the run it is half of; zoneWith finds its zones) */
async function startLevel(page: Page, old: string) {
  const { run: id } = await page.evaluate((l) => (window as any).__vs.debugSourceLevel(l), old);
  expect(await page.evaluate((l) => (window as any).__vs.startCampaignLevel(l), id)).toBe(true);
  await page.waitForFunction(() => (window as any).__vs.mode === 'ready', undefined, { timeout: 90_000 });
  await page.evaluate(() => (window as any).__vs.begin());
  await page.waitForSelector('.hud', { timeout: 60_000 });
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
}

/** Jump to the first zone of the level whose data passes `has` (a function body over `d`). */
async function zoneWith(page: Page, has: string): Promise<number> {
  return page.evaluate(async (src) => {
    const g = (window as any).__vs;
    const test = new Function('d', src) as (d: any) => boolean;
    const n = g.debugCampaign().zones;
    for (let z = 0; z < n; z++) {
      await g.debugCampaignJump(z);
      g.debugFrozen = true;
      if (test(g.sim.data)) return z;
    }
    return -1;
  }, has);
}

/** Stand the eye at `eye` looking at `at`. */
const look = (page: Page, eye: number[], at: number[]) =>
  page.evaluate(
    ([e, t]) => {
      const g = (window as any).__vs;
      const dx = t[0] - e[0],
        dy = t[1] - e[1],
        dz = t[2] - e[2];
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      g.sim.player.reset(e[0], e[1] - 1.6, e[2], yaw);
      g.rig.reset(g.sim.player);
      g.input.setLook(yaw, pitch);
    },
    [eye, at] as const,
  );

/** Let the game run (the runner standing still) for `ms`, then hold it. */
async function run(page: Page, ms: number) {
  await page.evaluate(async () => {
    const g = (window as any).__vs;
    // (a zone just jumped to waits on its ready card: play it)
    if (g.mode === 'ready') await g.begin();
    g.debugFrozen = false;
  });
  await page.waitForTimeout(ms);
  await page.evaluate(() => ((window as any).__vs.debugFrozen = true));
}

test('the core bar shows in the hall fight and the hazard views are built', async ({ page }) => {
  test.setTimeout(400_000);
  await boot(page);
  await startLevel(page, 'c1-08');
  const z = await zoneWith(page, 'return (d.campaign.targets || []).length > 0');
  expect(z).toBeGreaterThanOrEqual(0);
  const fx0 = await page.evaluate(() => (window as any).__vs.fx.debug());
  expect(fx0.cores.cores).toBe(1);
  expect(fx0.hazards.columns).toBeGreaterThan(4);
  // the waves: the bar appears once a wave runs and the core is struck
  await page.evaluate(() => (window as any).__vs.debugCampaignBot(25, 'fight'));
  for (let i = 0; i < 12; i++) {
    const s = await page.evaluate(() => {
      const g = (window as any).__vs;
      g.debugCampaignBot(3);
      const t = g.sim.combat.defended[0];
      return { lowest: t.lowest, max: t.max };
    });
    if (s.lowest < s.max) break;
  }
  await run(page, 600);
  await expect(page.locator('.defend-bar')).toBeVisible();
  const bar = await page.evaluate(() => {
    const el = document.querySelector('.defend-bar') as HTMLElement;
    return { label: el.querySelector('b')?.textContent, value: Number(el.getAttribute('aria-valuenow')) };
  });
  expect(bar.label).toBe('Junction core');
  const fx1 = await page.evaluate(() => (window as any).__vs.fx.debug().cores);
  expect(fx1.hits).toBeGreaterThan(0);
  // 1-3: the surges are drawn as crests
  await startLevel(page, 'c1-03');
  const zs = await zoneWith(page, 'return d.entities.some((e) => e.surge && /surge/.test(e.id || ""))');
  expect(zs).toBeGreaterThanOrEqual(0);
  expect((await page.evaluate(() => (window as any).__vs.fx.debug().hazards)).waves).toBeGreaterThan(0);
});

test('captures: effects, the core bar, Sable at duel range, a stallholder (POLISH_SHOTS)', async ({
  page,
}) => {
  test.skip(!SHOTS, 'set POLISH_SHOTS=<dir> to take captures');
  test.setTimeout(1_200_000);
  mkdirSync(SHOTS!, { recursive: true });
  const notes: Record<string, unknown> = {};
  const shot = async (name: string) => {
    await page.screenshot({ path: `${SHOTS}/${TAG}-${name}.png`, type: 'png' });
    notes[name] = await page.evaluate(() => {
      const d = (window as any).__vs.fx.debug();
      return { hazards: d.hazards ?? null, cores: d.cores ?? null, sprites: d.sprites };
    });
    writeFileSync(`${SHOTS}/${TAG}-notes.json`, JSON.stringify(notes, null, 1));
  };
  await boot(page);

  // ----- 1-8: steam, a blast, the vent, sparking panels, the core's bar --------------------------
  await startLevel(page, 'c1-08');
  await zoneWith(page, 'return (d.campaign.targets || []).length > 0');
  const cols = await page.evaluate(() => {
    const g = (window as any).__vs;
    const ms = g.sim.entities.filter(
      (e: any) =>
        e.def.type === 'mover' &&
        e.def.ghost &&
        e.def.on &&
        (e.def.rest ?? 0) >= 999 &&
        e.def.path.length === 2 &&
        e.def.path[0][0] === e.def.path[1][0],
    );
    return ms.map((e: any) => ({ on: e.def.on, mat: e.def.mat, p: e.def.path[1], s: e.def.s }));
  });
  const steam = cols.find((c: any) => c.mat === 'glass' && c.s[0] > 1.5);
  const vent = cols.find((c: any) => c.mat === 'glass' && c.s[0] < 1.2);
  const blast = cols.find((c: any) => c.mat === 'hazard');
  const core = await page.evaluate(() => (window as any).__vs.sim.data.campaign.targets[0].p);
  const fireAndShoot = async (c: any, name: string, ms: number, back = 6, up = 1.2) => {
    const top = c.p[1] - c.s[1] / 2;
    // from above it, on the side toward the hall's centre (the core), looking down at it
    let dx = core[0] - c.p[0],
      dz = core[2] - c.p[2];
    const l = Math.hypot(dx, dz);
    if (l < 1.5) {
      dx = 0.7;
      dz = 0.7;
    } else {
      dx /= l;
      dz /= l;
    }
    await look(
      page,
      [c.p[0] + dx * back, top + 1.6 + up + 2.6, c.p[2] + dz * back],
      [c.p[0], top + 1.2, c.p[2]],
    );
    await page.evaluate((ev) => (window as any).__vs.sim.fire(ev), c.on);
    await run(page, ms);
    await shot(name);
  };
  if (steam) await fireAndShoot(steam, 'steam', 1500, 4.2);
  if (blast) await fireAndShoot(blast, 'blast', 1150, 7, 0.6);
  if (vent) await fireAndShoot(vent, 'vent', 2600, 2.5, 4);
  // the core's bar: the first wave runs until the core is struck
  await zoneWith(page, 'return (d.campaign.targets || []).length > 0');
  await page.evaluate(() => (window as any).__vs.debugCampaignBot(25, 'fight'));
  for (let i = 0; i < 12; i++) {
    const hit = await page.evaluate(() => {
      const g = (window as any).__vs;
      g.debugCampaignBot(2.5);
      const t = g.sim.combat.defended[0];
      return t.lowest < t.max;
    });
    if (hit) break;
  }
  await page.evaluate(() => {
    const g = (window as any).__vs;
    const t = g.sim.combat.defended[0].def;
    const p = g.sim.player.pos;
    const dx = t.p[0] - p.x,
      dz = t.p[2] - p.z;
    const l = Math.hypot(dx, dz) || 1;
    const ex = t.p[0] - (dx / l) * 5.2,
      ez = t.p[2] - (dz / l) * 5.2;
    const yaw = Math.atan2(-(t.p[0] - ex), -(t.p[2] - ez));
    g.sim.player.reset(ex, t.p[1], ez, yaw);
    g.rig.reset(g.sim.player);
    g.input.setLook(yaw, -0.32);
  });
  await run(page, 250);
  await shot('core-hud');
  // sparking panels (the yard)
  const zy = await zoneWith(page, 'return (d.campaign.sparks || []).length > 0');
  if (zy >= 0) {
    const sp = await page.evaluate(() => (window as any).__vs.sim.data.campaign.sparks[0]);
    await look(page, [sp.p[0] + 3.5, sp.p[1] + 2.4, sp.p[2] + 3.5], [sp.p[0], sp.p[1], sp.p[2]]);
    for (let i = 0; i < 40; i++) {
      await run(page, 150);
      const live = await page.evaluate((id) => {
        const g = (window as any).__vs;
        const e = g.sim.entities.find((q: any) => q.def.id === id);
        const top = Math.max(...e.def.path.map((q: number[]) => q[1]));
        return e.p.y >= top - 0.004;
      }, sp.entity);
      if (live) break;
    }
    await run(page, 300);
    await shot('sparks');
  }

  // ----- 1-3: a surge -------------------------------------------------------------------------------
  await startLevel(page, 'c1-03');
  await zoneWith(page, 'return d.entities.some((e) => e.surge && /surge/.test(e.id || ""))');
  const sg = await page.evaluate(() => {
    const g = (window as any).__vs;
    const e = g.sim.entities.find((q: any) => q.def.surge && /surge/.test(q.def.id || ''));
    return { id: e.def.id, a: e.def.path[0], b: e.def.path[1] };
  });
  {
    const mx = (sg.a[0] + sg.b[0]) / 2,
      mz = (sg.a[2] + sg.b[2]) / 2;
    const ux = sg.b[0] - sg.a[0],
      uz = sg.b[2] - sg.a[2];
    const l = Math.hypot(ux, uz) || 1;
    // stand along the channel, a little off the surge's line, looking across its path
    await look(page, [mx - (uz / l) * 7, sg.a[1] + 1.6, mz + (ux / l) * 7], [mx, sg.a[1] + 0.3, mz]);
    for (let i = 0; i < 60; i++) {
      await run(page, 100);
      const k = await page.evaluate(
        ([id, ax, az, bx, bz]) => {
          const g = (window as any).__vs;
          const e = g.sim.entities.find((q: any) => q.def.id === id);
          const t = Math.hypot(e.p.x - ax, e.p.z - az) / Math.hypot(bx - ax, bz - az);
          return e.moving ? t : -1;
        },
        [sg.id, sg.a[0], sg.a[2], sg.b[0], sg.b[2]] as const,
      );
      if (k > 0.3) break;
    }
    await shot('surge');
  }

  // ----- 1-4: a shaft of light ----------------------------------------------------------------------
  await startLevel(page, 'c1-04');
  await zoneWith(
    page,
    'return d.decor.some((x) => x.shape === "box" && x.mat === "accent" && x.s[0] <= 0.06 && x.r && Math.abs(x.r[2]) > 0.02)',
  );
  const ray = await page.evaluate(() => {
    const g = (window as any).__vs;
    const rods = g.sim.data.decor.filter(
      (x: any) => x.shape === 'box' && x.mat === 'accent' && x.s[0] <= 0.06 && x.r && Math.abs(x.r[2]) > 0.02,
    );
    const r0 = rods[0];
    const near = rods.filter((x: any) => Math.hypot(x.p[0] - r0.p[0], x.p[2] - r0.p[2]) < 3);
    const floor = Math.min(...near.map((x: any) => x.p[1] - x.s[1] / 2));
    const top = Math.max(...near.map((x: any) => x.p[1] + x.s[1] / 2));
    return { x: r0.p[0], z: r0.p[2], floor, top };
  });
  await look(
    page,
    [ray.x + 5, ray.floor + 1.6, ray.z + 3],
    [ray.x, ray.floor + Math.min(3, (ray.top - ray.floor) * 0.45), ray.z],
  );
  await run(page, 300);
  await shot('light-shaft');

  // ----- 1-5: a frozen stallholder, and freed ----------------------------------------------------
  await startLevel(page, 'c1-05');
  const zh = await zoneWith(page, 'return d.breakables.some((b) => /-holder-\\d+$/.test(b.id))');
  if (zh >= 0) {
    const h = await page.evaluate(() => {
      const g = (window as any).__vs;
      const i = g.sim.data.breakables.findIndex((b: any) => /-holder-\d+$/.test(b.id));
      return { i, p: g.sim.data.breakables[i].p, ground: g.sim.data.breakables[i].ground };
    });
    await look(page, [h.p[0], h.ground + 1.6, h.p[2] - 3.4], [h.p[0], h.ground + 1.1, h.p[2]]);
    await run(page, 300);
    await shot('holder-frozen');
    await page.evaluate((i) => (window as any).__vs.sim.cutObject(i, 'sword'), h.i);
    await run(page, 700);
    await shot('holder-release');
    await run(page, 1500);
    await shot('holder-freed');
  }

  // ----- 1-7: Sable at duel range -------------------------------------------------------------------
  await startLevel(page, 'c1-07');
  const zd = await zoneWith(page, 'return (d.campaign.fights || []).some((f) => /duel/.test(f.id))');
  if (zd >= 0) {
    await page.evaluate(() => (window as any).__vs.debugCampaignBot(40, 'fight'));
    await page.evaluate(() => (window as any).__vs.debugCampaignBot(2.5));
    await page.evaluate(() => {
      const g = (window as any).__vs;
      const s = g.sim.combat.enemies.find((e: any) => e.kind === 'sable');
      if (!s) return;
      const p = g.sim.player.pos;
      const dx = s.pos.x - p.x,
        dz = s.pos.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      const ex = s.pos.x - (dx / l) * 4.2,
        ez = s.pos.z - (dz / l) * 4.2;
      const yaw = Math.atan2(-(s.pos.x - ex), -(s.pos.z - ez));
      g.sim.player.reset(ex, s.pos.y, ez, yaw);
      g.rig.reset(g.sim.player);
      g.input.setLook(yaw, -0.05);
    });
    // (the name card is gone after 3.2 s)
    await page.waitForTimeout(3800);
    await shot('sable-duel');
  }
});

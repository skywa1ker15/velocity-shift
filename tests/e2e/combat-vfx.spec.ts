/**
 * Combat effects (fx/CombatFx.ts and what it drives) in the real game: production build, real browser.
 *
 * The first test checks behaviour through the debug hooks. The second is a capture tour, run only
 * when VS_FX_CAPTURES names a folder: it stages every slash kind at every strength, each sword
 * form's aura, trail, hit and pickup, the slash lettering, a guardian hit, a wall breach, a
 * cascade and a Reduce Motion frame, and saves a picture of each from the gameplay camera.
 */
import { expect, test, type Page } from '@playwright/test';

const OUT = process.env.VS_FX_CAPTURES ?? '';

async function enter(page: Page, level: string, preset = 'high') {
  await page.goto('/');
  await page.waitForSelector('.title', { timeout: 90_000 });
  await page.evaluate((preset) => {
    (window as any).__vs.evoSeed = 1;
    (window as any).__vs.updateSettings({ preset, unlockAll: true, tutorials: false, reduceMotion: false });
  }, preset);
  await page.click('.title');
  await page.waitForSelector('.menu');
  await page.evaluate((id) => (window as any).__vs.loadLevel(id), level);
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });
  await page.evaluate(() => {
    const g = (window as any).__vs;
    // the game advances only when the test steps it, and the universe holds still
    g.debugManual = true;
    g.mvManual = true;
    g.multiverse.enabled = false;
    // start the run, so the comic director's clock is moving
    g.debugStep(60, { moveZ: 1 });
  });
}

const step = (page: Page, n: number, keys: Record<string, unknown> = {}) =>
  page.evaluate(([n, keys]) => (window as any).__vs.debugStep(n, keys), [n, keys] as const);

/** Stand `dist` metres in front of breakable `i`, facing it. */
const face = (page: Page, i: number, dist: number) =>
  page.evaluate(
    ([i, dist]) => {
      const g = (window as any).__vs;
      const w = g.sim.data.breakables[i];
      const yaw = Math.PI + (w.yaw ?? 0);
      const fx = -Math.sin(yaw),
        fz = -Math.cos(yaw);
      g.sim.player.reset(w.p[0] - fx * dist, w.p[1] + 0.05, w.p[2] - fz * dist, yaw);
      g.input.setLook(yaw, 0);
      g.debugStep(6, {});
      g.debugStep(6, {});
    },
    [i, dist] as const,
  );

/** Sheathe (so the next attack is a quick-draw: a heavy) or draw the sword, and let it settle. */
const sword = (page: Page, drawn: boolean) =>
  page.evaluate((drawn) => {
    const g = (window as any).__vs;
    const sw = g.sim.sword;
    if ((sw.phase !== 0) !== drawn) g.debugStep(1, { sword: true });
    for (let i = 0; i < 12 && sw.phase !== (drawn ? 2 : 0); i++) g.debugStep(6, {});
    g.debugStep(6, {});
  }, drawn);

/** Press attack and step tick by tick until the blade lands (or `max` ticks pass). Returns the ticks taken. */
const strike = (page: Page, max = 40) =>
  page.evaluate((max) => {
    const g = (window as any).__vs;
    const h0 = g.fx.debug().hits;
    g.debugStep(1, { attack: true });
    let n = 0;
    for (; n < max && g.fx.debug().hits === h0; n++) g.debugStep(1, {});
    return n;
  }, max);

/** Wear a form with no power-up running (or, for `power`, start that power-up on the plain blade). */
const wear = (page: Page, form: string, power: string | null = null) =>
  page.evaluate(
    ([form, power]) => {
      const g = (window as any).__vs;
      const pw = g.sim.evo.power;
      pw.burst = pw.wave = pw.blade = 0;
      g.debugForm(power ? 'base' : form);
      g.debugStep(2, {});
      if (power) {
        g.sim.evo.grantPower(power);
        g.debugStep(2, {});
      }
    },
    [form, power] as const,
  );

/** A swing announced straight on the bus: any slash kind at any strength, whatever play would give. */
const fakeSlash = (page: Page, kind: number, strength: number, form: string, serial: number) =>
  page.evaluate(
    ([kind, strength, form, serial]) => {
      const g = (window as any).__vs;
      g.bus.emit('slash', {
        serial,
        kind,
        strength,
        combo: 0,
        fromSheath: false,
        form,
        pose: { kind, mirror: 1, low: false, fromSheath: false },
        reach: 0,
      });
    },
    [kind, strength, form, serial] as const,
  );

const indices = (page: Page) =>
  page.evaluate(() => {
    const g = (window as any).__vs;
    const bs = g.sim.data.breakables;
    const of = (k: string) =>
      bs.map((b: any, i: number) => (b.kind === k ? i : -1)).filter((i: number) => i >= 0) as number[];
    const groups = g.debugWorldGroups() as { behaviour: string; members: number[] }[];
    return {
      sentinel: of('sentinel'),
      wall: of('wall'),
      crate: of('crate'),
      pillar: of('pillar'),
      topple: groups.filter((x) => x.behaviour === 'topple' && x.members.length >= 4).map((x) => x.members),
    };
  });

/** Ten chain breaks in a row ahead of the camera, as a cascade reports them. */
const cascade = (page: Page, n: number) =>
  page.evaluate((n) => {
    const g = (window as any).__vs;
    const cam = g.renderer.camera;
    const V = cam.position.constructor;
    const fwd = new V(0, 0, -1).applyQuaternion(cam.quaternion);
    fwd.y = 0;
    fwd.normalize();
    const right = new V(fwd.z * -1, 0, fwd.x);
    const before = g.fx.stickers.liveCount;
    const d0 = { ...g.fx.debug().details };
    for (let i = 0; i < n; i++) {
      const at = cam.position
        .clone()
        .addScaledVector(fwd, 7 + (i % 2) * 1.2)
        .addScaledVector(right, (i - (n - 1) / 2) * 1.1);
      at.y -= 0.6;
      const e = {
        index: -1,
        kind: 'column',
        role: 'structure',
        mat: 'stone',
        behaviour: 'collapse',
        profile: null,
        group: 0,
        at,
        along: right.clone(),
        by: 'chain',
        power: 0.6,
        form: 'base',
        opensPath: false,
        dist: at.distanceTo(cam.position),
      };
      g.bus.emit('hit', { ...e, target: 'column', normal: fwd.clone(), strength: 1, bullseye: false });
      g.bus.emit('destroy', e);
      g.debugStep(9, {});
    }
    const d1 = g.fx.debug().details;
    return {
      sprites: g.fx.stickers.liveCount - before,
      full: d1.full - d0.full,
      medium: d1.medium - d0.medium,
      cheap: d1.cheap - d0.cheap,
    };
  }, n);

// ----- behaviour -----------------------------------------------------------------------------------
test('combat effects: strokes grow with strength, forms have auras, heavy hits land harder and are lettered clear of the crosshair, cascades stay cheap', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enter(page, 'awakening', 'low');
  const idx = await indices(page);

  // every slash kind draws; heavy adds one echo, special two, and a special is drawn in its form
  const strokes = await page.evaluate(() => {
    const g = (window as any).__vs;
    const out: { kind: number; strength: number; n: number; echoes: number; form: number; weight: number }[] =
      [];
    let serial = 9000;
    for (let kind = 0; kind < 5; kind++)
      for (let strength = 1; strength <= 3; strength++) {
        g.fx.slash.clear();
        g.bus.emit('slash', {
          serial: ++serial,
          kind,
          strength,
          combo: 0,
          fromSheath: false,
          form: strength === 3 ? 'inferno' : 'base',
          pose: { kind, mirror: 1, low: false, fromSheath: false },
          reach: 0,
        });
        g.debugStep(4, {});
        const d = g.fx.debug();
        out.push({
          kind,
          strength,
          n: d.strokes.length,
          echoes: d.strokes.filter((s: any) => s.echo).length,
          form: Math.max(...d.strokes.map((s: any) => s.form)),
          weight: d.swingWeight,
        });
      }
    g.debugStep(60, {});
    return out;
  });
  for (const s of strokes) {
    expect(s.n, `kind ${s.kind} strength ${s.strength}`).toBe(s.strength);
    expect(s.echoes).toBe(s.strength - 1);
    expect(s.form).toBe(s.strength === 3 ? 1 : 0);
  }
  for (let kind = 0; kind < 5; kind++) {
    const [l, h, sp] = strokes.filter((s) => s.kind === kind).map((s) => s.weight);
    expect(h).toBeGreaterThan(l * 2);
    expect(sp).toBeGreaterThan(h);
  }

  // a sword form shows its aura on the drawn blade, and it goes when the form does
  await wear(page, 'frost');
  await sword(page, true);
  await step(page, 30);
  await step(page, 30);
  expect((await page.evaluate(() => (window as any).__vs.fx.debug())).aura).toBe('frost');
  await wear(page, 'base');
  await step(page, 30);
  await step(page, 30);
  expect((await page.evaluate(() => (window as any).__vs.fx.debug())).aura).toBe('');

  // a light hit on a guardian, then a heavy one (a quick-draw) on the next
  await face(page, idx.sentinel[8], 2.4);
  await sword(page, true);
  expect(await strike(page)).toBeLessThan(40);
  const light = await page.evaluate(() => {
    const g = (window as any).__vs;
    const d = g.fx.debug();
    return {
      weight: d.hitWeight,
      stop: d.lastFeel.stop,
      ring: g.debugFx().some((s: any) => s.sprite === 61),
    };
  });
  await step(page, 120);
  await step(page, 120);
  await face(page, idx.sentinel[9], 2.4);
  await sword(page, false);
  expect(await strike(page)).toBeLessThan(40);
  await step(page, 2);
  const heavy = await page.evaluate(() => {
    const g = (window as any).__vs;
    const d = g.fx.debug();
    const fx = g.debugFx() as { sprite: number }[];
    return {
      weight: d.hitWeight,
      stop: d.lastFeel.stop,
      ring: fx.some((s) => s.sprite === 61),
      stagger: fx.some((s) => s.sprite === 48),
      letters: g.world.director.letters.slice(-1),
      shown: (g.debugWorld(), (window as any).__vs.fx.debug().letters.slice(-1)),
      live: (document.querySelector('.sx.sx-live') as HTMLElement | null)?.className ?? '',
      box: (() => {
        const el = document.querySelector('.sx.sx-live .sx-word');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight };
      })(),
    };
  });
  // hit-stop only on the heavy connect; the heavy one reads far stronger; the guardian gets its ring
  expect(light.stop).toBe(0);
  expect(light.ring).toBe(false);
  expect(heavy.stop).toBeGreaterThan(0);
  expect(heavy.weight).toBeGreaterThan(light.weight * 1.8);
  expect(heavy.ring).toBe(true);
  expect(heavy.stagger).toBe(true);
  // the heavy blow is lettered: a heavy word, on screen, clear of the crosshair and of the HUD bands
  expect(heavy.shown[0]?.tier).toBe(2);
  expect(heavy.live).toContain('sx-cleave');
  expect(heavy.box).not.toBeNull();
  const b = heavy.box!;
  const inside = b.l < b.w / 2 && b.r > b.w / 2 && b.t < b.h / 2 && b.b > b.h / 2;
  expect(inside, 'slash word over the crosshair').toBe(false);
  expect(b.t).toBeGreaterThan(b.h * 0.12);
  expect(b.b).toBeLessThan(b.h * 0.86);
  expect(b.l).toBeGreaterThanOrEqual(0);
  expect(b.r).toBeLessThanOrEqual(b.w);

  // a special swing through air: a large word on a burst, whole on screen, clear of the crosshair
  await step(page, 120);
  await step(page, 120);
  const special = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.bus.emit('slash', {
      serial: 9900,
      kind: 0,
      strength: 3,
      combo: 0,
      fromSheath: false,
      form: 'void',
      pose: { kind: 0, mirror: 1, low: false, fromSheath: false },
      reach: 0,
    });
    for (let i = 0; i < 4; i++) g.debugStep(6, {});
    const el = document.querySelector('.sx.sx-live.sx-slam .sx-burst-fill');
    const r = el?.getBoundingClientRect();
    return {
      shown: g.fx.debug().letters.slice(-1)[0],
      cls: (document.querySelector('.sx.sx-live') as HTMLElement | null)?.className ?? '',
      box: r ? { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight } : null,
    };
  });
  expect(special.shown?.tier).toBe(3);
  expect(special.shown?.form).toBe('void');
  expect(special.cls).toContain('sx-void');
  expect(special.box).not.toBeNull();
  const sb = special.box!;
  expect(sb.l).toBeGreaterThanOrEqual(0);
  expect(sb.r).toBeLessThanOrEqual(sb.w);
  expect(sb.t).toBeGreaterThan(sb.h * 0.12);
  expect(sb.b).toBeLessThan(sb.h * 0.86);
  expect(
    sb.l < sb.w / 2 && sb.r > sb.w / 2 && sb.t < sb.h / 2 && sb.b > sb.h / 2,
    'burst over the crosshair',
  ).toBe(false);

  // a cascade of ten pieces: at most a few reduced effects, the rest a couple of sprites each
  await step(page, 120);
  await step(page, 120);
  const c = await cascade(page, 10);
  expect(c.full).toBe(0);
  expect(c.medium).toBeLessThanOrEqual(3);
  expect(c.cheap).toBeGreaterThanOrEqual(7);
  expect(c.sprites).toBeLessThan(60);

  // everything expires on its own, and clear() drops what is left at once
  await page.evaluate(() => (window as any).__vs.fx.clear());
  expect(await page.evaluate(() => (window as any).__vs.fx.stickers.liveCount)).toBe(0);
  expect(errors).toEqual([]);
});

// ----- captures ------------------------------------------------------------------------------------
test('combat effects: capture tour', async ({ page }) => {
  test.skip(!OUT, 'set VS_FX_CAPTURES to a folder to take the captures');
  test.setTimeout(1_500_000);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await enter(page, 'awakening');
  // lettering holds still part-way through its life, so a capture always shows it settled
  await page.addStyleTag({
    content: `.sx-live *, .sx-live .sx-inner::after, .cx-live * { animation-play-state: paused !important; animation-delay: -0.26s !important; }`,
  });
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png` });
  const idx = await indices(page);
  const KINDS = ['horizontal', 'vertical', 'diagonal', 'running', 'aerial'];
  const FORMS = ['inferno', 'void', 'lightning', 'frost', 'celestial'];
  const POWER: Record<string, string | null> = {
    inferno: 'burst',
    void: 'wave',
    lightning: 'blade',
    frost: null,
    celestial: null,
  };
  let serial = 9000;
  const log: Record<string, unknown> = {};

  // 1. every slash kind at every strength (strength 3 cycles through the forms)
  await sword(page, true);
  for (let k = 0; k < 5; k++)
    for (let s = 1; s <= 3; s++) {
      await page.evaluate(() => (window as any).__vs.fx.clear());
      await fakeSlash(page, k, s, s === 3 ? FORMS[k] : 'base', ++serial);
      await step(page, 6);
      await step(page, 6);
      await step(page, 5);
      await shot(`slash-${KINDS[k]}-s${s}`);
      await step(page, 70);
      await step(page, 70);
    }

  // 2. each form: aura, trail, hit, pickup
  let g = 10;
  for (const form of FORMS) {
    const power = POWER[form];
    await page.evaluate(() => (window as any).__vs.fx.clear());
    await face(page, idx.sentinel[g++], 2.4);
    await sword(page, true);
    await step(page, 60);
    // pickup (power-up forms) or the equip flourish (worn forms)
    await wear(page, form, power);
    await step(page, 5);
    await step(page, 6);
    await shot(`form-${form}-pickup`);
    await step(page, 70);
    await step(page, 70);
    // aura on the carried blade
    for (let i = 0; i < 6; i++) await step(page, 4);
    await shot(`form-${form}-aura`);
    // trail and hit: one swing into the guardian
    const n = await strike(page);
    await step(page, 3);
    await shot(`form-${form}-hit-a`);
    await step(page, 9);
    await shot(`form-${form}-hit-b`);
    log[form] = await page.evaluate((n) => {
      const d = (window as any).__vs.fx.debug();
      return {
        ticks: n,
        aura: d.aura,
        letters: d.letters.slice(-2).map((l: any) => `${l.word}/${l.tier}`),
        hitWeight: d.hitWeight,
      };
    }, n);
    await step(page, 120);
    await step(page, 60);
    // the trail alone, through air
    await page.evaluate(() => {
      const g = (window as any).__vs;
      g.input.setLook(g.input.yaw + 1.2, 0);
      g.debugStep(30, {});
      g.debugStep(1, { attack: true });
      for (let i = 0; i < 30 && g.fx.debug().strokes.length === 0; i++) g.debugStep(1, {});
      g.debugStep(7, {});
    });
    await shot(`form-${form}-trail`);
    await step(page, 120);
  }
  await wear(page, 'base');

  // 3. slash lettering at three strengths: a light hit, a heavy one, a special
  await page.evaluate(() => (window as any).__vs.fx.clear());
  await face(page, idx.sentinel[16], 2.4);
  await sword(page, true);
  await step(page, 120);
  await strike(page);
  await step(page, 3);
  await shot('letter-light');
  await step(page, 120);
  await step(page, 120);
  await face(page, idx.sentinel[17], 2.4);
  await sword(page, false);
  await strike(page);
  await step(page, 3);
  await shot('letter-heavy-guardian-hit');
  await step(page, 8);
  await shot('guardian-hit-ground-ring');
  await step(page, 120);
  await step(page, 120);
  await face(page, idx.sentinel[18], 2.4);
  await wear(page, 'base', 'blade');
  await step(page, 120);
  await strike(page);
  await step(page, 3);
  await shot('letter-special');
  await step(page, 120);
  await wear(page, 'base');

  // 4. a wall breach
  await page.evaluate(() => (window as any).__vs.fx.clear());
  await face(page, idx.wall[0], 3.0);
  await sword(page, false);
  await step(page, 120);
  await strike(page);
  await step(page, 3);
  await shot('wall-breach-a');
  await step(page, 14);
  await shot('wall-breach-b');
  await step(page, 40);
  await shot('wall-breach-c-settling');
  log.wall = await page.evaluate(() => (window as any).__vs.fx.debug().lastDetail);
  await step(page, 120);
  await step(page, 120);

  // 5. an explosive group going off (announced on the bus, as the world layer will report one)
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.fx.clear();
    g.debugWarp(2);
    g.debugStep(30, {});
    const cam = g.renderer.camera;
    const V = cam.position.constructor;
    const fwd = new V(0, 0, -1).applyQuaternion(cam.quaternion);
    fwd.y = 0;
    fwd.normalize();
    const at = cam.position.clone().addScaledVector(fwd, 8);
    at.y -= 0.9;
    const e = {
      index: -1,
      kind: 'blastBarrel',
      role: 'prop',
      mat: 'wood',
      behaviour: 'explode',
      profile: null,
      group: 0,
      at,
      along: fwd.clone(),
      by: 'body',
      power: 0.6,
      form: 'base',
      opensPath: false,
      dist: 8,
    };
    g.bus.emit('hit', { ...e, target: 'crate', normal: fwd.clone(), strength: 1, bullseye: false });
    g.bus.emit('destroy', e);
    g.debugStep(3, {});
  });
  await shot('explosion-a');
  await step(page, 10);
  await shot('explosion-b');
  await step(page, 40);
  await shot('explosion-c-smoke');
  await step(page, 120);

  // 6. a ten-piece cascade (announced on the bus as a cascade reports it)
  await page.evaluate(() => {
    const g = (window as any).__vs;
    g.fx.clear();
    g.debugWarp(1);
    g.debugStep(30, {});
  });
  log.cascade = await cascade(page, 10);
  await shot('cascade-ten-pieces');
  await step(page, 120);

  // 7. Reduce Motion: a heavy guardian hit
  await page.evaluate(() => (window as any).__vs.updateSettings({ reduceMotion: true }));
  await face(page, idx.sentinel[20], 2.4);
  await sword(page, false);
  await step(page, 60);
  await strike(page);
  await step(page, 3);
  await shot('reduce-motion-heavy-hit');
  log.calm = await page.evaluate(() => ({
    calm: !!document.querySelector('.comic-layer.cx-calm'),
    feel: (window as any).__vs.fx.debug().lastFeel,
  }));
  console.log('FX-CAPTURES', JSON.stringify(log));
});

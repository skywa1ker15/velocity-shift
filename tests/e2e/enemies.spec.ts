/**
 * Enemy presentation (src/character/enemies) in the real game, through the puppet harness
 * `window.__vsEnemies`: the views draw, animate through every phase, lose a shield, break apart
 * and clear away within their budgets; the shard is collected; a course is left untouched.
 */
import { expect, test, type Page } from '@playwright/test';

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

test('enemies: puppets draw and animate within budget, break apart, and leave nothing behind', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('training'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });

  const r = await page.evaluate(() => {
    const g = (window as any).__vs;
    const h = (window as any).__vsEnemies;
    const scene = g.pctx.scene,
      view = g.pctx.viewScene;
    g.debugManual = true;
    const steps = (n: number, ticks = 6) => {
      for (let i = 0; i < n; i++) g.debugStep(ticks, {});
    };
    steps(3);
    // a course: the layer has put nothing in either scene, and the harness adds nothing until called
    const base = {
      scene: scene.children.length,
      view: view.children.length,
      render: { ...g.renderer.stats },
    };
    const idle = h.stats();

    // four figures: each kind, plain and elite, the plain ones starting as statues
    const s = h.place('stalker', { dist: 6, side: -3, phase: 'asleep' });
    const se = h.place('stalker', { dist: 7, side: -1, elite: true });
    const b = h.place('bulwark', { dist: 6, side: 1.5, phase: 'asleep' });
    const be = h.place('bulwark', { dist: 7, side: 4, elite: true });
    steps(4);
    const asleep = h.views();
    const shown = h.stats();
    const render = { ...g.renderer.stats };

    // wake them and run every phase; sample the Stalker's hips through its wind-up
    const script = (attack: string) => [
      { phase: 'alert', dur: 0.6 },
      { phase: 'pursue', dur: 0.5, move: [3, 0] },
      { phase: 'circle', dur: 0.4, move: [0, 1] },
      { phase: 'windup', attack, dur: 0.5 },
      { phase: 'attack', attack, dur: 0.25, move: [6, 0] },
      { phase: 'recover', dur: 0.4 },
      { phase: 'stagger', dur: 0.3 },
      { phase: 'circle' },
    ];
    h.play(s, script('lunge'));
    h.play(se, script('lunge'));
    h.play(b, script('bash'));
    h.play(be, script('bash'));
    const seen = new Set<string>();
    let lowest = 9,
      highest = 0,
      marks = 0,
      maxJump = 0,
      lastHips: number | null = null;
    // 60 frames a second, as in play: the script runs 3.35 s
    for (let i = 0; i < 205; i++) {
      g.debugStep(2, {});
      const v = h.views().find((x: any) => x.id === s);
      seen.add(v.phase);
      const hy = v.hips[1] - v.pos[1];
      if (v.phase === 'windup') lowest = Math.min(lowest, hy);
      if (v.phase === 'attack') highest = Math.max(highest, hy);
      // how far the hips move in any one frame, phase changes included
      if (lastHips !== null) maxJump = Math.max(maxJump, Math.abs(hy - lastHips));
      lastHips = hy;
      marks = Math.max(marks, h.stats().marks);
    }
    const awake = h.views();

    // hits, blocked and landed; the Bulwark's guard breaks; a Stalker is cut down
    h.hit(b, { blocked: true });
    h.hit(s, { by: 'edge' });
    steps(1, 2);
    const flashed = h.views().find((x: any) => x.id === s).flash;
    h.set(b, { guard: 0 });
    steps(2);
    const broken = h.views().find((x: any) => x.id === b);
    h.kill(se, { by: 'edge' });
    steps(2);
    const dying = h.views().find((x: any) => x.id === se);
    const mid = h.stats();
    steps(50, 12);
    const after = h.stats();

    // an attacker behind the camera gets a mark on the edge of the screen; the runner is struck
    const off = h.place('stalker', { dist: -5 });
    h.play(off, [{ phase: 'windup', attack: 'lunge', dur: 0.6 }]);
    steps(6);
    const edge = h.stats().screen;
    h.integrity('damage', { pips: 4, from: [0, 0, 0] });
    steps(2);
    const hurt = h.stats().fx;

    // the shard: placed, idle, collected, gone
    h.shard({ dist: 4 });
    steps(4);
    const shard = h.stats().shard;
    const took = h.collectShard();
    steps(40);
    const gone = h.stats().shard;

    // Reduce Motion is seen by the layer
    g.updateSettings({ reduceMotion: true });
    const calm = h.stats().fx.calm;
    g.updateSettings({ reduceMotion: false });

    // clearing the harness leaves the scenes as they were
    h.clear();
    steps(60, 12);
    const end = { scene: scene.children.length, view: view.children.length, stats: h.stats() };
    return {
      base,
      idle,
      asleep,
      shown,
      drawDelta: render.calls - base.render.calls,
      triDelta: render.triangles - base.render.triangles,
      seen: [...seen],
      lowest,
      highest,
      maxJump,
      marks,
      awake,
      flashed,
      broken,
      dying,
      mid,
      after,
      edge,
      hurt,
      shard,
      took,
      gone,
      calm,
      end,
      budgets: h.budgets(),
    };
  });

  // nothing until called
  expect(r.idle.attached).toBe(false);
  expect(r.idle.views).toBe(0);
  // four figures: one draw call each on this tier, and only their own triangles
  expect(r.shown.views).toBe(4);
  expect(r.drawDelta).toBeLessThanOrEqual(4);
  expect(r.triDelta).toBeLessThanOrEqual(4 * 2500);
  for (const k of ['stalker', 'stalker+', 'bulwark', 'bulwark+']) {
    expect(r.budgets[k].triangles, k).toBeLessThanOrEqual(2500);
    expect(r.budgets[k].bones, k).toBeLessThanOrEqual(24);
  }
  // statues are stone with their lights out; awake they are neither
  for (const v of r.asleep.filter((x: any) => x.phase === 'asleep')) {
    expect(v.stone).toBe(1);
    expect(v.glow).toBeLessThan(0.05);
  }
  for (const v of r.awake) expect(v.stone).toBe(0);
  // every phase was shown; the wind-up is a real crouch; nothing popped; the tells were drawn
  for (const p of ['alert', 'pursue', 'circle', 'windup', 'attack', 'recover', 'stagger'])
    expect(r.seen, p).toContain(p);
  expect(r.lowest).toBeLessThan(0.75);
  // the biggest change of attitude is the crouch letting go into the lunge. It is quick, but it
  // is a blend: no single frame covers even half of it (a pop would cover all of it at once)
  const gap = r.highest - r.lowest;
  expect(gap).toBeGreaterThan(0.25);
  expect(r.maxJump).toBeLessThan(gap * 0.5);
  expect(r.marks).toBeGreaterThanOrEqual(2);
  // a hit shows; the shield comes off in three slabs; a defeat throws every bone
  expect(r.flashed).toBeGreaterThan(0.2);
  expect(r.broken.shield).toBe(false);
  expect(r.broken.pieces).toBe(3);
  expect(r.dying.dead).toBe(true);
  expect(r.dying.pieces).toBeGreaterThanOrEqual(18);
  expect(r.mid.broken).toBe(1);
  // …and it all clears itself away
  expect(r.after.broken).toBe(0);
  expect(r.after.views).toBe(3);
  expect(r.edge).toBeGreaterThanOrEqual(1);
  expect(r.hurt.counts.hurt).toBe(1);
  expect(r.hurt.vignette).toBeGreaterThan(0);
  // the shard
  expect(r.shard.state).toBe('idle');
  expect(r.shard.draws).toBe(3);
  expect(r.shard.triangles).toBeLessThan(400);
  expect(r.took).toBe(true);
  expect(r.gone.state).toBe('gone');
  expect(r.calm).toBe(true);
  // back to exactly what the course had
  expect(r.end.stats.views).toBe(0);
  expect(r.end.stats.shard).toBeNull();
  expect(r.end.stats.attached).toBe(false);
  expect(r.end.scene).toBe(r.base.scene);
  expect(r.end.view).toBe(r.base.view);
  expect(errors).toEqual([]);
});

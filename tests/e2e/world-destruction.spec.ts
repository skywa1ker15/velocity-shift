/** World destruction in the running game: cascades crack then break within the fragment budget, and the weak wall opens its room. */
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

test('destruction: a cascade cracks then breaks within budget; the weak wall opens the vault', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await boot(page);
  await page.evaluate(() => (window as any).__vs.loadLevel('awakening'));
  await page.waitForSelector('.ready-card', { timeout: 90_000 });
  await page.locator('.ready-card .primary').dispatchEvent('click');
  await page.waitForSelector('.hud', { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const g = (window as any).__vs;
    g.debugManual = true;
    g.debugStep(6, { moveZ: 1 }); // the run starts on the first input
    const sim = g.sim;
    const bs = sim.data.breakables;
    const dv = g.pctx.destructibles;
    const stand = (x: number, y: number, z: number) => {
      sim.player.reset(x, y + 0.05, z, Math.PI);
      g.rig.reset(sim.player);
      g.debugStep(1, {});
    };

    // ----- a row that topples: the next piece shows cracks, then goes
    const row = g.debugWorldGroups().find((x: any) => x.behaviour === 'topple' && x.members.length >= 3);
    const p = bs[row.members[0]].p;
    stand(p[0] - row.dir[0] * 4, p[1], p[2] - row.dir[1] * 4);
    const before = g.debugPresentation().counts.destroy ?? 0;
    sim.player.vel.x = row.dir[0] * 9;
    sim.player.vel.z = row.dir[1] * 9;
    sim.cutObject(row.members[0], 'body');
    g.debugStep(4, {});
    const early = row.members.map((m: number) => dv.state(m));
    const seen = { cracked: early.includes('cracked'), bends: 0, maxPieces: 0 };
    for (let i = 0; i < 60; i++) {
      g.debugStep(4, {});
      const d = g.breaks.debug();
      seen.bends = Math.max(seen.bends, d.bends);
      seen.maxPieces = Math.max(seen.maxPieces, d.pieces);
    }
    const late = row.members.map((m: number) => dv.state(m));
    const budget = g.breaks.debug().budget;
    const destroyed = (g.debugPresentation().counts.destroy ?? 0) - before;

    // ----- the weak wall: sealed, then cut open; the room behind can be walked into
    const wi = bs.findIndex((b: any) => b.kind === 'wall' && (b.fires ?? '').includes('-vault-'));
    const wall = bs[wi];
    const yaw = wall.yaw ?? 0;
    const n = [-Math.sin(yaw), 0, -Math.cos(yaw)]; // out of the wall's face, toward the hall
    const walk = (ticks: number) => {
      // walk from the hall straight at the wall
      const face = Math.atan2(-n[0], -n[2]) + Math.PI;
      g.input.setLook(face, 0);
      for (let i = 0; i < ticks; i += 4) g.debugStep(4, { moveZ: 1 });
      const pl = sim.player.pos;
      return (pl.x - wall.p[0]) * n[0] + (pl.z - wall.p[2]) * n[2]; // metres in front of the wall (< 0: inside)
    };
    stand(wall.p[0] + n[0] * 3, wall.p[1], wall.p[2] + n[2] * 3);
    const blocked = walk(180);
    const sealedState = dv.state(wi);
    sim.cutObject(wi, 'sword', {
      target: wi,
      nx: 0,
      ny: 1,
      nz: 0,
      tx: -n[2],
      ty: 0,
      tz: n[0],
      kind: 0,
      power: 0.9,
    });
    g.debugStep(60, {});
    stand(wall.p[0] + n[0] * 3, wall.p[1], wall.p[2] + n[2] * 3);
    const through = walk(240);
    return {
      early,
      late,
      seen,
      budget,
      destroyed,
      n: row.members.length,
      blocked,
      sealedState,
      through,
      openState: dv.state(wi),
      profile: dv.profile(row.members[0]),
      group: dv.group(row.members[0]),
    };
  });
  expect(errors).toEqual([]);
  // the cascade: first piece broken at once, the rest cracked, then all broken
  expect(r.early[0]).toBe('broken');
  expect(r.seen.cracked).toBe(true);
  expect(r.late.every((s: string) => s === 'broken')).toBe(true);
  expect(r.destroyed).toBeGreaterThanOrEqual(r.n);
  expect(r.seen.bends).toBeGreaterThan(0); // toppling pieces lean before they let go
  expect(r.seen.maxPieces).toBeGreaterThan(2);
  expect(r.seen.maxPieces).toBeLessThanOrEqual(r.budget);
  expect(r.budget).toBe(28); // the low tier's cap
  expect(r.profile.bend).toBeGreaterThan(0);
  expect(r.group).toBeGreaterThanOrEqual(0);
  // the wall: it stops the runner until it is cut, then the room is open
  expect(r.sealedState).toBe('intact');
  expect(r.blocked).toBeGreaterThan(0.3);
  expect(r.openState).toBe('broken');
  expect(r.through).toBeLessThan(-1);
});

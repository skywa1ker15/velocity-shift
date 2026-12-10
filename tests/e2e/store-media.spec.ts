/**
 * CrazyGames store covers (only with STORE_MEDIA=<dir>; skipped in the normal browser suite).
 *
 * Takes the menu's attract run (the autopilot running The Awakening through shifting universes)
 * with the whole interface hidden, at several moments, and writes the three cover sizes the
 * submission asks for: landscape 1920x1080, portrait 800x1200 and square 800x800. Each cover gets
 * the game's title and nothing else (CrazyGames: no borders, icons or other words).
 * Portrait and square are rendered at 1.5x and scaled down, so nothing is upscaled.
 *
 *   STORE_MEDIA=store-media npx playwright test store-media --project chrome
 *
 * Then pick the best frame of each size from <dir>.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = process.env.STORE_MEDIA;
test.skip(!OUT, 'set STORE_MEDIA=<dir> to make the CrazyGames covers');
test.setTimeout(900_000);

const FORMATS = [
  { name: 'landscape', w: 1920, h: 1080, render: [1920, 1080] },
  { name: 'portrait', w: 800, h: 1200, render: [1200, 1800] },
  { name: 'square', w: 800, h: 800, render: [1200, 1200] },
] as const;

/** Seconds into the attract run: the menu shifts universe about every 9 to 13 s. */
const MOMENTS = [5, 12, 20, 29, 40, 52];

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('uncaught: ' + String(e)));
});
test.afterEach(() => {
  expect(errors, 'console errors:\n' + errors.join('\n')).toEqual([]);
});

async function compose(page: Page, shot: Buffer, w: number, h: number): Promise<Buffer> {
  const url = await page.evaluate(
    async ({ b64, w, h }) => {
      await document.fonts.load('800 100px Unbounded');
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      // a soft shade under the title so it reads on any universe
      const shade = g.createLinearGradient(0, h * 0.55, 0, h);
      shade.addColorStop(0, 'rgba(11,13,20,0)');
      shade.addColorStop(1, 'rgba(11,13,20,0.78)');
      g.fillStyle = shade;
      g.fillRect(0, h * 0.55, w, h * 0.45);
      // the title as the game's loading shell draws it: VELOCITY: SHIFT with an orange colon
      const parts: [string, string][] = [
        ['VELOCITY', '#f4f1ea'],
        [':', '#ff9a3c'],
        [' SHIFT', '#f4f1ea'],
      ];
      let size = Math.round(w * 0.09);
      const fit = () => {
        g.font = `800 ${size}px Unbounded`;
        return parts.reduce((s, [t]) => s + g.measureText(t).width, 0);
      };
      while (fit() > w * 0.86) size -= 2;
      const total = fit();
      let x = (w - total) / 2;
      const y = h - Math.max(size * 0.9, h * 0.08);
      g.textBaseline = 'alphabetic';
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = size * 0.25;
      for (const [t, col] of parts) {
        g.fillStyle = col;
        g.fillText(t, x, y);
        x += g.measureText(t).width;
      }
      return c.toDataURL('image/png');
    },
    { b64: shot.toString('base64'), w, h },
  );
  return Buffer.from(url.split(',')[1], 'base64');
}

for (const f of FORMATS) {
  test(`cover: ${f.name}`, async ({ page }) => {
    mkdirSync(OUT!, { recursive: true });
    await page.setViewportSize({ width: f.render[0], height: f.render[1] });
    await page.addInitScript(() => {
      // a clean save, the best looks, no tutorial prompts
      localStorage.clear();
    });
    await page.goto('/');
    await page.waitForSelector('.title', { timeout: 120_000 });
    await page.evaluate(() =>
      (window as any).__vs.updateSettings({ preset: 'ultra', tutorials: false, reduceMotion: false }),
    );
    // hide every piece of interface; the attract run keeps going behind it
    await page.addStyleTag({ content: '#ui, #shell { display: none !important; }' });
    const start = Date.now();
    for (const [i, t] of MOMENTS.entries()) {
      const wait = start + t * 1000 - Date.now();
      if (wait > 0) await page.waitForTimeout(wait);
      const shot = await page.screenshot({ type: 'png' });
      writeFileSync(`${OUT}/${f.name}-${i + 1}.png`, await compose(page, shot, f.w, f.h));
    }
  });
}

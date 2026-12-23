/** Ways in that every spec shares, so a change to the title or the start of a run is made here. */
import type { Page } from '@playwright/test';

/** With `?menu` the title always leads to the menu; without it a first visit goes straight into a run. */
export const TO_MENU = '/?menu';
/** The title once the game behind it has loaded (it is up, and takes a press, well before that). */
export const TITLE = '.title[data-ready]';

/** An endless run has been laid out and the player has the controls (it starts by itself). */
export async function runBegins(page: Page) {
  await page.waitForFunction(
    () => (window as any).__vs?.endless && (window as any).__vs.debugEndless().mode === 'playing',
    null,
    { timeout: 90_000 },
  );
  await page.waitForSelector('.endless-where');
}

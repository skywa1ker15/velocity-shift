/**
 * The parts of a phone or tablet the game has to look after: keeping the screen awake, the full screen,
 * turning the device round, and a page that must not zoom, scroll or select. Every one of them may be
 * missing (an iPhone has no full screen and Safari no vibration), and nothing here is needed to play.
 */

/** Glass is how this device is used: a coarse pointer, and nothing finer attached. */
export const touchFirst = () =>
  matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

// ----- awake ------------------------------------------------------------------------------------------
let lock: { release(): Promise<void> } | null = null;
let wanted = false;

/** Keep the screen on (during play), or stop doing so. */
export function keepAwake(on: boolean) {
  wanted = on;
  if (!on) {
    void lock?.release().catch(() => {});
    lock = null;
    return;
  }
  if (lock) return;
  const wake = (navigator as any).wakeLock;
  void wake
    ?.request('screen')
    .then((l: any) => {
      if (!wanted) return void l.release().catch(() => {});
      lock = l;
      // (the system takes it back when the page is hidden; the next resume asks again)
      l.addEventListener('release', () => lock === l && (lock = null));
    })
    .catch(() => {});
}

// ----- the whole screen ---------------------------------------------------------------------------------
const doc = () => document as any;
export const canFullscreen = () => !!(document.fullscreenEnabled ?? doc().webkitFullscreenEnabled);
export const isFullscreen = () => !!(document.fullscreenElement ?? doc().webkitFullscreenElement);

/** Into or out of full screen. Going in also holds the screen the way it is turned, where that is possible. */
export async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      await (document.exitFullscreen?.() ?? doc().webkitExitFullscreen?.());
      return;
    }
    const root = document.documentElement as any;
    await (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.());
    await (screen.orientation as any)?.lock?.(screen.orientation.type);
  } catch {
    /* refused: the game carries on as it was */
  }
}

// ----- the page ---------------------------------------------------------------------------------------
/** Two fingers must not magnify the page (Safari ignores the viewport's say in this). */
export function holdPageStill() {
  for (const k of ['gesturestart', 'gesturechange'])
    document.addEventListener(k, (e) => e.preventDefault(), { passive: false });
}

/** `turned` runs when the screen goes from tall to wide or back. */
export function watchTurn(turned: () => void) {
  let tall = window.innerHeight > window.innerWidth;
  window.addEventListener('resize', () => {
    const now = window.innerHeight > window.innerWidth;
    if (now !== tall) {
      tall = now;
      turned();
    }
  });
}

/**
 * Extra field of view (degrees, as the setting counts them) for a screen taller than it is wide: with
 * the usual view the sides are cut so close that the next platform is out of sight.
 */
export const tallFov = (aspect: number) => 22 * Math.min(1, Math.max(0, (1.15 - aspect) / 0.6));

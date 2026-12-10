/**
 * CrazyGames SDK bridge (HTML5 SDK v3).
 *
 * Only the CrazyGames build (`npm run build:crazygames`) loads the SDK script; every other build
 * (Vercel, dev, tests) has no `window.CrazyGames` and every call here is a silent no-op.
 * The SDK throws on hosts other than CrazyGames and localhost ("disabled" environment), and an
 * ad blocker can stop it loading at all, so nothing here may ever break the game.
 *
 * Basic launch needs no SDK; we still report gameplay and loading so CrazyGames can measure the
 * time to gameplay and pause its own page work while the player runs.
 */

type DeviceType = 'desktop' | 'tablet' | 'mobile';

interface CrazySdk {
  init(): Promise<void>;
  environment: 'local' | 'crazygames' | 'disabled';
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    loadingStart(): void;
    loadingStop(): void;
  };
  user?: { systemInfo?: { device?: { type?: DeviceType } } };
}

const INIT_TIMEOUT_MS = 4000;

let sdk: CrazySdk | null = null;
let playing = false;
let loading = false;

function raw(): CrazySdk | null {
  if (typeof window === 'undefined') return null;
  return ((window as any).CrazyGames?.SDK as CrazySdk | undefined) ?? null;
}

function call(fn: (s: CrazySdk) => void) {
  if (!sdk) return;
  try {
    fn(sdk);
  } catch (err) {
    console.warn('[crazygames]', err);
  }
}

export const crazyGames = {
  /** Initialise the SDK if it was loaded. Resolves within a few seconds whatever happens. */
  async init(): Promise<void> {
    const s = raw();
    if (!s) return;
    try {
      await Promise.race([
        s.init(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('init timed out')), INIT_TIMEOUT_MS)),
      ]);
      if (s.environment === 'crazygames' || s.environment === 'local') sdk = s;
    } catch (err) {
      console.warn('[crazygames] SDK unavailable, running without it', err);
    }
  },

  /** True once the SDK is live (on CrazyGames, or locally with the local SDK). */
  get active(): boolean {
    return sdk !== null;
  },

  /** CrazyGames' own device detection, which their rules ask us to prefer over touch checks. */
  deviceType(): DeviceType | null {
    return sdk?.user?.systemInfo?.device?.type ?? null;
  },

  loadingStart() {
    if (loading) return;
    loading = true;
    call((s) => s.game.loadingStart());
  },

  loadingStop() {
    if (!loading) return;
    loading = false;
    call((s) => s.game.loadingStop());
  },

  gameplayStart() {
    if (playing) return;
    playing = true;
    call((s) => s.game.gameplayStart());
  },

  gameplayStop() {
    if (!playing) return;
    playing = false;
    call((s) => s.game.gameplayStop());
  },

  /** Map the game's mode changes onto SDK events: 'playing' is gameplay, 'loading' is loading. */
  onModeChange(prev: string, next: string) {
    if (prev === next) return;
    if (next === 'loading') this.loadingStart();
    else if (prev === 'loading') this.loadingStop();
    if (next === 'playing') this.gameplayStart();
    else if (prev === 'playing') this.gameplayStop();
  },

  /** Test hook: forget state (unit tests only). */
  _reset(s: CrazySdk | null = null) {
    sdk = s;
    playing = false;
    loading = false;
  },
};

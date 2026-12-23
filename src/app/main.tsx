/**
 * Entry point: draws the title at once, and loads the game (start.ts) and its physics behind it.
 */
import '@fontsource/unbounded/latin-600.css';
import '@fontsource/unbounded/latin-800.css';
import '@fontsource/chakra-petch/latin-400.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '../ui/styles.css';
import '../ui/hud.css';
import '../ui/menu.css';
import '../ui/results.css';
import '../ui/pad.css';
import '../ui/missions.css';
import '../ui/share.css';
import '../ui/online.css';
import '../ui/touch.css';
import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import { touchFirst } from './phone';
import { ready, retry, wantsRun, watchPads } from './first';
import { ui } from './store';
import { initPhysics } from '../physics/rapier';
import { looksNew, SAVE_KEY } from '../save/firstVisit';
import { LINK_PARAM } from '../share/param';
import { Front } from '../ui/Title';

const set = ui.getState().set;
const root = createRoot(document.getElementById('ui')!);
const draw = (app?: ReactNode) =>
  root.render(
    <>
      <Front />
      {app}
    </>,
  );

/** WebGL 2, without which there is nothing to load the game for. */
function canDraw() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}
function storedSave() {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}
const failed = (err: unknown) => {
  console.error(err);
  document.exitPointerLock?.();
  set({ bootFailed: true });
};
const unsupported = (err?: unknown) => {
  if (err) console.error(err);
  set({ screen: 'unsupported' });
};

// a challenge link opens on its challenge, in place of the title
const link = new URLSearchParams(location.search).has(LINK_PARAM);
const touch = touchFirst();
document.documentElement.toggleAttribute('data-touch', touch);
set({ first: looksNew(storedSave()), touch, screen: link ? 'boot' : 'title' });
draw();
void load();

async function load() {
  const stopPads = watchPads();
  const physics = retry(initPhysics);
  physics.catch(() => {}); // (told below, once the game has had its turn)
  let start: typeof import('./start');
  try {
    start = await retry(() => import('./start'));
  } catch (err) {
    return failed(err);
  }
  if (!canDraw()) return unsupported();
  try {
    const game = new start.Game(document.getElementById('game') as HTMLCanvasElement);
    stopPads();
    (window as any).__vs = game; // read-only debug handle for automated tests
    set({ first: game.firstVisit });
    start.startOnline(game);
    draw(<start.App game={game} />);
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('dev'))
      void import('../dev/tuning').then((m) => m.mountTuningPanel(game));
    try {
      await physics;
    } catch (err) {
      return failed(err);
    }
    await game.boot(() => {
      const { wish } = ui.getState();
      return link || (!!wish && wantsRun(wish, game.firstVisit));
    });
    ready((w) => game.openGame(w));
    const read = link && start.readLink(location.search);
    if (read) void game.openLink(read);
  } catch (err) {
    unsupported(err);
  }
}

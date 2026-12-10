/**
 * Entry point: capability checks, create the Game, mount the React UI.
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
import { createRoot } from 'react-dom/client';
import { Renderer } from '../render/Renderer';
import { App } from '../ui/App';
import { Game } from './Game';
import { ui } from './store';
import { crazyGames } from '../platform/crazygames';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const shell = document.getElementById('shell');
const root = createRoot(document.getElementById('ui')!);
const hideShell = () => shell?.remove();

let game: Game | null = null;

/** Keyboard + mouse are required: phones and tablets get a friendly notice instead of a broken game.
 *  On CrazyGames their own device detection decides (their rules ask us not to sniff touch). */
function isTouchOnly(): boolean {
  const device = crazyGames.deviceType();
  if (device) return device !== 'desktop';
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}

async function start() {
  await crazyGames.init();
  const touchOnly = isTouchOnly();
  if (touchOnly) {
    ui.getState().set({ screen: 'touch' });
    hideShell();
  } else if (!Renderer.isSupported()) {
    ui.getState().set({ screen: 'unsupported' });
    hideShell();
  } else {
    try {
      game = new Game(canvas);
      (window as any).__vs = game; // read-only debug handle for automated tests
      crazyGames.loadingStart();
      game
        .boot((p, label) => ui.getState().set({ loadProgress: p, loadLabel: label }))
        .then(() => {
          crazyGames.loadingStop();
          ui.getState().set({ screen: 'title' });
          hideShell();
        })
        .catch((err) => {
          crazyGames.loadingStop();
          console.error(err);
          ui.getState().set({ screen: 'unsupported' });
          hideShell();
        });
      if (import.meta.env.DEV && new URLSearchParams(location.search).has('dev')) {
        void import('../dev/tuning').then((m) => m.mountTuningPanel(game!));
      }
    } catch (err) {
      console.error(err);
      ui.getState().set({ screen: 'unsupported' });
      hideShell();
    }
  }

  root.render(<App game={game} />);
}

void start();


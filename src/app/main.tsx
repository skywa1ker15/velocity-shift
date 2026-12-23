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
import '../ui/pad.css';
import '../ui/missions.css';
import '../ui/share.css';
import '../ui/online.css';
import '../ui/touch.css';
import { createRoot } from 'react-dom/client';
import { Renderer } from '../render/Renderer';
import { startOnline } from '../online/watch';
import { App } from '../ui/App';
import { Game } from './Game';
import { ui } from './store';
import { readLink } from '../share/challenge';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const shell = document.getElementById('shell');
const root = createRoot(document.getElementById('ui')!);
const hideShell = () => shell?.remove();

let game: Game | null = null;

if (!Renderer.isSupported()) {
  ui.getState().set({ screen: 'unsupported' });
  hideShell();
} else {
  try {
    game = new Game(canvas);
    (window as any).__vs = game; // read-only debug handle for automated tests
    game
      .boot((p, label) => ui.getState().set({ loadProgress: p, loadLabel: label }))
      .then(() => {
        // a challenge link opens on its challenge, in place of the title
        const link = readLink(location.search);
        if (link) void game!.openLink(link);
        else ui.getState().set({ screen: 'title' });
        hideShell();
      })
      .catch((err) => {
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

startOnline(game);
root.render(<App game={game} />);

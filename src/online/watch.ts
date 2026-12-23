/**
 * Follows the game for the online service and the daily streak: a run begins, moves, falls, ends. It
 * listens to the UI store, so the game itself knows nothing of it.
 */
import { create } from 'zustand';
import type { Game } from '../app/Game';
import { ui, type EndlessResult, type UiState } from '../app/store';
import type { EndlessRun } from '../endless/EndlessRun';
import { ROUTE_GEN } from '../endless/sector';
import type { Placed } from './client';
import type { RouteRef, RunReport } from './contract';
import { online } from './online';
import { countDay } from './streak';

/** The run just finished: its route, and its place once that is known (the end screen). */
export const useNet = create<{ route: RouteRef | null; place: string | null }>(() => ({
  route: null,
  place: null,
}));

const ordinal = (n: number) => {
  const t = n % 100;
  return n.toLocaleString('en-GB') + (t > 10 && t < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
};
/**
 * "12th of 87 today". On a route nobody else has run there is no place worth telling, so the week's
 * is told instead. A place comes from the runner's best there, which this run need not be.
 */
export function placeText({ board, week }: Placed, run: RouteRef & { distance: number }): string | null {
  const of = (rank: number, total: number) => `${ordinal(rank)} of ${total.toLocaleString('en-GB')}`;
  const you = board.you;
  if (you && (run.day || board.total > 1)) {
    const where = run.day ? 'today' : 'on this route';
    return you.distance > run.distance
      ? `Your best ${where}: ${of(you.rank, board.total)}`
      : `${of(you.rank, board.total)} ${where}`;
  }
  return week ? `Your best this week: ${of(week.rank, week.total)}` : null;
}

/** Ask the browser to keep the save when space runs short. Firefox asks the player, so there only on request. */
export function keepStorage(asked = false) {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  if (!asked && /firefox/i.test(navigator.userAgent)) return;
  navigator.storage.persist().catch(() => {});
}

/** What went wrong, without its message (which could hold anything): the kind and the line. */
function noteErrors() {
  let n = 0;
  const note = (type: unknown, line: number) => {
    if (n++ < 5) online.event('error', { type: String(type || 'Error').replace(/\W/g, ''), line });
  };
  window.addEventListener('error', (e) => note(e.error?.name, e.lineno || 0));
  window.addEventListener('unhandledrejection', (e) => note(e.reason?.name, 0));
}

export function startOnline(game: Game | null) {
  if (!game) return; // (nothing can be played here, and there is no setting to ask)
  online.statsOn = () => game.settings.playStats;
  online.visit();
  online.onPlaced((p, run) => {
    // (another run may have begun while the answer was on its way)
    if (useNet.getState().route?.seed === run.seed) useNet.setState({ place: placeText(p, run) });
  });
  noteErrors();
  const leave = () => {
    online.leave();
    if (online.backup) void online.keepBackup(game.save.exportCode(), 60_000);
  };
  window.addEventListener('pagehide', (e) => {
    // (a page that is only put aside may come back, and the run with it)
    if (run && begun && !over && !e.persisted) end(run, true);
    leave();
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && leave());

  const since = performance.now();
  let run: EndlessRun | null = null;
  let begun = false,
    over = false,
    again = false;
  let moved = false,
    fell = false;
  let sector = 1;
  let course: string | null = null;

  const end = (r: EndlessRun, quit: boolean) => {
    over = true;
    const { distance, seconds, falls, causes, sector: n } = r.snapshot();
    const cause = quit ? 'quit' : (causes[causes.length - 1] ?? 'none');
    online.event('run_end', { kind: r.kind, sector: n, distance, seconds, falls, cause });
  };

  const finished = (r: EndlessRun, res: EndlessResult) => {
    const route = { gen: ROUTE_GEN, seed: r.seed, day: r.day };
    if (r.day && res.distance > 0 && countDay(game.save.data.streak, r.day)) game.save.save();
    useNet.setState({ route, place: null });
    const { kind, distance, style, sector: n, seconds, falls } = res;
    const report: RunReport = {
      ...route,
      kind,
      distance,
      style,
      sector: n,
      seconds,
      falls,
      doors: [...r.doors],
    };
    end(r, false);
    void online.submitRun(report);
    keepStorage();
    if (online.backup) void online.keepBackup(game.save.exportCode());
  };

  let counting = game.settings.playStats;
  const watch = (s: UiState, was: UiState) => {
    if (s.saveRev !== was.saveRev && counting !== game.settings.playStats) {
      counting = !counting;
      if (!counting) online.stopCounting();
    }
    const r = game.endless;
    if (r !== run) {
      if (run && begun && !over) end(run, true);
      if (s.screen === 'endlessResults') again = !!r;
      run = r;
      begun = over = false;
      sector = 1;
    }
    if (s.screen === 'playing' && was.screen !== 'playing') {
      if (r && !begun) {
        begun = true;
        online.event(again ? 'run_again' : 'play', { kind: r.kind });
        // (which carries the count along)
        online.startRun({ gen: ROUTE_GEN, seed: r.seed, day: r.day });
        again = false;
      } else if (!r && s.levelId !== course) online.event('play', { kind: 'course' });
      course = r ? null : s.levelId;
    }
    if (!moved && s.hud.started && s.screen === 'playing') {
      moved = true;
      online.event('first_move', { s: (performance.now() - since) / 1000 });
    }
    const e = s.endless;
    if (r && begun && e && e !== was.endless) {
      if (!fell && e.falls > 0) {
        fell = true;
        online.event('first_fall', { s: e.seconds, sector: e.sector, cause: e.causes[0] ?? 'none' });
      }
      if (e.sector > sector) {
        sector = e.sector;
        online.event('sector', { sector, risk: e.risk });
      }
    }
    if (r && !over && s.endlessResult && s.endlessResult !== was.endlessResult) finished(r, s.endlessResult);
  };
  ui.subscribe(watch);
}

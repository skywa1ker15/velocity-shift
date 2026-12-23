/**
 * What the game says to the online service, and what it hears back. The game never waits for it and
 * never needs it: offline, blocked or down, every call resolves to null and play goes on.
 */
import type { Risk } from '../endless/kinds';
import type { RunKind } from '../endless/EndlessRun';

/** One route, the same for everyone: a seed under a route generation. */
export interface RouteRef {
  gen: number;
  seed: number;
  /** A daily run's day (yyyymmdd, UTC); 0 for any other route. */
  day: number;
}

/** A finished run, as it is sent to a leaderboard. */
export interface RunReport extends RouteRef {
  kind: RunKind;
  distance: number;
  style: number;
  sector: number;
  /** Time in play (s). */
  seconds: number;
  falls: number;
  doors: Risk[];
}

export interface BoardRow {
  rank: number;
  name: string;
  distance: number;
  style: number;
  you: boolean;
}
export interface Board {
  rows: BoardRow[];
  /** Your own place, even outside the rows shown. */
  you: BoardRow | null;
  /** Runners on this board. */
  total: number;
}

/** Things worth counting to see how the game is played. No names, no free text, nothing personal. */
export type PlayEvent =
  | 'visit'
  | 'play'
  | 'first_move'
  | 'first_fall'
  | 'sector'
  | 'run_end'
  | 'run_again'
  | 'share'
  | 'challenge_open'
  | 'error';
export type EventData = Record<string, string | number | boolean>;

export interface Online {
  /** Count something. Returns at once; batched and sent later. */
  event(name: PlayEvent, data?: EventData): void;
  /** A run begins: the service notes when, so a report can be checked against the clock. */
  startRun(route: RouteRef): void;
  /** Hand in a finished run. Its place on that route's board, or null. */
  submitRun(run: RunReport): Promise<Board | null>;
  board(route: RouteRef): Promise<Board | null>;
}

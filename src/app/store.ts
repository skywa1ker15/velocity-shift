/**
 * UI state store (Zustand). The game writes to it at a low rate (HUD ~30 Hz, events as they
 * happen); React reads from it. React never runs inside the game loop.
 */
import { create } from 'zustand';
import type { PadUi } from '../input/PadInput';
import type { EndlessSnapshot } from '../endless/EndlessRun';
import type { Risk } from '../endless/kinds';
import type { RunStory } from '../endless/RunStory';
import type { MissionNews } from '../progression/missions';
import type { ResultsData, RunRewards } from '../progression/Progression';
import type { Challenge } from '../share/challenge';
import type { Wish } from './first';
import type { Owner, Tone } from './stage';

export type Screen =
  | 'boot' // loading shell
  | 'title' // "click to start" gate
  | 'menu'
  | 'levels'
  | 'collection'
  | 'credits'
  | 'board' // leaderboards
  | 'loading'
  | 'ready' // level loaded, waiting for the click that locks the pointer
  | 'playing'
  | 'paused'
  | 'results'
  | 'endlessResults' // an endless run is over
  | 'badLink' // a challenge link that cannot be played
  | 'unsupported';

export type Overlay = null | 'settings' | 'controls' | 'padControls' | 'missions';

export interface HudState {
  time: number;
  started: boolean;
  speed: number;
  dash: number; // 0..2 energy
  doubleJump: boolean;
  wall: number; // 0..1 wall-run time left, 0 when not wall-running
  sliding: boolean;
  fps: number;
  checkpoint: number;
  checkpoints: number;
  /** Sword: phase (0 stowed … 4 sheathing), ground-combo count, auto-sheathe progress 0..1. */
  sword: { phase: number; combo: number; idle: number; cuts: number; total: number };
  /** 0..1 while R is held toward a full level restart, -1 otherwise. */
  restartHold: number;
  /** Dash charges available at most (Phase Dash raises it). */
  dashMax: number;
  /** Sprint stamina 0..1, whether a sprint is on, and the lock-out after running dry. */
  stamina: number;
  sprinting: boolean;
  exhausted: boolean;
  /** Evolve HUD (null only between levels). */
  evo: EvoHud | null;
}

export interface EvoHud {
  flux: number;
  tier: number;
  /** 0..1 progress within the current Flow tier. */
  flowFrac: number;
  stage: number;
  /** Seconds of Surge left (and its full length), Reflex time left, Aegis 0..1 (-1 = none). */
  surge: number;
  surgeMax: number;
  reflex: number;
  aegis: number;
  chain: number;
  chainLeft: number;
  /** Kinetic Chain: length, time left 0..1 and the Flux multiplier it gives. */
  streak: number;
  streakFrac: number;
  mult: number;
  /** Momentum Lock is holding your speed. */
  lock: boolean;
  /**
   * Temporary effects running now (real durations from the simulation; left -1 = no clock), plus
   * ones that just ended (shown briefly as ended).
   */
  effects: { id: string; name: string; desc: string; left: number; max: number; ended?: boolean }[];
  canSurge: boolean;
  abilities: {
    id: string;
    glyph: string;
    name: string;
    level: number;
    max: number;
    category: string;
    /** Levels that unlock a new behaviour, and the latest one unlocked. */
    evoAt: number[];
    stageName: string;
  }[];
  synergies: string[];
}

export interface Toast {
  id: number;
  kind: 'achievement' | 'unlock' | 'info' | 'collect';
  title: string;
  text: string;
}

export interface Flash {
  id: number;
  kind: 'checkpoint' | 'death' | 'respawn' | 'record' | 'impact';
  text?: string;
  delta?: number | null;
  /** Death flash: how many falls this run (for the retry caption). */
  deaths?: number;
  /** Death flash: what ended the run ('fade': caught in an endless run). */
  cause?: string;
  /** Death flash in an endless run: what would have helped. */
  tip?: string;
}

/** Seconds the caption after a fall is up (as long as its animation in hud.css). */
export const captionTime = (f: Flash) => (f.tip ? 2.4 : 1.25);

/** A short movement call-out under the timer (near miss, flow chain, universe name). */
export interface Callout {
  id: number;
  text: string;
  sub?: string;
  tone: Tone;
  /** It says what to do right now (it comes before lessons and doors). */
  urgent?: boolean;
}

/** Confirmation near the crosshair: a clean cut, a body smash or a training bullseye. */
export interface Hit {
  id: number;
  kind: 'cut' | 'smash' | 'bullseye';
  /** How many objects this run so far (the running tally the HUD shows). */
  n: number;
}

/** A one-off contextual control hint (shown at most once per session per hint). */
export interface Hint {
  id: number;
  action: string;
  text: string;
}

/** A finished endless run (results screen). */
export interface EndlessResult extends EndlessSnapshot {
  /** The best distance now, and the one before this run. */
  best: number;
  was: number;
  record: boolean;
  /** Daily run: the day's best now, and whether this run set it. */
  dayBest: number;
  dayRecord: boolean;
  /** The best style score now, and whether this run set it. */
  bestStyle: number;
  styleRecord: boolean;
  /** How far the run that was raced went: the ghost's in a race, the day's best so far in a daily run (0: none). */
  rival: number;
  /** The same route tried just before (m; 0: this was the first go at it). */
  lastTry: number;
  /** What makes the route, for a challenge link, and the link this run was started from. */
  seed: number;
  taken: Risk[];
  challenge: Challenge | null;
  story: Pick<RunStory, 'sectors' | 'falls' | 'outrun'>;
  /** What it did for the run missions, and what that unlocked. */
  missions: RunRewards;
}

export interface UiState {
  screen: Screen;
  overlay: Overlay;
  /** The game has loaded behind the title, or could not be downloaded. */
  booted: boolean;
  bootFailed: boolean;
  /** Nothing has been played here yet. */
  first: boolean;
  /** What the title was asked for while the game was still loading. */
  wish: Wish | null;
  loadProgress: number;
  loadLabel: string;
  levelId: string | null;
  hud: HudState;
  results: ResultsData | null;
  toasts: Toast[];
  /** the wrong-way warning: the route's heading (radians), or null when not shown. */
  wrongWay: number | null;
  flash: Flash | null;
  prompt: { action: string; text: string } | null;
  hit: Hit | null;
  callout: Callout | null;
  /** Endless run: who has the middle of the screen, and the call-out that has it (app/stage.ts). */
  middle: { owner: Owner | null; call: Callout | null };
  hint: Hint | null;
  /** Bumped whenever save data changes so menus re-read it. */
  saveRev: number;
  storageOk: boolean;
  contextLost: boolean;
  /** … and has not come back after a while. */
  contextGone: boolean;
  lockHint: boolean;
  /** The gamepad: whether it is the device in use, and how its buttons are named. */
  pad: PadUi;
  /** Touch is the device in use. */
  touch: boolean;
  /** The browser is holding the sound back until a key or the mouse is used (started from a pad). */
  soundHeld: boolean;
  /** The endless run under way (null on the courses and in the menus), and the last one's result. */
  endless: EndlessSnapshot | null;
  endlessResult: EndlessResult | null;
  /** Why the challenge link that was opened cannot be played. */
  linkTrouble: 'old' | 'new' | 'bad' | null;
  /** A run mission came a step nearer, or is done (a new object each time; null as a run starts). */
  missionNews: MissionNews | null;
  set(p: Partial<UiState>): void;
  toast(kind: Toast['kind'], title: string, text: string): void;
  dismissToast(id: number): void;
  fire(
    kind: Flash['kind'],
    text?: string,
    delta?: number | null,
    deaths?: number,
    cause?: string,
    tip?: string,
  ): void;
  fireHit(kind: Hit['kind'], n: number): void;
  call(tone: Tone, text: string, sub?: string, urgent?: boolean): void;
}

let nextId = 1;

export const useUi = create<UiState>((set) => ({
  screen: 'boot',
  overlay: null,
  booted: false,
  bootFailed: false,
  first: true,
  wish: null,
  loadProgress: 0,
  loadLabel: 'Starting',
  levelId: null,
  hud: {
    time: 0,
    started: false,
    speed: 0,
    dash: 2,
    doubleJump: true,
    wall: 0,
    sliding: false,
    fps: 0,
    checkpoint: 0,
    checkpoints: 0,
    sword: { phase: 0, combo: 0, idle: 0, cuts: 0, total: 0 },
    restartHold: -1,
    dashMax: 2,
    stamina: 1,
    sprinting: false,
    exhausted: false,
    evo: null,
  },
  results: null,
  toasts: [],
  wrongWay: null,
  flash: null,
  prompt: null,
  hit: null,
  callout: null,
  middle: { owner: null, call: null },
  hint: null,
  saveRev: 0,
  storageOk: true,
  contextLost: false,
  contextGone: false,
  lockHint: false,
  pad: { on: false, style: 'xbox', odd: false, lost: false },
  touch: false,
  soundHeld: false,
  endless: null,
  endlessResult: null,
  linkTrouble: null,
  missionNews: null,
  set: (p) => set(p),
  toast: (kind, title, text) =>
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id: nextId++, kind, title, text }] })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  fire: (kind, text, delta, deaths, cause, tip) =>
    set({ flash: { id: nextId++, kind, text, delta, deaths, cause, tip } }),
  fireHit: (kind, n) => set({ hit: { id: nextId++, kind, n } }),
  call: (tone, text, sub, urgent) => set({ callout: { id: nextId++, tone, text, sub, urgent } }),
}));

export const ui = useUi;

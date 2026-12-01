/**
 * UI state store (Zustand). The game writes to it at a low rate (HUD ~30 Hz, events as they
 * happen); React reads from it. React never runs inside the game loop.
 */
import { create } from 'zustand';
// ui: ChapterId and WeaponId are for the campaign interface's own state (the `// ui:` blocks below)
import type { ChapterId, CommsCue, LevelResult, WeaponId } from '../campaign/contract';
import type { LeaveOutcome, LevelOutcome } from '../campaign/rewards';
import type { CampaignSnapshot } from '../campaign/runtime/CampaignSession';
import type { ResultsData } from '../progression/Progression';

export type Screen =
  | 'boot' // loading shell
  | 'title' // "click to start" gate
  | 'menu'
  | 'levels'
  | 'collection'
  | 'credits'
  | 'loading'
  | 'ready' // level loaded, waiting for the click that locks the pointer
  | 'playing'
  | 'paused'
  | 'results'
  // campaign: a campaign level is finished (`campaign.result` is set); the campaign UI draws it
  | 'campaignResults'
  | 'unsupported'
  | 'touch'
  // ui: the campaign interface's screens (src/ui/campaign)
  | 'chapters' // chapter select
  | 'chapter' // level select inside one chapter (results: the runtime's 'campaignResults' above)
  // progression: the shop and the armoury (weapon choice)
  | 'shop'
  | 'armoury';

export type Overlay = null | 'settings' | 'controls';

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
  /** progression: a campaign achievement's tier and the Credits it paid. */
  tier?: 'bronze' | 'silver' | 'gold' | 'platinum';
  credits?: number;
}

export interface Flash {
  id: number;
  kind: 'checkpoint' | 'death' | 'respawn' | 'record' | 'impact';
  text?: string;
  delta?: number | null;
  /** Death flash: how many falls this run (for the retry caption). */
  deaths?: number;
}

/** Combat confirmation near the crosshair: a clean cut, a body smash or a training bullseye. */
/** A short movement call-out under the timer (near miss, flow chain, universe name). */
export interface Callout {
  id: number;
  text: string;
  sub?: string;
  tone: 'flow' | 'close' | 'shift' | 'evolve' | 'synergy' | 'rare';
}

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

// ui: ----- the campaign interface's state (src/ui/campaign) -----------------------------------
// Written only through src/ui/campaign/connect.ts (menus, results) and hudBridge.ts (the HUD
// slice). Kept in its own two fields so it cannot collide with the level runtime's state.

/** One story caption (docs/campaign/01): who speaks and one line. */
export interface CampaignCaption {
  id: number;
  who: CommsCue['who'];
  text: string;
}

/** The in-level campaign HUD. Filled by `bridgeCampaignHud` from the simulation; null on courses. */
export interface CampaignHudState {
  levelId: string;
  /** Zone progress within the level: this zone (from 1) of how many. */
  zone: number;
  zones: number;
  integrity: number;
  maxIntegrity: number;
  /** The last Integrity change, so the pips animate once; `serial` rises with every change. */
  integrityFx: { serial: number; kind: 'damage' | 'heal' | 'down'; from: number } | null;
  /** The objective line: the zone's current goal, with progress when it counts something. */
  objective: { id: string; label: string; done: number; of: number; unit: 'count' | 'seconds' } | null;
  /** The zone had required goals and every one is done: the way out is open. */
  exitOpen: boolean;
  /** The level's Keystone shard: not found, found on this run, or held from an earlier one. */
  shard: 'none' | 'found' | 'held';
  weapon: WeaponId;
  // chapter 2 (maren): whole charges in the Arc Caster's cell (null without it)
  cell?: number | null;
  // chapter 3 (emberlock): the Breaker's Slam, 0..1 ready (null without it)
  slam?: number | null;
  /** Story captions waiting their turn; the first is the one on screen. */
  captions: CampaignCaption[];
  /** Captions accepted so far this level (document 01 allows eight). */
  captionCount: number;
  /** No caption starts before this time (ms, performance.now()): a fight's first seconds. */
  captionHoldUntil: number;
}

/** Where the campaign menus are, and what the campaign results screen shows. */
export interface CampaignUiState {
  /** The chapter the level-select screen shows, and the level selected in it. */
  chapter: ChapterId;
  level: string | null;
  /** The outcome on the campaign results screen. */
  outcome: LevelOutcome | null;
}
// ui: ----- end ---------------------------------------------------------------------------------

/**
 * campaign: what the campaign HUD and screens read while a campaign level is up (null on the
 * courses and in the menus). Written by the game at HUD rate from the campaign session; additive,
 * nothing here is read by the existing HUD.
 */
export interface CampaignUi extends CampaignSnapshot {
  /** A zone shift is under way (the veil is up, input is held). */
  shifting: boolean;
  /** The latest story cue, with a serial that changes each time one fires (show it once). */
  comms: { serial: number; cue: CommsCue } | null;
  /** Set when the level's last zone is finished. */
  result: LevelResult | null;
  // wiring: what finishing the level did to the save (score, rank, rewards, unlocks), set with
  // `result` once the save has been updated. The results screen reads this.
  outcome: LevelOutcome | null;
}

// bosses: what the boss bar (src/ui/campaign/BossBar.tsx) shows; written by the boss presentation
// layer (character/bosses/BossPresentation) from the boss's published state, null with no boss up
export interface BossUi {
  kind: string;
  name: string;
  title: string;
  mode: string;
  phase: number;
  phases: number;
  progress: number;
  total: number;
  next: string;
  chase: { gap: number; max: number; warn: number } | null;
  /** Changes each time the name card should show. */
  intro: number;
  /** Beaten, or leaving: the bar shows that and goes. */
  done: boolean;
}

export interface UiState {
  screen: Screen;
  overlay: Overlay;
  loadProgress: number;
  loadLabel: string;
  levelId: string | null;
  hud: HudState;
  results: ResultsData | null;
  toasts: Toast[];
  /** progression: the wrong-way warning: the route's heading (radians), or null when not shown. */
  wrongWay: number | null;
  flash: Flash | null;
  prompt: { action: string; text: string } | null;
  hit: Hit | null;
  callout: Callout | null;
  hint: Hint | null;
  /** Bumped whenever save data changes so menus re-read it. */
  saveRev: number;
  storageOk: boolean;
  contextLost: boolean;
  lockHint: boolean;
  // ui: the campaign interface's two fields (types above)
  campaignUi: CampaignUiState;
  campaignHud: CampaignHudState | null;
  /** campaign: the running campaign level (null otherwise). */
  campaign: CampaignUi | null;
  // wiring: what leaving a campaign level unfinished kept (a shard or pages banked), set when the
  // runner leaves through the menu or restarts; null otherwise. For a toast or the level select.
  campaignLeft: LeaveOutcome | null;
  /** bosses: the boss bar's slice (null with no boss up). */
  boss: BossUi | null;
  set(p: Partial<UiState>): void;
  toast(kind: Toast['kind'], title: string, text: string, extra?: Pick<Toast, 'tier' | 'credits'>): void;
  dismissToast(id: number): void;
  fire(kind: Flash['kind'], text?: string, delta?: number | null, deaths?: number): void;
  fireHit(kind: Hit['kind'], n: number): void;
  call(tone: Callout['tone'], text: string, sub?: string): void;
}

let nextId = 1;

export const useUi = create<UiState>((set) => ({
  screen: 'boot',
  overlay: null,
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
  hint: null,
  saveRev: 0,
  storageOk: true,
  contextLost: false,
  lockHint: false,
  // ui: the campaign interface's two fields
  campaignUi: { chapter: 1, level: null, outcome: null },
  campaignHud: null,
  campaign: null,
  campaignLeft: null,
  boss: null, // bosses:
  set: (p) => set(p),
  toast: (kind, title, text, extra) =>
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id: nextId++, kind, title, text, ...extra }] })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  fire: (kind, text, delta, deaths) => set({ flash: { id: nextId++, kind, text, delta, deaths } }),
  fireHit: (kind, n) => set({ hit: { id: nextId++, kind, n } }),
  call: (tone, text, sub) => set({ callout: { id: nextId++, tone, text, sub } }),
}));

export const ui = useUi;

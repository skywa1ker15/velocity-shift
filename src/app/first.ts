/**
 * The first press on the title. The title is up long before the game has loaded, so a press may come
 * first: it is remembered, and the game starts by itself once it can. What only a press may ask the
 * browser for (the mouse, the sound) is asked for at that press.
 *
 * This is in the first download: it must not import the game.
 */
import { lockPointer } from '../input/lock';
import { ui } from './store';

/** What the title was asked for, and with what. `menu`: to the menu, whoever it is. */
export interface Wish {
  menu: boolean;
  by: 'mouse' | 'key' | 'touch' | 'pad';
}

let start: ((w: Wish) => void) | null = null;
let sound: AudioContext | null = null;

/** Does this lead straight into a run? (`?menu` in the address always opens the menu.) */
export const wantsRun = (w: Wish, first: boolean, search = location.search) =>
  first && !w.menu && !new URLSearchParams(search).has('menu');

/** The title was pressed. */
export function ask(w: Wish) {
  if (ui.getState().bootFailed) {
    if (w.by === 'pad') location.reload(); // (it cannot reach the button)
    return;
  }
  if (start) {
    start(w);
    return;
  }
  ui.getState().set({ wish: w });
  if (w.by === 'pad') return; // (a pad needs no mouse, and a browser does not take it for a press)
  startSound();
  const canvas = document.getElementById('game');
  if (canvas && w.by !== 'touch' && wantsRun(w, ui.getState().first)) void lockPointer(canvas);
}

function startSound() {
  const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
  try {
    if (AC) sound ??= new AC({ latencyHint: 'interactive' });
    void sound?.resume().catch(() => {});
  } catch {
    /* no sound here: the game runs without */
  }
}
/** The sound started by an early press, for the game to use. */
export function takeSound(): AudioContext | null {
  const s = sound;
  sound = null;
  return s;
}

/** The game is ready: do what was asked, now or from here on. */
export function ready(go: (w: Wish) => void) {
  start = go;
  const { wish, set } = ui.getState();
  set({ booted: true, wish: null });
  if (wish) go(wish);
}

/** Until the game reads the gamepads itself: any button on the title counts. Returns how to stop. */
export function watchPads(): () => void {
  let on = true,
    was = false;
  const look = () => {
    if (!on) return;
    const is = pressed();
    if (is && !was && ui.getState().screen === 'title') ask({ menu: false, by: 'pad' });
    was = is;
    requestAnimationFrame(look);
  };
  look();
  return () => void (on = false);
}
function pressed() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).some((p) => p?.buttons.some((b) => b.pressed));
  } catch {
    return false; // (some browsers refuse the call on an unsafe page)
  }
}

/** Try a download a few times: a slow connection is often a shaky one. */
export async function retry<T>(load: () => Promise<T>, waits = [700, 2000]): Promise<T> {
  for (const ms of waits) {
    try {
      return await load();
    } catch {
      await new Promise((r) => setTimeout(r, ms));
    }
  }
  return load();
}

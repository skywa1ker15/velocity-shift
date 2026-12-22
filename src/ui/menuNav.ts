/**
 * Moving the focus round a menu. `useMenuNav` (App.tsx) puts each menu here while it is up; the arrow
 * keys and the gamepad both work on the one on top. Nothing here knows any particular button: whatever
 * can take the focus can be reached, so a new screen needs no work to be played with a pad.
 */
import type { Dir } from '../input/pad';

export interface MenuEntry {
  el: HTMLElement;
  back?: () => void;
  /** What had the focus last: a menu that comes back to the top returns to it. */
  last?: HTMLElement | null;
  /** The way out of a question being asked (`data-cancel`), if there is one. */
  asking?: HTMLElement | null;
}
const stack: MenuEntry[] = [];

export const topMenu = (): MenuEntry | undefined => stack[stack.length - 1];

export function pushMenu(m: MenuEntry): () => void {
  stack.push(m);
  return () => {
    const i = stack.indexOf(m);
    if (i >= 0) stack.splice(i, 1);
  };
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"]';
export const focusables = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
const visible = (el: HTMLElement) => el.getClientRects().length > 0;

// ----- which control is next ------------------------------------------------------------------------
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);

/**
 * The nearest box in a direction: how far it is that way, and (counting for much less, so a column of
 * controls over to the side is not passed by) how far it is off to the side. -1 if there is none. Of equals, the one the direction comes to first.
 */
export function nearest(from: Box, boxes: Box[], dir: Dir): number {
  const vertical = dir === 'up' || dir === 'down';
  const ahead = dir === 'down' || dir === 'right';
  let best = -1,
    score = Infinity;
  boxes.forEach((b, i) => {
    const along = vertical
      ? ahead
        ? b.top - from.bottom
        : from.top - b.bottom
      : ahead
        ? b.left - from.right
        : from.left - b.right;
    // beside or behind (neighbours overlap a little: buttons lean, and the one in focus steps forward)
    const size = vertical
      ? Math.min(b.bottom - b.top, from.bottom - from.top)
      : Math.min(b.right - b.left, from.right - from.left);
    if (along < -0.3 * size) return;
    const side = vertical
      ? gap(from.left, from.right, b.left, b.right)
      : gap(from.top, from.bottom, b.top, b.bottom);
    // left and right stay in the row
    if (!vertical && side > 0) return;
    const middle = vertical
      ? Math.abs(b.left + b.right - from.left - from.right)
      : Math.abs(b.top + b.bottom - from.top - from.bottom);
    const s = Math.max(0, along) + side * 0.2 + middle * 0.02;
    if (s < score || (s === score && !ahead)) {
      best = i;
      score = s;
    }
  });
  return best;
}

/** The part of a menu that scrolls and holds `el` (the menu itself included), if it has more to show. */
function scrollerOf(el: Element | null, root: HTMLElement): HTMLElement | null {
  for (let e = el as HTMLElement | null; e; e = e.parentElement) {
    if (scrolls(e)) return e;
    if (e === root) return null;
  }
  return null;
}
const scrolls = (e: HTMLElement) =>
  e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY);

function focus(el: HTMLElement) {
  el.focus();
  el.scrollIntoView({ block: 'nearest' });
}

/** React listens for the browser's own events: set the value the way a hand would, then say so. */
function setValue(el: HTMLInputElement | HTMLSelectElement, v: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function nextOption(el: HTMLSelectElement, step: number, wrap: boolean) {
  const n = el.options.length;
  let i = el.selectedIndex + step;
  if (wrap) i = (i + n) % n;
  if (i >= 0 && i < n && i !== el.selectedIndex) setValue(el, el.options[i].value);
}

/** Left and right change a slider, a number or a list that has the focus. */
function adjust(el: Element | null, step: 1 | -1): boolean {
  if (el instanceof HTMLSelectElement) {
    nextOption(el, step, false);
    return true;
  }
  if (!(el instanceof HTMLInputElement) || (el.type !== 'range' && el.type !== 'number')) return false;
  const by = Number(el.step) || 1;
  const lo = el.min === '' ? -Infinity : Number(el.min),
    hi = el.max === '' ? Infinity : Number(el.max);
  const v = Math.min(hi, Math.max(lo, Number(el.value) + step * by));
  if (v !== Number(el.value)) setValue(el, String(Number(v.toFixed(4))));
  return true;
}

// ----- what a pad does ------------------------------------------------------------------------------
const current = (m: MenuEntry) => {
  const a = document.activeElement as HTMLElement | null;
  return a && a !== m.el && m.el.contains(a) ? a : null;
};

/** The focus is lost when the control that had it goes away: put it back somewhere sensible. */
export function keepFocus() {
  const m = topMenu();
  if (!m) return;
  // a question that has just been asked starts on its safe answer, wherever the focus was
  const no = m.el.querySelector<HTMLElement>('[data-cancel]');
  const asked = !!no && no !== m.asking;
  m.asking = no;
  const at = current(m);
  if (at && !asked) {
    m.last = at;
    return;
  }
  const to =
    no ??
    (m.last?.isConnected && !(m.last as HTMLButtonElement).disabled ? m.last : null) ??
    m.el.querySelector<HTMLElement>('[data-autofocus]') ??
    focusables(m.el).find(visible);
  if (to) focus(to);
}

export function moveFocus(dir: Dir) {
  const m = topMenu();
  if (!m) return;
  const at = current(m);
  if (!at) return keepFocus();
  const vertical = dir === 'up' || dir === 'down';
  const step = dir === 'down' || dir === 'right' ? 1 : -1;
  if (!vertical && adjust(at, step)) return;

  const scroller = scrollerOf(at, m.el);
  const others = focusables(m.el).filter((e) => e !== at && visible(e));
  const from = at.getBoundingClientRect();
  const pick = (list: HTMLElement[]) => {
    const i = nearest(from, list.map(boxIn(scroller, m.el)), dir);
    return i < 0 ? null : list[i];
  };
  let to = pick(scroller ? others.filter((e) => scroller.contains(e)) : others);
  if (!to && scroller && vertical) {
    // more to read that way before leaving the list
    if (scrollMenu(step * scroller.clientHeight * 0.4, scroller)) return;
    to = pick(others);
  }
  // past the last control: round to the first (a single row has nothing to go round to)
  if (!to && vertical) {
    const list = others.filter((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom <= from.top + 4 || r.top >= from.bottom - 4;
    });
    const all = list.map((e) => e.getBoundingClientRect());
    const edge = step > 0 ? Math.min(...all.map((b) => b.top)) : Math.max(...all.map((b) => b.bottom));
    const i = nearest({ ...plain(from), top: edge - step, bottom: edge - step }, all, dir);
    if (i >= 0) to = list[i];
  }
  if (to) focus(to);
}
const plain = (r: Box): Box => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });

/** Where a control is, as seen: one scrolled out of another list's view counts as at that list's edge. */
const boxIn = (mine: HTMLElement | null, root: HTMLElement) => (e: HTMLElement) => {
  const r = plain(e.getBoundingClientRect());
  const s = scrollerOf(e, root);
  if (!s || s === mine) return r;
  const v = s.getBoundingClientRect();
  r.top = Math.min(v.bottom, Math.max(v.top, r.top));
  r.bottom = Math.min(v.bottom, Math.max(v.top, r.bottom));
  return r;
};

export function pressFocused() {
  const m = topMenu();
  const at = m && current(m);
  if (!at) return keepFocus();
  if (at instanceof HTMLSelectElement) nextOption(at, 1, true);
  else at.click();
}

/** Back: out of a question first, then out of the screen. */
export function goBack() {
  const m = topMenu();
  const no = m?.el.querySelector<HTMLElement>('[data-cancel]');
  if (no) no.click();
  else m?.back?.();
}

export function switchTab(step: 1 | -1) {
  const tabs = topMenu()?.el.querySelector('.tabs');
  if (!tabs) return;
  const list = Array.from(tabs.querySelectorAll<HTMLElement>('button:not([disabled])'));
  const i = list.findIndex((b) => b.classList.contains('on'));
  const to = list[(i + step + list.length) % list.length];
  to?.click();
  if (to) focus(to);
}

/** Scroll what the menu shows. False if it was already at that end. */
export function scrollMenu(px: number, s?: HTMLElement | null): boolean {
  const m = topMenu();
  if (!m) return false;
  s ??=
    scrollerOf(document.activeElement, m.el) ??
    [m.el, ...m.el.querySelectorAll<HTMLElement>('*')].find(scrolls);
  if (!s) return false;
  const was = s.scrollTop;
  s.scrollTop += px;
  return Math.abs(s.scrollTop - was) > 1;
}

/** A control marked with a pad action (`data-pad`) answers to that action's button. */
export function pressShortcut(action: string): boolean {
  const el = topMenu()?.el.querySelector<HTMLElement>(`[data-pad="${action}"]`);
  el?.click();
  return !!el;
}

/**
 * Comic lettering on screen: the presentation of ComicDirector's events.
 *
 * A small pool of DOM cards over the canvas (no React re-render, no canvas redraw). Each card is a
 * hand-lettered word on an inked starburst with a halftone, positioned at the projection of the
 * moment's world point (or a screen slot for speed), clear of the crosshair and of every box the HUD
 * shows, and struck there like lettering on a panel (it does not chase its point), animated by CSS
 * per treatment: `soar` rises and stretches, `streak` shoots in sideways with speed lines, `slam`
 * crashes in large and squashes, `slice` is cut in on a diagonal, `pop` bounces, `quake` stamps
 * down. Tiers scale size, lifetime and decoration; tier 4 also draws a comic-panel frame round the
 * screen for a moment.
 *
 * Slash lettering (the words that appear with sword attacks) is drawn here too, as a second small
 * pool of cards with their own look: the word is laid along the cut, sized and treated by the
 * attack's strength (`swish` a small flick along the cut, `cleave` a heavy word cut in on its
 * line, `slam` a large one with a starburst, halftone and speed lines behind it) and coloured by
 * the sword form. A slash word never covers the crosshair or the HUD, and it never shares the
 * screen with a callout: a callout arriving clears it, and it is not shown over a callout of its
 * own size or bigger.
 *
 * Comfort: Reduce Motion swaps every treatment for a plain fade with no scale, spin or slide, and
 * no panel frame; the motion-intensity setting scales overshoot and rotation. Nothing strobes and
 * nothing changes per frame at random; at most three cards are visible at once.
 */
import type * as THREE from 'three';
import { COMIC_TUNING, type ComicEvent } from './ComicDirector';
import { letterAngle, placeLetter, type Box } from './place';
import type { SlashLetter } from './slashWords';
import './comic.css';

const LIFE = COMIC_TUNING.hold;
const LETTER_LIFE = COMIC_TUNING.letterHold;
const MAX_CARDS = 3;
const MAX_LETTERS = 2;
/** Most a slash word may lean along its cut (degrees), by strength. */
const LETTER_LEAN = [0, 30, 22, 14];
/** Most of the view's width a slash word (with its burst) may take. */
const LETTER_WIDTH = 0.38;
/** Everything on the page lettering may not land on. */
const HUD_BOXES =
  '.hud-tl > :not(.fade-edge), .hud-tc > *, .hud-tr > *, .evo-rail, .doors-line, .prompt, .callout, .start-line, ' +
  '.retry-cap, .cp-text, .toast, .tbtn';

/** Where a slash word belongs: a world point or a place on screen, and the cut's direction. */
export interface LetterPlace {
  /** World point (a blow that landed); null for a swing through air. */
  anchor: [number, number, number] | null;
  /** Screen position as fractions of the view (0..1, y down), used when there is no world point. */
  screen: [number, number];
  /** The cut's direction on screen (radians, anticlockwise, +x right). */
  angle: number;
  /** Shift from the world point's place on screen, as fractions of the view's smaller side (y down). */
  offset?: [number, number];
}

interface Letter {
  el: HTMLDivElement;
  word: HTMLSpanElement;
  l: SlashLetter | null;
  place: LetterPlace | null;
  age: number;
  life: number;
  x: number;
  y: number;
  hw: number;
  hh: number;
  rot: number;
  /** Unrotated half-size at full size, and the scale applied to fit the view. */
  bw: number;
  bh: number;
  fit: number;
}

interface Card {
  el: HTMLDivElement;
  word: HTMLSpanElement;
  sub: HTMLSpanElement;
  ev: ComicEvent | null;
  age: number;
  life: number;
  x: number;
  y: number;
  /** Screen slot used when the moment has no world point (or it is off screen). */
  slot: number;
  /** Half the card's measured size (px), for keeping it whole on screen. */
  hw: number;
  hh: number;
  fit: number;
}

export interface ComicMotion {
  reduceMotion: boolean;
  /** 0..1: scales overshoot, rotation and travel. */
  intensity: number;
}

export class ComicLayer {
  /** The layer on the page (there is one): the effects layer shows slash lettering through it. */
  static current: ComicLayer | null = null;
  readonly root: HTMLDivElement;
  private cards: Card[] = [];
  private letters: Letter[] = [];
  private frame: HTMLDivElement;
  private frameAge = -1;
  private motion: ComicMotion = { reduceMotion: false, intensity: 1 };
  private nextSlot = 0;
  /** Lettering on or off (the layer still accepts events while off, it just shows nothing). */
  enabled = true;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'comic-layer';
    this.root.setAttribute('aria-hidden', 'true');
    this.frame = document.createElement('div');
    this.frame.className = 'cx-frame';
    this.root.appendChild(this.frame);
    for (let i = 0; i < MAX_CARDS; i++) {
      const el = document.createElement('div');
      el.className = 'cx';
      const inner = document.createElement('div');
      inner.className = 'cx-inner';
      inner.innerHTML =
        '<div class="cx-lines"></div><div class="cx-burst cx-burst-ink"></div><div class="cx-burst cx-burst-fill"></div><div class="cx-dots"></div>';
      const word = document.createElement('span');
      word.className = 'cx-word';
      const sub = document.createElement('span');
      sub.className = 'cx-sub';
      inner.append(word, sub);
      el.appendChild(inner);
      this.root.appendChild(el);
      this.cards.push({
        el,
        word,
        sub,
        ev: null,
        age: 0,
        life: 0,
        x: 0,
        y: 0,
        slot: 0,
        hw: 0,
        hh: 0,
        fit: 1,
      });
    }
    for (let i = 0; i < MAX_LETTERS; i++) {
      const el = document.createElement('div');
      el.className = 'sx';
      const inner = document.createElement('div');
      inner.className = 'sx-inner';
      inner.innerHTML =
        '<div class="sx-lines"></div><div class="sx-burst sx-burst-ink"></div><div class="sx-burst sx-burst-fill"></div><div class="sx-dots"></div>';
      const word = document.createElement('span');
      word.className = 'sx-word';
      inner.append(word);
      el.appendChild(inner);
      this.root.appendChild(el);
      this.letters.push({
        el,
        word,
        l: null,
        place: null,
        age: 0,
        life: 0,
        x: 0,
        y: 0,
        hw: 0,
        hh: 0,
        rot: 0,
        bw: 0,
        bh: 0,
        fit: 1,
      });
    }
    // straight after the canvas when given it, so the HUD (later in the page) stays on top
    if (parent instanceof HTMLCanvasElement) parent.insertAdjacentElement('afterend', this.root);
    else parent.appendChild(this.root);
    ComicLayer.current = this;
  }

  /** Something more important has the middle of the screen: nothing is lettered while it does. */
  hush(on: boolean) {
    if (on !== this.enabled) return;
    this.enabled = !on;
    if (!on) return;
    for (const c of this.cards) if (c.ev) this.retire(c, true);
    for (const c of this.letters) if (c.l) this.retireLetter(c, true);
  }

  /** Where the HUD is now (asked once for each word, as it goes up). */
  private boxes(): Box[] {
    const out: Box[] = [];
    for (const el of document.querySelectorAll(HUD_BOXES)) {
      const b = el.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) out.push([b.x, b.y, b.width, b.height]);
    }
    return out;
  }

  setMotion(m: ComicMotion) {
    this.motion = m;
    this.root.classList.toggle('cx-calm', m.reduceMotion);
    this.root.style.setProperty('--cx-k', String(Math.max(0, Math.min(1, m.intensity))));
  }

  /** Show an event (call from ComicDirector's `comic` event). */
  show(ev: ComicEvent) {
    if (!this.enabled) return;
    // a bigger moment replaces the smaller one still on screen
    if (ev.replaces !== undefined)
      for (const c of this.cards) if (c.ev?.seq === ev.replaces) this.retire(c, true);
    // a callout has the stage to itself: any slash word still up clears out of its way
    for (const c of this.letters) if (c.l) this.retireLetter(c, true);
    // one callout at a time, so words never stack on each other. A bigger one
    // still fresh on screen keeps it (the new word is dropped); otherwise the new word takes over
    for (const c of this.cards) if (c.ev && c.ev.tier > ev.tier && c.age < c.life * 0.6) return;
    for (const c of this.cards) if (c.ev) this.retire(c, true);
    const card =
      this.cards.find((c) => !c.ev) ?? this.cards.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    card.ev = ev;
    card.age = 0;
    card.life = LIFE[ev.tier];
    card.slot = this.nextSlot++ % 4;
    card.x = card.y = NaN;
    card.word.textContent = ev.word;
    card.word.dataset.text = ev.word;
    card.sub.textContent = ev.sub ?? '';
    // restart the CSS animation: drop the classes, force a style flush, set them again
    card.el.className = 'cx';
    void card.el.offsetWidth;
    card.el.className = `cx cx-t${ev.tier} cx-${ev.style} cx-${ev.hue} cx-live`;
    // slant with the action: right-moving moments lean right
    const lean = Math.max(-1, Math.min(1, ev.dir[0])) * (ev.tier >= 3 ? 9 : 6);
    const tilt = (card.slot % 2 ? -1 : 1) * 3 + lean;
    card.el.style.setProperty('--cx-lean', `${tilt}deg`);
    card.el.style.setProperty('--cx-life', `${card.life}s`);
    // long words shrink to fit: at most 60 % of the screen's width
    card.el.style.setProperty('--cx-fit', '1');
    const inner = card.el.firstElementChild as HTMLElement;
    const em = parseFloat(getComputedStyle(inner).fontSize);
    const w = inner.offsetWidth,
      h = inner.offsetHeight,
      vw = window.innerWidth || 1280;
    card.fit = w > vw * 0.6 ? (vw * 0.6) / w : 1;
    card.el.style.setProperty('--cx-fit', card.fit.toFixed(3));
    // what it covers: the word, or the starburst (or speed lines) behind it where they are larger, tilted
    const aside = ev.tier === 1;
    const bw = Math.max(w / 2, ev.style === 'streak' ? em * 3.6 : aside ? 0 : em * 1.63),
      bh = Math.max(h / 2, aside ? 0 : em * 1.07 + h * 0.08);
    const r = (Math.abs(tilt) * Math.PI) / 180;
    card.hw = (bw * Math.cos(r) + bh * Math.sin(r)) * card.fit;
    card.hh = (bw * Math.sin(r) + bh * Math.cos(r)) * card.fit;
    if (ev.tier === 4 && !this.motion.reduceMotion) {
      this.frame.className = 'cx-frame';
      void this.frame.offsetWidth;
      this.frame.className = `cx-frame cx-frame-on cx-${ev.hue}`;
      this.frameAge = 0;
    }
  }

  /**
   * Show a slash word (the director has already let it through). Returns false if it was not
   * shown: lettering is off, or a callout of its size or bigger holds the screen.
   */
  slash(l: SlashLetter, place: LetterPlace): boolean {
    if (!this.enabled) return false;
    for (const c of this.cards) {
      if (!c.ev || c.el.classList.contains('cx-out')) continue;
      if (c.ev.seq === l.replaces || c.ev.tier < l.tier) this.retire(c, true);
      else return false;
    }
    for (const c of this.letters) if (c.l) this.retireLetter(c, true);
    const card = this.letters.find((c) => !c.l) ?? this.letters.reduce((a, b) => (a.age > b.age ? a : b));
    card.l = l;
    card.place = place;
    card.age = 0;
    card.life = LETTER_LIFE[l.tier];
    card.x = card.y = NaN;
    card.word.textContent = l.word;
    card.word.dataset.text = l.word;
    // (the bigger the word, the less it leans: a large word on end would take the whole view)
    card.rot = letterAngle(place.angle, LETTER_LEAN[l.tier]);
    // restart the CSS animation: drop the classes, force a style flush, set them again
    card.el.className = 'sx';
    void card.el.offsetWidth;
    // the way the blade travelled, in the card's own (rotated) frame: the word arrives along it
    const along = Math.cos(place.angle) >= 0 ? 1 : -1;
    card.el.className = `sx sx-s${l.tier} sx-${l.treatment} sx-${l.form}${along < 0 ? ' sx-rev' : ''} sx-live`;
    const st = card.el.style;
    st.setProperty('--sx-rot', `${card.rot.toFixed(1)}deg`);
    st.setProperty('--sx-life', `${card.life}s`);
    st.setProperty('--sx-dir', String(along));
    st.setProperty('--sx-fit', '1');
    const inner = card.el.firstElementChild as HTMLElement;
    const w = inner.offsetWidth,
      h = inner.offsetHeight,
      vw = window.innerWidth || 1280;
    // what it covers beyond the word itself: a special's starburst (with its ink plate), a heavy
    // word's speed lines, and the outline and drop shadow of any of them
    const kx = l.tier === 3 ? 1.74 : l.tier === 2 ? 1.3 : 1.08,
      ky = l.tier === 3 ? 2.9 : l.tier === 2 ? 1.35 : 1.2;
    card.fit = w * kx > vw * LETTER_WIDTH ? (vw * LETTER_WIDTH) / (w * kx) : 1;
    card.bw = (w * kx) / 2;
    card.bh = (h * ky) / 2;
    this.sizeLetter(card);
    return true;
  }

  /** A slash word's size on screen from its fit: the box its rotated lettering covers. */
  private sizeLetter(c: Letter) {
    c.el.style.setProperty('--sx-fit', c.fit.toFixed(3));
    const r = (Math.abs(c.rot) * Math.PI) / 180;
    const bw = c.bw * c.fit,
      bh = c.bh * c.fit;
    c.hw = bw * Math.cos(r) + bh * Math.sin(r);
    c.hh = bw * Math.sin(r) + bh * Math.cos(r);
  }

  private retireLetter(c: Letter, fast = false) {
    if (fast) {
      c.el.classList.add('sx-out');
      c.age = Math.max(c.age, c.life - 0.13);
      return;
    }
    c.l = null;
    c.place = null;
    c.el.className = 'sx';
  }

  private retire(c: Card, fast = false) {
    if (fast) {
      c.el.classList.add('cx-out');
      c.age = Math.max(c.age, c.life - 0.15);
      return;
    }
    c.ev = null;
    c.el.className = 'cx';
  }

  /** Per frame: age the cards and keep them on their moments. */
  update(dt: number, camera: THREE.Camera, width: number, height: number) {
    if (this.frameAge >= 0) {
      this.frameAge += dt;
      if (this.frameAge > 0.9) {
        this.frame.className = 'cx-frame';
        this.frameAge = -1;
      }
    }
    for (const c of this.cards) {
      if (!c.ev) continue;
      c.age += dt;
      if (c.age >= c.life) {
        this.retire(c);
        continue;
      }
      if (Number.isNaN(c.x)) {
        const [tx, ty] = this.target(c, camera, width, height);
        const boxes = this.boxes();
        let clear = false;
        for (let i = 0; i < 6; i++) {
          clear = placeLetter(tx, ty, c.hw, c.hh, width, height, c.slot % 2 ? 1 : -1, _s, boxes);
          if (clear) break;
          // no room for it at this size
          c.fit *= 0.8;
          c.hw *= 0.8;
          c.hh *= 0.8;
          c.el.style.setProperty('--cx-fit', c.fit.toFixed(3));
        }
        if (!clear) {
          this.retire(c);
          continue;
        }
        c.x = _s[0];
        c.y = _s[1];
      }
      c.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
    }
    for (const c of this.letters) {
      if (!c.l) continue;
      c.age += dt;
      if (c.age >= c.life) {
        this.retireLetter(c);
        continue;
      }
      // a slash word is struck onto the screen where the blow was and stays there, like lettering
      // on a panel: it is placed once and does not chase its world point (nothing to jitter)
      if (Number.isNaN(c.x)) {
        const p = c.place!;
        let tx = p.screen[0] * width,
          ty = p.screen[1] * height;
        if (p.anchor && this.project(p.anchor, camera, width, height)) {
          const m = Math.min(width, height);
          tx = _s[0] + (p.offset ? p.offset[0] * m : 0);
          ty = _s[1] + (p.offset ? p.offset[1] * m : 0);
        }
        // too big to sit clear of the crosshair and the HUD in this view: it is made smaller
        const lean = p.screen[0] >= 0.5 ? 1 : -1;
        const boxes = this.boxes();
        let clear = false;
        for (let i = 0; i < 6; i++) {
          clear = placeLetter(tx, ty, c.hw, c.hh, width, height, lean, _s, boxes);
          if (clear) break;
          c.fit *= 0.8;
          this.sizeLetter(c);
        }
        if (!clear) {
          this.retireLetter(c);
          continue;
        }
        c.x = _s[0];
        c.y = _s[1];
      }
      c.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
    }
  }

  /** A world point on screen (pixels, into _s); false when it is behind the eye. */
  private project(a: [number, number, number], camera: THREE.Camera, w: number, h: number): boolean {
    const e = camera.matrixWorldInverse.elements,
      p = (camera as THREE.PerspectiveCamera).projectionMatrix.elements;
    const vx = e[0] * a[0] + e[4] * a[1] + e[8] * a[2] + e[12],
      vy = e[1] * a[0] + e[5] * a[1] + e[9] * a[2] + e[13],
      vz = e[2] * a[0] + e[6] * a[1] + e[10] * a[2] + e[14];
    if (vz > -0.5) return false;
    const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12],
      cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13],
      cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
    _s[0] = ((cx / cw) * 0.5 + 0.5) * w;
    _s[1] = (0.5 - (cy / cw) * 0.5) * h;
    return true;
  }

  /** Where a callout would sit if nothing else were on screen: its moment, else its slot. */
  private target(c: Card, camera: THREE.Camera, w: number, h: number): [number, number] {
    const ev = c.ev!;
    if (ev.anchor && this.project(ev.anchor, camera, w, h)) return [_s[0], _s[1]];
    const sx = [0.3, 0.7, 0.36, 0.64][c.slot];
    const sy = ev.category === 'speed' ? 0.32 : [0.36, 0.36, 0.3, 0.3][c.slot];
    return [sx * w, sy * h];
  }

  /** What is on screen now (tests). */
  live(): { word: string; tier: number; style: string; x: number; y: number }[] {
    return this.cards
      .filter((c) => c.ev)
      .map((c) => ({ word: c.ev!.word, tier: c.ev!.tier, style: c.ev!.style, x: c.x, y: c.y }));
  }

  /** The slash words on screen now, with the box each one covers (tests). */
  liveLetters(): {
    word: string;
    tier: number;
    form: string;
    treatment: string;
    x: number;
    y: number;
    hw: number;
    hh: number;
    rot: number;
    leaving: boolean;
  }[] {
    return this.letters
      .filter((c) => c.l)
      .map((c) => ({
        word: c.l!.word,
        tier: c.l!.tier,
        form: c.l!.form,
        treatment: c.l!.treatment,
        x: c.x,
        y: c.y,
        hw: c.hw,
        hh: c.hh,
        rot: c.rot,
        leaving: c.el.classList.contains('sx-out'),
      }));
  }

  clear() {
    for (const c of this.cards) this.retire(c);
    for (const c of this.letters) this.retireLetter(c);
    this.frame.className = 'cx-frame';
    this.frameAge = -1;
  }

  dispose() {
    this.root.remove();
    if (ComicLayer.current === this) ComicLayer.current = null;
  }
}

const _s: [number, number] = [0, 0];

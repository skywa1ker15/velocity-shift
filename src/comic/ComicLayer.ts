/**
 * Comic lettering on screen: the presentation of ComicDirector's events.
 *
 * A small pool of DOM cards over the canvas (no React re-render, no canvas redraw). Each card is a
 * hand-lettered word on an inked starburst with a halftone, positioned at the projection of the
 * moment's world point (or a screen slot for speed), clear of the crosshair, and animated by CSS
 * per treatment: `soar` rises and stretches, `streak` shoots in sideways with speed lines, `slam`
 * crashes in large and squashes, `slice` is cut in on a diagonal, `pop` bounces, `quake` stamps
 * down. Tiers scale size, lifetime and decoration; tier 4 also draws a comic-panel frame round the
 * screen for a moment.
 *
 * Comfort: Reduce Motion swaps every treatment for a plain fade with no scale, spin or slide, and
 * no panel frame; the motion-intensity setting scales overshoot and rotation. Nothing strobes and
 * nothing changes per frame at random; at most three cards are visible at once.
 */
import type * as THREE from 'three';
import type { ComicEvent } from './ComicDirector';
import './comic.css';

const LIFE = [0, 0.8, 1.05, 1.4, 1.85];
const MAX_CARDS = 3;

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
}

export interface ComicMotion {
  reduceMotion: boolean;
  /** 0..1: scales overshoot, rotation and travel. */
  intensity: number;
}

export class ComicLayer {
  readonly root: HTMLDivElement;
  private cards: Card[] = [];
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
      this.cards.push({ el, word, sub, ev: null, age: 0, life: 0, x: 0, y: 0, slot: 0, hw: 0, hh: 0 });
    }
    // straight after the canvas when given it, so the HUD (later in the page) stays on top
    if (parent instanceof HTMLCanvasElement) parent.insertAdjacentElement('afterend', this.root);
    else parent.appendChild(this.root);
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
    card.el.style.setProperty('--cx-lean', `${(card.slot % 2 ? -1 : 1) * 3 + lean}deg`);
    card.el.style.setProperty('--cx-life', `${card.life}s`);
    // long words shrink to fit: at most 60 % of the screen's width
    card.el.style.setProperty('--cx-fit', '1');
    const inner = card.el.firstElementChild as HTMLElement;
    const w = inner.offsetWidth,
      h = inner.offsetHeight,
      vw = window.innerWidth || 1280;
    const fit = w > vw * 0.6 ? (vw * 0.6) / w : 1;
    card.el.style.setProperty('--cx-fit', fit.toFixed(3));
    card.hw = (w * fit) / 2;
    card.hh = (h * fit) / 2;
    if (ev.tier === 4 && !this.motion.reduceMotion) {
      this.frame.className = 'cx-frame';
      void this.frame.offsetWidth;
      this.frame.className = `cx-frame cx-frame-on cx-${ev.hue}`;
      this.frameAge = 0;
    }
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
      const [tx, ty] = this.target(c, camera, width, height);
      // ease toward the moment's point instead of snapping with it (no jitter)
      if (Number.isNaN(c.x)) {
        c.x = tx;
        c.y = ty;
      } else {
        const k = 1 - Math.exp(-dt * 10);
        c.x += (tx - c.x) * k;
        c.y += (ty - c.y) * k;
      }
      c.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
    }
  }

  private target(c: Card, camera: THREE.Camera, w: number, h: number): [number, number] {
    const ev = c.ev!;
    const slot = (): [number, number] => {
      const sx = [0.3, 0.7, 0.36, 0.64][c.slot];
      const sy = ev.category === 'speed' ? 0.32 : [0.36, 0.36, 0.3, 0.3][c.slot];
      return [sx * w, sy * h];
    };
    if (!ev.anchor) return this.keep(c, ...slot(), w, h);
    const v = _v;
    v.x = ev.anchor[0];
    v.y = ev.anchor[1];
    v.z = ev.anchor[2];
    // into clip space by hand (no allocation per frame)
    const e = camera.matrixWorldInverse.elements,
      p = (camera as THREE.PerspectiveCamera).projectionMatrix.elements;
    const vx = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12],
      vy = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13],
      vz = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14];
    if (vz > -0.5) return this.keep(c, ...slot(), w, h); // behind the eye
    const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12],
      cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13],
      cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
    let x = ((cx / cw) * 0.5 + 0.5) * w,
      y = (0.5 - (cy / cw) * 0.5) * h;
    // off the crosshair
    const dx = x - w / 2,
      dy = y - h / 2,
      r = Math.min(w, h) * (0.16 + ev.tier * 0.025);
    const d = Math.hypot(dx, dy);
    if (d < r) {
      const k = d > 1 ? r / d : 1;
      x = w / 2 + (d > 1 ? dx * k : c.slot % 2 ? -r : r);
      y = h / 2 + (d > 1 ? dy * k : -r * 0.4);
    }
    return this.keep(c, x, y, w, h);
  }

  /** Keep the whole card on screen, below the HUD's top rows and above the hands. */
  private keep(c: Card, x: number, y: number, w: number, h: number): [number, number] {
    const mx = Math.max(w * 0.04, c.hw + 12);
    const top = h * 0.2 + c.hh,
      bottom = h * 0.78 - c.hh;
    y = top > bottom ? h * 0.45 : Math.max(top, Math.min(bottom, y));
    // the HUD's right-hand column (speed, dash, sword, flux) runs down to about 37 % of the height
    const right = y - c.hh < h * 0.37 ? w * 0.2 + c.hw : mx;
    x = mx + right > w ? Math.min(w / 2, w - right) : Math.max(mx, Math.min(w - right, x));
    return [x, y];
  }

  /** What is on screen now (tests). */
  live(): { word: string; tier: number; style: string; x: number; y: number }[] {
    return this.cards
      .filter((c) => c.ev)
      .map((c) => ({ word: c.ev!.word, tier: c.ev!.tier, style: c.ev!.style, x: c.x, y: c.y }));
  }

  clear() {
    for (const c of this.cards) this.retire(c);
    this.frame.className = 'cx-frame';
    this.frameAge = -1;
  }

  dispose() {
    this.root.remove();
  }
}

const _v = { x: 0, y: 0, z: 0 };

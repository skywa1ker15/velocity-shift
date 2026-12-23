/**
 * One picture of the run, taken while it is played, for the result image.
 *
 * The game says when something worth a picture happens and how much it is worth; the best so far is
 * kept. Taking one is a copy from the screen to a texture, straight after the frame is drawn: it
 * stays on the graphics card, so the game never waits for it. Only when the run is over is it read
 * back. There is one texture and one canvas, used again for every picture and every run.
 */
import type { WebGLRenderer } from 'three';

/** What each kind of moment is worth. Of equals the later one is kept: it is further into the run. */
export const PHOTO = { start: 1, style: 100, world: 1000, setPiece: 2000 } as const;
/** Least seconds between two pictures. */
const APART = 2.5;
/** A picture is no larger than this (px): enough for either shape of result image. */
const MAX_W = 1920,
  MAX_H = 1080;

export class RunPhoto {
  /** The last run's picture, once that run is over. */
  canvas: HTMLCanvasElement | null = null;
  worth = 0;
  private film: { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null = null;
  private wanted: { worth: number; in: number } | null = null;
  private rest = 0;

  constructor(private renderer: WebGLRenderer) {
    // (what was on the card goes with the context)
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.film = null;
      this.worth = 0;
    });
  }

  /** A new run: the last picture no longer counts. */
  reset() {
    this.worth = 0;
    this.wanted = null;
    this.rest = 0;
  }

  /** Something worth `worth` is on screen, or will be `delay` seconds from now. */
  want(worth: number, delay = 0) {
    if (worth < this.worth || (this.wanted && worth <= this.wanted.worth)) return;
    this.wanted = { worth, in: delay };
  }

  /** Straight after the frame is drawn. `clear`: the view is worth keeping (on their feet, not swallowed). */
  frame(dt: number, clear: boolean) {
    this.rest -= dt;
    const w = this.wanted;
    if (!w || (w.in -= dt) > 0) return;
    // (a moment that is over is not waited for long)
    if (clear && this.rest <= 0) this.take(w.worth);
    else if (w.in > -1.2) return;
    this.wanted = null;
  }

  /** The run is over: with nothing better, take what is on screen now; then have it ready to draw. */
  end() {
    this.wanted = null;
    if (!this.worth) this.take(PHOTO.start);
    if (this.worth) this.develop();
  }

  private take(worth: number) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const { drawingBufferWidth: sw, drawingBufferHeight: sh } = gl;
    if (gl.isContextLost() || !sw || !sh) return;
    const k = Math.min(1, MAX_W / sw, MAX_H / sh);
    const w = Math.round(sw * k),
      h = Math.round(sh * k);
    if (!this.film || this.film.w !== w || this.film.h !== h) {
      if (this.film) {
        gl.deleteFramebuffer(this.film.fb);
        gl.deleteTexture(this.film.tex);
      }
      const tex = gl.createTexture(),
        fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.film = { fb, tex, w, h };
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.film.fb);
    gl.blitFramebuffer(0, 0, sw, sh, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    this.renderer.resetState(); // (three.js keeps its own notes of what is bound)
    this.worth = worth;
    this.rest = APART;
  }

  /** From the card to the canvas. */
  private develop() {
    const f = this.film;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!f || gl.isContextLost()) return;
    const { w, h } = f;
    const from = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, from);
    this.renderer.resetState();
    const cv = (this.canvas ??= document.createElement('canvas'));
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d', { alpha: false });
    if (!c) return;
    // (the card's rows run from the bottom up)
    const to = c.createImageData(w, h);
    for (let y = 0; y < h; y++) to.data.set(from.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < to.data.length; i += 4) to.data[i] = 255;
    c.putImageData(to, 0, 0);
  }
}

/**
 * The veil a zone shift passes behind: a single still pane over the game view that eases to a
 * calm, mid-toned colour, holds while the next zone is built, and eases away. No flash, no
 * pattern, nothing that moves: only its opacity changes, and the browser animates that itself, so
 * it stays smooth while the main thread is busy building the next zone.
 */
export class ShiftVeil {
  private el: HTMLDivElement | null = null;
  /** 0 hidden … 1 covering (the target, for tests). */
  target = 0;

  private ensure(canvas: HTMLElement): HTMLDivElement {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.className = 'campaign-veil';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      opacity: '0',
      willChange: 'opacity',
    } satisfies Partial<CSSStyleDeclaration>);
    canvas.insertAdjacentElement('afterend', el);
    this.el = el;
    return el;
  }

  /** Ease to covering, in `seconds`, in a colour between the two given ones (hex numbers). */
  cover(canvas: HTMLElement, a: number, b: number, seconds: number) {
    const el = this.ensure(canvas);
    const mix = (sh: number) => Math.round((((a >> sh) & 255) + ((b >> sh) & 255)) / 2);
    el.style.background = `rgb(${mix(16)}, ${mix(8)}, ${mix(0)})`;
    el.style.transition = `opacity ${seconds}s ease-in-out`;
    // (read back so the browser starts the transition from the current value)
    void el.offsetWidth;
    el.style.opacity = '1';
    this.target = 1;
  }

  /** Ease away in `seconds`. */
  lift(seconds: number) {
    if (!this.el) return;
    this.el.style.transition = `opacity ${seconds}s ease-in-out`;
    void this.el.offsetWidth;
    this.el.style.opacity = '0';
    this.target = 0;
  }

  /** Gone at once (leaving the campaign). */
  clear() {
    if (!this.el) return;
    this.el.style.transition = 'none';
    this.el.style.opacity = '0';
    this.target = 0;
  }
}

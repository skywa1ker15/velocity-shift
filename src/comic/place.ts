/**
 * Where lettering may sit on screen (pure, so it can be tested without a browser).
 *
 * A card must stay whole on screen, below the HUD's top rows, above the hands, out of the HUD's
 * right-hand column, and clear of the crosshair: no part of it may cover the middle of the view.
 */

/** Screen bands the HUD and the hands occupy, as fractions of the view. */
export const SAFE = {
  /** Top rows (timer, call-outs) and the hands below. */
  top: 0.2,
  bottom: 0.78,
  /** The right-hand column (speed, dash, sword, flux): this wide, down to this height. */
  rightCol: 0.2,
  rightColTo: 0.37,
  /** Side margin. */
  side: 0.04,
  /** Half-size of the square round the crosshair nothing may cover, as a fraction of the smaller side. */
  centre: 0.085,
};

/**
 * Place a card of half-size (hw, hh) as near (x, y) as the rules allow. `lean` breaks ties when
 * the card sits dead centre: +1 prefers the right, -1 the left. Writes into `out` and returns
 * whether the place found obeys every rule (false: the card is too big for this view; shrink it).
 */
export function placeLetter(
  x: number,
  y: number,
  hw: number,
  hh: number,
  w: number,
  h: number,
  lean: number,
  out: [number, number],
): boolean {
  const cx = w / 2,
    cy = h / 2;
  const rc = Math.min(w, h) * SAFE.centre;
  const mx = Math.max(w * SAFE.side, hw + 12);
  const top = h * SAFE.top + hh,
    bottom = h * SAFE.bottom - hh;
  const fitsBand = top <= bottom;
  /** Into the safe area: the vertical band first (the right-hand limit depends on the height). */
  const clampY = (py: number) => (fitsBand ? Math.max(top, Math.min(bottom, py)) : h * 0.45);
  const clampX = (px: number, py: number) => {
    const right = py - hh < h * SAFE.rightColTo ? w * SAFE.rightCol + hw : mx;
    return mx + right > w ? Math.min(cx, w - right) : Math.max(mx, Math.min(w - right, px));
  };
  const covers = (px: number, py: number) => Math.abs(px - cx) < hw + rc && Math.abs(py - cy) < hh + rc;
  const by = clampY(y),
    bx = clampX(x, by);
  const ok = fitsBand && !covers(bx, by);
  if (!ok) {
    // step clear of the crosshair: beside it or above / below it, whichever is nearest and allowed
    let best = Infinity;
    const first = lean >= 0 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      let px = bx,
        py = by;
      // (a pixel past the edge of the keep-out, so rounding cannot leave it touching)
      if (i < 2) px = cx + (i === 0 ? first : -first) * (hw + rc + 1);
      else py = cy + (i === 2 ? -1 : 1) * (hh + rc + 1);
      py = clampY(py);
      px = clampX(px, py);
      if (!fitsBand || covers(px, py)) continue;
      // (the tie between the two sides goes to the one tried first)
      const d = Math.hypot(px - x, py - y) + i * 0.01;
      if (d < best) {
        best = d;
        out[0] = px;
        out[1] = py;
      }
    }
    if (best < Infinity) return true;
  }
  out[0] = bx;
  out[1] = by;
  return ok;
}

/** Does a card at (x, y) cover the crosshair's keep-out square? (tests) */
export function coversCentre(x: number, y: number, hw: number, hh: number, w: number, h: number) {
  const rc = Math.min(w, h) * SAFE.centre;
  return Math.abs(x - w / 2) < hw + rc - 0.5 && Math.abs(y - h / 2) < hh + rc - 0.5;
}

/**
 * Lay lettering along a cut: the cut's screen angle (radians, anticlockwise, +x right) folded so
 * the word still reads left to right, and limited so a steep cut leans the word without standing
 * it on end. Returns degrees, clockwise-positive as CSS rotates.
 */
export function letterAngle(theta: number, limit = 30): number {
  let d = (theta * 180) / Math.PI;
  // a direction and its opposite lay the same baseline
  d = ((((d + 90) % 180) + 180) % 180) - 90;
  d = Math.max(-limit, Math.min(limit, d));
  return -d;
}

/**
 * The Twin Fangs' camera response, as pure functions (units as in fx/feel.ts). The lightest in the
 * game: a Fangs cut moves the view about half as much as the sword's lightest swing, a connect a
 * third as much as the sword's lightest connect, and nothing of the Fangs ever holds a beat
 * (no hit-stop, no impact frame, no shake).
 */
import type { Feel } from './feel';

const none = (): Feel => ({ dutch: 0, nod: 0, fov: 0, lurch: 0, shake: 0, stop: 0, frame: 0, fringe: 0 });

/** One cut opening; `dx`, `dy` the cut's direction on screen (unit). A flurry's cuts are half that. */
export function fangSwingFeel(dx: number, dy: number, flurry: boolean): Feel {
  const k = flurry ? 0.5 : 1;
  const f = none();
  f.dutch = -dx * 0.05 * k;
  f.nod = dy * 0.006 * k;
  return f;
}
/** A cut connecting (once per cut, however many things it passes through). */
export function fangHitFeel(): Feel {
  const f = none();
  f.nod = -0.02;
  f.fov = -9;
  return f;
}
/** Crossfall launching: a breath of the lens and a small shove forward. */
export function crossFeel(): Feel {
  const f = none();
  f.fov = 16;
  f.lurch = 0.25;
  return f;
}
/** The X-cut landing. */
export function xCutFeel(): Feel {
  const f = none();
  f.nod = -0.03;
  f.fov = -14;
  return f;
}
/** A blade turned aside: the view knocks the other way, a little. `dx` the blade's sideways travel. */
export function glanceFeel(dx: number): Feel {
  const f = none();
  f.dutch = dx > 0 ? 0.08 : -0.08;
  f.nod = 0.012;
  f.fov = -6;
  return f;
}

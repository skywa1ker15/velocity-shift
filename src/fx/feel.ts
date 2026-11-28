/**
 * Camera and screen response to attacks: the numbers, as pure functions.
 *
 * Restraint is the rule. A light attack barely moves the view; a heavy one tips the horizon along
 * the cut, punches the lens and, when it connects, holds a beat; a special adds a brief colour
 * fringe. There is no constant shake: every value here is a single impulse on a spring that
 * settles in a fraction of a second, and the comfort settings scale or remove all of it downstream
 * (`CameraFx`, `MotionProfile`).
 *
 * Units are those of `CameraRig.kick`: dutch ~1 is a dash's tilt, nod ~0.1 a landing's nod,
 * fov ~100 a strong punch (negative squeezes), lurch ~1 a dash's shove.
 */
import type { Strength, TargetRole } from '../core/presentation';

export interface Feel {
  /** Horizon tilt along the cut (signed) and vertical nod (signed: negative dips). */
  dutch: number;
  nod: number;
  /** Lens punch (positive opens, negative squeezes) and forward shove. */
  fov: number;
  lurch: number;
  /** Trauma added to the shake (0 = none; it decays on its own). */
  shake: number;
  /** Hit-stop seconds and impact-frame strength (0 = none). */
  stop: number;
  frame: number;
  /** Colour-fringe pulse 0..1 (specials only). */
  fringe: number;
}

const none = (): Feel => ({ dutch: 0, nod: 0, fov: 0, lurch: 0, shake: 0, stop: 0, frame: 0, fringe: 0 });

/** Per strength: tilt, nod, lens punch, shove and fringe as the blade starts to cut. */
const SWING = [
  null,
  { dutch: 0.1, nod: 0.012, fov: 0, lurch: 0, fringe: 0 },
  { dutch: 0.36, nod: 0.04, fov: 18, lurch: 0.3, fringe: 0 },
  { dutch: 0.52, nod: 0.055, fov: 34, lurch: 0.5, fringe: 0.4 },
] as const;

/**
 * The swing itself, as the cutting window opens. `dx`, `dy` is the cut's direction on screen
 * (unit vector, +x right, +y up): the horizon tips with a sideways cut, the view nods with a
 * vertical one.
 */
export function swingFeel(strength: Strength, dx: number, dy: number): Feel {
  const s = SWING[strength];
  const f = none();
  f.dutch = -dx * s.dutch;
  f.nod = dy * s.nod;
  f.fov = s.fov;
  f.lurch = s.lurch;
  f.fringe = s.fringe;
  return f;
}

export interface HitInfo {
  strength: Strength;
  role: TargetRole;
  by: 'sword' | 'body' | 'chain';
  /** The blow's power 0..1 (the slash's weight). */
  power: number;
  /** The cut's direction on screen (unit vector). */
  dx: number;
  dy: number;
}

/**
 * A blow landing. Chain reactions never move the camera; a body smash gives a small knock; a
 * blade connecting squeezes the lens and nods, and from heavy up it tips the view along the cut,
 * shakes once and holds a beat. Guardians answer a little harder than props.
 */
export function hitFeel(h: HitInfo): Feel {
  const f = none();
  if (h.by === 'chain') return f;
  if (h.by === 'body') {
    // running through things happens all the time at speed: the view barely notes a prop
    const heavy = h.role === 'structure';
    f.nod = heavy ? -0.04 : -0.018;
    f.fov = heavy ? -16 : -7;
    f.shake = heavy ? 0.14 : 0;
    return f;
  }
  const p = Math.min(1, Math.max(0, h.power));
  const role = h.role === 'guardian' ? 1.2 : h.role === 'structure' ? 1.1 : 1;
  if (h.strength === 1) {
    f.nod = -(0.045 + p * 0.05) * role;
    f.fov = -(20 + p * 26) * role;
    return f;
  }
  const heavy = h.strength === 2;
  f.nod = -(heavy ? 0.085 + p * 0.07 : 0.12) * role;
  f.fov = -(heavy ? 46 + p * 40 : 82) * role;
  f.dutch = -h.dx * (heavy ? 0.34 : 0.5);
  f.lurch = heavy ? 0.35 : 0.55;
  f.shake = (heavy ? 0.12 : 0.2) * role;
  f.stop = heavy ? 0.05 : 0.065;
  f.frame = heavy ? (h.role === 'guardian' ? 0.4 : 0) : 0.55;
  f.fringe = heavy ? 0 : 0.75;
  return f;
}

/** One number for "how hard does this read" (tests, tuning): bigger is stronger. */
export function feelWeight(f: Feel) {
  return (
    Math.abs(f.dutch) * 1.2 +
    Math.abs(f.nod) * 8 +
    Math.abs(f.fov) / 60 +
    f.lurch * 0.6 +
    f.shake * 3 +
    f.stop * 12 +
    f.frame * 0.8 +
    f.fringe * 0.6
  );
}

/**
 * Where the Fangs are in first person, for the body that poses them and the effects drawn along
 * them (shared so the trail lies exactly where the blade goes).
 *
 * Camera space (+x right, +y up, -z forward). The blade's direction comes from the simulation
 * (`fangDir` in combat/weapons/fangs.ts); the hilt rides an arc in front of the chest on that
 * hand's side, out and forward as the blade swings across, so a cut never passes through the eye.
 */
import type * as THREE from 'three';

/** Hilt of a fang mid-stroke, for blade direction `b` of the `hand` (1 right, -1 left). */
export function fangHilt(hand: 1 | -1, b: readonly [number, number, number], out: THREE.Vector3) {
  return out.set(
    hand * 0.12 + b[0] * 0.14,
    -0.25 + b[1] * 0.1,
    -0.37 + b[2] * 0.1 - Math.max(0, b[1]) * 0.05,
  );
}

/** Where a carried fang's hilt rests (before the run's sway and bob): low at its side of the view. */
export function fangRest(hand: 1 | -1, out: THREE.Vector3) {
  return out.set(hand * 0.25, -0.31, -0.4);
}

/** Blade length the effects use for a fang's tip (m, along the blade from the hilt). */
export const FANG_TIP = 0.43;

/**
 * Where the blade is, for effects that hang off it (the aura, a form's flourish).
 *
 * The character layer provides the true line (`CharacterView.bladeLine`). Until it is attached,
 * this module rebuilds the line from the pose the slash trail already uses: the sword's attack
 * clock through `bladeDir`, the hilt on the swing arc (`swingHilt`), and the carried guard between
 * swings. It is an approximation of what `character/Body.ts` draws (no sway, no arm spring), good
 * enough to hang an aura on.
 */
import * as THREE from 'three';
import {
  bladeDir,
  drawDir,
  readyDir,
  SLASHES,
  SwordPhase,
  windupOf,
  DRAW_TIME,
  SHEATHE_TIME,
} from '../gameplay/Sword';
import type { Sword } from '../gameplay/Sword';
import type { CharacterView } from '../core/presentation';
import { swingHilt } from './SlashFx';

/** Blade length and the reach of the grip below it (metres), as the sword model is built. */
const BLADE = 0.82;
/** The hands camera's field of view (degrees): effects in the world are scaled to line up with it. */
const VIEW_FOV = 68;
const DEG = Math.PI / 180;

const _b: [number, number, number] = [0, 0, 0];
const _hilt = new THREE.Vector3();
const _swing = new THREE.Vector3();
const _dir = new THREE.Vector3();
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Camera-space blade line from the sword's state. Returns false while it is on the back.
 * `base` is the guard end, `tip` the point.
 */
export function poseBladeLine(sw: Sword, base: THREE.Vector3, tip: THREE.Vector3): boolean {
  let w = 0;
  switch (sw.phase) {
    case SwordPhase.Sheathed:
      return false;
    case SwordPhase.Drawing:
    case SwordPhase.Sheathing: {
      const k = clamp01(sw.phase === SwordPhase.Drawing ? sw.t / DRAW_TIME : 1 - sw.t / SHEATHE_TIME);
      if (k < 0.5) return false;
      drawDir(clamp01((k - 0.25) / 0.75), _b);
      break;
    }
    case SwordPhase.Ready: {
      const r = readyDir();
      _b[0] = r[0];
      _b[1] = r[1];
      _b[2] = r[2];
      break;
    }
    default: {
      const p = sw.pose,
        sl = SLASHES[p.kind],
        wu = windupOf(p);
      bladeDir(p, sw.t, _b);
      const tr = sw.t - wu - sl.active;
      w = sw.t < wu ? clamp01(sw.t / (wu * 0.8)) : tr < 0 ? 1 : 1 - clamp01(tr / (sl.recover * 0.7));
    }
  }
  // the hilt: resting low at the right, or carried on the swing's arc
  _hilt.set(0.27, -0.3, -0.37);
  swingHilt(_b, _swing);
  _hilt.lerp(_swing, w);
  _dir.set(_b[0], _b[1], _b[2]).normalize();
  base.copy(_hilt);
  tip.copy(_hilt).addScaledVector(_dir, BLADE);
  return true;
}

/** A blade line in two spaces: the hands camera's (the aura is drawn there) and the world (particles). */
export interface BladeLines {
  viewBase: THREE.Vector3;
  viewTip: THREE.Vector3;
  base: THREE.Vector3;
  tip: THREE.Vector3;
}

export const makeBladeLines = (): BladeLines => ({
  viewBase: new THREE.Vector3(),
  viewTip: new THREE.Vector3(),
  base: new THREE.Vector3(),
  tip: new THREE.Vector3(),
});

/** Clip a camera-space segment to z <= near (in front of the eye). False if nothing is left. */
function clipNear(a: THREE.Vector3, b: THREE.Vector3, near: number) {
  if (a.z > near && b.z > near) return false;
  if (b.z > near) b.lerpVectors(a, b, (near - a.z) / (b.z - a.z));
  else if (a.z > near) a.lerpVectors(b, a, (near - b.z) / (a.z - b.z));
  return true;
}

/**
 * The blade line this frame, in the hands camera's space and in the world. The character layer's
 * when it is attached (its view-space line if it offers one, else its world line carried back
 * through the main camera); otherwise the pose fallback. The world line is scaled so that it
 * lines up on screen with the sword, which is drawn by a camera of its own, and is kept in front
 * of the eye. Returns false while there is no blade to show.
 */
export function bladeLines(
  character: CharacterView | null,
  sword: Sword | null,
  camera: THREE.PerspectiveCamera,
  out: BladeLines,
): boolean {
  if (character) {
    if (character.bladeLineView) {
      if (!character.bladeLineView(out.viewBase, out.viewTip)) return false;
      if (!clipNear(out.viewBase, out.viewTip, -0.2)) return false;
      return character.bladeLine(out.base, out.tip);
    }
    if (!character.bladeLine(out.base, out.tip)) return false;
    // back into the hands camera's space: the world line was scaled across the view to line up
    // under the main camera, so that scale is taken out again (with the hands camera's nominal
    // field of view: a few per cent off when that camera breathes; bladeLineView avoids it)
    const k = Math.tan((camera.fov * DEG) / 2) / Math.tan((VIEW_FOV * DEG) / 2);
    out.viewBase.copy(out.base).applyMatrix4(camera.matrixWorldInverse);
    out.viewTip.copy(out.tip).applyMatrix4(camera.matrixWorldInverse);
    out.viewBase.x /= k;
    out.viewBase.y /= k;
    out.viewTip.x /= k;
    out.viewTip.y /= k;
    return clipNear(out.viewBase, out.viewTip, -0.2);
  }
  if (!sword || !poseBladeLine(sword, out.viewBase, out.viewTip)) return false;
  // (the carried blade passes beside the head: what is closer than this would fill the view)
  if (!clipNear(out.viewBase, out.viewTip, -0.2)) return false;
  // into the world: clipped a little further out (the main camera's near plane), and scaled
  // across the view so that it lands where the sword is seen
  out.base.copy(out.viewBase);
  out.tip.copy(out.viewTip);
  if (!clipNear(out.base, out.tip, -0.12)) return false;
  const k = Math.tan((camera.fov * DEG) / 2) / Math.tan((VIEW_FOV * DEG) / 2);
  out.base.x *= k;
  out.base.y *= k;
  out.tip.x *= k;
  out.tip.y *= k;
  out.base.applyMatrix4(camera.matrixWorld);
  out.tip.applyMatrix4(camera.matrixWorld);
  return true;
}

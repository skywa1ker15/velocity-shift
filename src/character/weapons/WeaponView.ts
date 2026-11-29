/**
 * THE WEAPON VIEW PATTERN: how a weapon appears in the runner's hands.
 *
 * The first-person body (`character/Body.ts`) owns the arms, the legs, the shoulders and torso
 * springs and the two-bone IK. It knows nothing about any weapon. Each weapon supplies one
 * `WeaponView` (first person) and one `RunnerSet` (third person, on the full figure), registered
 * by id. A new weapon is: a view file in this folder, a model file, a set on the runner, and one
 * line each in `Body` (`views`) and `Runner` (`sets`). Nothing else in the body changes.
 *
 * WHAT A VIEW SUPPLIES
 *  1. Its first-person model (`group`, parented by the body to the arms' root, camera space) and
 *     its carry pose: where each hand holds it between attacks, following the run through the
 *     `BodyFrame` (stride, look lag, rise and fall, slide, landing, breathing).
 *  2. Its attack animation, read from the weapon's own simulation state (never from input), so
 *     what you see is what the simulation does: blade directions come from the weapon's pure
 *     stroke functions, as the sword's come from `bladeDir`. The view writes, per frame:
 *      - for each hand it holds, a `Grip`: the wrist target and the hand's orientation, curl, and
 *        how stiff and damped its spring is (anticipation, the cut, follow-through and settle are
 *        expressed by moving the targets and softening the spring);
 *      - for each hand it does not hold, an optional `overlay` on the run's pose (the sword's off
 *        hand guards, then whips out of the blade's way);
 *      - the shoulders and torso: one call to `BodyFrame.torso` with a turn, a shift and a spring.
 *  3. Its draw / stow transition. `pose` takes the switch: `away` 0 is in hand, 1 put away. The
 *     weapon rack's quarter-second switch is played as the old weapon's stow (away 0 → 1 over the
 *     first half) and the new weapon's draw (1 → 0 over the second half). The rack never switches
 *     in the middle of an attack, so a view never has to cut a swing short.
 *  4. Its third-person set on the runner (`RunnerSet`, see Runner.ts): the models on the figure's
 *     forearms and where they ride when put away, and the acted pose of an attack laid over the
 *     run cycle, so the ghost and the menu figure match what is held.
 *
 * RULES. Presentation only: read the simulation, never write it. No allocation per frame; pool
 * vectors. Comfort: scale acted motion by `motion.intensity` and sway by `motion.armSway`, as the
 * sword does. Exactly one view drives the torso each frame (the body picks it). Budget per weapon in
 * first person: about 9,000 triangles for arms and weapon together, and at most two draw calls
 * more than the sword.
 */
import type * as THREE from 'three';
import type { WeaponId } from '../../campaign/contract';
import type { MotionProfile } from '../../settings/settings';

/** What a view may read of the body this frame (camera space, +x right, +y up, -z forward). */
export interface BodyFrame {
  /** Seconds the body has run, the stride's phase (radians) and speed / 11 m/s (0..1.4). */
  readonly t: number;
  readonly phase: number;
  readonly sp: number;
  /** Look lag (the hands trail a fast turn), sideways speed -1..1. */
  readonly sway: { readonly x: number; readonly y: number };
  readonly lateral: number;
  /** 0..1: rising, falling, breathing offset (m), share of the pose that is slide / run / idle. */
  readonly rise: number;
  readonly fall: number;
  readonly breathe: number;
  readonly slide: number;
  readonly run: number;
  readonly idle: number;
  /** 0..1 how deep in a landing the body is (grounded only), and the stride's push / brake. */
  readonly land: number;
  readonly accel: number;
  readonly motion: MotionProfile;
  /**
   * Drive the shoulders and torso this frame: spring targets for the turn (pitch, yaw, roll in
   * radians) and the shift (m), with the spring's stiffness and damping ratio. Call it once from
   * `pose`. Afterwards `turnInv` (the inverse of the turn) and `pushed` (the sprung shift) say how
   * to carry a target given in the eye's frame into the turned body's.
   */
  torso(twist: THREE.Vector3, push: THREE.Vector3, k: number, ratio: number, dt: number): void;
  readonly turnInv: THREE.Quaternion;
  readonly pushed: THREE.Vector3;
}

/** One hand as the weapon holds it. */
export interface Grip {
  /** The weapon holds this hand this frame (otherwise it follows the run). */
  held: boolean;
  /** Wrist target in the turned body's frame, and the hand's orientation. */
  readonly wrist: THREE.Vector3;
  readonly q: THREE.Quaternion;
  curl: number;
  pole: number;
  /** Spring stiffness, and damping as a multiple of its square root (below ~2 it overshoots). */
  stiff: number;
  damp: number;
}

/** The pose channels of a free hand a view may lay an overlay on. */
export interface ArmChannels {
  tRoll: number;
  tBend: number;
  tCurl: number;
  tSplay: number;
  tPole: number;
}

/** A weapon switch as one view sees it: `away` 0 in hand .. 1 put away, and which way it is going. */
export interface Stow {
  away: number;
  drawing: boolean;
}

export interface WeaponView {
  readonly id: WeaponId;
  /** The first-person model (parented to the arms' root by the body). */
  readonly group: THREE.Object3D;
  /** The right hand (index 0) and the left (index 1). */
  readonly grips: readonly [Grip, Grip];
  /** Something of it is on show this frame. */
  readonly shown: boolean;
  /**
   * Pose this frame (see the file header). `stow` is null when no switch involves this view.
   * Calls `f.torso` once. Returns false when it holds nothing and shows nothing.
   */
  pose(dt: number, f: BodyFrame, stow: Stow | null): boolean;
  /** A free hand while this view is active: change its target and channels; returns the stiffness. */
  overlay?(side: 1 | -1, target: THREE.Vector3, ch: ArmChannels, stiff: number): number;
  /** After the IK: put the model on a hand it holds (the sprung hand bone, camera space). */
  place(side: 1 | -1, hand: THREE.Object3D): void;
  /** Not the active view this frame: hide it and let it rest. */
  hide(): void;
  setAccent(hex: number): void;
  setGlow(k: number): void;
  setMotion(m: MotionProfile): void;
  dispose(): void;
}

/** What a weapon's set on the full-figure runner is given each frame (see Runner.ts). */
export interface RunnerLimbs {
  /** Upper and lower arm of the right (index 0) and left (index 1) arm. */
  readonly arms: readonly { readonly upper: THREE.Object3D; readonly lower: THREE.Object3D }[];
  /** 0..1 how upright the figure is (0 in a slide). */
  readonly up: number;
}

/** A weapon on the third-person runner. */
export interface RunnerSet {
  readonly id: WeaponId;
  /** Show or hide its models (held in the hands). */
  show(on: boolean): void;
  /**
   * Ease the acted pose toward this frame's state and lay it over the run. Returns the chest's
   * turn and crunch to add (radians).
   */
  apply(dt: number, limbs: RunnerLimbs): { turn: number; crunch: number };
  setAccent(hex: number): void;
  dispose(): void;
}

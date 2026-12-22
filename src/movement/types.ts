import type { Quat, V3 } from '../core/math';

/** One simulation tick of player input. Deterministic: the same stream always gives the same run. */
export interface InputFrame {
  moveX: number; // strafe  -1..1 (right positive)
  moveZ: number; // forward -1..1 (forward positive)
  yaw: number; // radians, 0 looks toward -Z, positive turns left
  pitch: number; // radians, positive looks up
  jumpHeld: boolean;
  jumpPressed: boolean;
  /** Run at full pace (always on for players; the autopilot sets it too). */
  sprint: boolean;
  /** Sprint: the stamina-limited burst above full pace (the sprint key). */
  burst: boolean;
  slideHeld: boolean;
  slidePressed: boolean;
  dashPressed: boolean;
  /** Sword: attack (draws it first if needed) and draw / sheathe. */
  attackPressed: boolean;
  swordPressed: boolean;
  /** Evolve: Surge (Timeslip). Ignored by the base simulation. */
  surgePressed: boolean;
}

export const emptyInput = (): InputFrame => ({
  moveX: 0,
  moveZ: 0,
  yaw: 0,
  pitch: 0,
  jumpHeld: false,
  jumpPressed: false,
  sprint: false,
  burst: false,
  slideHeld: false,
  slidePressed: false,
  dashPressed: false,
  attackPressed: false,
  swordPressed: false,
  surgePressed: false,
});

export const enum MoveState {
  Idle,
  Run,
  Sprint,
  Slide,
  Air,
  Dash,
  WallRun,
  Vault,
  Dead,
  /** Carried along a grind rail / by a swinging bar (see `Carrier`). */
  Rail,
  Swing,
}

export const moveStateNames = [
  'Idle',
  'Run',
  'Sprint',
  'Slide',
  'Air',
  'Dash',
  'WallRun',
  'Vault',
  'Dead',
  'Rail',
  'Swing',
] as const;

/**
 * Something that carries the runner for a while (a grind rail, a swinging bar). While it holds them
 * it alone moves them: it writes the player's position and velocity each tick, and gives them back
 * by launching or flinging them.
 */
export interface Carrier {
  /** The movement state shown while it holds the runner. */
  readonly hold: MoveState.Rail | MoveState.Swing;
  /** One tick. `jump`: a jump was asked for; (wx, wz): the way the runner is steering (world). */
  carry(jump: boolean, wx: number, wz: number, dt: number): void;
}

export interface MoveResult {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
  /** True when something other than walkable ground blocked the move. */
  hitWall: boolean;
  hitCeiling: boolean;
  /** Collider id of the surface stood on (or -1). */
  groundId: number;
  /** Ground normal (0,1,0 when unknown). */
  gnx: number;
  gny: number;
  gnz: number;
  wallNx: number;
  wallNy: number;
  wallNz: number;
}

export interface RayHit {
  dist: number;
  nx: number;
  ny: number;
  nz: number;
  id: number;
  wallrun: boolean;
}

/**
 * Everything the movement controller needs from the world. Implemented by PhysicsWorld.
 * Keeping this narrow is what makes movement independent of levels and rendering.
 */
export interface CollisionWorld {
  /** Collide-and-slide the capsule whose feet are at `feet` by `delta`. */
  move(feet: V3, height: number, dx: number, dy: number, dz: number, snap: boolean, out: MoveResult): void;
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    max: number,
    out: RayHit,
  ): boolean;
  /** Can a capsule of this height stand with its feet at this position without overlapping anything? */
  canFit(x: number, y: number, z: number, height: number): boolean;
  /** How far the surface `id` moved this tick at world point p (moving platforms). */
  surfaceDelta(id: number, p: V3, out: V3): void;
  /**
   * Is a solid overlapping the capsule? 0 = no, 1 = yes, 2 = yes and it is moving into the player:
   * `out` then holds the shove for this tick. Staying overlapped means being crushed.
   * 3 (gravity frames only) = overlapping static geometry; `out` is the push back out.
   */
  overlapPush(feet: V3, height: number, out: V3): number;
  /** Gravity frame for the queries that follow (null = world). Optional: tests may use a plain world. */
  setFrame?(q: Quat | null): void;
}

export interface MoveEvents {
  jump: { fromSlide: boolean };
  doubleJump: Record<string, never>;
  dash: { air: boolean };
  dashEnd: Record<string, never>;
  land: { speed: number; slide: boolean };
  /** A timed landing roll (follows `land`); `speed` is the fall it absorbed. */
  roll: { speed: number };
  slideStart: { boosted: boolean };
  slideEnd: Record<string, never>;
  wallRunStart: { side: 1 | -1 };
  wallRunEnd: Record<string, never>;
  wallJump: { side: 1 | -1 };
  vault: { height: number };
  footstep: { wall: boolean; speed: number };
  bump: { speed: number };
  crushed: Record<string, never>;
  sprintStart: Record<string, never>;
  sprintEnd: Record<string, never>;
  /** Stamina ran out: sprint is locked out until it recovers to `staminaRestart`. */
  staminaEmpty: Record<string, never>;
  staminaBack: Record<string, never>;
}

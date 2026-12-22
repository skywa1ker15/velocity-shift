/**
 * Every tunable movement value lives here (metres, seconds, radians).
 * The dev tuning panel edits this object live; nothing in the controller is hard-coded.
 * See docs/MOVEMENT.md for the reasoning behind each value.
 */
export const movementConfig = {
  // Body
  radius: 0.35,
  standHeight: 1.8,
  slideHeight: 0.9,
  eyeOffset: 0.16, // eyes sit this far below the top of the capsule

  // Ground
  runSpeed: 7,
  sprintSpeed: 11,
  crouchSpeed: 3.5,
  runAccel: 60, // to run speed
  sprintAccel: 7, // run → sprint ramp (~0.6 s)
  groundSteer: 70, // how fast velocity re-aims toward input (m/s²)
  groundDecel: 48, // stop from run in ~0.15 s
  overspeedDecay: 4, // m/s² lost while above top speed on the ground (momentum is kept briefly)
  stepHeight: 0.35,
  maxSlopeDeg: 50,
  snapDistance: 0.3,

  // Sprint (hold the sprint key): a burst above the normal full pace that draws stamina. No gap
  // anywhere needs it; it is speed and route choice only.
  sprintBoost: 3, // m/s above sprintSpeed while sprinting
  staminaMax: 100,
  staminaDrain: 20, // per second while sprinting (a full bar lasts 5 s)
  staminaRegen: 18, // per second once you stop (about 5.5 s from empty to full)
  staminaDelay: 0.7, // s after letting go before it refills
  staminaRestart: 30, // run dry and sprint is locked out until the bar is back to this
  staminaLow: 25, // below this the bar warns

  // Air
  gravity: 28,
  fallMultiplier: 1.6,
  terminalVelocity: 55,
  jumpVelocity: 9,
  jumpCutMultiplier: 0.5,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  airAccel: 14,
  airWishSpeed: 7,
  airBrake: 30, // m/s² shed by pulling back against the motion in the air, down to run speed only
  doubleJumpVelocity: 8.5,
  doubleJumpRedirect: 0.6,

  // Slide
  slideMinEnterSpeed: 4.5,
  slideExitSpeed: 3,
  slidePushOff: 6, // m/s: a slide from a standstill, only under something low right in front
  slideBoost: 2.5,
  slideBoostCooldown: 0.8,
  slideFriction: 8.6,
  slideSlopeGain: 1.4,
  slideSteer: 1.4, // rad/s

  // Roll: slide pressed just before a hard landing turns the fall into pace
  rollWindow: 0.22, // s before touchdown
  rollMinImpact: 14, // m/s of fall (a double jump or a drop; a plain hop lands at about 11)
  rollGain: 0.14, // m/s of pace per m/s of fall
  rollMaxGain: 3,
  rollSpeedCap: 17, // it never lifts the runner past this

  // Dash
  dashSpeed: 26,
  dashDuration: 0.15,
  dashExitSpeed: 13,
  dashCharges: 2,
  dashRecharge: 1.2,
  dashMinInterval: 0.3,
  dashMaxPitchDeg: 25,

  // Wall-run
  wallMinSpeed: 5.5,
  wallRunSpeedFloor: 9,
  wallCheckDistance: 0.6,
  wallMaxAngleDeg: 60,
  wallDurationBase: 0.8,
  wallDurationPerSpeed: 0.06,
  wallDurationMax: 2.0,
  wallGravityScale: 0.55,
  wallStartLift: 2.6,
  wallDashBonus: 1.5,
  wallMinGroundClearance: 0.6,
  wallJumpOut: 7,
  wallJumpUp: 8.5,
  wallCoyote: 0.14,
  wallRunGain: 0, // Evolve (Wall Sprint): m/s² gained along a wall-run; 0 keeps the original decay

  // Vault
  vaultMinHeight: 0.4,
  vaultMaxHeight: 1.3,
  vaultMinSpeed: 4,
  vaultDuration: 0.25,
  vaultSpeedKeep: 0.95,
  vaultReach: 0.55,

  // Limits
  softSpeedCap: 35,
  softCapDrag: 1.5,
};

export type MovementConfig = typeof movementConfig;
export const defaultMovementConfig: MovementConfig = { ...movementConfig };

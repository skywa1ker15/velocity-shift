/**
 * The plug-in points of the combat simulation: what an enemy kind is, what an attack is, and what
 * a blow is. A new enemy type is one file that exports an `EnemyKindDef` and registers it
 * (combat/kinds/index.ts); the framework (combat/Combat.ts) runs everything they share.
 */
import type { AttackReach, EnemyKind, WeaponId } from '../campaign/contract';
import type { CombatSim } from './Combat';
import type { TokenKind } from './config';
import type { Enemy } from './Enemy';

/** Something striking an enemy: a weapon, the environment, or the runner's body. */
export interface Blow {
  by: WeaponId | 'env' | 'body';
  damage: number;
  /** Heavy blows stagger harder, knock back, and get through a raised guard. */
  heavy: boolean;
  /** Ignores a raised guard altogether (blasts, falling objects). */
  pierce: boolean;
  /** Points taken off a guard this blow lands on. -1: the default (1 when heavy, 0 when light). */
  guardDamage: number;
  /** Where it came from (world), and its travel direction (for the view; may be zero). */
  fx: number;
  fy: number;
  fz: number;
  dx: number;
  dy: number;
  dz: number;
  /** Extra knockback (m/s before the kind's mass). */
  knock: number;
  /** Which of the enemy's hit zones was struck (0: the body). */
  zone: number;
}

export const newBlow = (): Blow => ({
  by: 'edge',
  damage: 1,
  heavy: false,
  pierce: false,
  guardDamage: -1,
  fx: 0,
  fy: 0,
  fz: 0,
  dx: 0,
  dy: 0,
  dz: 0,
  knock: 0,
  zone: 0,
});

/** How a blow resolved. The object is reused: read it before the next strike. */
export interface BlowResult {
  /** It reached a living enemy. */
  hit: boolean;
  damage: number;
  /** A raised guard stopped it. */
  blocked: boolean;
  staggered: boolean;
  guardBroke: boolean;
  killed: boolean;
}

/** One attack of an enemy kind. Times are for standard difficulty. */
export interface AttackDef {
  id: string;
  /** Which fairness token it needs ('none': telegraphed moves that cannot hurt). */
  token: TokenKind | 'none';
  /** Wind-up in seconds (difficulty scales it; never below MIN_TELL). */
  tell: number;
  /** Fraction of the wind-up during which it still turns to follow the runner; then the aim is locked. */
  track: number;
  /** Delivery and recovery, in seconds. */
  active: number;
  recover: number;
  /** Pause before this enemy attacks again (difficulty scales it). */
  cooldown: number;
  /** A heavy hit (two pips on standard). */
  heavy: boolean;
  /** Melee delivery: forward speed during the active phase, reach beyond the two bodies, half-angle. */
  dash: number;
  reach: number;
  arc: number;
  /** How high it reaches above the enemy's feet: a runner whose feet are above this is cleared. */
  high: number;
  /** During delivery, how fast (rad/s, before difficulty) it still turns toward the runner. */
  home?: number;
  /** Turn rate during the wind-up's tracking, as a multiple of the kind's own (default 1). */
  turnBoost?: number;
  /** Knockback given to the runner (m/s) and lift (m/s up; 0 keeps them on the ground). */
  knock: number;
  lift: number;
  /** No built-in melee check: delivery is entirely `release` / `during` (shots, rings, beams). */
  custom?: boolean;
  /** The ground it covers, for presentation, when the melee numbers do not say (custom attacks). */
  shape?: AttackReach;
  /** Called when the active phase begins, and on each of its ticks. */
  release?(e: Enemy, w: CombatSim): void;
  during?(e: Enemy, w: CombatSim, dt: number): void;
}

/** A sphere of an enemy a weapon can strike. Zone 0 is the body; bosses add more (seals, cores). */
export interface HitZone {
  x: number;
  y: number;
  z: number;
  r: number;
  /** Offset from the enemy's feet in its own frame (right, up, forward). */
  ox: number;
  oy: number;
  oz: number;
  tag: string;
  /** Slot in the combat simulation's target list. */
  slot: number;
}

export interface GuardDef {
  /** Guard points: heavy blows on a raised guard take one each; at zero it breaks for good. */
  points: number;
  /** Half-angle of the protected arc in front (radians). */
  arc: number;
  /** Stagger when it breaks (seconds). */
  breakStagger: number;
  /** A raised guard is an obstacle: the runner walking into it is pushed back (not while sliding). */
  shove: boolean;
}

/** An enemy type. */
export interface EnemyKindDef {
  kind: EnemyKind;
  health: number;
  eliteHealth: number;
  /** Body: radius and height (metres); the body hit zone's height and radius. */
  radius: number;
  height: number;
  hitY: number;
  hitR: number;
  /** 'ground': walks the fight's floors. 'air': steers freely inside the fight's air box. */
  mover: 'ground' | 'air';
  /** Speeds (m/s), acceleration (m/s²) and turn rate (rad/s). */
  walk: number;
  run: number;
  accel: number;
  turn: number;
  /** Senses: sight range and half-angle of the cone, hearing radius. */
  sight: number;
  fov: number;
  hearing: number;
  /** Seconds between noticing the runner and acting; and to wake from a statue; and to arrive in a wave. */
  alertTime: number;
  wakeTime: number;
  spawnTime: number;
  /** Poise: impact (light 1, heavy 2) that staggers it; stagger lengths; knockback divisor. */
  poise: number;
  staggerTime: number;
  heavyStagger: number;
  mass: number;
  guard?: GuardDef;
  attacks: Record<string, AttackDef>;
  /**
   * Decide what to do this tick while engaged and free to act (phases 'pursue' and 'circle'):
   * set a wish velocity, turn, change between the two phases, or take a token and begin an attack.
   */
  think(e: Enemy, w: CombatSim, dt: number): void;
  /** After an attack's delivery: the id of an attack to chain into at once, or '' to recover. */
  after?(e: Enemy, w: CombatSim, a: AttackDef): string;
  /** Change how a blow resolves (set `r.damage`, `r.blocked`) before it is applied. */
  resolve?(e: Enemy, b: Blow, r: BlowResult, w: CombatSim): void;
  /** Is the guard raised right now? Default: while aware and not recovering or staggered. */
  guardUp?(e: Enemy): boolean;
  /** Once, when it appears (extra hit zones, boss stage from the fight's memory). */
  onSpawn?(e: Enemy, w: CombatSim): void;
  /** Every tick while alive, after the framework's own update (boss scripts, stage changes). */
  onTick?(e: Enemy, w: CombatSim, dt: number): void;
  // bosses: optional. True while this enemy is not something to fight (Sable running her chase
  // line, a boss in a scripted moment): an autopilot follows its route instead of engaging.
  passive?(e: Enemy, w: CombatSim): boolean;
}

const REACH = new WeakMap<AttackDef, AttackReach>();
/** The runner's body radius, as the melee check counts it. */
const RUNNER_R = 0.35;

/**
 * The ground an attack covers, measured from the enemy's position along its facing, from the
 * same numbers the melee check uses (combat/Combat.ts `meleeReaches`): a rush that travels at
 * least two metres is a lane as long as the travel plus the reach (and as wide as the two bodies
 * plus the reach), anything shorter is an arc of the attack's own angle. A custom attack gives its
 * `shape`. Cached: the same object every time for one attack.
 */
export function reachOfAttack(def: EnemyKindDef, a: AttackDef): AttackReach {
  let r = REACH.get(a);
  if (r) return r;
  const travel = a.dash * a.active;
  const far = def.radius + RUNNER_R + a.reach;
  r =
    a.shape ??
    (travel >= 2
      ? { shape: 'lane', range: travel + far, width: 2 * (def.radius + a.reach) + RUNNER_R }
      : { shape: 'arc', range: travel + far, width: 2 * a.arc });
  REACH.set(a, r);
  return r;
}

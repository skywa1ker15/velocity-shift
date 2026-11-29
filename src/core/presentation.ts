/**
 * The presentation contract: how the simulation's events reach the character, world-destruction
 * and effects layers, and what those layers may ask of each other.
 *
 * Owner: the integrator. Additive changes only. `app/Game.ts` translates simulation events into
 * `PresentationEvents` once; each layer subscribes from its own module (see `PresentationModule`),
 * so none of them needs to edit Game.ts. Everything here is presentation only: nothing in this
 * file may feed back into the simulation.
 *
 * See docs/parallel-development/PLAN-combat-world-character.md.
 */
import type * as THREE from 'three';
import type { WeaponId } from '../campaign/contract';
import type { ComicEvent } from '../comic/ComicDirector';
import type { PowerKind } from '../levels/types';
import type { Simulation } from '../gameplay/Simulation';
import type { AttackPose, Slash } from '../gameplay/Sword';
import type { BreakableKind, LevelData } from '../levels/types';
import type { BreakProfile } from '../levels/world/cascade';
import type { Behaviour } from '../levels/world/props';
import type { MoveEvents } from '../movement/types';
import type { MotionProfile } from '../settings/settings';
import type { Emitter } from './events';

export type V3 = [number, number, number];
export type BreakMat = 'wood' | 'stone' | 'metal' | 'glass' | 'energy';

/** The sword's visual form. `base` is the plain blade; the rest are transformations. */
export type SwordForm = 'base' | 'inferno' | 'void' | 'lightning' | 'frost' | 'celestial';
export const SWORD_FORMS: readonly SwordForm[] = [
  'base',
  'inferno',
  'void',
  'lightning',
  'frost',
  'celestial',
];

/** Sword power-ups transform the blade: the form each one calls up (durations and rules unchanged). */
export const POWER_FORM: Partial<Record<PowerKind, SwordForm>> = {
  burst: 'inferno',
  wave: 'void',
  blade: 'lightning',
};

/**
 * How hard an attack reads. Derived, never an input:
 * 1 light (an ordinary swing) · 2 heavy (combo finisher, quick-draw, aerial cut) ·
 * 3 special (any swing while a sword power-up runs).
 */
export type Strength = 1 | 2 | 3;

/** What a target is to the player: set dressing, a guardian figure (sentinel, target), or structure (wall, pillar). */
export type TargetRole = 'prop' | 'guardian' | 'structure';
export const roleOf = (kind: BreakableKind): TargetRole =>
  kind === 'sentinel' || kind === 'target'
    ? 'guardian'
    : kind === 'wall' || kind === 'pillar' || kind === 'column' || kind === 'container'
      ? 'structure'
      : 'prop';

export interface PresentationEvents {
  /** A sword attack: the swing started (trail, lettering and body follow-through hang off this). */
  slash: {
    serial: number;
    kind: Slash;
    strength: Strength;
    combo: number;
    fromSheath: boolean;
    form: SwordForm;
    pose: AttackPose;
    /** Extra reach in metres beyond the bare blade. */
    reach: number;
  };
  /** The sword changes form: a power-up started or ran out, or another form was equipped. */
  swordForm: { from: SwordForm; to: SwordForm; cause: PowerKind | 'equip' | 'expire'; seconds: number };
  /** Something was hit by the blade, the body, or a chain reaction (always followed by `destroy`). */
  hit: {
    index: number;
    target: BreakableKind;
    role: TargetRole;
    mat: BreakMat;
    at: THREE.Vector3;
    /** Cut plane normal and blade travel (sword hits; body hits use the travel direction). */
    normal: THREE.Vector3;
    along: THREE.Vector3;
    power: number;
    strength: Strength;
    form: SwordForm;
    by: 'sword' | 'body' | 'chain';
    bullseye: boolean;
  };
  /** One destructible object broke. Vectors are only valid during the callback: copy to keep. */
  destroy: {
    index: number;
    kind: BreakableKind;
    role: TargetRole;
    mat: BreakMat;
    /** Prop-group behaviour and index (null / -1 for single objects). */
    behaviour: Behaviour | null;
    profile: BreakProfile | null;
    group: number;
    at: THREE.Vector3;
    along: THREE.Vector3;
    by: 'sword' | 'body' | 'chain';
    power: number;
    form: SwordForm;
    /** Breaking it opened a way through (walls). */
    opensPath: boolean;
    /** Metres from the eye. */
    dist: number;
  };
  /** A large piece of the level coming down (collapsing floors, falling structures). */
  collapse: { kind: 'collapse' | 'fall' | 'structure'; at: THREE.Vector3; dist: number };
  /** A timed power-up was picked up or extended. */
  power: { kind: PowerKind; left: number; extended: boolean; at: THREE.Vector3 };
  /** A scored comic moment (see comic/ComicDirector). */
  comic: ComicEvent;
  /** A movement event, with the runner's speed at that moment. */
  move: { kind: keyof MoveEvents; speed: number; side: 1 | -1 | 0; impact: number };
}

/**
 * Camera and screen effects. Owned by the effects layer; nobody else touches CameraRig,
 * UniversePost or the loop's time scale. Everything is comfort-gated and rate-limited inside.
 */
export interface CameraFx {
  kick(kind: 'dutch' | 'nod' | 'fov' | 'lurch', amount: number): void;
  shake(amount: number): void;
  /** A held beat: hit-stop seconds and/or an impact frame of this strength (0..1). */
  beat(o: { stop?: number; frame?: number }): void;
}

/** Read-only character state for effects. Provided by the character layer. */
export interface CharacterView {
  readonly swordForm: SwordForm;
  /** 0..1 through the current transformation (1 = settled). */
  readonly transformT: number;
  /** World-space blade base and tip this frame; false while the sword is not drawn. */
  bladeLine(base: THREE.Vector3, tip: THREE.Vector3): boolean;
  // fx: optional. The same line in the hands camera's own space (what Body.bladeBase / bladeTip
  // hold), for effects drawn in the view scene exactly on the blade (the aura). When absent the
  // effects layer derives it from bladeLine() through the main camera.
  bladeLineView?(base: THREE.Vector3, tip: THREE.Vector3): boolean;
  // fangs: optional. The weapon the first-person body shows in hand ('edge' when absent), and the
  // blade line of a two-bladed weapon's blade `i` (0 the right hand's, 1 the left's) in the hands
  // camera's own space; false while it is not on show.
  readonly weapon?: WeaponId;
  weaponLineView?(i: 0 | 1, base: THREE.Vector3, tip: THREE.Vector3): boolean;
}

/** Read-only destructible state. Provided by the world layer. */
export interface DestructibleView {
  state(index: number): 'intact' | 'cracked' | 'broken';
  group(index: number): number;
  profile(index: number): BreakProfile | null;
}

/** What a presentation module is given. */
export interface PresentationCtx {
  bus: Emitter<PresentationEvents>;
  /** World scene and the first-person view scene (arms, sword: drawn over the world). */
  scene: THREE.Scene;
  viewScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** World-space eye (updated every frame). */
  eye: THREE.Vector3;
  cameraFx: CameraFx;
  /** Comfort settings, resolved (Reduce Motion, intensity). Read each time: it changes with settings. */
  motion(): MotionProfile;
  /** Particle density multiplier of the graphics tier (0.35 .. 1). */
  density(): number;
  /** The run's accent colour (cosmetics, universe). Live object: do not modify. */
  accent: THREE.Color;
  /** Filled in by the character and world modules when they attach; null until then. */
  character: CharacterView | null;
  destructibles: DestructibleView | null;
  /** The form the sword has right now. */
  form(): SwordForm;
  /**
   * progression: the shop cosmetics worn (finish per weapon; effect and trail of the weapon in
   * hand). Cosmetic only. Absent or null: the weapons' own looks.
   */
  cosmetic?(): WornCosmetics | null;
}

/** What the runner's weapons wear (shop item ids; null is the weapon's own look). */
export interface WornCosmetics {
  finish: { edge: string | null; fangs: string | null };
  effect: string | null;
  trail: string | null;
}

/** A layer's entry point: `attach(ctx)` returns this; Game.ts calls the hooks. */
export interface PresentationModule {
  /** A level was built (also the menu backdrop: `menu` is true). */
  level?(sim: Simulation, data: LevelData, menu: boolean): void;
  /** The level is being torn down: drop everything that refers to it. */
  clear?(): void;
  /** Every rendered frame while a level is up. `dt` is 0 while paused and slows during hit-stop. */
  frame?(dt: number, time: number): void;
  dispose?(): void;
}

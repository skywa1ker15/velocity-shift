/**
 * What the enemy views know about each kind that the contract does not carry: how heavy it is,
 * how it is coloured, and what its attacks look like on the ground when the simulation has not
 * said (`EnemyState.reach`). Pure data and pure helpers: no scene, no randomness.
 */
import type { AttackReach, EnemyKind, EnemyState } from '../../campaign/contract';

/** The kinds this layer can draw today. Others are ignored until their model exists. */
// chapter 2 (maren): the Lancer and the Skimmer have models of their own (ch2Models.ts)
export type ViewKind =
  | 'stalker'
  | 'bulwark'
  | 'skitter'
  | 'mason'
  | 'lancer'
  | 'skimmer'
  // chapter 3 (emberlock)
  | 'forgehand'
  | 'tinker'
  | 'turret';
export const VIEW_KINDS: readonly ViewKind[] = [
  'stalker',
  'bulwark',
  'skitter',
  'mason',
  'lancer',
  'skimmer',
  'forgehand',
  'tinker',
  'turret',
];
export const isViewKind = (k: EnemyKind): k is ViewKind => (VIEW_KINDS as readonly string[]).includes(k);

/**
 * progression: kinds drawn with another kind's rig at another size (the Skitter is a small, low
 * Stalker frame; the Mason a towering Bulwark frame). Geometry, bones and poses are the base kind's;
 * the view scales the whole figure and paints it in its own palette.
 */
export const VIEW_BASE: Record<ViewKind, 'stalker' | 'bulwark'> = {
  stalker: 'stalker',
  bulwark: 'bulwark',
  skitter: 'stalker',
  mason: 'bulwark',
  // chapter 2 (maren): own models; the Lancer stands on the Stalker's skeleton
  lancer: 'stalker',
  skimmer: 'stalker',
  // chapter 3 (emberlock): the Forgehand on a Bulwark frame, the Tinker on a small Stalker frame;
  // the turret has its own model
  forgehand: 'bulwark',
  tinker: 'stalker',
  turret: 'stalker',
};

/** The four colours a Warden is painted from, and the colour of its light. */
export interface EnemyPalette {
  /** Armour plate, its lighter trim and the dark layer underneath. */
  plate: number;
  trim: number;
  dark: number;
  /** The lit eye, seams and edges; also the tabard, the tell markers and the hit sparks. */
  light: number;
  /** The colour the whole figure takes while it stands asleep as a statue. */
  stone: number;
  /** bosses: a second light (enemyMaterial `lit2`); default: `light`. */
  light2?: number;
}

export interface KindSpec {
  /** 0 light .. 1 heavy: footsteps, the waking crack, the defeat, how far fragments fly. */
  weight: number;
  /** Metres: rough height and body radius (culling, effect placement, shadows of sound). */
  height: number;
  radius: number;
  /** Height of the chest above the feet (hit sparks, the alert mark). */
  chest: number;
  /** Top speed the run cycle is tuned for (m/s). */
  topSpeed: number;
  /** Metres covered by one full stride cycle (two steps) at a standstill and per m/s of speed. */
  stride: [base: number, perSpeed: number, max: number];
  /** Outline thickness in metres. */
  ink: number;
  palette: EnemyPalette;
  elitePalette: EnemyPalette;
  /** The ground marker of each attack when the simulation does not supply `reach`. */
  attacks: Record<string, AttackReach>;
  /** The attack assumed when a wind-up arrives with an id this kind does not know. */
  defaultAttack: string;
  /** progression: the whole figure's size against its base rig (1: as built). */
  scale?: number;
}

/**
 * Standard Wardens wear the guardian statues' slate plate and steel trim with a hostile ember
 * light. Elites are the Curator's finished pieces: pale plate, gilt trim, a cold violet light.
 */
// wiring: statue stone tuned for Halcyon: the town's own pale limestone (its presets' base is
// 0xe9cf9e, the civic quarter's 0xeed9b0), a shade cooler and deeper so a sleeping guardian still
// reads against the walls and paving it stands on.
const STANDARD: EnemyPalette = {
  plate: 0x5a6790,
  trim: 0xc9d0e4,
  dark: 0x2a2f4a,
  light: 0xff4a26,
  stone: 0xc9bb9c,
};
const ELITE: EnemyPalette = {
  plate: 0xe9e2d0,
  trim: 0xd9a531,
  dark: 0x3a2f55,
  light: 0xb07cff,
  stone: 0xc9bb9c,
};

export const KIND_SPECS = {
  stalker: {
    weight: 0.3,
    height: 1.9,
    radius: 0.45,
    chest: 1.25,
    topSpeed: 8,
    stride: [0.9, 0.26, 3.2],
    ink: 0.014,
    palette: STANDARD,
    elitePalette: ELITE,
    attacks: {
      // wiring: these match what the combat simulation's attacks cover (combat/types.ts
      // reachOfAttack; tests/sim/campaign-wiring.test.ts keeps them equal). The simulation sends
      // its own `reach`, so these only serve puppets and anything drawn without a simulation.
      // the dive: a lane 6.85 m long, as wide as the two bodies and its claws
      lunge: { shape: 'lane', range: 6.85, width: 2.55 }, // ch1-polish: claws 0.7
      // the perfected Stalker's second dive
      relunge: { shape: 'lane', range: 6.25, width: 2.55 },
      // a wide cut in place (puppets only: no simulated Stalker uses it yet)
      sweep: { shape: 'arc', range: 2.6, width: 2.4 },
    },
    defaultAttack: 'lunge',
  },
  bulwark: {
    weight: 1,
    height: 2.1,
    radius: 0.75,
    chest: 1.4,
    topSpeed: 3.2,
    // long, slow steps: half the Stalker's cadence at its own top speed
    stride: [0.9, 0.36, 2.0],
    ink: 0.017,
    palette: STANDARD,
    elitePalette: ELITE,
    attacks: {
      // the shield driven forward: a short, wide arc
      bash: { shape: 'arc', range: 3.42, width: 2 },
      // the perfected Bulwark's charge from range
      charge: { shape: 'lane', range: 9.15, width: 2.55 },
      // a stamp that rings outward (puppets only: no simulated Bulwark uses it yet)
      slam: { shape: 'ring', range: 3.6, width: 0.9 },
    },
    defaultAttack: 'bash',
  },
} as unknown as Record<ViewKind, KindSpec>;

// progression: the Skitter: bronze and verdigris, a sour green light; the Mason: basalt and
// sandstone with a molten core light. Elites keep the Curator's pale plate and gilt, lit in their kind's colour.
const SKITTER: EnemyPalette = {
  plate: 0x8a5a2e,
  trim: 0x5fb89a,
  dark: 0x2a1e14,
  light: 0xb6ff3a,
  stone: 0xc9bb9c,
};
const SKITTER_ELITE: EnemyPalette = { ...ELITE, light: 0xe6ffa0 };
const MASON: EnemyPalette = {
  plate: 0x3a3634,
  trim: 0xd8b27a,
  dark: 0x171312,
  light: 0xff7a1a,
  stone: 0xc9bb9c,
};
const MASON_ELITE: EnemyPalette = { ...ELITE, plate: 0xd9d2c0, light: 0xffc04a };

KIND_SPECS.skitter = {
  ...KIND_SPECS.stalker,
  weight: 0.12,
  height: 1.15,
  radius: 0.3,
  chest: 0.75,
  topSpeed: 10.5,
  // the base rig's stride at this size
  stride: [0.55, 0.16, 2.0],
  ink: 0.014,
  palette: SKITTER,
  elitePalette: SKITTER_ELITE,
  // (as combat/kinds/skitter.ts reaches: tests keep them equal)
  attacks: {
    lunge: { shape: 'lane', range: 3.94, width: 1.81 },
    pounce: { shape: 'lane', range: 6.48, width: 1.81 },
  },
  defaultAttack: 'lunge',
  scale: 0.6,
};
KIND_SPECS.mason = {
  ...KIND_SPECS.bulwark,
  weight: 1,
  height: 3.1,
  radius: 1.05,
  chest: 2.05,
  topSpeed: 2.6,
  stride: [1.3, 0.52, 2.9],
  ink: 0.017,
  palette: MASON,
  elitePalette: MASON_ELITE,
  attacks: {
    // (as combat/kinds/mason.ts reaches: tests keep them equal)
    bash: { shape: 'arc', range: 3.64, width: 2.8 },
    slam: { shape: 'ring', range: 2.3, width: 4.6 },
    charge: { shape: 'lane', range: 9.975, width: 3.45 },
  },
  defaultAttack: 'slam',
  scale: 1.45,
};

// chapter 2 (maren): the Lancer: rain-dark slate and brass, a cold sea-green light; the Skimmer:
// gunmetal and pale steel, a hot magenta light so it reads against the storm sky.
const LANCER: EnemyPalette = {
  plate: 0x3c4a5c,
  trim: 0xc8a96a,
  dark: 0x1a1f28,
  light: 0x58ffd0,
  stone: 0x8d98a6,
};
const SKIMMER: EnemyPalette = {
  plate: 0x4a4f5c,
  trim: 0xd6dde8,
  dark: 0x1c1e26,
  light: 0xff4fa0,
  stone: 0x8d98a6,
};
KIND_SPECS.lancer = {
  ...KIND_SPECS.stalker,
  weight: 0.4,
  height: 2.1,
  radius: 0.42,
  chest: 1.5,
  topSpeed: 6.5,
  stride: [0.95, 0.28, 3.0],
  ink: 0.014,
  palette: LANCER,
  elitePalette: { ...ELITE, light: 0x9ffff0 },
  attacks: {
    // (as combat/kinds/lancer.ts reaches: the line is its own; tests keep them equal)
    shot: { shape: 'lane', range: 44, width: 1.24 },
    reshot: { shape: 'lane', range: 44, width: 1.24 },
    jab: { shape: 'arc', range: 2.46, width: 1.8 },
  },
  defaultAttack: 'shot',
};
KIND_SPECS.skimmer = {
  ...KIND_SPECS.stalker,
  weight: 0.15,
  height: 0.6,
  radius: 0.55,
  chest: 0.3,
  topSpeed: 10,
  stride: [1, 0.3, 3],
  ink: 0.013,
  palette: SKIMMER,
  elitePalette: { ...ELITE, light: 0xff9fd0 },
  attacks: {
    dive: { shape: 'lane', range: 12, width: 2.1 },
    redive: { shape: 'lane', range: 12, width: 2.1 },
  },
  defaultAttack: 'dive',
};

/** The reach to draw for an enemy winding up or attacking: the simulation's, else the kind's default. */
export function reachOf(s: Pick<EnemyState, 'kind' | 'attack' | 'reach'>): AttackReach | null {
  if (s.reach) return s.reach;
  if (!isViewKind(s.kind)) return null;
  const spec = KIND_SPECS[s.kind];
  return spec.attacks[s.attack] ?? spec.attacks[spec.defaultAttack] ?? null;
}

/** Metres covered by one stride cycle at this speed. */
export function strideLength(kind: ViewKind, speed: number): number {
  const [base, per, max] = KIND_SPECS[kind].stride;
  return Math.min(max, base + per * Math.max(0, speed));
}

/** 0..1: how loud something `dist` metres from the eye is. */
export const nearness = (dist: number, range = 46) => {
  const k = 1 - dist / range;
  return k <= 0 ? 0 : k * k;
};

// chapter 3 (emberlock): the Forgehand: soot iron and brass, a furnace-orange light; the Tinker:
// copper and verdigris, a pale gold light; the turret: gunmetal and brass, a red light.
const FORGEHAND: EnemyPalette = {
  plate: 0x2e2c2c,
  trim: 0xb8873c,
  dark: 0x141212,
  light: 0xff6a1a,
  stone: 0xc9bb9c,
};
const TINKER: EnemyPalette = {
  plate: 0xa0663a,
  trim: 0x6fb8a0,
  dark: 0x2a1c14,
  light: 0xffd76a,
  stone: 0xc9bb9c,
};
const TURRET: EnemyPalette = {
  plate: 0x4a4c52,
  trim: 0xc8a050,
  dark: 0x1a1a1e,
  light: 0xff3a2a,
  stone: 0x8d98a6,
};
KIND_SPECS.forgehand = {
  ...KIND_SPECS.bulwark,
  weight: 1,
  height: 3.0,
  radius: 1.0,
  chest: 2.0,
  topSpeed: 2.5,
  stride: [1.3, 0.52, 2.9],
  ink: 0.017,
  palette: FORGEHAND,
  elitePalette: { ...ELITE, plate: 0xd9d2c0, light: 0xff9a3a },
  attacks: {
    // (as combat/kinds/forgehand.ts reaches)
    swing: { shape: 'arc', range: 3.9, width: 3 },
    slam: { shape: 'ring', range: 2.6, width: 5.2 },
  },
  defaultAttack: 'slam',
  scale: 1.4,
};
KIND_SPECS.tinker = {
  ...KIND_SPECS.stalker,
  weight: 0.2,
  height: 1.3,
  radius: 0.36,
  chest: 0.85,
  topSpeed: 6.8,
  stride: [0.6, 0.18, 2.2],
  ink: 0.014,
  palette: TINKER,
  elitePalette: { ...ELITE, light: 0xfff0a0 },
  attacks: { mend: { shape: 'ring', range: 0.2, width: 0.4 } },
  defaultAttack: 'mend',
  scale: 0.68,
};
KIND_SPECS.turret = {
  ...KIND_SPECS.stalker,
  weight: 0.5,
  height: 1.3,
  radius: 0.5,
  chest: 0.92,
  topSpeed: 0,
  stride: [1, 0.3, 3],
  ink: 0.013,
  palette: TURRET,
  elitePalette: { ...ELITE, light: 0xff8a7a },
  attacks: { shot: { shape: 'lane', range: 36, width: 1.2 } },
  defaultAttack: 'shot',
};

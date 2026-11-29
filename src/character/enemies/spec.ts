/**
 * What the enemy views know about each kind that the contract does not carry: how heavy it is,
 * how it is coloured, and what its attacks look like on the ground when the simulation has not
 * said (`EnemyState.reach`). Pure data and pure helpers: no scene, no randomness.
 */
import type { AttackReach, EnemyKind, EnemyState } from '../../campaign/contract';

/** The kinds this layer can draw today. Others are ignored until their model exists. */
export type ViewKind = 'stalker' | 'bulwark';
export const VIEW_KINDS: readonly ViewKind[] = ['stalker', 'bulwark'];
export const isViewKind = (k: EnemyKind): k is ViewKind => k === 'stalker' || k === 'bulwark';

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

export const KIND_SPECS: Record<ViewKind, KindSpec> = {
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

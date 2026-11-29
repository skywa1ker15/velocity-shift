/**
 * Shared helpers for the combat simulation tests: a flat arena with fights on it, driven through
 * the real Simulation.
 */
import type {
  CampaignSimOptions,
  CombatSimEvents,
  EnemyKind,
  EnemySpawn,
  FightDef,
} from '../../src/campaign/contract';
import type { CombatSim } from '../../src/combat/Combat';
import type { Enemy } from '../../src/combat/Enemy';
import type { LevelBuilder } from '../../src/levels/LevelBuilder';
import { emptyInput, type InputFrame } from '../../src/movement/types';
import { FWD, makeSim, type Driver } from './harness';

/** A square floor polygon centred on (cx, cz). */
export const square = (cx: number, cz: number, half: number): [number, number][] => [
  [cx - half, cz - half],
  [cx + half, cz - half],
  [cx + half, cz + half],
  [cx - half, cz + half],
];

export const spawnOf = (
  kind: EnemyKind,
  x: number,
  z: number,
  more: Partial<EnemySpawn> = {},
): EnemySpawn => ({
  kind,
  p: [x, 0, z],
  ...more,
});

/** A one-floor fight on the arena's ground (y = 0), 12 m to each side of (0, z0) by default. */
export const fightOf = (
  id: string,
  spawns: EnemySpawn[] | EnemySpawn[][],
  more: Partial<FightDef> = {},
  half = 12,
  z0 = 14,
): FightDef => {
  const waves = (Array.isArray(spawns[0]) ? (spawns as EnemySpawn[][]) : [spawns as EnemySpawn[]]).map(
    (s) => ({
      spawns: s,
    }),
  );
  return { id, floors: [{ id: 'main', y: 0, poly: square(0, z0, half) }], waves, ...more };
};

export interface ArenaOpts {
  fights: FightDef[];
  options?: Partial<CampaignSimOptions>;
  spawn?: [number, number, number];
  /** Extra level geometry. */
  build?: (b: LevelBuilder) => void;
  /** Half-size of the ground slab (default 40). */
  ground?: number;
  /** An Evolve run, as in the game (default: none). */
  evolve?: boolean;
}

export interface Arena {
  d: Driver;
  combat: CombatSim;
  /** Every combat event, in order. */
  log: {
    enemy: CombatSimEvents['enemy'][];
    integrity: CombatSimEvents['integrity'][];
    fight: CombatSimEvents['fight'][];
    weapon: CombatSimEvents['weapon'][];
  };
  enemies(): Enemy[];
  /** The first living enemy of a kind. */
  first(kind?: EnemyKind): Enemy;
}

/** Build a flat arena with fights on it. The runner spawns at the origin looking toward +Z. */
export async function makeArena(o: ArenaOpts): Promise<Arena> {
  const half = o.ground ?? 40;
  const d = await makeSim(
    (b) => {
      b.plat(0, 0, 0, half * 2, half * 2, { dress: false });
      o.build?.(b);
      b.data.campaign = { fights: o.fights };
    },
    o.spawn ?? [0, 0, 0],
    {
      campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge', ...o.options },
      ...(o.evolve ? { evolve: { seed: 7, slots: [] } } : {}),
    },
  );
  const combat = d.sim.combat!;
  const log: Arena['log'] = { enemy: [], integrity: [], fight: [], weapon: [] };
  d.sim.events.on('enemy', (e) => log.enemy.push(e));
  d.sim.events.on('integrity', (e) => log.integrity.push(e));
  d.sim.events.on('fight', (e) => log.fight.push(e));
  d.sim.events.on('weapon', (e) => log.weapon.push(e));
  d.settle();
  return {
    d,
    combat,
    log,
    enemies: () => combat.enemies.filter((e) => e.alive),
    first: (kind) => {
      const e = combat.enemies.find((x) => x.alive && (!kind || x.kind === kind));
      if (!e) throw new Error('no such enemy');
      return e;
    },
  };
}

/** Yaw that looks from (x0, z0) toward (x1, z1). */
export const yawTo = (x0: number, z0: number, x1: number, z1: number) => Math.atan2(-(x1 - x0), -(z1 - z0));

/** Put the runner somewhere, standing still, looking along `yaw`. */
export function place(a: Arena, x: number, z: number, yaw = FWD, y = 0) {
  a.d.pl.reset(x, y + 0.05, z, yaw);
  a.d.inp.yaw = yaw;
  a.d.inp.pitch = 0;
  a.d.inp.moveX = a.d.inp.moveZ = 0;
  a.d.until(() => a.d.pl.grounded, {}, 2);
}

/**
 * A runner who laps the middle of an arena at radius `r`, cutting, jumping and dashing at seeded
 * moments. The frames depend on where the runner is, so they are recorded for replaying exactly.
 */
export function lap(a: Arena, rng: () => number, r: number, attack: number): InputFrame {
  const p = a.d.pl.pos;
  const ahead = Math.atan2(p.z, p.x) + 0.6;
  const f = emptyInput();
  f.yaw = yawTo(p.x, p.z, Math.cos(ahead) * r, Math.sin(ahead) * r);
  f.pitch = -0.15;
  f.moveZ = 1;
  f.sprint = true;
  f.attackPressed = rng() < attack;
  f.jumpPressed = rng() < 0.006;
  f.jumpHeld = f.jumpPressed;
  f.dashPressed = rng() < 0.003;
  return f;
}

export { FWD };
